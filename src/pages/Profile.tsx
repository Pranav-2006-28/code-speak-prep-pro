import { useMemo, useState, useEffect } from "react";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { updateProfile } from "@/lib/api/auth";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, Trophy, Code2, FileText, Mic, Award, Flame, Target, X, Plus, Brain } from "lucide-react";
import { computeStats, computeBadges } from "@/lib/badges";
import { ReadinessAPI } from "@/lib/api/readiness";

const POPULAR_COMPANIES = ["Google","Amazon","Microsoft","Meta","Apple","Netflix","Adobe","Uber","Flipkart","Atlassian","Stripe","Airbnb","Salesforce","Oracle","Nvidia","OpenAI","Anthropic","LinkedIn","Snap","Twilio"];

export default function Profile() {
  const { user, refresh } = useAuth();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: user?.name ?? "",
    college: user?.college ?? "",
    branch: user?.branch ?? "",
    graduationYear: user?.graduationYear?.toString() ?? "",
    targetRole: user?.targetRole ?? "",
    targetCompany: user?.targetCompany ?? "",
  });
  const [targetCompanies, setTargetCompanies] = useState<string[]>(
    user?.targetCompanies ?? (user?.targetCompany ? [user.targetCompany] : []),
  );
  const [companyInput, setCompanyInput] = useState("");

  const [stats, setStats] = useState<any>(null);
  const [badges, setBadges] = useState<any[]>([]);
  const [readiness, setReadiness] = useState<any>(null);

  useEffect(() => {
    if (user) {
      computeStats(user._id).then(setStats).catch(console.error);
      computeBadges(user._id).then(setBadges).catch(console.error);
      ReadinessAPI.getStats().then(setReadiness).catch(console.error);
    }
  }, [user]);

  function update<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }
  function addCompany(c: string) {
    const v = c.trim();
    if (!v) return;
    if (targetCompanies.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    setTargetCompanies((prev) => [...prev, v]);
    setCompanyInput("");
  }
  function removeCompany(c: string) {
    setTargetCompanies((prev) => prev.filter((x) => x !== c));
  }

  async function handleSave() {
    setSaving(true);
    try {
      await updateProfile({
        name: form.name,
        college: form.college || undefined,
        branch: form.branch || undefined,
        graduationYear: form.graduationYear ? Number(form.graduationYear) : undefined,
        targetRole: form.targetRole || undefined,
        targetCompany: targetCompanies[0] || form.targetCompany || undefined,
        targetCompanies,
      });
      await refresh();
      toast({ title: "Profile updated" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Update failed";
      toast({ title: "Update failed", description: msg, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  if (!user) return null;

  const activity = [
    { icon: Code2, label: "Problems solved", body: `${stats?.acceptedSubmissions ?? 0} accepted · ${stats?.totalSubmissions ?? 0} submissions` },
    { icon: Mic, label: "HR interviews", body: `${stats?.hrSessions ?? 0} sessions completed` },
    { icon: Brain, label: "Technical interviews", body: `${stats?.techSessions ?? 0} sessions completed` },
    { icon: FileText, label: "Resume analyses", body: `${stats?.resumeAnalyses ?? 0} runs` },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="glass-card overflow-hidden">
            <div className="h-24 gradient-brand" />
            <CardContent className="p-6 -mt-12">
              <div className="flex items-end gap-4 flex-wrap">
                <div className="w-20 h-20 rounded-2xl gradient-brand border-4 border-background flex items-center justify-center text-2xl font-bold shadow-xl">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <h1 className="text-2xl font-bold text-foreground truncate">{user.name}</h1>
                  <p className="text-sm text-muted-foreground">{user.email}</p>
                  <div className="flex gap-2 mt-2 flex-wrap">
                    {user.role === "admin" && <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30">Admin</Badge>}
                    {user.college && <Badge variant="outline">{user.college}</Badge>}
                    {user.targetRole && <Badge variant="outline">🎯 {user.targetRole}</Badge>}
                    {stats && stats.streak > 0 && <Badge className="bg-primary/20 text-primary border-primary/30"><Flame className="h-3 w-3 mr-1" />{stats.streak}-day streak</Badge>}
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-muted border border-border px-4 py-2">
                  <Trophy className="h-5 w-5 text-primary" />
                  <div>
                    <div className="text-xs text-muted-foreground">Placement readiness</div>
                    <div className="font-bold text-foreground">{readiness?.overall ?? 0}% · {readiness?.category ?? "Beginner"}</div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Quick stats */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { icon: Flame, label: "Current streak", value: `${stats.streak}d` },
              { icon: Target, label: "Longest streak", value: `${stats.longestStreak}d` },
              { icon: Code2, label: "Problems solved", value: stats.acceptedSubmissions },
              { icon: Award, label: "Badges earned", value: `${badges.filter((b) => b.earned).length}/${badges.length}` },
            ].map((s) => (
              <Card key={s.label}>
                <CardContent className="p-4">
                  <s.icon className="h-4 w-4 text-primary mb-2" />
                  <div className="text-xs text-muted-foreground">{s.label}</div>
                  <div className="text-xl font-bold">{s.value}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardContent className="p-6 space-y-4">
              <h2 className="font-semibold text-foreground">Personal information</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Full name"><Input value={form.name} onChange={(e) => update("name", e.target.value)} /></Field>
                <Field label="College"><Input value={form.college} onChange={(e) => update("college", e.target.value)} /></Field>
                <Field label="Branch"><Input value={form.branch} onChange={(e) => update("branch", e.target.value)} /></Field>
                <Field label="Graduation year"><Input type="number" value={form.graduationYear} onChange={(e) => update("graduationYear", e.target.value)} /></Field>
                <Field label="Target role"><Input value={form.targetRole} onChange={(e) => update("targetRole", e.target.value)} placeholder="SDE-1" /></Field>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Target companies (where you want to apply)</Label>
                <div className="flex flex-wrap gap-2 min-h-[2rem]">
                  {targetCompanies.length === 0 && <span className="text-xs text-muted-foreground">Add companies you're targeting — powers your readiness dashboard.</span>}
                  {targetCompanies.map((c) => (
                    <Badge key={c} className="gradient-brand border-0 pl-2 pr-1 py-1 text-xs">
                      {c}
                      <button className="ml-1 hover:bg-black/20 rounded" onClick={() => removeCompany(c)} aria-label={`Remove ${c}`}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={companyInput}
                    onChange={(e) => setCompanyInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCompany(companyInput); } }}
                    placeholder="Add a company and press Enter…"
                  />
                  <Button type="button" variant="secondary" onClick={() => addCompany(companyInput)}><Plus className="h-4 w-4" /></Button>
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {POPULAR_COMPANIES.filter((c) => !targetCompanies.includes(c)).slice(0, 12).map((c) => (
                    <button key={c} type="button" onClick={() => addCompany(c)} className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted transition">
                      + {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <Button onClick={handleSave} disabled={saving} className="gradient-brand font-semibold">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                  Save changes
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-3">
              <h2 className="font-semibold text-foreground">Activity</h2>
              {activity.map((s) => (
                <div key={s.label} className="flex items-start gap-3 rounded-lg bg-muted border border-border p-3">
                  <s.icon className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground">{s.label}</div>
                    <div className="text-xs text-muted-foreground">{s.body}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Badges */}
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground flex items-center gap-2"><Award className="h-4 w-4 text-primary" /> Personal badges</h2>
              <span className="text-xs text-muted-foreground">{badges.filter((b) => b.earned).length} of {badges.length} earned</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {badges.map((b) => (
                <div key={b.id} className={`rounded-xl border p-3 transition ${b.earned ? "border-primary/40 bg-primary/5" : "border-border bg-muted opacity-60"}`}>
                  <div className="text-2xl mb-1">{b.icon}</div>
                  <div className="text-sm font-semibold text-foreground">{b.name}</div>
                  <div className="text-[11px] text-muted-foreground leading-snug">{b.description}</div>
                  {b.progress && !b.earned && <div className="text-[10px] mt-1 text-primary">{b.progress}</div>}
                  {b.earned && <div className="text-[10px] mt-1 text-primary font-semibold">EARNED</div>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}