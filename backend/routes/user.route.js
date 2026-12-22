import { limits, rateLimit } from "../middlewares/rateLimit.js";
import express from "express";
import { login, logout, register, updateProfile, searchUsers } from "../controllers/user.controller.js";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import { singleUpload } from "../middlewares/mutler.js";
 
const router = express.Router();

const authWindow = process.env.AUTH_WINDOW || 900;
router.post("/register", rateLimit("register", limits().auth, authWindow), singleUpload, register);
router.post("/login", rateLimit("login", limits().auth, authWindow), login);
router.route("/logout").get(logout);
router.route("/profile/update").post(isAuthenticated,singleUpload,updateProfile);

// search users (authenticated)
router.route("/search").get(isAuthenticated, searchUsers);

export default router;
