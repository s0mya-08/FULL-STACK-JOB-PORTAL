import { invalidate } from "../utils/redis.js";
import { getEmbedding, profileText } from "../utils/embedding.js";
import { User } from "../models/user.model.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import getDataUri from "../utils/datauri.js";
import cloudinary from "../utils/cloudinary.js";

export const register = async (req, res) => {
    try {
        const { fullname, email, phoneNumber, password, role } = req.body;
         
        if (!fullname || !email || !phoneNumber || !password || !role) {
            return res.status(400).json({
                message: "Something is missing",
                success: false
            });
        };
        const userExists = await User.findOne({ email });
        if (userExists) {
            return res.status(400).json({
                message: 'User already exist with this email.',
                success: false,
            })
        }
        // handle optional profile file
        const file = req.file;
        let profilePhotoUrl = "";
        if (file) {
            try {
                const fileUri = getDataUri(file);
                const cloudResponse = await cloudinary.uploader.upload(fileUri.content);
                profilePhotoUrl = cloudResponse.secure_url;
            } catch (err) {
                console.error('Failed to upload profile image:', err);
                // continue without profile photo
            }
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        await User.create({
            fullname,
            email,
            phoneNumber,
            password: hashedPassword,
            role,
            profile:{
                profilePhoto: profilePhotoUrl,
            }
        });

        return res.status(201).json({
            message: "Account created successfully.",
            success: true
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
}

export const login = async (req, res) => {
    async function rejectLogin(message) {
        if (await req.recordLoginFailure?.()) return;
        return res.status(400).json({ success: false, message });
    }
    try {
        const { email, password, role } = req.body || {};
        if (![email, password, role].every(value => typeof value === "string" && value.trim())) {
            return rejectLogin("Email, password and role are required.");
        }
        let user = await User.findOne({ email });
        if (!user || !await bcrypt.compare(password, user.password)) {
            return rejectLogin("Incorrect email or password.");
        }
        if (role !== user.role) return rejectLogin("Select the correct account role.");

        const tokenData = {
            userId: user._id
        }
        const token = await jwt.sign(tokenData, process.env.SECRET_KEY, { expiresIn: '1d' });

        user = {
            _id: user._id,
            fullname: user.fullname,
            email: user.email,
            phoneNumber: user.phoneNumber,
            role: user.role,
            profile: user.profile
        }

        return res.status(200).cookie("token", token, {
            maxAge: 1 * 24 * 60 * 60 * 1000,
            httpOnly: true,
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
            secure: process.env.NODE_ENV === 'production',
        }).json({
            message: `Welcome back ${user.fullname}`,
            user,
            success: true
        })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Server error" });
    }
}

export const logout = async (req, res) => {
    try {
        return res.status(200).cookie("token", "", {
            maxAge: 0,
            httpOnly: true,
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
            secure: process.env.NODE_ENV === 'production',
        }).json({
            message: "Logged out successfully.",
            success: true
        })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Server error" });
    }
}
export const updateProfile = async (req, res) => {
    try {
        const { fullname, email, phoneNumber, bio, location, experience } = req.body;
        
        const file = req.file;
        // cloudinary ayega idhar
        let cloudResponse = null;
        if (file) {
            const fileUri = getDataUri(file);
            cloudResponse = await cloudinary.uploader.upload(fileUri.content);
        }

        const userId = req.id; // middleware authentication
        let user = await User.findById(userId).select("+embedding");

        if (!user) {
            return res.status(400).json({
                message: "User not found.",
                success: false
            })
        }
        // updating data
        if(fullname) user.fullname = fullname
        if(email) user.email = email
        if(phoneNumber)  user.phoneNumber = phoneNumber
        if(bio) user.profile.bio = bio
        for (const field of ["skills", "projects", "preferredRoles", "preferredLocations"]) {
            if (req.body[field] !== undefined) {
                user.profile[field] = String(req.body[field]).split(",").map(s => s.trim()).filter(Boolean);
            }
        }
        if(typeof location !== 'undefined') user.profile.location = location
        if(typeof experience !== 'undefined') user.profile.experience = Number(experience)
      
        // resume comes later here...
        if(cloudResponse){
            user.profile.resume = cloudResponse.secure_url // save the cloudinary url
            user.profile.resumeOriginalName = file.originalname // Save the original file name
        }


        if (user.role === "student") {
            user.embedding = await getEmbedding(profileText(user.profile), user.embedding);
        }
        await user.save();
        await invalidate(["candidate:" + userId]);

        user = {
            _id: user._id,
            fullname: user.fullname,
            email: user.email,
            phoneNumber: user.phoneNumber,
            role: user.role,
            profile: user.profile
        }

        return res.status(200).json({
            message:"Profile updated successfully.",
            user,
            success:true
        })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Server error" });
    }
}

// search users by name or email (authenticated)
export const searchUsers = async (req, res) => {
    try {
        const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
        if (!q) return res.status(200).json({ success: true, users: [] });
        const regex = new RegExp(q.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
        const users = await User.find({
            $or: [{ fullname: regex }, { email: regex }],
            _id: { $ne: req.id },
            email: { $ne: 'recruiter@portal-demo.invalid' }
        }).select('_id fullname email profile.profilePhoto role').limit(20);
        return res.status(200).json({ success: true, users });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
}