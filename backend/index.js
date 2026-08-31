import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import { Server as IOServer } from "socket.io";
import connectDB from "./utils/db.js";
import userRoute from "./routes/user.route.js";
import companyRoute from "./routes/company.route.js";
import jobRoute from "./routes/job.route.js";
import applicationRoute from "./routes/application.route.js";
import chatRoute from "./routes/chat.route.js";
import { Chat } from "./models/chat.model.js";

dotenv.config({});

const app = express();

// middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
const allowedOrigins = [
  clientUrl,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
];
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS error: origin ${origin} not allowed`));
    }
  },
  credentials: true,
};

app.use(cors(corsOptions));

const PORT = process.env.PORT || 8000;

// api's
app.use("/api/v1/user", userRoute);
app.use("/api/v1/company", companyRoute);
app.use("/api/v1/job", jobRoute);
app.use("/api/v1/application", applicationRoute);
app.use("/api/v1/chat", chatRoute);

// create HTTP server and attach socket.io with robust port handling
const startServer = async (startPort, maxAttempts = 10) => {
  for (let i = 0; i < maxAttempts; i++) {
    const portToTry = startPort + i;
    const serverInstance = http.createServer(app);

    // attach socket.io to this server instance
    const ioInstance = new IOServer(serverInstance, {
      cors: {
        origin: "http://localhost:5173",
        credentials: true,
      },
    });

    // register socket handlers
    ioInstance.on("connection", (socket) => {
      console.log("Socket connected:", socket.id);

      socket.on("join", ({ room }) => {
        if (!room) return;
        socket.join(room);
        console.log(`Socket ${socket.id} joined room ${room}`);
      });

      socket.on("send_message", async (payload) => {
        try {
          const { chatId, sender, content } = payload;
          if (!chatId || !sender || !content) return;

          const message = { sender, content, createdAt: new Date() };
          const chat = await Chat.findByIdAndUpdate(
            chatId,
            { $push: { messages: message }, $set: { lastUpdated: new Date() } },
            { new: true }
          ).populate("participants", "fullname profile.profilePhoto");

          ioInstance.to(chatId).emit("receive_message", { chatId, message, chat });
        } catch (err) {
          console.error("Error saving message:", err);
        }
      });

      socket.on("disconnect", () => {
        console.log("Socket disconnected:", socket.id);
      });
    });

    // try to listen on this port
    try {
      await new Promise((resolve, reject) => {
        serverInstance.once('error', (err) => reject(err));
        serverInstance.once('listening', () => resolve());
        serverInstance.listen(portToTry);
      });

      console.log(`Server running at port ${portToTry}`);
      return { server: serverInstance, io: ioInstance, port: portToTry };
    } catch (err) {
      // cleanup and continue trying next port
      try { serverInstance.close(); } catch (e) {}
      if (err && err.code === 'EADDRINUSE') {
        console.warn(`Port ${portToTry} is in use, trying next port...`);
        continue;
      }
      // unknown error - rethrow
      throw err;
    }
  }
  throw new Error(`Unable to bind server after ${maxAttempts} attempts starting at port ${startPort}`);
};

// connect DB and start server only after DB connected
connectDB()
  .then(async () => {
    try {
      const result = await startServer(Number(PORT));
      // export or attach result.server / result.io somewhere if needed
    } catch (err) {
      console.error("Failed to start server:", err);
      process.exit(1);
    }
  })
  .catch((err) => {
    console.error("Failed to connect to DB, exiting:", err);
    process.exit(1);
  });