import "dotenv/config";
import mongoose from "mongoose";
import { resolveAtlasUri } from "../utils/atlasDns.js";
import { dimensions } from "../utils/embedding.js";
import { User } from "../models/user.model.js";
import { Company } from "../models/company.model.js";
import { Job } from "../models/job.model.js";
import { Application } from "../models/application.model.js";
import { Chat } from "../models/chat.model.js";

try {
  const uri = process.env.MONGO_URI;
  if (!uri || !new URL(uri).pathname.slice(1)) throw new Error("Missing database name");
  await mongoose.connect(await resolveAtlasUri(uri));
  for (const Model of [User, Company, Job, Application, Chat]) {
    await Model.init();
    console.log(Model.collection.name, (await Model.collection.indexes()).length, "indexes");
  }
  const jobs = mongoose.connection.db.collection("jobs");
  console.log("Existing jobs:", await jobs.countDocuments());
  const name = "job_vectors";
  const [existing] = await jobs.listSearchIndexes(name).toArray();
  if (existing) {
    console.log(name, existing.status, existing.queryable, existing.latestDefinition?.fields);
  } else {
    await jobs.createSearchIndex({
      name, type: "vectorSearch",
      definition: { fields: [
        { type: "vector", path: "embedding.values", numDimensions: dimensions, similarity: "cosine" },
        { type: "filter", path: "status" },
        { type: "filter", path: "embedding.model" },
        { type: "filter", path: "company" }
      ] }
    });
    console.log("Submitted job_vectors. Run again to check readiness.");
  }
} catch (error) {
  console.error("Atlas setup failed", error.name, error.codeName || error.code || "");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
