import { Router } from "express";
import {
  getReadiness,
  getCompanyReadiness,
  getHeatmap,
  getLeaderboard,
} from "../controllers/readinessController";
import { authenticate } from "../middleware/auth";

const router = Router();

router.get("/", authenticate, getReadiness);
router.get("/company/:name", authenticate, getCompanyReadiness);

export default router;

export { getHeatmap, getLeaderboard };
