import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { User } from "../models/user.model.js";
import { Job } from "../models/job.model.js";
import { Company } from "../models/company.model.js";
import { Application } from "../models/application.model.js";
import { saveJob, getAllJobs, dashboard } from "../controllers/job.controller.js";
import { applyJob, updateStatus } from "../controllers/application.controller.js";
import { updateProfile } from "../controllers/user.controller.js";
import { dimensions } from "../utils/embedding.js";

test("MongoDB lifecycle, pagination, recommendations and dashboard", { skip: !process.env.TEST_MONGO_URI }, async t => {
  const dbName = "portal_test_" + new mongoose.Types.ObjectId();
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all([User.init(), Job.init(), Application.init(), Company.init()]);
  process.env.GEMINI_API_KEY = "mock";
  const api = t.mock.method(globalThis, "fetch", async () => ({
    ok: true, json: async () => ({ embedding: { values: Array(dimensions).fill(1) } })
  }));
  const account = { fullname: "Test", phoneNumber: 123, password: "fixture" };
  const owner = await User.create({ ...account, role: "recruiter", email: "owner@example.invalid" });
  const student = await User.create({ ...account, role: "student", email: "student@example.invalid" });
  const company = await Company.create({ name: "Demo", userId: owner._id });
  async function call(handler, user, body = {}, id, query = {}) {
    let result, code = 200;
    await handler({ id: user.id, body, params: { id }, query }, {
      status(n) { code = n; return this; }, json(data) { result = data; }
    }, error => { throw error; });
    assert.ok(code < 300, JSON.stringify(result));
    assert.ok(!JSON.stringify(result).includes('"embedding"'));
    return result;
  }
  await call(updateProfile, student, { skills: "JS", experience: 0 });
  const post = { description: "Engineering", salary: 10, location: "Pune", experience: 0,
    jobType: "Full time", position: 1, companyId: company.id };
  const { job } = await call(saveJob, owner, { ...post, title: "Frontend", requirements: "JS" });
  await call(saveJob, owner, { ...post, title: "Analyst", requirements: "SQL" });
  await Job.updateMany({}, { $set: { createdAt: new Date("2025-01-01") } }, { timestamps: false, overwriteImmutable: true });
  const list = query => call(getAllJobs, student, {}, undefined, query);
  const first = await list({ limit: "1" });
  const second = await list({ limit: "1", cursor: first.nextCursor });
  assert.notEqual(String(first.jobs[0]._id), String(second.jobs[0]._id));
  assert.equal(second.nextCursor, null);
  const matched = await list({ match: "true" });
  assert.equal(matched.jobs[0].title, "Frontend");
  assert.equal(matched.jobs[0].match.components.semantic, 1);
  assert.equal(api.mock.callCount(), 3);
  await call(updateProfile, student, { skills: "JS", location: "Pune" });
  assert.equal(api.mock.callCount(), 3);
  await call(updateProfile, student, { skills: "" });
  const fallback = await list({ match: "true" });
  assert.equal(fallback.jobs[0].match.components.semantic, null);
  await call(applyJob, student, {}, job._id);
  const application = await Application.findOne();
  await call(updateStatus, owner, { status: "accepted" }, application.id);
  assert.equal((await call(dashboard, owner)).stats.applications.accepted, 1);
  await call(saveJob, owner, { status: "closed" }, job._id);
  assert.equal((await list({ match: "true", keyword: "Frontend" })).jobs.length, 0);
  await call(saveJob, owner, { status: "deleted" }, job._id);
  assert.equal((await call(dashboard, owner)).stats.jobs, 1);

  const fixture = (await Job.findOne({ status: "active" }).lean());
  delete fixture._id;
  await Job.insertMany(Array.from({ length: 499 }, (_, i) => ({ ...fixture, title: "Fixture " + i })));
  const before = await Job.find({}).explain("executionStats");
  const after = await Job.find({ $and: [{ status: { $in: ["active", null] } }, {}] })
    .select("-applications").sort({ createdAt: -1, _id: -1 }).limit(21).explain("executionStats");
  t.diagnostic("Unbounded docs examined: " + before.executionStats.totalDocsExamined +
    ", first page docs examined: " + after.executionStats.totalDocsExamined);
  assert.equal(after.executionStats.nReturned, 21);
});
