import { Job } from "../models/job.model.js";
import { User } from "../models/user.model.js";

// admin post krega job
export const postJob = async (req, res) => {
  try {
    const { title, description, requirements, salary, location, jobType, experience, position, companyId } = req.body;
    const userId = req.id;

    // basic presence validation
    if (!title || !description || typeof requirements === 'undefined' || typeof salary === 'undefined' || !location || !jobType || typeof experience === 'undefined' || typeof position === 'undefined' || !companyId) {
      return res.status(400).json({
        message: "Something is missing.",
        success: false,
      });
    }

    // parse numeric fields and validate
    const salaryNum = Number(salary);
    const positionNum = Number(position);
    if (Number.isNaN(salaryNum) || Number.isNaN(positionNum)) {
      return res.status(400).json({ success: false, message: 'Salary and position must be valid numbers' });
    }

    const reqArray = typeof requirements === 'string' ? requirements.split(',').map(r => r.trim()).filter(Boolean) : Array.isArray(requirements) ? requirements : [];

    const job = await Job.create({
      title,
      description,
      requirements: reqArray,
      salary: salaryNum,
      location,
      jobType,
      experienceLevel: experience,
      position: positionNum,
      company: companyId,
      created_by: userId,
    });
    return res.status(201).json({
      message: "New job created successfully.",
      job,
      success: true,
    });
  } catch (error) {
    console.error('Error in postJob:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// student k liye
export const getAllJobs = async (req, res) => {
  try {
    const keyword = req.query.keyword || "";
    const doMatch = req.query.match === "true"; // if true, score and sort by relevance to candidate

    const query = {
      $or: [
        { title: { $regex: keyword, $options: "i" } },
        { description: { $regex: keyword, $options: "i" } },
      ],
    };

    let jobs = await Job.find(query).populate({ path: "company" });

    if (!jobs) {
      return res.status(404).json({
        message: "Jobs not found.",
        success: false,
      });
    }

    if (doMatch) {
      // load current user profile
      const user = await User.findById(req.id);
      const userSkills = (user?.profile?.skills || []).map((s) => s.toLowerCase());
      const userLocation = (user?.profile?.location || "").toLowerCase();
      const userExp = user?.profile?.experience || 0; // optional

      // compute a simple score per job based on skill overlap, location and experience match
      const scored = jobs.map((job) => {
        const reqs = (job.requirements || []).map((r) => r.toLowerCase());
        const skillOverlap = reqs.filter((r) => userSkills.includes(r)).length;
        const locationMatch = userLocation && job.location && job.location.toLowerCase() === userLocation ? 1 : 0;
        const experienceMatch = typeof job.experienceLevel === "number" && userExp >= job.experienceLevel ? 1 : 0;
        const recency = new Date(job.createdAt).getTime();

        // weights: skills most important
        const score = skillOverlap * 5 + locationMatch * 2 + experienceMatch * 1 + recency / (1000 * 60 * 60 * 24 * 365); // small recency boost
        return { job, score };
      });

      scored.sort((a, b) => b.score - a.score);
      jobs = scored.map((s) => s.job);
    } else {
      // default sort by newest
      jobs = jobs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    return res.status(200).json({ jobs, success: true });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// student
export const getJobById = async (req, res) => {
  try {
    const jobId = req.params.id;
    const job = await Job.findById(jobId).populate({ path: "applications" });
    if (!job) {
      return res.status(404).json({
        message: "Jobs not found.",
        success: false,
      });
    }
    return res.status(200).json({ job, success: true });
  } catch (error) {
    console.error('Error in getJobById:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// admin kitne job create kra hai abhi tk
export const getAdminJobs = async (req, res) => {
  try {
    const adminId = req.id;
    const jobs = await Job.find({ created_by: adminId }).populate({ path: 'company', createdAt: -1 });
    if (!jobs) {
      return res.status(404).json({
        message: "Jobs not found.",
        success: false,
      });
    }
    return res.status(200).json({ jobs, success: true });
  } catch (error) {
    console.error('Error in getAdminJobs:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};
