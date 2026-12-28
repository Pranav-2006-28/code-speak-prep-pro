import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { User } from "../models/User";
import { Submission } from "../models/Submission";
import { UserProgress } from "../models/UserProgress";
import { DailyActivity } from "../models/DailyActivity";
import { ResumeAnalysis } from "../models/ResumeAnalysis";
import { InterviewSession } from "../models/InterviewSession";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../utils/jwt";
import { sendPasswordResetEmail } from "../services/email";
import { AuthRequest } from "../middleware/auth";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(password: unknown): string | null {
  if (typeof password !== "string" || password.length < 8) return "Password must be at least 8 characters";
  if (password.length > 128) return "Password must be at most 128 characters";
  if (!/[A-Z]/.test(password)) return "Password must contain at least one uppercase letter";
  if (!/[a-z]/.test(password)) return "Password must contain at least one lowercase letter";
  if (!/[0-9]/.test(password)) return "Password must contain at least one digit";
  return null;
}

function sanitize(str: unknown): string | undefined {
  if (typeof str !== "string") return undefined;
  return str.replace(/<[^>]*>/g, "").trim();
}

function makeSession(user: any) {
  const payload = { userId: user._id.toString(), role: user.role };
  return {
    user,
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
  };
}

// ── Register ─────────────────────────────────────────────────────────────────

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, email, password, college, branch, graduationYear, targetRole, targetCompany } = req.body ?? {};

    const cleanName = sanitize(name);
    const cleanEmail = typeof email === "string" ? email.toLowerCase().trim() : "";

    if (!cleanName || !cleanEmail || typeof password !== "string") {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }
    if (cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ message: "Name must be between 2 and 100 characters" });
    }
    const passwordError = validatePassword(password);
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    const exists = await User.findOne({ email: cleanEmail });
    if (exists) return res.status(409).json({ message: "An account with that email already exists" });

    const userCount = await User.countDocuments();
    const passwordHash = await bcrypt.hash(password, 12);

    const parsedYear = graduationYear !== undefined ? Number(graduationYear) : undefined;
    const validYear = parsedYear && Number.isFinite(parsedYear) ? parsedYear : undefined;

    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      college: sanitize(college),
      branch: sanitize(branch),
      graduationYear: validYear,
      targetRole: sanitize(targetRole),
      targetCompany: sanitize(targetCompany),
      role: userCount === 0 ? "admin" : "user",
      lastLogin: new Date(),
    });

    const session = makeSession(user.toJSON());
    user.refreshTokenHash = await bcrypt.hash(session.refreshToken, 10);
    await user.save();

    return res.status(201).json(session);
  } catch (err) {
    next(err);
  }
}

// ── Login (with account lockout) ─────────────────────────────────────────────

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body ?? {};
    const cleanEmail = typeof email === "string" ? email.toLowerCase().trim() : "";
    if (!cleanEmail || typeof password !== "string" || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email: cleanEmail })
      .select("+passwordHash +refreshTokenHash +failedLoginAttempts +lockedUntil");

    if (!user || !user.passwordHash) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      return res.status(423).json({
        message: `Account is locked due to too many failed attempts. Try again in ${minutesLeft} minute(s).`,
      });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      const attempts = (user.failedLoginAttempts ?? 0) + 1;
      const updates: Record<string, any> = { failedLoginAttempts: attempts };
      if (attempts >= MAX_FAILED_ATTEMPTS) {
        updates.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
        console.warn(`🔒 Account locked for ${cleanEmail} after ${attempts} failed attempts`);
      }
      await User.updateOne({ _id: user._id }, { $set: updates });

      const remaining = MAX_FAILED_ATTEMPTS - attempts;
      if (remaining > 0) {
        return res.status(401).json({
          message: `Invalid email or password. ${remaining} attempt(s) remaining before account lockout.`,
        });
      }
      return res.status(423).json({
        message: "Account locked due to too many failed attempts. Try again in 15 minutes.",
      });
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = undefined;
    user.lastLogin = new Date();

    const session = makeSession(user.toJSON());
    user.refreshTokenHash = await bcrypt.hash(session.refreshToken, 10);
    await user.save();

    return res.json(session);
  } catch (err) {
    next(err);
  }
}

