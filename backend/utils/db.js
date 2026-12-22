import mongoose from "mongoose";
import { resolveAtlasUri } from "./atlasDns.js";

export default async function connectDB() {
  const primary = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/jobportal";
  const fallback = process.env.MONGO_ATLAS_URI;
  for (const uri of new Set([primary, fallback].filter(Boolean))) {
    try {
      await mongoose.connect(await resolveAtlasUri(uri));
      console.log("MongoDB connected successfully");
      return;
    } catch (error) {
      console.warn("MongoDB connection failed", error.name, error.code || "");
    }
  }
  throw new Error("Unable to connect to MongoDB. Check the configured database URI and network access.");
}
