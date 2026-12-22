import { Server } from "socket.io";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import { User } from "../models/user.model.js";

export function attachChat(server, app, origins) {
  const io = new Server(server, {
    cors: { origin: origins, credentials: true },
    allowRequest: (req, done) => done(null, !req.headers.origin || origins.includes(req.headers.origin))
  });
  io.engine.use(cookieParser());
  io.use(async (socket, next) => {
    try {
      const { userId, exp } = jwt.verify(socket.request.cookies.token, process.env.SECRET_KEY);
      if (!userId || !exp || !await User.exists({ _id: userId })) throw Error();
      socket.data = { userId, expiresAt: exp * 1000 };
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });
  io.on("connection", socket => {
    // Only the server can assign rooms. Writes go through the authenticated HTTP route.
    socket.join("user:" + socket.data.userId);
    const timer = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expiresAt - Date.now()));
    socket.on("disconnect", () => clearTimeout(timer));
  });
  app.set("io", io);
  return io;
}