// ── Google OAuth ─────────────────────────────────────────────────────────────

export async function loginWithGoogle(req: Request, res: Response, next: NextFunction) {
  try {
    const { idToken } = req.body ?? {};
    if (typeof idToken !== "string" || !idToken) {
      return res.status(400).json({ message: "idToken is required" });
    }
    if (!process.env.GOOGLE_CLIENT_ID) {
      return res.status(503).json({ message: "Google Sign-In is not configured on the server" });
    }

    const { OAuth2Client } = await import("google-auth-library");
    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

    let ticket;
    try {
      ticket = await client.verifyIdToken({
        idToken,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
    } catch {
      return res.status(401).json({ message: "Invalid Google token" });
    }

    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      return res.status(401).json({ message: "Invalid Google token payload" });
    }

    const { sub: googleId, email, name, picture } = payload;
    const cleanEmail = email.toLowerCase().trim();

    let user = await User.findOne({ $or: [{ googleId }, { email: cleanEmail }] });
    if (!user) {
      const userCount = await User.countDocuments();
      user = await User.create({
        name: sanitize(name) ?? "User",
        email: cleanEmail,
        googleId,
        profilePhoto: picture,
        role: userCount === 0 ? "admin" : "user",
        lastLogin: new Date(),
      });
    } else {
      if (!user.googleId) {
        user.googleId = googleId;
        user.profilePhoto = user.profilePhoto ?? picture;
      }
      user.lastLogin = new Date();
      await user.save();
    }

    const session = makeSession(user.toJSON());
    user.refreshTokenHash = await bcrypt.hash(session.refreshToken, 10);
    await user.save();

    return res.json(session);
  } catch (err) {
    next(err);
  }
}

// ── Get & Update Profile ─────────────────────────────────────────────────────

export async function getMe(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.user!.userId);
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json(user.toJSON());
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const body = req.body ?? {};
    const updates: Record<string, any> = {};

    for (const key of ["name", "college", "branch", "targetRole", "targetCompany", "profilePhoto"]) {
      if (body[key] !== undefined) {
        updates[key] = body[key] === null ? undefined : sanitize(body[key]);
      }
    }
    if (body.graduationYear !== undefined) {
      const y = Number(body.graduationYear);
      if (Number.isFinite(y)) updates.graduationYear = y;
    }
    if (Array.isArray(body.targetCompanies)) {
      updates.targetCompanies = body.targetCompanies
        .map((c: unknown) => sanitize(c))
        .filter((c: string | undefined): c is string => Boolean(c))
        .slice(0, 30);
    }

    if (updates.name !== undefined && (updates.name.length < 2 || updates.name.length > 100)) {
      return res.status(400).json({ message: "Name must be between 2 and 100 characters" });
    }

    const user = await User.findByIdAndUpdate(
      req.user!.userId,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json(user.toJSON());
  } catch (err) {
    next(err);
  }
}

// ── Change Password ──────────────────────────────────────────────────────────

export async function changePassword(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return res.status(400).json({ message: "Current password and new password are required" });
    }

    const passwordError = validatePassword(newPassword);
    if (passwordError) return res.status(400).json({ message: passwordError });
    if (currentPassword === newPassword) {
      return res.status(400).json({ message: "New password must be different from current password" });
    }

    const user = await User.findById(req.user!.userId).select("+passwordHash");
    if (!user) return res.status(404).json({ message: "User not found" });
    if (!user.passwordHash) {
      return res.status(400).json({ message: "This account uses Google login. Password change is not available." });
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) return res.status(401).json({ message: "Current password is incorrect" });

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    const session = makeSession(user.toJSON());
    user.refreshTokenHash = await bcrypt.hash(session.refreshToken, 10);
    await user.save();

    return res.json({ message: "Password changed successfully", ...session });
  } catch (err) {
    next(err);
  }
}

