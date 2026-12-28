import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import mongoose from "mongoose";
import { env, isCloudinaryConfigured, isEmailConfigured, isGeminiConfigured } from "./config/env";
import { errorHandler } from "./middleware/error";
import { globalLimiter } from "./middleware/rateLimiter";

// Routes
import authRoutes from "./routes/authRoutes";
import questionRoutes from "./routes/questionRoutes";
import submissionRoutes from "./routes/submissionRoutes";
import resumeRoutes from "./routes/resumeRoutes";
import interviewRoutes from "./routes/interviewRoutes";
import readinessRoutes, { getHeatmap, getLeaderboard } from "./routes/readinessRoutes";
import { authenticate } from "./middleware/auth";

const app = express();

// Trust first proxy (Render, Railway, etc.) so rate limiters use real client IP
app.set("trust proxy", 1);

// Allowed CORS origins (comma-separated in FRONTEND_URL)
const allowedOrigins = env.FRONTEND_URL.split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// Security & utilities
app.use(helmet({
  contentSecurityPolicy: env.NODE_ENV === "production" ? undefined : false,
  crossOriginEmbedderPolicy: false,
}));
app.use(
  cors({
    origin: env.NODE_ENV === "production"
      ? (origin, cb) => {
          // Allow non-browser requests (health checks, server-to-server)
          if (!origin) return cb(null, true);
          const normalized = origin.replace(/\/+$/, "");
          if (allowedOrigins.includes(normalized)) return cb(null, true);
          return cb(new Error("Origin not allowed by CORS"));
        }
      : true,
    credentials: true,
  })
);
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Global rate limiter — 200 requests per 15min per IP
app.use("/api", globalLimiter);

// Health check (not rate limited)
app.get("/health", (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? "ok" : "degraded",
    service: "interview-ace-backend",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    database: dbReady ? "connected" : "disconnected",
    features: {
      ai: isGeminiConfigured(),
      storage: isCloudinaryConfigured(),
      email: isEmailConfigured(),
    },
  });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/questions", questionRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/readiness", readinessRoutes);

// Activity & Leaderboard (separate paths reusing readiness controller)
app.get("/api/activity/heatmap", authenticate, getHeatmap);
app.get("/api/leaderboard", authenticate, getLeaderboard);

// 404
app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Error handler (must be last)
app.use(errorHandler);

export default app;
