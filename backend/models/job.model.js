import { embedding } from "./embedding.js";
import mongoose from "mongoose";

const jobSchema = new mongoose.Schema({
    embedding,
    status: { type: String, required: true, enum: ["active","closed","deleted"], default: "active" },
    title: {
        type: String,
        required: true
    },
    description: {
        type: String,
        required: true
    },
    requirements: [{
        type: String
    }],
    salary: {
        type: Number,
        required: true
    },
    experienceLevel:{
        type:Number,
        required:true,
    },
    location: {
        type: String,
        required: true
    },
    jobType: {
        type: String,
        required: true
    },
    position: {
        type: Number,
        required: true
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    created_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    applications: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Application',
        }
    ]
},{timestamps:true});
jobSchema.index({ status: 1, createdAt: -1, _id: -1 });
jobSchema.index({ created_by: 1, createdAt: -1 });
jobSchema.index({ company: 1, status: 1, createdAt: -1, _id: -1 });
jobSchema.index({ requirements: 1, status: 1, createdAt: -1, _id: -1 },
    { collation: { locale: "en", strength: 2 } });
export const Job = mongoose.model("Job", jobSchema);