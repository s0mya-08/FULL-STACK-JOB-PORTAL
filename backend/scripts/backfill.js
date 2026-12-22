import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../utils/db.js";
import { Job } from "../models/job.model.js";
import { getEmbedding, jobText, validEmbedding } from "../utils/embedding.js";
import { connectRedis, invalidate, redis } from "../utils/redis.js";

if (!process.env.GEMINI_API_KEY) throw new Error("Set GEMINI_API_KEY before backfilling");
try {
  await connectDB();
  connectRedis();
  await Job.updateMany({ status: null }, { status: "active" }, { timestamps: false });
  let updated = 0, skipped = 0, failed = 0;
  const jobs = Job.find({ status: "active" }).select("-applications +embedding").lean().cursor();
  for await (const job of jobs) {
    const text = jobText(job);
    if (validEmbedding(job.embedding, text)) {
      skipped++;
      continue;
    }
    const embedding = await getEmbedding(text);
    if (!embedding) {
      failed++;
      continue;
    }
    const result = await Job.updateOne({ _id: job._id, updatedAt: job.updatedAt, status: "active" },
      { embedding }, { timestamps: false });
    updated += result.modifiedCount;
    if (!result.matchedCount) skipped++;
  }
  await invalidate(["jobs"]);
  console.log({ updated, skipped, failed });
  if (failed) process.exitCode = 1;
} finally {
  if (redis?.isOpen) redis.destroy();
  await mongoose.disconnect();
}
