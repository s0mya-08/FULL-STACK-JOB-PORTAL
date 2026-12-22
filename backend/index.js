import "dotenv/config";
import { connectRedis } from "./utils/redis.js";
import { limits, rateLimit } from "./middlewares/rateLimit.js";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";

import http from "http";
import { attachChat } from "./utils/chatSocket.js";
import connectDB from "./utils/db.js";
import userRoute from "./routes/user.route.js";
import companyRoute from "./routes/company.route.js";
import jobRoute from "./routes/job.route.js";
import applicationRoute from "./routes/application.route.js";
import chatRoute from "./routes/chat.route.js";


connectRedis();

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
  exposedHeaders: ["Retry-After"],
};

app.use(cors(corsOptions));

const PORT = process.env.PORT || 8000;

app.use("/api/v1", rateLimit("general", limits().general, process.env.API_WINDOW || 60));
app.use("/api/v1/user", userRoute);
app.use("/api/v1/company", companyRoute);
app.use("/api/v1/job", jobRoute);
app.use("/api/v1/application", applicationRoute);
app.use("/api/v1/chat", chatRoute);

app.use((error, req, res, next) => {
  const invalid = ["ValidationError", "CastError"].includes(error.name);
  res.status(invalid ? 400 : 500).json({ success: false, message: invalid ? "Invalid input" : "Server error" });
});

// create HTTP server and attach socket.io with robust port handling
const startServer = async (startPort, maxAttempts = 10) => {
  for (let i = 0; i < maxAttempts; i++) {
    const portToTry = startPort + i;
    const serverInstance = http.createServer(app);

    const ioInstance = attachChat(serverInstance, app, allowedOrigins);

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