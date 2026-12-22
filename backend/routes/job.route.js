import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import { limits, rateLimit } from "../middlewares/rateLimit.js";
import { getAdminJobs, getAllJobs, getJobById, saveJob, dashboard, recruiter } from "../controllers/job.controller.js";

const router = express.Router();
router.use(isAuthenticated);
router.get("/get", (req, res, next) => {
  if (req.query.match !== "true") return next();
  return rateLimit("recommend", limits().recommend, process.env.RECOMMEND_WINDOW || 60)(req, res, next);
}, getAllJobs);
router.get("/get/:id", getJobById);
router.post("/post", recruiter, saveJob);
router.patch("/:id", recruiter, saveJob);
router.delete("/:id", recruiter, saveJob);
router.get("/getadminjobs", recruiter, getAdminJobs);
router.get("/dashboard", recruiter, dashboard);

export default router;
