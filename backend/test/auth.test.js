import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { User } from "../models/user.model.js";
import { register, login } from "../controllers/user.controller.js";

test("registration, duplicate email, failed login and successful login", async t => {
  const original = process.env.SECRET_KEY;
  process.env.SECRET_KEY = randomUUID();
  t.after(() => {
    if (original === undefined) delete process.env.SECRET_KEY;
    else process.env.SECRET_KEY = original;
  });
  let saved;
  t.mock.method(User, "findOne", async () => saved);
  t.mock.method(User, "create", async data => { saved = { ...data, _id: "student" }; });
  const res = {
    status(code) { this.code = code; return this; },
    cookie(name, token, options) { this.cookieOptions = options; return this; },
    json(data) { return data; }
  };
  const body = { fullname: "Demo", email: "demo@example.invalid", password: randomUUID(), role: "student", phoneNumber: 12345 };
  await register({ body }, res);
  assert.equal(res.code, 201);
  assert.notEqual(saved.password, body.password);
  await register({ body }, res);
  assert.equal(res.code, 400);
  const recordLoginFailure = t.mock.fn(async () => false);
  await login({ body: { ...body, password: randomUUID() }, recordLoginFailure }, res);
  assert.equal(res.code, 400);
  const result = await login({ body, recordLoginFailure }, res);
  assert.equal(res.code, 200);
  assert.equal(recordLoginFailure.mock.callCount(), 1);
  assert.equal(res.cookieOptions.httpOnly, true);
  assert.equal(result.user.password, undefined);
});
