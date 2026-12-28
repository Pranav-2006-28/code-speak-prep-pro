import { Router } from "express";
import {
  getQuestions,
  getNextQuestion,
  getQuestionBySlug,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  bulkCreateQuestions,
  uploadPDFQuestions,
  generateAIQuestion,
} from "../controllers/questionController";
import { authenticate } from "../middleware/auth";
import { requireAdmin } from "../middleware/admin";
import { uploadPdfMemory } from "../middleware/upload";
import { aiGenerationLimiter } from "../middleware/rateLimiter";

const router = Router();

// Authenticated
router.get("/", authenticate, getQuestions);
router.get("/next", authenticate, getNextQuestion);
router.post("/generate-ai", authenticate, aiGenerationLimiter, generateAIQuestion);
router.get("/:slug", authenticate, getQuestionBySlug);

// Admin only
router.post("/", authenticate, requireAdmin, createQuestion);
router.post("/bulk", authenticate, requireAdmin, bulkCreateQuestions);
router.post("/upload-pdf", authenticate, requireAdmin, uploadPdfMemory.single("pdf"), uploadPDFQuestions);
router.patch("/:id", authenticate, requireAdmin, updateQuestion);
router.delete("/:id", authenticate, requireAdmin, deleteQuestion);

export default router;
