import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
  requestId: String,
  sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  content: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const chatSchema = new mongoose.Schema({
  pair: { type: String, unique: true, sparse: true },
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  messages: [messageSchema],
  lastUpdated: { type: Date, default: Date.now },
}, { timestamps: true });

chatSchema.index({ participants: 1, lastUpdated: -1 });

export const Chat = mongoose.model("Chat", chatSchema);
