import { Router } from "express";
import {
  startHRInterview,
  startTechnicalInterview,
  submitAnswer,
  finishInterview,
  getMyInterviews,
} from "../controllers/interviewController";
import { authenticate } from "../middleware/auth";
import { uploadAudio } from "../middleware/upload";

const router = Router();

router.post("/hr/start", authenticate, startHRInterview);
router.post("/technical/start", authenticate, startTechnicalInterview);
router.post("/answer", authenticate, uploadAudio.single("audio"), submitAnswer);
router.post("/finish", authenticate, finishInterview);
router.get("/mine", authenticate, getMyInterviews);

export default router;
