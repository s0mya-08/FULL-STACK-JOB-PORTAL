import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { once } from "node:events";
import { User } from "../models/user.model.js";
import { Chat } from "../models/chat.model.js";
import chatRoutes from "../routes/chat.route.js";

test("private chats reuse a pair and deliver a retried message only once", {
  skip: !process.env.TEST_MONGO_URI
}, async t => {
  process.env.SECRET_KEY = randomUUID();
  const dbName = "portal_chat_test_" + new mongoose.Types.ObjectId();
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Chat.init();
  const users = await User.create(["first", "second", "third"].map(fullname => ({
    fullname, phoneNumber: 123, role: "student", email: fullname + "@example.invalid", password: "fixture"
  })));
  const [a, b, outsider] = users.map(u => u.id);
  const app = express();
  app.use(express.json(), cookieParser(), chatRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  async function request(userId, path, body, expected = 200) {
    const token = jwt.sign({ userId }, process.env.SECRET_KEY);
    const response = await fetch("http://127.0.0.1:" + server.address().port + path, {
      method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", cookie: "token=" + token },
      body: body ? JSON.stringify(body) : undefined
    });
    assert.equal(response.status, expected);
    return response.json();
  }

  await request(a, "/", { otherUserId: a }, 400);
  await request(a, "/", { otherUserId: new mongoose.Types.ObjectId() }, 404);
  const [first, second] = await Promise.all([
    request(a, "/", { otherUserId: b }), request(b, "/", { otherUserId: a })
  ]);
  const chatId = first.chat._id;
  assert.equal(chatId, second.chat._id);
  const body = { chatId, sender: b, content: " Hello ", requestId: randomUUID() };
  await request(outsider, "/" + chatId, null, 404);
  await request(outsider, "/message", body, 404);
  await request(a, "/message", { chatId, content: "   " }, 400);
  const [sent, retry] = await Promise.all([request(a, "/message", body), request(a, "/message", body)]);
  assert.equal(sent.message._id, retry.message._id);
  assert.equal(sent.message.sender, a);
  assert.equal(sent.message.content, "Hello");
  await request(b, "/message", { chatId, content: "Reply" });
  assert.equal((await request(a, "/" + chatId)).chat.messages.length, 2);
  const preview = (await request(a, "/")).chats[0].messages;
  assert.equal(preview.length, 1);
  assert.equal(preview[0].content, "Reply");
  assert.deepEqual((await request(outsider, "/")).chats, []);
});
