import mongoose from "mongoose";

const schema = new mongoose.Schema({
  model: String, dimensions: Number, hash: String, generatedAt: Date, values: [Number]
}, { _id: false });

export const embedding = { type: schema, select: false };
