import { Chat } from "../models/chat.model.js";
import { User } from "../models/user.model.js";

// get all chats for a user
export const getChatsForUser = async (req, res) => {
  try {
    const userId = req.id; // from isAuthenticated middleware
    const chats = await Chat.find({ participants: userId })
      .populate("participants", "fullname profile.profilePhoto")
      .sort({ lastUpdated: -1 });
    return res.status(200).json({ success: true, chats });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// get single chat by id (messages)
export const getChatById = async (req, res) => {
  try {
    const chatId = req.params.id;
    const chat = await Chat.findById(chatId).populate("participants", "fullname profile.profilePhoto");
    if (!chat) return res.status(404).json({ success: false, message: "Chat not found" });
    return res.status(200).json({ success: true, chat });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// create/get chat between two users (ensures single chat doc per pair)
export const createOrGetChat = async (req, res) => {
  try {
    const userId = req.id;
    const { otherUserId } = req.body;
    if (!otherUserId) return res.status(400).json({ success: false, message: "otherUserId required" });

    // find existing chat containing both participants
    let chat = await Chat.findOne({ participants: { $all: [userId, otherUserId] } });
    if (!chat) {
      chat = await Chat.create({ participants: [userId, otherUserId], messages: [] });
    }
    chat = await chat.populate("participants", "fullname profile.profilePhoto");
    return res.status(200).json({ success: true, chat });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// post a message to chat (also usable via socket but exposed as REST fallback)
export const postMessage = async (req, res) => {
  try {
    const userId = req.id;
    const { chatId, content } = req.body;
    if (!chatId || !content) return res.status(400).json({ success: false, message: "chatId and content required" });

    const message = { sender: userId, content, createdAt: new Date() };
    const chat = await Chat.findByIdAndUpdate(
      chatId,
      { $push: { messages: message }, $set: { lastUpdated: new Date() } },
      { new: true }
    ).populate("participants", "fullname profile.profilePhoto");

    return res.status(200).json({ success: true, chat, message });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
