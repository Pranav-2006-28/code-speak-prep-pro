import { Router } from "express";
import { analyzeResume, getMyAnalyses, getLatestAnalysis } from "../controllers/resumeController";
import { authenticate } from "../middleware/auth";
import { uploadResume } from "../middleware/upload";

const router = Router();

router.post("/analyze", authenticate, uploadResume.single("resume"), analyzeResume);
router.get("/mine", authenticate, getMyAnalyses);
router.get("/latest", authenticate, getLatestAnalysis);

export default router;
