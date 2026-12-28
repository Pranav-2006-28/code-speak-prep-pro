import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { AuthRequest } from "./auth";

function userOrIpKey(req: any): string {
  const authReq = req as AuthRequest;
  if (authReq.user?.userId) return `user:${authReq.user.userId}`;
  return ipKeyGenerator(req.ip ?? "127.0.0.1");
}

/**
 * Global rate limiter — applies to all API routes.
 * 200 requests per 15-minute window per IP.
 */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Please try again later." },
});

/**
 * Auth rate limiter — applies to login/register routes.
 * 20 attempts per 15-minute window per IP.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many auth attempts. Please wait 15 minutes." },
});

/**
 * AI generation rate limiter — 10 requests per hour per user.
 */
export const aiGenerationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: {
    message: "You can generate a maximum of 10 AI questions per hour. Please try again later.",
  },
});

/**
 * Resume upload rate limiter — 10 uploads per hour per user.
 */
export const resumeUploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: {
    message: "You can upload a maximum of 10 resumes per hour. Please try again later.",
  },
});

/**
 * Interview answer rate limiter — 60 answers per hour per user.
 */
export const interviewAnswerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: {
    message: "Too many interview submissions. Please try again later.",
  },
});