// ── Delete Account (with cascade cleanup) ────────────────────────────────────

export async function deleteAccount(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { password } = req.body ?? {};
    const userId = req.user!.userId;

    const user = await User.findById(userId).select("+passwordHash");
    if (!user) return res.status(404).json({ message: "User not found" });

    if (user.passwordHash) {
      if (typeof password !== "string" || !password) {
        return res.status(400).json({ message: "Please confirm your password to delete your account" });
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) return res.status(401).json({ message: "Incorrect password" });
    }

    await Promise.all([
      Submission.deleteMany({ userId }),
      UserProgress.deleteMany({ userId }),
      DailyActivity.deleteMany({ userId }),
      ResumeAnalysis.deleteMany({ userId }),
      InterviewSession.deleteMany({ userId }),
      User.findByIdAndDelete(userId),
    ]);

    return res.json({ message: "Account and associated data deleted successfully" });
  } catch (err) {
    next(err);
  }
}

// ── Forgot Password ──────────────────────────────────────────────────────────

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body ?? {};
    const cleanEmail = typeof email === "string" ? email.toLowerCase().trim() : "";

    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }

    const user = await User.findOne({ email: cleanEmail }).select("+passwordResetToken +passwordResetExpires");
    if (!user) return res.json({ message: "If that email exists, a reset link has been sent" });

    // 2-minute cooldown (expiry is set to now + 60m, so > now + 58m means issued < 2m ago)
    if (user.passwordResetExpires && user.passwordResetExpires > new Date(Date.now() + 58 * 60 * 1000)) {
      return res.json({ message: "If that email exists, a reset link has been sent" });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    user.passwordResetToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    await sendPasswordResetEmail(user.email, rawToken, user.name);
    return res.json({ message: "If that email exists, a reset link has been sent" });
  } catch (err) {
    next(err);
  }
}

// ── Reset Password ───────────────────────────────────────────────────────────

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, newPassword } = req.body ?? {};
    if (typeof token !== "string" || !token || typeof newPassword !== "string") {
      return res.status(400).json({ message: "Token and new password are required" });
    }

    const passwordError = validatePassword(newPassword);
    if (passwordError) return res.status(400).json({ message: passwordError });

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: new Date() },
    }).select("+passwordResetToken +passwordResetExpires +refreshTokenHash");

    if (!user) return res.status(400).json({ message: "Invalid or expired reset token" });

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    user.failedLoginAttempts = 0;
    user.lockedUntil = undefined;
    user.refreshTokenHash = undefined;
    await user.save();

    return res.json({ message: "Password reset successfully. Please log in with your new password." });
  } catch (err) {
    next(err);
  }
}

// ── Logout ───────────────────────────────────────────────────────────────────

export async function logout(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    await User.findByIdAndUpdate(req.user!.userId, {
      $unset: { refreshTokenHash: 1 },
    });
    return res.json({ message: "Logged out successfully" });
  } catch (err) {
    next(err);
  }
}

// ── Refresh Token ────────────────────────────────────────────────────────────

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const { refreshToken } = req.body ?? {};
    if (typeof refreshToken !== "string" || !refreshToken) {
      return res.status(401).json({ message: "Refresh token required" });
    }

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      return res.status(401).json({ message: "Invalid refresh token" });
    }

    const user = await User.findById(payload.userId).select("+refreshTokenHash");
    if (!user || !user.refreshTokenHash) {
      return res.status(401).json({ message: "User not found or session expired. Please log in again." });
    }

    const valid = await bcrypt.compare(refreshToken, user.refreshTokenHash);
    if (!valid) {
      return res.status(401).json({ message: "Refresh token mismatch. Please log in again." });
    }

    const session = makeSession(user.toJSON());
    user.refreshTokenHash = await bcrypt.hash(session.refreshToken, 10);
    await user.save();

    return res.json(session);
  } catch (err) {
    next(err);
  }
}
