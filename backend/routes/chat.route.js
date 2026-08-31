import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import { getChatsForUser, getChatById, createOrGetChat, postMessage } from "../controllers/chat.controller.js";

const router = express.Router();

router.use(isAuthenticated);

router.route("/").get(getChatsForUser).post(createOrGetChat);
router.route("/message").post(postMessage);
router.route("/:id").get(getChatById);

export default router;
