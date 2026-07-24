import { Resend } from "resend";
import { env } from "../config/env";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

export async function sendPasswordResetEmail(
  email: string,
  resetToken: string,
  name: string
): Promise<void> {
  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${resetToken}`;

  if (!resend) {
    console.log(`[EMAIL - No Resend key] Password reset URL for ${email}: ${resetUrl}`);
    return;
  }

  await resend.emails.send({
    from: "InterviewVerse <noreply@interviewverse.ai>",
    to: email,
    subject: "Reset your InterviewVerse password",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #6366f1;">InterviewVerse AI</h2>
        <p>Hi ${name},</p>
        <p>You requested a password reset. Click the button below to set a new password:</p>
        <a href="${resetUrl}" style="display: inline-block; background: #6366f1; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin: 16px 0;">
          Reset Password
        </a>
        <p>This link expires in 1 hour.</p>
        <p>If you didn't request this, ignore this email.</p>
        <hr />
        <small style="color: #999;">InterviewVerse AI — Your placement preparation partner</small>
      </div>
    `,
  });
}
