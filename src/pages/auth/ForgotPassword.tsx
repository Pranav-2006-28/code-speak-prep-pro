import { useState } from "react";
import { Link } from "react-router-dom";
import { z } from "zod";
import AuthShell from "@/components/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPassword } from "@/lib/api/auth";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

const schema = z.object({ email: z.string().trim().email("Enter a valid email") });

export default function ForgotPassword() {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetLink, setResetLink] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ email });
    if (!parsed.success) {
      toast({ title: "Check your input", description: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const { resetToken } = await forgotPassword(parsed.data.email);
      if (resetToken) {
        const url = `${window.location.origin}/reset-password?token=${resetToken}`;
        setResetLink(url);
      } else {
        toast({ title: "Check your email", description: "Reset link sent if the account exists." });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed";
      toast({ title: "Failed", description: msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We'll send you a link to set a new one."
      footer={<Link to="/login" className="text-primary hover:underline">Back to sign in</Link>}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label className="text-white/80">Email</Label>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <Button type="submit" disabled={loading} className="w-full gradient-brand text-white">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reset link"}
        </Button>
      </form>

      {resetLink && (
        <div className="mt-4 p-3 rounded-lg bg-white/5 border border-white/10 text-xs text-white/70">
          <p className="mb-1 font-medium text-white/90">Dev-mode reset link:</p>
          <Link to={resetLink.replace(window.location.origin, "")} className="break-all text-primary hover:underline">
            {resetLink}
          </Link>
        </div>
      )}
    </AuthShell>
  );
}