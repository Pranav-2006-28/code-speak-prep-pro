import { Router } from "express";
import {
  getQuestions,
  getNextQuestion,
  getQuestionBySlug,
  createQuestion,
  bulkCreateQuestions,
  uploadPDFQuestions,
  generateAIQuestion,
} from "../controllers/questionController";
import { authenticate } from "../middleware/auth";
import { requireAdmin } from "../middleware/admin";
import { uploadPdfMemory } from "../middleware/upload";

const router = Router();

// Public
router.get("/", authenticate, getQuestions);
router.get("/next", authenticate, getNextQuestion);
router.get("/:slug", authenticate, getQuestionBySlug);

// Admin only
router.post("/", authenticate, requireAdmin, createQuestion);
router.post("/bulk", authenticate, requireAdmin, bulkCreateQuestions);
router.post("/upload-pdf", authenticate, requireAdmin, uploadPdfMemory.single("pdf"), uploadPDFQuestions);
router.post("/generate-ai", authenticate, requireAdmin, generateAIQuestion);

export default router;
