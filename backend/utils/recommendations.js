import { Job } from "../models/job.model.js";
import { User } from "../models/user.model.js";
import { scoreJob } from "./matching.js";
import { newest } from "./listings.js";
import { getEmbedding, profileText, jobText, model, validEmbedding } from "./embedding.js";

async function semanticIds(vector, filter) {
  if (!vector) return [];
  try {
    const rows = await Job.aggregate([
      { $vectorSearch: {
        index: "job_vectors", path: "embedding.values", queryVector: vector,
        filter: { status: "active", "embedding.model": model,
          ...(filter.company && { company: filter.company }) },
        numCandidates: 1000, limit: 50
      } },
      { $project: { _id: 1 } }
    ]).option({ maxTimeMS: 2000 });
    return rows.map(row => row._id);
  } catch {
    // Local MongoDB and clusters without the index still support reranking.
    return [];
  }
}

export async function recommend(userId, filter, limit) {
  const user = await User.findOne({ _id: userId, role: "student" })
    .select("profile.skills profile.projects profile.preferredRoles profile.experience profile.location profile.preferredLocations updatedAt +embedding").lean();
  if (!user) return null;
  const profile = user.profile || {};
  const entry = await getEmbedding(profileText(profile), user.embedding);
  if (entry && entry !== user.embedding) {
    await User.updateOne({ _id: userId, updatedAt: user.updatedAt }, { embedding: entry }, { timestamps: false });
  }
  const skills = (profile.skills || []).map(skill => skill.trim()).filter(Boolean).slice(0, 30);
  const [recent, overlap, semantic] = await Promise.all([
    Job.find(filter).sort(newest).limit(100).select("_id").lean(),
    skills.length ? Job.find({ ...filter, requirements: { $in: skills } })
      .collation({ locale: "en", strength: 2 }).sort(newest).limit(50).select("_id").lean() : [],
    semanticIds(entry?.values, filter)
  ]);

  // $in deduplicates all three sources. Recheck filters against MongoDB after Atlas indexing lag.
  const ids = recent.concat(overlap).map(job => job._id).concat(semantic);
  const rows = await Job.find({ ...filter, _id: { $in: ids } })
    .select("-applications +embedding").sort(newest).lean();
  const now = Date.now();
  const jobs = rows.map(job => {
    const vector = entry && validEmbedding(job.embedding, jobText(job)) ? entry.values : null;
    const match = scoreJob(profile, job, vector, now);
    delete job.embedding;
    return { ...job, match };
  }).sort((a, b) => b.match.score - a.match.score).slice(0, limit);
  await Job.populate(jobs, { path: "company", select: "name logo location", options: { lean: true } });
  return { jobs };
}
