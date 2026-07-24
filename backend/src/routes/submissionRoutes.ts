import { Router } from "express";
import { submitCode, getMySubmissions, getStats } from "../controllers/submissionController";
import { authenticate } from "../middleware/auth";

const router = Router();

router.post("/", authenticate, submitCode);
router.get("/mine", authenticate, getMySubmissions);
router.get("/stats", authenticate, getStats);

export default router;
