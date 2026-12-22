import { invalidate } from "../utils/redis.js";
import { active } from "../utils/listings.js";
import { Application } from "../models/application.model.js";
import { Job } from "../models/job.model.js";

export const applyJob = async (req, res) => {
    try {
        const userId = req.id;
        const jobId = req.params.id;
        if (!jobId) {
            return res.status(400).json({
                message: "Job id is required.",
                success: false
            })
        };
        // check if the user has already applied for the job
        const existingApplication = await Application.findOne({ job: jobId, applicant: userId });

        if (existingApplication) {
            return res.status(400).json({
                message: "You have already applied for this jobs",
                success: false
            });
        }

        // check if the jobs exists
        const job = await Job.findOne({ _id: jobId, ...active }).select("created_by").lean();
        if (!job) {
            return res.status(404).json({
                message: "Job not found",
                success: false
            })
        }
        // create a new application
        const newApplication = await Application.create({
            job:jobId,
            applicant:userId,
        });

        const result = await Job.updateOne({ _id: jobId, ...active }, { $push: { applications: newApplication._id } });
        if (!result.matchedCount) {
            await Application.deleteOne({ _id: newApplication._id });
            return res.status(409).json({ success: false, message: "Job no longer active" });
        }
        await invalidate(["dashboard:" + job.created_by, "candidate:" + userId]);
        return res.status(201).json({
            message:"Job applied successfully.",
            success:true
        })
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ success: false, message: "Already applied" });
        return res.status(500).json({ success: false, message: "Server error" });
    }
};
export const getAppliedJobs = async (req,res) => {
    try {
        const userId = req.id;
        const application = await Application.find({applicant:userId}).sort({createdAt:-1}).populate({
            path:'job',
            options:{sort:{createdAt:-1}},
            populate:{
                path:'company',
                options:{sort:{createdAt:-1}},
            }
        });
        if(!application){
            return res.status(404).json({
                message:"No Applications",
                success:false
            })
        };
        return res.status(200).json({
            application,
            success:true
        })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Server error" });
    }
}
// admin dekhega kitna user ne apply kiya hai
export const getApplicants = async (req,res) => {
    try {
        const jobId = req.params.id;
        const job = await Job.findOne({ _id: jobId, created_by: req.id }).populate({
            path:'applications',
            options:{sort:{createdAt:-1}},
            populate:{
                path:'applicant', select:'fullname email phoneNumber profile'
            }
        });
        if(!job){
            return res.status(404).json({
                message:'Job not found.',
                success:false
            })
        };
        return res.status(200).json({
            job, 
            succees:true
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: "Server error" });
    }
}
export const updateStatus = async (req,res) => {
    try {
        const {status} = req.body;
        const applicationId = req.params.id;
        if(typeof status !== "string" || !["pending","accepted","rejected"].includes(status.toLowerCase())){
            return res.status(400).json({
                message:'status is required',
                success:false
            })
        };

        // find the application by applicantion id
        const application = await Application.findOne({_id:applicationId});
        if(!application){
            return res.status(404).json({
                message:"Application not found.",
                success:false
            })
        };

        if (!await Job.exists({ _id: application.job, created_by: req.id, status: { $ne: "deleted" } })) {
            return res.status(403).json({ success: false, message: "Job owner required" });
        }
        application.status = status.toLowerCase();
        await application.save();
        await invalidate(["dashboard:" + req.id, "candidate:" + application.applicant]);

        return res.status(200).json({
            message:"Status updated successfully.",
            success:true
        });

    } catch (error) {
        return res.status(500).json({ success: false, message: "Server error" });
    }
}