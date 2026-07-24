import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { User } from "../models/User";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../utils/jwt";
import { sendPasswordResetEmail } from "../services/email";
import { AuthRequest } from "../middleware/auth";

function makeSession(user: any) {
  const payload = { userId: user._id.toString(), role: user.role };
  return {
    user,
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
  };
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, email, password, college, branch, graduationYear, targetRole, targetCompany } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ message: "An account with that email already exists" });

    const userCount = await User.countDocuments();
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name,
      email,
      passwordHash,
      college,
      branch,
      graduationYear,
      targetRole,
      targetCompany,
      role: userCount === 0 ? "admin" : "user", // first user = admin
    });

    const session = makeSession(user.toJSON());

    // Store hashed refresh token
    user.refreshTokenHash = await bcrypt.hash(session.refreshToken, 10);
    await user.save();

    return res.status(201).json(session);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash +refreshTokenHash");
    if (!user || !user.passwordHash) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ message: "Invalid email or password" });

    const session = makeSession(user.toJSON());
    user.refreshTokenHash = await bcrypt.hash(session.refreshToken, 10);
    await user.save();

    return res.json(session);
  } catch (err) {
    next(err);
  }
}

export async function loginWithGoogle(req: Request, res: Response, next: NextFunction) {
  try {
    const { idToken } = req.body;
    if (!idToken) return res.status(400).json({ message: "idToken is required" });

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
    if (!payload) return res.status(401).json({ message: "Invalid Google token payload" });

    const { sub: googleId, email, name, picture } = payload;

    let user = await User.findOne({ $or: [{ googleId }, { email }] });
    if (!user) {
      const userCount = await User.countDocuments();
      user = await User.create({
        name: name ?? "User",
        email,
        googleId,
        profilePhoto: picture,
        role: userCount === 0 ? "admin" : "user",
      });
    } else if (!user.googleId) {
      user.googleId = googleId;
      user.profilePhoto = user.profilePhoto ?? picture;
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
    const allowed = ["name", "college", "branch", "graduationYear", "targetRole", "targetCompany", "targetCompanies", "profilePhoto"];
    const updates: Record<string, any> = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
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

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: email?.toLowerCase() });
    // Always return 200 to prevent email enumeration
    if (!user) return res.json({ message: "If that email exists, a reset link has been sent" });

    const token = crypto.randomBytes(32).toString("hex");
    user.passwordResetToken = token;
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();

    await sendPasswordResetEmail(user.email, token, user.name);
    return res.json({ message: "If that email exists, a reset link has been sent" });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      return res.status(400).json({ message: "Token and new password are required" });
    }

    const user = await User.findOne({
      passwordResetToken: token,
      passwordResetExpires: { $gt: new Date() },
    });
    if (!user) return res.status(400).json({ message: "Invalid or expired reset token" });

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    return res.json({ message: "Password reset successfully" });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(401).json({ message: "Refresh token required" });

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      return res.status(401).json({ message: "Invalid refresh token" });
    }

    const user = await User.findById(payload.userId).select("+refreshTokenHash");
    if (!user || !user.refreshTokenHash) {
      return res.status(401).json({ message: "User not found" });
    }

    const valid = await bcrypt.compare(refreshToken, user.refreshTokenHash);
    if (!valid) return res.status(401).json({ message: "Refresh token mismatch" });

    const session = makeSession(user.toJSON());
    user.refreshTokenHash = await bcrypt.hash(session.refreshToken, 10);
    await user.save();

    return res.json(session);
  } catch (err) {
    next(err);
  }
}
