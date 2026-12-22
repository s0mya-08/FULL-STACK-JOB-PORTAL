import mongoose from "mongoose";
import { Chat } from "../models/chat.model.js";
import { User } from "../models/user.model.js";

const participantFields = "fullname profile.profilePhoto role";
const validId = value => typeof value === "string" && mongoose.isObjectIdOrHexString(value);
const fail = (res, status, message) => res.status(status).json({ success: false, message });

export async function getChatsForUser(req, res, next) {
  try {
    const chats = await Chat.find({ participants: req.id }, { messages: { $slice: -1 } })
      .populate("participants", participantFields).sort({ lastUpdated: -1 }).lean();
    res.json({ success: true, chats });
  } catch (error) { next(error); }
}

export async function getChatById(req, res, next) {
  try {
    const id = req.params.id;
    if (!validId(id)) return fail(res, 400, "Invalid chat ID");
    const chat = await Chat.findOne({ _id: id, participants: req.id })
      .populate("participants", participantFields).lean();
    if (!chat) return fail(res, 404, "Chat not found");
    res.json({ success: true, chat });
  } catch (error) { next(error); }
}

export async function createOrGetChat(req, res, next) {
  try {
    const other = req.body?.otherUserId;
    if (!validId(other) || other.toLowerCase() === req.id) return fail(res, 400, "Choose another user");
    if (!await User.exists({ _id: other })) return fail(res, 404, "User not found");
    const participants = [req.id, other.toLowerCase()].sort();
    const pair = participants.join(":");
    // Reuse conversations created before the unique pair index was added.
    let chat = await Chat.findOne({ participants: { $all: participants, $size: 2 } });
    if (!chat) {
      try {
        chat = await Chat.findOneAndUpdate({ pair }, { $setOnInsert: { participants } },
          { upsert: true, new: true });
      } catch (error) {
        if (error.code !== 11000) throw error;
        chat = await Chat.findOne({ pair });
      }
    }
    await chat.populate("participants", participantFields);
    res.json({ success: true, chat });
  } catch (error) { next(error); }
}

export async function postMessage(req, res, next) {
  try {
    const { chatId, content, requestId } = req.body || {};
    if (!validId(chatId) || typeof content !== "string" || !content.trim() || content.trim().length > 2000) {
      return fail(res, 400, "Choose a chat and enter 1 to 2000 characters");
    }
    const filter = { _id: chatId, participants: req.id };
    if (requestId !== undefined) {
      if (typeof requestId !== "string" || !/^[a-z0-9-]{1,64}$/i.test(requestId)) return fail(res, 400, "Invalid request ID");
      filter.messages = { $not: { $elemMatch: { sender: req.id, requestId } } };
    }
    const message = { _id: new mongoose.Types.ObjectId(), sender: req.id, content: content.trim(), requestId, createdAt: new Date() };
    const chat = await Chat.findOneAndUpdate(filter,
      { $push: { messages: message }, $set: { lastUpdated: message.createdAt } },
      { new: true, projection: { messages: { $slice: -1 } } }
    ).populate("participants", participantFields).lean();

    if (!chat) {
      if (requestId) {
        const retry = await Chat.findOne({ _id: chatId, participants: req.id },
          { messages: { $elemMatch: { sender: req.id, requestId } } }).lean();
        if (retry?.messages?.length) return res.json({ success: true, message: retry.messages[0] });
      }
      return fail(res, 404, "Chat not found");
    }
    const rooms = chat.participants.map(person => "user:" + person._id);
    req.app.get("io")?.to(rooms).emit("receive_message", { chatId: String(chat._id), message, chat });
    res.json({ success: true, chat, message });
  } catch (error) { next(error); }
}
