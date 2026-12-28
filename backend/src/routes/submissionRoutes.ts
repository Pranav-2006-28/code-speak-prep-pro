import { Router } from "express";
import { runCode, submitCode, getMySubmissions, getStats } from "../controllers/submissionController";
import { authenticate } from "../middleware/auth";

const router = Router();

router.post("/run", authenticate, runCode);
router.post("/", authenticate, submitCode);
router.get("/mine", authenticate, getMySubmissions);
router.get("/stats", authenticate, getStats);

export default router;
