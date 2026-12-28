import { Router } from "express";
import { analyzeResume, getMyAnalyses, getLatestAnalysis } from "../controllers/resumeController";
import { authenticate } from "../middleware/auth";
import { uploadPdfMemory } from "../middleware/upload";
import { resumeUploadLimiter } from "../middleware/rateLimiter";

const router = Router();

router.post("/analyze", authenticate, resumeUploadLimiter, uploadPdfMemory.single("resume"), analyzeResume);
router.get("/mine", authenticate, getMyAnalyses);
router.get("/latest", authenticate, getLatestAnalysis);

export default router;

