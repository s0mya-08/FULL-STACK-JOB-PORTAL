import "dotenv/config";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import connectDB from "../utils/db.js";
import { connectRedis, redis, invalidate } from "../utils/redis.js";
import { jobText, getEmbedding, validEmbedding } from "../utils/embedding.js";
import { User } from "../models/user.model.js";
import { Company } from "../models/company.model.js";
import { Job } from "../models/job.model.js";

const roles = [
  ["Backend Developer Intern", "Bangalore", 3.6, 0, 3, ["Node.js", "Express", "MongoDB", "Git"],
    "Build REST endpoints for a campus events app, add request validation and write integration tests."],
  ["Frontend Developer", "Pune", 7, 0, 2, ["React", "JavaScript", "CSS", "Accessibility"],
    "Turn design mockups into responsive dashboards and improve keyboard navigation for analytics users."],
  ["Data Analyst Intern", "Hyderabad", 3, 0, 2, ["SQL", "Excel", "Power BI", "Statistics"],
    "Clean sales data, build weekly reports and explain customer trends to the product team."],
  ["Cloud Support Engineer", "Delhi NCR", 8.5, 1, 1, ["Linux", "AWS", "Networking", "Docker"],
    "Investigate service alerts, maintain monitoring dashboards and document deployment fixes."],
  ["Electrical Design Engineer", "Mumbai", 6.5, 1, 2, ["AutoCAD Electrical", "ETAP", "Power Systems", "Load Calculations"],
    "Prepare single-line diagrams and review industrial load schedules with the design team."],
  ["Embedded Systems Intern", "Bangalore", 4.2, 0, 2, ["C", "Microcontrollers", "UART", "PCB Design"],
    "Develop sensor firmware on development boards and document bench test results for a smart meter prototype."],
  ["Solar PV Engineer Trainee", "Pune", 5.5, 0, 3, ["PVsyst", "AutoCAD", "Solar PV", "Excel"],
    "Model rooftop energy yield, compare panel layouts and prepare feasibility reports with a mentor."],
  ["Industrial Automation Engineer", "Hyderabad", 9, 2, 1, ["PLC", "SCADA", "Ladder Logic", "HMI"],
    "Build simulated production line controls, review alarm histories and test operator screens."]
];

try {
  await connectDB();
  connectRedis();
  const email = "recruiter@portal-demo.invalid";
  const name = "Circuit & Code (Demo)";
  const existing = await Company.findOne({ name });
  let owner = existing
    ? await User.findOne({ _id: existing.userId, email: { $in: [email, "recruiter@demo.test"] } })
    : await User.findOne({ email });
  if (existing && !owner) throw Error("Demo company conflict");
  if (!owner) {
    owner = await User.create({ fullname: "Demo Recruiter", email, role: "recruiter", phoneNumber: 0,
      password: await bcrypt.hash(randomBytes(32).toString("hex"), 10) });
  }
  if (owner.role !== "recruiter" || owner.fullname !== "Demo Recruiter") throw Error("Demo account conflict");
  const company = await Company.findOneAndUpdate({ name, userId: owner._id }, {
    $setOnInsert: { description: "Fictional employer for application testing only", location: "India" }
  }, { upsert: true, new: true });
  let inserted = 0, embedded = 0;
  for (const [title, location, salary, experienceLevel, position, requirements, description] of roles) {
    const filter = { title, created_by: owner._id, company: company._id };
    let job = await Job.findOne(filter).select("+embedding");
    if (!job) {
      job = new Job({ ...filter, location, salary, experienceLevel, position, requirements,
        jobType: title.endsWith("Intern") ? "Internship" : "Full-time",
        description: description + " (Demo opening for testing only.)" });
      inserted++;
    }
    const text = jobText(job);
    if (!validEmbedding(job.embedding, text)) job.embedding = await getEmbedding(text);
    if (job.isNew || job.isModified()) await job.save();
    if (validEmbedding(job.embedding, text)) embedded++;
  }
  await invalidate(["jobs", "dashboard:" + owner.id]);
  console.log({ inserted, embedded, active: await Job.countDocuments({ company: company._id, status: "active" }) });
} catch (error) {
  console.error("Demo setup failed", error.name, error.code);
  process.exitCode = 1;
} finally {
  if (redis?.isOpen) redis.destroy();
  await mongoose.disconnect();
}
