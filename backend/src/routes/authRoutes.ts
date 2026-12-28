import { Router } from "express";
import {
  register,
  login,
  loginWithGoogle,
  getMe,
  updateMe,
  changePassword,
  deleteAccount,
  forgotPassword,
  resetPassword,
  logout,
  refresh,
} from "../controllers/authController";
import { authenticate } from "../middleware/auth";
import { authLimiter } from "../middleware/rateLimiter";

const router = Router();

// Public (rate-limited)
router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/google", authLimiter, loginWithGoogle);
router.post("/forgot-password", authLimiter, forgotPassword);
router.post("/reset-password", authLimiter, resetPassword);
router.post("/refresh", refresh);

// Authenticated
router.get("/me", authenticate, getMe);
router.patch("/me", authenticate, updateMe);
router.post("/change-password", authenticate, changePassword);
router.post("/logout", authenticate, logout);
router.delete("/account", authenticate, deleteAccount);

export default router;
