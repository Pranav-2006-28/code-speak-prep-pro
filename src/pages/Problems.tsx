import { useMemo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { QuestionsAPI } from "@/lib/api/questions";
import { SubmissionsAPI } from "@/lib/api/submissions";
import { useAuth } from "@/contexts/AuthContext";
import { Check, Search, Code2, Upload, Loader2 } from "lucide-react";
import type { Difficulty, DSAQuestion } from "@/types";

const DIFF_COLORS: Record<Difficulty, string> = {
  easy: "bg-emerald-500/10 text-emerald-500 border-emerald-500/30",
  medium: "bg-amber-500/10 text-amber-500 border-amber-500/30",
  hard: "bg-rose-500/10 text-rose-500 border-rose-500/30",
};

export default function Problems() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [diff, setDiff] = useState<"all" | Difficulty>("all");
  const [topic, setTopic] = useState<string>("all");
  const [company, setCompany] = useState<string>("all");

  const [questions, setQuestions] = useState<DSAQuestion[]>([]);
  const [solved, setSolved] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    QuestionsAPI.list({ limit: 200 })
      .then((data) => { if (active) setQuestions(Array.isArray(data) ? data : []); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Failed to load questions"); })
      .finally(() => { if (active) setLoading(false); });

    if (user) {
      SubmissionsAPI.solvedProblemIds(user._id)
        .then((ids) => { if (active) setSolved(new Set(ids)); })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [user]);

  const topics = useMemo(
    () => Array.from(new Set(questions.map((x) => x.topic))).sort(),
    [questions]
  );
  const allCompanies = useMemo(
    () => Array.from(new Set(questions.flatMap((x) => x.companyTags ?? []))).sort(),
    [questions]
  );

  const sorted = useMemo(() => {
    const order: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
    return [...questions].sort((a, b) => order[a.difficulty] - order[b.difficulty] || a.title.localeCompare(b.title));
  }, [questions]);

  const filtered = sorted.filter((x) => {
    if (diff !== "all" && x.difficulty !== diff) return false;
    if (topic !== "all" && x.topic !== topic) return false;
    if (company !== "all" && !(x.companyTags ?? []).includes(company)) return false;
    if (q && !x.title.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  const hasActiveFilters = diff !== "all" || topic !== "all" || company !== "all" || q.length > 0;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Problem Bank</h1>
            <p className="text-sm text-muted-foreground">
              {questions.length} curated problems · {solved.size} solved
            </p>
          </div>
          {user?.role === "admin" && (
            <Link to="/admin/questions">
              <Button size="sm" variant="outline">
                <Upload className="h-4 w-4 mr-1.5" /> Manage questions
              </Button>
            </Link>
          )}
        </div>

        <Card className="glass-card border-white/5">
          <CardContent className="p-4 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input className="pl-9" placeholder="Search problems…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex gap-1 rounded-lg border border-border overflow-hidden">
              {(["all", "easy", "medium", "hard"] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDiff(d)}
                  className={`px-3 py-1.5 text-xs capitalize ${diff === d ? "bg-white/10 text-foreground" : "text-muted-foreground hover:bg-white/5"}`}
                >
                  {d}
                </button>
              ))}
            </div>
            <select
              aria-label="Filter by topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm text-foreground"
            >
              <option value="all">All topics</option>
              {topics.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select
              aria-label="Filter by company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="bg-card border border-border rounded-lg px-3 py-1.5 text-sm text-foreground"
            >
              <option value="all">All companies</option>
              {allCompanies.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={() => { setQ(""); setDiff("all"); setTopic("all"); setCompany("all"); }}>
                Clear
              </Button>
            )}
          </CardContent>
        </Card>

        {loading ? (
          <Card className="glass-card border-white/5">
            <CardContent className="p-12 flex items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </CardContent>
          </Card>
        ) : error ? (
          <Card className="glass-card border-destructive/30">
            <CardContent className="p-8 text-center text-destructive text-sm">
              Failed to load problems: {error}
            </CardContent>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="glass-card border-white/5">
            <CardContent className="p-12 text-center">
              <Code2 className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
              <h3 className="font-semibold text-foreground mb-1">
                {questions.length === 0 ? "No problems yet" : "No matching problems"}
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                {questions.length === 0
                  ? "Run the seed script or ask an admin to upload problems to the bank."
                  : "No problems match your current filters."}
              </p>
              {user?.role === "admin" && questions.length === 0 && (
                <Link to="/admin/questions">
                  <Button size="sm" className="gradient-brand text-white">
                    <Upload className="h-4 w-4 mr-1.5" /> Upload questions
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="glass-card border-white/5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-white/[0.02] text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3 w-10"></th>
                  <th className="text-left px-4 py-3">Title</th>
                  <th className="text-left px-4 py-3">Topic</th>
                  <th className="text-left px-4 py-3">Difficulty</th>
                  <th className="text-left px-4 py-3 hidden md:table-cell">Companies</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p._id} className="border-t border-white/5 hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3">
                      {solved.has(p._id)
                        ? <Check className="h-4 w-4 text-emerald-400" aria-label="Solved" />
                        : <span className="block w-4 h-4 rounded-full border border-white/10" />}
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/problems/${p.slug}`} className="font-medium text-foreground hover:text-primary">
                        {p.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{p.topic}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={`${DIFF_COLORS[p.difficulty]} capitalize`}>{p.difficulty}</Badge>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {(p.companyTags ?? []).slice(0, 3).map((c) => (
                          <Badge key={c} variant="secondary" className="text-[10px]">{c}</Badge>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </div>
  );
}
