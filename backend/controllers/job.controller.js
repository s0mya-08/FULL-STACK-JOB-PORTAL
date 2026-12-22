import { Job } from "../models/job.model.js";
import { Company } from "../models/company.model.js";
import { User } from "../models/user.model.js";
import { Application } from "../models/application.model.js";
import { active, afterCursor, jobFilter, newest, page } from "../utils/listings.js";
import { cached, invalidate } from "../utils/redis.js";
import { getEmbedding, jobText } from "../utils/embedding.js";
import { recommend } from "../utils/recommendations.js";

export async function saveJob(req, res, next) {
  try {
    const creating = !req.params.id;
    const job = creating ? new Job({ created_by: req.id }) :
      await Job.findOne({ _id: req.params.id, created_by: req.id, status: { $ne: "deleted" } }).select("+embedding");
    if (!job) return res.status(404).json({ success: false, message: "Job not found" });

    if (req.method === "DELETE") {
      job.status = "deleted";
    } else {
      const body = req.body;
      if (creating || body.companyId !== undefined) {
        if (typeof body.companyId !== "string" || !await Company.exists({ _id: body.companyId, userId: req.id })) {
          return res.status(400).json({ success: false, message: "Select one of your companies" });
        }
        job.company = body.companyId;
      }
      for (const key of ["title", "description", "salary", "location", "jobType", "position", "status"]) {
        if (body[key] !== undefined) job[key] = body[key];
      }
      if (body.experience !== undefined) job.experienceLevel = body.experience;
      if (creating && body.requirements === undefined) return res.status(400).json({ success: false, message: "Requirements missing" });
      if (body.requirements !== undefined) {
        job.requirements = String(body.requirements).split(",").map(s => s.trim()).filter(Boolean);
      }
      await job.validate();
      if (job.status === "active") job.embedding = await getEmbedding(jobText(job), job.embedding);
    }
    await job.save();
    await invalidate(["jobs", "dashboard:" + req.id]);
    const data = job.toObject();
    delete data.embedding;
    res.status(creating ? 201 : 200).json({ success: true, job: data,
      message: creating ? "New job created successfully." : "Job updated." });
  } catch (error) {
    next(error);
  }
}

export async function getAllJobs(req, res, next) {
  const { keyword, company, cursor, match } = req.query;
  const limit = Number(req.query.limit ?? 20);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    return res.status(400).json({ success: false, message: "Limit must be 1 to 50" });
  }
  let filter, boundary;
  try {
    filter = jobFilter({ keyword, company });
    boundary = afterCursor(cursor);
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
  try {
    const params = { keyword, company, limit };
    let result;
    if (match === "true") {
      result = await cached(["jobs", "candidate:" + req.id], params, process.env.RECOMMEND_TTL || 300,
        () => recommend(req.id, filter, limit));
      if (!result) return res.status(403).json({ success: false, message: "Student account required" });
    } else {
      result = await cached(["jobs"], { ...params, cursor }, process.env.LIST_TTL || 120, async () => {
        const rows = await Job.find({ $and: [filter, boundary] }).sort(newest).limit(limit + 1)
          .select("-applications").populate("company", "name logo location").lean();
        return page(rows, limit);
      });
    }
    res.json({ ...result, success: true });
  } catch (error) {
    next(error);
  }
}

export async function getJobById(req, res, next) {
  try {
    const job = await Job.findOne({ _id: req.params.id, ...active }).populate("applications", "applicant").lean();
    if (!job) return res.status(404).json({ success: false, message: "Job not found" });
    res.json({ job, success: true });
  } catch (error) {
    next(error);
  }
}

export async function getAdminJobs(req, res, next) {
  try {
    const jobs = await Job.find({ created_by: req.id, status: { $ne: "deleted" } })
      .sort({ createdAt: -1 }).populate("company", "name logo location").lean();
    res.json({ jobs, success: true });
  } catch (error) {
    next(error);
  }
}

export async function recruiter(req, res, next) {
  try {
    if (!await User.exists({ _id: req.id, role: "recruiter" })) {
      return res.status(403).json({ success: false, message: "Recruiter account required" });
    }
    next();
  } catch (error) {
    next(error);
  }
}

export async function dashboard(req, res, next) {
  try {
    const stats = await cached(["dashboard:" + req.id], {}, process.env.DASHBOARD_TTL || 60, async () => {
      const jobs = await Job.find({ created_by: req.id, status: { $ne: "deleted" } }).select("status").lean();
      const counts = await Application.aggregate([
        { $match: { job: { $in: jobs.map(job => job._id) } } },
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ]);
      const applications = { pending: 0, accepted: 0, rejected: 0 };
      for (const row of counts) applications[row._id] = row.count;
      return { jobs: jobs.length, active: jobs.filter(job => job.status !== "closed").length, applications };
    });
    res.json({ success: true, stats });
  } catch (error) {
    next(error);
  }
}
