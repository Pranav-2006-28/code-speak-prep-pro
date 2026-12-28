import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Code2, FileText, Mic, TrendingUp, Target, Zap, ArrowRight,
  Trophy, Brain, ListChecks, Flame, Award,
} from "lucide-react";
import { ReadinessAPI, type ReadinessResponse } from "@/lib/api/readiness";
import { computeStats, computeBadges, type UserStats, type Badge as BadgeType } from "@/lib/badges";

const moduleCards = [
  { to: "/problems", title: "Problem Bank", desc: "Curated DSA problems with verdicts & history.", icon: ListChecks, accent: "from-blue-500 to-cyan-500" },
  { to: "/practice", title: "Playground", desc: "Freestyle coding & AI-generated practice.", icon: Code2, accent: "from-violet-500 to-fuchsia-500" },
  { to: "/resume-ats", title: "Resume Intelligence", desc: "ATS + keyword scoring with AI rewrites.", icon: FileText, accent: "from-emerald-500 to-teal-500" },
  { to: "/hr-interview", title: "HR Interview", desc: "Behavioural questions with voice feedback.", icon: Mic, accent: "from-pink-500 to-rose-500" },
  { to: "/tech-interview", title: "Technical Interview", desc: "Role-based questions + AI voice analysis.", icon: Brain, accent: "from-amber-500 to-orange-500" },
];

