import "dotenv/config";
import http from "node:http";

import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

import { connectDB } from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import testRoutes from "./routes/testRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import accountRoutes from "./routes/accountRoutes.js";
import marketplaceRoutes from "./routes/marketplaceRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { getIO, initSocketServer } from "./services/socket.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

export const validateEnvironment = () => {
  const requiredVariables = ["MONGO_URI", "SESSION_SECRET", "CLIENT_URL"];
  const missingVariables = requiredVariables.filter(
    (key) => !process.env[key]?.trim()
  );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVariables.join(", ")}`
    );
  }

  if (process.env.SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters");
  }
};

export const getAllowedOrigins = () =>
  [process.env.CLIENT_URL]
    .filter(Boolean)
    .map((origin) => origin.trim().replace(/\/$/, ""));

app.use(
  cors({
    origin: (origin, callback) => {
      const allowedOrigins = getAllowedOrigins();
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  })
);

// Safepay needs the unparsed request body for webhook signature verification.
// Keep this middleware before express.json().
app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json", limit: "1mb" })
);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    status: "ok",
    service: "multivendor-api",
  });
});

// Connect to MongoDB on demand for Vercel serverless invocations before REST routes execute.
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/test", testRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/profile", accountRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", marketplaceRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use(errorHandler);

let httpServerInstance = null;

export const createHttpServer = () => {
  if (httpServerInstance && getIO()) {
    return httpServerInstance;
  }

  const server = http.createServer(app);
  initSocketServer(server, { allowedOrigins: getAllowedOrigins });
  httpServerInstance = server;
  return server;
};

export const httpServer = createHttpServer();

export const startServer = async () => {
  validateEnvironment();
  await connectDB();

  const server = createHttpServer();
  await new Promise((resolveListen) => {
    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      resolveListen();
    });
  });

  return server;
};

const isMainModule =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule && !process.env.VERCEL) {
  startServer().catch((error) => {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  });
}

export { app };
export default httpServer;
