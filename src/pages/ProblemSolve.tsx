import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { QuestionsAPI } from "@/lib/api/questions";
import { SubmissionsAPI, type TestCaseResult } from "@/lib/api/submissions";
import { ArrowLeft, Play, Send, Lightbulb, CheckCircle2, XCircle, Loader2, Info } from "lucide-react";
import type { DSAQuestion, Submission } from "@/types";

type Lang = Submission["language"];

const LANGS: { id: Lang; label: string }[] = [
  { id: "javascript", label: "JS" },
  { id: "python", label: "Py" },
  { id: "java", label: "Java" },
  { id: "cpp", label: "C++" },
];

const DEFAULT_STARTERS: Record<Lang, string> = {
  javascript: `// Read stdin and write result to stdout\nconst input = require('fs').readFileSync(0, 'utf8').trim();\n\n// Your solution here\nconsole.log(input);`,
  python: `import sys\ndata = sys.stdin.read().strip()\n\n# Your solution here\nprint(data)`,
  java: `import java.util.*;\npublic class Solution {\n  public static void main(String[] args) {\n    Scanner sc = new Scanner(System.in);\n    // Your solution here\n  }\n}`,
  cpp: `#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    // Your solution here\n    return 0;\n}`,
};

export default function ProblemSolve() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  const [problem, setProblem] = useState<DSAQuestion | null>(null);
  const [loadingProblem, setLoadingProblem] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>("javascript");
  const [code, setCode] = useState("");
  const [results, setResults] = useState<TestCaseResult[]>([]);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [verdict, setVerdict] = useState<Submission["verdict"] | null>(null);
  const [runtimeMs, setRuntimeMs] = useState<number | null>(null);

  useEffect(() => {
    if (!slug) {
      setLoadingProblem(false);
      return;
    }
    let active = true;
    setLoadingProblem(true);
    setLoadError(null);
    QuestionsAPI.getBySlug(slug)
      .then((data) => {
        if (active) setProblem(data ?? null);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : "Failed to load problem");
      })
      .finally(() => {
        if (active) setLoadingProblem(false);
      });
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    if (!problem) return;
    setCode(problem.starterCode?.[lang] || DEFAULT_STARTERS[lang]);
    setResults([]);
    setVerdict(null);
    setRuntimeMs(null);
  }, [problem, lang]);

  if (loadingProblem) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-3xl mx-auto p-8 text-center flex items-center justify-center h-[50vh]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (loadError || !problem) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-3xl mx-auto p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-foreground">{loadError ? "Error loading problem" : "Problem not found"}</h1>
          {loadError && <p className="text-sm text-destructive">{loadError}</p>}
          <Link to="/problems"><Button variant="outline" size="sm">Back to bank</Button></Link>
        </div>
      </div>
    );
  }

  async function handleRun() {
    if (!problem) return;
    setRunning(true);
    setResults([]);
    setVerdict(null);
    setRuntimeMs(null);
    try {
      const out = await SubmissionsAPI.runCode({
        problemId: problem._id,
        language: lang,
        sourceCode: code,
      });
      setResults(out.testResults ?? []);
      setVerdict(out.verdict);
      setRuntimeMs(out.runtimeMs);
    } catch (e) {
      toast({
        title: "Run failed",
        description: e instanceof Error ? e.message : "Could not execute code",
        variant: "destructive",
      });
    } finally {
      setRunning(false);
    }
  }

  async function handleSubmit() {
    if (!user || !problem) return;
    setSubmitting(true);
    setResults([]);
    setVerdict(null);
    setRuntimeMs(null);
    try {
      const out = await SubmissionsAPI.submitCode({
        problemId: problem._id,
        language: lang,
        sourceCode: code,
      });
      setVerdict(out.verdict);
      setResults(out.testResults ?? []);
      setRuntimeMs(out.submission?.runtimeMs ?? null);
      toast({
        title:
          out.verdict === "accepted"
            ? "Accepted!"
            : out.verdict.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
        description:
          out.verdict === "accepted"
            ? "All test cases passed and progress saved."
            : "Some test cases failed. Check the output below.",
        variant: out.verdict === "accepted" ? "default" : "destructive",
      });
    } catch (e) {
      toast({
        title: "Submission failed",
        description: e instanceof Error ? e.message : "Could not submit solution",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-4">
          <Button variant="ghost" size="sm" onClick={() => navigate("/problems")}>
            <ArrowLeft className="h-4 w-4 mr-1" /> All problems
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Statement */}
          <Card className="glass-card border-white/5">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h1 className="text-xl font-bold text-foreground">{problem.title}</h1>
                <Badge variant="outline" className="capitalize">{problem.difficulty}</Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="text-xs">{problem.topic}</Badge>
                {problem.pattern && <Badge variant="secondary" className="text-xs">{problem.pattern}</Badge>}
                {(problem.companyTags ?? []).map((c) => <Badge key={c} variant="outline" className="text-xs">{c}</Badge>)}
              </div>
              <p className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">{problem.description}</p>

              {problem.examples?.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">Examples</h3>
                  <div className="space-y-2">
                    {problem.examples.map((ex, i) => (
                      <div key={i} className="rounded-lg border border-white/5 bg-white/[0.02] p-3 text-xs space-y-1">
                        <div><span className="text-muted-foreground">Input:</span> <code className="text-primary">{ex.input}</code></div>
                        <div><span className="text-muted-foreground">Output:</span> <code className="text-emerald-400">{ex.output}</code></div>
                        {ex.explanation && <div className="text-muted-foreground italic">{ex.explanation}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {problem.constraints?.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">Constraints</h3>
                  <ul className="text-xs text-muted-foreground space-y-1">
                    {problem.constraints.map((c, i) => <li key={i}>• <code>{c}</code></li>)}
                  </ul>
                </div>
              )}

              {problem.hints?.length > 0 && (
                <div>
                  <button onClick={() => setShowHints((s) => !s)} className="text-sm text-primary inline-flex items-center gap-1.5 hover:underline">
                    <Lightbulb className="h-4 w-4" /> {showHints ? "Hide hints" : `Show ${problem.hints.length} hint(s)`}
                  </button>
                  {showHints && (
                    <ul className="mt-2 space-y-1.5">
                      {problem.hints.map((h, i) => (
                        <li key={i} className="text-xs rounded-lg bg-amber-500/10 border border-amber-500/20 p-2.5 text-foreground/90">💡 {h}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-[11px] text-muted-foreground flex items-start gap-2">
                <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                <span>
                  Test cases run through the backend Piston sandbox using standard input (<code>stdin</code>) and standard output (<code>stdout</code>).
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Editor */}
          <Card className="glass-card border-white/5">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex rounded-lg border border-border overflow-hidden">
                  {LANGS.map((l) => (
                    <button
                      key={l.id}
                      onClick={() => setLang(l.id)}
                      className={`px-3 py-1.5 text-xs ${lang === l.id ? "bg-white/10 text-foreground" : "text-muted-foreground hover:bg-white/5"}`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  {runtimeMs !== null && (
                    <span className="text-[11px] text-muted-foreground font-mono">avg {runtimeMs}ms</span>
                  )}
                  {verdict && (
                    <Badge
                      className={
                        verdict === "accepted"
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/20 text-rose-300 border-rose-500/30"
                      }
                      variant="outline"
                    >
                      {verdict.replace(/-/g, " ")}
                    </Badge>
                  )}
                </div>
              </div>

              <Textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                spellCheck={false}
                className="font-mono text-xs h-[340px] bg-[#0a0a0f] text-emerald-300 border-white/10 leading-relaxed"
              />

              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleRun} disabled={running || submitting} className="flex-1">
                  {running ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Play className="h-4 w-4 mr-1.5" />}
                  Run sample tests
                </Button>
                <Button size="sm" onClick={handleSubmit} disabled={running || submitting} className="flex-1 gradient-brand text-white">
                  {submitting ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Send className="h-4 w-4 mr-1.5" />}
                  Submit
                </Button>
              </div>

              {results.length > 0 && (
                <div className="space-y-2 max-h-[260px] overflow-auto">
                  {results.map((r, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-2.5 text-xs ${
                        r.passed ? "border-emerald-500/30 bg-emerald-500/5" : "border-rose-500/30 bg-rose-500/5"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold flex items-center gap-1.5">
                          {r.passed ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-rose-400" />}
                          Test {i + 1} {r.hidden && <span className="text-muted-foreground">(hidden)</span>}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-mono">{r.runtimeMs}ms</span>
                      </div>
                      {!r.hidden && (
                        <div className="grid grid-cols-1 gap-1 font-mono text-[11px] text-muted-foreground">
                          <div><span className="text-foreground/70">in:</span> {r.input}</div>
                          <div><span className="text-foreground/70">expected:</span> {r.expected}</div>
                          <div><span className="text-foreground/70">got:</span> {r.actual || "—"}</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
