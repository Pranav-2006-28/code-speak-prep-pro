import { Resend } from "resend";
import { env, isEmailConfigured } from "../config/env";

const resend = isEmailConfigured() ? new Resend(env.RESEND_API_KEY) : null;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendPasswordResetEmail(
  email: string,
  resetToken: string,
  name: string
): Promise<void> {
  const frontendOrigin = env.FRONTEND_URL.split(",")[0].trim().replace(/\/+$/, "");
  const resetUrl = `${frontendOrigin}/reset-password?token=${encodeURIComponent(resetToken)}`;

  if (!resend) {
    if (env.NODE_ENV !== "production") {
      console.log(`[EMAIL - No Resend key] Password reset URL for ${email}: ${resetUrl}`);
    } else {
      console.warn("[EMAIL] RESEND_API_KEY is not configured; cannot send password reset email.");
    }
    return;
  }

  const safeName = escapeHtml(name || "there");

  await resend.emails.send({
    from: env.RESEND_FROM_EMAIL,
    to: email,
    subject: "Reset your Interview Ace password",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #6366f1;">Interview Ace</h2>
        <p>Hi ${safeName},</p>
        <p>You requested a password reset. Click the button below to set a new password:</p>
        <a href="${resetUrl}" style="display: inline-block; background: #6366f1; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin: 16px 0;">
          Reset Password
        </a>
        <p>This link expires in 1 hour.</p>
        <p>If you didn't request this, ignore this email.</p>
        <hr />
        <small style="color: #999;">Interview Ace — Your placement preparation partner</small>
      </div>
    `,
  });
}