export default function Dashboard() {
  const { user } = useAuth();
  const [r, setR] = useState<ReadinessResponse | null>(null);
  const [companyScores, setCompanyScores] = useState<{ name: string; score: number }[]>([]);
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [badges, setBadges] = useState<BadgeType[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setError(null);

    ReadinessAPI.getStats()
      .then((data) => { if (active) setR(data); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not load analytics"); });

    ReadinessAPI.getCompanyScores(user.targetCompanies)
      .then((data) => { if (active) setCompanyScores(data); })
      .catch(() => {});

    computeStats(user._id)
      .then((data) => { if (active) setUserStats(data); })
      .catch(() => {});

    computeBadges(user._id)
      .then((data) => { if (active) setBadges(data); })
      .catch(() => {});

    return () => { active = false; };
  }, [user]);

  const stats = [
    { label: "Placement Readiness", value: r?.overall ?? 0, suffix: "%", color: "from-purple-500 to-blue-500", icon: Target },
    { label: "DSA Score", value: r?.dsa ?? 0, suffix: "/100", color: "from-blue-500 to-cyan-500", icon: Code2 },
    { label: "Resume Score", value: r?.resume ?? 0, suffix: "/100", color: "from-emerald-500 to-teal-500", icon: FileText },
    { label: "Interview Score", value: Math.round(((r?.hr ?? 0) + (r?.technical ?? 0)) / 2), suffix: "/100", color: "from-pink-500 to-rose-500", icon: Mic },
  ];

  const byDiff = r?.dsaStats?.byDifficulty ?? { easy: 0, medium: 0, hard: 0 };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="relative">
        <div className="absolute inset-0 grid-pattern opacity-30 pointer-events-none" />
        <div className="absolute top-0 right-0 w-[500px] h-[500px] rounded-full bg-[hsl(263,70%,50%)] opacity-10 blur-[120px] pointer-events-none" />

        <main className="relative max-w-7xl mx-auto px-4 py-8 space-y-8">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h1 className="text-3xl font-bold text-foreground">
                  Welcome back, <span className="gradient-text-brand">{user?.name.split(" ")[0]}</span>
                </h1>
                <p className="text-muted-foreground text-sm mt-1">
                  Your placement intelligence dashboard. Start a module to populate analytics.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {userStats && userStats.streak > 0 && (
                  <Badge className="bg-primary/20 text-primary border-primary/30">
                    <Flame className="h-3 w-3 mr-1" /> {userStats.streak}-day streak
                  </Badge>
                )}
                {badges.filter((b) => b.earned).length > 0 && (
                  <Badge variant="outline" className="text-xs">
                    <Award className="h-3 w-3 mr-1" /> {badges.filter((b) => b.earned).length} badges
                  </Badge>
                )}
                {r && (
                  <Badge variant="outline" className="text-xs">
                    Tier: {r.category}
                  </Badge>
                )}
                {user?.targetCompanies?.slice(0, 3).map((c) => (
                  <Badge key={c} className="gradient-brand border-0 text-white">
                    <Target className="h-3 w-3 mr-1" /> {c}
                  </Badge>
                ))}
              </div>
            </div>
          </motion.div>

          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              Could not reach the backend API: {error}
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((s, i) => (
              <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <Card className="glass-card border-white/5 overflow-hidden relative">
                  <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${s.color}`} />
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs text-muted-foreground">{s.label}</span>
                      <s.icon className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">
                      {s.value}<span className="text-sm text-muted-foreground font-normal">{s.suffix}</span>
                    </div>
                    <Progress value={s.value} className="h-1.5 mt-3" />
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground mb-3">Training modules</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {moduleCards.map((m, i) => (
                <motion.div key={m.to} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
                  <Link to={m.to}>
                    <Card className="glass-card border-white/5 hover:border-white/15 transition-all group cursor-pointer h-full">
                      <CardContent className="p-5">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${m.accent} flex items-center justify-center mb-3 shadow-lg`}>
                          <m.icon className="h-5 w-5 text-white" />
                        </div>
                        <h3 className="font-semibold text-foreground mb-1 flex items-center justify-between">
                          {m.title}
                          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform shrink-0" />
                        </h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">{m.desc}</p>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="glass-card border-white/5 lg:col-span-2">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Brain className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold text-foreground">Your Digital Placement Twin</h3>
                  <Badge variant="outline" className="text-xs ml-auto">{r && r.overall > 0 ? "Live" : "Awaiting data"}</Badge>
                </div>
                <p className="text-sm text-muted-foreground mb-4">
                  As you practice DSA, refine your resume, and complete interviews, your twin continuously
                  analyzes your readiness and tracks your topic strengths.
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { icon: TrendingUp, label: "Consistency", value: r ? `${r.consistency}%` : "—" },
                    { icon: Trophy, label: "Strongest topic", value: r?.dsaStats?.strongest ?? "—" },
                    { icon: Zap, label: "Focus next", value: r?.dsaStats?.weakest ?? "—" },
                  ].map((x) => (
                    <div key={x.label} className="rounded-xl bg-white/[0.02] border border-white/5 p-3">
                      <x.icon className="h-4 w-4 text-muted-foreground mb-1" />
                      <div className="text-xs text-muted-foreground">{x.label}</div>
                      <div className="text-sm font-semibold text-foreground capitalize">{x.value}</div>
                    </div>
                  ))}
                </div>
                {r && (
                  <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-lg bg-emerald-500/5 border border-emerald-500/20 p-2">
                      <div className="text-xl font-bold text-emerald-400">{byDiff.easy}</div>
                      <div className="text-[10px] uppercase text-muted-foreground">Easy</div>
                    </div>
                    <div className="rounded-lg bg-amber-500/5 border border-amber-500/20 p-2">
                      <div className="text-xl font-bold text-amber-400">{byDiff.medium}</div>
                      <div className="text-[10px] uppercase text-muted-foreground">Medium</div>
                    </div>
                    <div className="rounded-lg bg-rose-500/5 border border-rose-500/20 p-2">
                      <div className="text-xl font-bold text-rose-400">{byDiff.hard}</div>
                      <div className="text-[10px] uppercase text-muted-foreground">Hard</div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="glass-card border-white/5">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Target className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold text-foreground">Company readiness</h3>
                </div>
                <div className="space-y-2">
                  {companyScores.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No company data yet.</p>
                  ) : (
                    companyScores.map((c) => (
                      <div key={c.name} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-foreground">{c.name}</span>
                          <span className="text-xs text-muted-foreground">{c.score}%</span>
                        </div>
                        <Progress value={c.score} className="h-1.5" />
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {badges.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2"><Award className="h-4 w-4 text-primary" /> Recent badges</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                {badges.slice(0, 6).map((b) => (
                  <div key={b.id} className={`rounded-xl border p-3 text-center transition ${b.earned ? "border-primary/40 bg-primary/5" : "border-border bg-muted opacity-60"}`}>
                    <div className="text-2xl mb-1">{b.icon}</div>
                    <div className="text-xs font-semibold">{b.name}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
