import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { errorHandler } from "./middleware/error";

// Routes
import authRoutes from "./routes/authRoutes";
import questionRoutes from "./routes/questionRoutes";
import submissionRoutes from "./routes/submissionRoutes";
import resumeRoutes from "./routes/resumeRoutes";
import interviewRoutes from "./routes/interviewRoutes";
import readinessRoutes from "./routes/readinessRoutes";
import { getHeatmap, getLeaderboard } from "./routes/readinessRoutes";
import { authenticate } from "./middleware/auth";

const app = express();

// Security & utilities
app.use(helmet());
app.use(
  cors({
    origin: [env.FRONTEND_URL, "http://localhost:8080", "http://localhost:5173", "http://localhost:3000"],
    credentials: true,
  })
);
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString(), version: "1.0.0" });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/questions", questionRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/readiness", readinessRoutes);

// Activity & Leaderboard (separate paths but re-using readiness controller)
app.get("/api/activity/heatmap", authenticate, getHeatmap);
app.get("/api/leaderboard", authenticate, getLeaderboard);

// 404
app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Error handler (must be last)
app.use(errorHandler);

export default app;
