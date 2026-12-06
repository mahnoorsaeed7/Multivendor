import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";
import Conversation from "../models/Conversation.js";
import { connectDB } from "../config/db.js";

let ioInstance = null;

const parseCookies = (cookieHeader = "") => {
  const result = {};
  for (const pair of String(cookieHeader).split(";")) {
    const idx = pair.indexOf("=");
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
};

export const conversationRoomName = (conversationId) => `conversation:${String(conversationId)}`;
export const userRoomName = (userId) => `user:${String(userId)}`;

export const initSocketServer = (httpServer, { allowedOrigins = [] } = {}) => {
  if (ioInstance) {
    return ioInstance;
  }

  const resolveAllowedOrigins = () =>
    typeof allowedOrigins === "function" ? allowedOrigins() : allowedOrigins;

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        const origins = resolveAllowedOrigins();
        if (!origin || origins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by Socket.IO CORS`));
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token = cookies.session;
      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, process.env.SESSION_SECRET);

      try {
        await connectDB();
      } catch (dbError) {
        console.error("Socket.IO database connection failed:", dbError.message);
        return next(new Error("Database connection unavailable"));
      }

      const user = await User.findById(decoded.userId).select("-__v -googleId");
      if (!user) {
        return next(new Error("User no longer exists"));
      }
      if (user.accountStatus === "suspended") {
        return next(new Error("Account suspended"));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error("Invalid or expired session"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.user._id.toString();
    socket.join(userRoomName(userId));
    socket.data.activeConversationId = null;

    socket.on("conversation:join", async (payload, ack) => {
      try {
        const conversationId = String(payload?.conversationId || "");
        if (!mongoose.Types.ObjectId.isValid(conversationId)) {
          ack?.({ ok: false, message: "Invalid conversation ID" });
          return;
        }

        await connectDB();
        const conversation = await Conversation.findOne({
          _id: conversationId,
          participants: socket.user._id,
        }).select("_id");

        if (!conversation) {
          ack?.({ ok: false, message: "Not authorized for this conversation" });
          return;
        }

        if (
          socket.data.activeConversationId &&
          socket.data.activeConversationId !== conversationId
        ) {
          await socket.leave(conversationRoomName(socket.data.activeConversationId));
        }

        await socket.join(conversationRoomName(conversationId));
        socket.data.activeConversationId = conversationId;
        ack?.({ ok: true, conversationId });
      } catch {
        ack?.({ ok: false, message: "Could not join conversation" });
      }
    });

    socket.on("conversation:leave", async (payload, ack) => {
      try {
        const conversationId = String(payload?.conversationId || "");
        if (conversationId) {
          await socket.leave(conversationRoomName(conversationId));
          if (socket.data.activeConversationId === conversationId) {
            socket.data.activeConversationId = null;
          }
        }
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false });
      }
    });

    socket.on("disconnect", () => {
      socket.data.activeConversationId = null;
    });
  });

  ioInstance = io;
  return io;
};

export const getIO = () => ioInstance;

export const closeSocketServer = async () => {
  if (!ioInstance) return;
  await ioInstance.close();
  ioInstance = null;
};

export const emitConversationMessage = ({ conversation, message }) => {
  if (!ioInstance || !conversation || !message) return;

  const conversationId = String(conversation._id);
  const messagePayload = {
    conversationId,
    message: typeof message.toObject === "function" ? message.toObject() : message,
  };

  ioInstance.to(conversationRoomName(conversationId)).emit("message:new", messagePayload);

  const participantIds = (conversation.participants || []).map((participant) =>
    String(participant?._id || participant)
  );
  for (const participantId of participantIds) {
    ioInstance.to(userRoomName(participantId)).emit("conversation:updated", {
      conversationId,
      lastMessage: message.text?.slice(0, 160) || "",
      lastMessageAt: message.createdAt || new Date().toISOString(),
    });
  }
};
