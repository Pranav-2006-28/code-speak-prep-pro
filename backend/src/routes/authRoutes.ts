import { Router } from "express";
import {
  register,
  login,
  loginWithGoogle,
  getMe,
  updateMe,
  forgotPassword,
  resetPassword,
  refresh,
} from "../controllers/authController";
import { authenticate } from "../middleware/auth";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/google", loginWithGoogle);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.post("/refresh", refresh);

router.get("/me", authenticate, getMe);
router.patch("/me", authenticate, updateMe);

export default router;
