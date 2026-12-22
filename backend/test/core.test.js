import test from "node:test";
import assert from "node:assert/strict";
import { cosine, scoreJob } from "../utils/matching.js";
import { getEmbedding, profileText, dimensions } from "../utils/embedding.js";
import { cached, invalidate } from "../utils/redis.js";
import { limits, rateLimit } from "../middlewares/rateLimit.js";
import { afterCursor, page, jobFilter } from "../utils/listings.js";

test("cosine handles opposite, orthogonal and invalid inputs", () => {
  assert.equal(cosine([3, 0], [-1, 0]), -1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  for (const bad of [null, [], [1], [0, 0], [NaN, 2], ["1", 2], [Infinity, 0]]) {
    assert.equal(cosine([1, 2], bad), null);
  }
});

test("hybrid score normalizes sets, cosine and recency, then redistributes missing weight", () => {
  const profile = { skills: [" JS "], experience: 0, location: "delhi" };
  const job = { requirements: ["JS", "JS", "SQL"], experienceLevel: 1, location: "Delhi",
    embedding: { values: [0, 1] }, createdAt: "2026-01-01" };
  const now = Date.parse("2026-01-16");
  const match = scoreJob(profile, job, [1, 0], now);
  assert.deepEqual(match.matchedSkills, ["JS"]);
  assert.deepEqual(match.missingSkills, ["SQL"]);
  assert.ok(Math.abs(match.score - .475) < 1e-9);
  assert.ok(Math.abs(scoreJob(profile, job, null, now).score - .275 / .6) < 1e-9);
  assert.equal(scoreJob({}, {}).score, 0);
});

test("mock Gemini reuses vectors, excludes contact fields and drops stale vectors on failure", async t => {
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "mock";
  t.after(() => { if (old === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = old; });
  const text = profileText({ fullname: "Private", bio: "Private", skills: ["JS"], projects: ["API a@b.com"] });
  assert.doesNotMatch(text, /Private|@/);
  const request = t.mock.fn(async () => ({ ok: true, json: async () => ({ embedding: { values: Array(dimensions).fill(1) } }) }));
  const entry = await getEmbedding(text, null, request);
  assert.equal(entry.values.length, dimensions);
  assert.equal(await getEmbedding(text, entry, request), entry);
  assert.equal(request.mock.callCount(), 1);
  assert.equal(await getEmbedding(text + " SQL", entry, async () => ({ ok: false })), null);
  assert.equal(await getEmbedding("", entry, request), null);
});

test("cache isolates candidates and filters, sets a TTL and invalidates by group", async () => {
  const data = new Map();
  const client = {
    isReady: true, mGet: keys => keys.map(key => data.get(key) ?? null),
    incr: key => data.set(key, (data.get(key) || 0) + 1),
    get: key => data.get(key) ?? null,
    set: (key, value, options) => { assert.equal(options.EX, 300); data.set(key, value); }
  };
  let calls = 0;
  const read = (id, q = "") => cached(["jobs", id], { q }, 300, async () => ++calls, client);
  assert.equal(await read("a"), 1);
  assert.equal(await read("a"), 1);
  assert.equal(await read("b"), 2);
  assert.equal(await read("a", "sql"), 3);
  await invalidate(["a"], client);
  assert.equal(await read("a"), 4);
  assert.equal(await read("b"), 2);
  await invalidate(["jobs"], client);
  assert.equal(await read("b"), 5);
  client.isReady = false;
  assert.equal(await read("b"), 6);
});

test("recommendation limit returns 429 only after the per-user allowance", async () => {
  const counts = new Map();
  const client = { isReady: true, eval: (_, { keys: [key], arguments: [seconds] }) => {
    assert.equal(seconds, "60");
    counts.set(key, (counts.get(key) || 0) + 1);
    return counts.get(key) > 2 ? 19100 : -1;
  } };
  const middleware = rateLimit("recommend", 2, 60, client);
  async function call(id) {
    let status = 200;
    await middleware({ id }, { set(header, value) { assert.equal(header, "Retry-After"); assert.equal(value, "20"); }, status(code) { status = code; return this; }, json(data) { assert.equal(data.retryAfter, 20); } }, () => {});
    return status;
  }
  assert.deepEqual(await Promise.all(["a", "b", "a", "a"].map(call)), [200, 200, 200, 429]);
});

test("cursor uses last returned row with ID tie breaker, keywords are literal", () => {
  const rows = [3, 2, 1].map(n => ({ _id: String(n).padStart(24, "0"), createdAt: new Date(0) }));
  const first = page(rows, 2);
  assert.deepEqual(first.jobs, rows.slice(0, 2));
  assert.deepEqual(afterCursor(first.nextCursor).$or[1], { createdAt: new Date(0), _id: { $lt: rows[1]._id } });
  assert.equal(page(rows, 3).nextCursor, null);
  assert.throws(() => afterCursor("bad"));
  assert.ok(jobFilter({ keyword: "C++" }).$or[0].title.test("C++"));
});

test("salary filters include the extended LPA ranges", () => {
  assert.deepEqual(jobFilter({ keyword: "5lakh to 10lakh" }).salary, { $gte: 5, $lte: 10 });
  assert.deepEqual(jobFilter({ keyword: "10lakh to 20lakh" }).salary, { $gte: 10, $lte: 20 });
  assert.deepEqual(jobFilter({ keyword: "20lakh+" }).salary, { $gte: 20 });
});

test("development and production use different limits and respect overrides", () => {
  assert.deepEqual(limits({}), { auth: 30, recommend: 30, general: 300 });
  assert.deepEqual(limits({ NODE_ENV: "production" }), { auth: 5, recommend: 10, general: 100 });
  assert.equal(limits({ NODE_ENV: "production", AUTH_LIMIT: "7" }).auth, 7);
});

test("login checks the failure window without charging successes", async () => {
  let failures = 0;
  const client = { isReady: true, eval: (_, { arguments: [, limit, mode] }) => {
    if (failures >= Number(limit)) return 4200;
    if (mode === "count") failures++;
    return -1;
  } };
  const check = rateLimit("login", 2, 900, client);
  async function attempt(failed) {
    const req = { ip: "test" };
    let status = 200;
    const res = {
      set(name, value) { assert.equal(name, "Retry-After"); assert.equal(value, "5"); },
      status(code) { status = code; return this; },
      json(body) { assert.equal(body.retryAfter, 5); }
    };
    await check(req, res, () => { status = failed ? 400 : 200; });
    if (status === 400) await req.recordLoginFailure();
    return status;
  }
  assert.equal(await attempt(true), 400);
  assert.equal(await attempt(false), 200);
  assert.equal(failures, 1);
  assert.equal(await attempt(true), 400);
  assert.equal(await attempt(false), 429);
  assert.equal(failures, 2);
});
