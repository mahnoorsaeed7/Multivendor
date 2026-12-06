import "dotenv/config";
import dns from "node:dns";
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
import { initSocketServer } from "./services/socket.js";

if (process.env.NODE_ENV !== "test") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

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
    .map((origin) => origin.replace(/\/$/, ""));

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

export const createHttpServer = () => {
  const httpServer = http.createServer(app);
  initSocketServer(httpServer, { allowedOrigins: getAllowedOrigins() });
  return httpServer;
};

export const startServer = async () => {
  validateEnvironment();
  await connectDB();

  const httpServer = createHttpServer();
  await new Promise((resolveListen) => {
    httpServer.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      resolveListen();
    });
  });

  return httpServer;
};

const isMainModule =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  startServer().catch((error) => {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  });
}

export default app;
