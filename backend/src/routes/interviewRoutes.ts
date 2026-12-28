import { Router } from "express";
import {
  startHRInterview,
  startTechnicalInterview,
  submitAnswer,
  finishInterview,
  getMyInterviews,
  deleteInterview,
} from "../controllers/interviewController";
import { authenticate } from "../middleware/auth";
import { uploadAudioMemory } from "../middleware/upload";
import { interviewAnswerLimiter } from "../middleware/rateLimiter";

const router = Router();

router.post("/hr/start", authenticate, startHRInterview);
router.post("/technical/start", authenticate, startTechnicalInterview);
router.post("/answer", authenticate, interviewAnswerLimiter, uploadAudioMemory.single("audio"), submitAnswer);
router.post("/finish", authenticate, finishInterview);
router.get("/mine", authenticate, getMyInterviews);
router.delete("/:id", authenticate, deleteInterview);

export default router;
