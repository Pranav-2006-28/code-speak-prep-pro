import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { QuestionsAPI } from "@/lib/api/questions";
import { SubmissionsAPI } from "@/lib/api/submissions";
import { ArrowLeft, Play, Send, Lightbulb, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import type { Submission } from "@/types";

type Lang = Submission["language"];

const LANGS: { id: Lang; label: string; piston: { language: string; version: string }; filename: string }[] = [
  { id: "javascript", label: "JS", piston: { language: "javascript", version: "18.15.0" }, filename: "main.js" },
  { id: "python", label: "Py", piston: { language: "python", version: "3.10.0" }, filename: "main.py" },
  { id: "java", label: "Java", piston: { language: "java", version: "15.0.2" }, filename: "Solution.java" },
  { id: "cpp", label: "C++", piston: { language: "c++", version: "10.2.0" }, filename: "main.cpp" },
];

const DEFAULT_STARTERS: Record<Lang, string> = {
  javascript: `// Read all stdin then write to stdout\nconst input = require('fs').readFileSync(0,'utf8').trim();\n\n// Your solution here\nconsole.log(input);`,
  python: `import sys\ndata = sys.stdin.read().strip()\n\n# Your solution here\nprint(data)`,
  java: `import java.util.*;\npublic class Solution {\n  public static void main(String[] args) {\n    Scanner sc = new Scanner(System.in);\n    // Your solution here\n  }\n}`,
  cpp: `#include <bits/stdc++.h>\nusing namespace std;\nint main(){\n    // Your solution here\n    return 0;\n}`,
};

interface RunResult {
  testIndex: number;
  input: string;
  expected: string;
  actual: string;
  passed: boolean;
  hidden: boolean;
  error?: string;
}

export default function ProblemSolve() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  const problem = useMemo(() => (slug ? QuestionsAPI.getBySlug(slug) : undefined), [slug]);
  const [lang, setLang] = useState<Lang>("javascript");
  const [code, setCode] = useState("");
  const [results, setResults] = useState<RunResult[]>([]);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [verdict, setVerdict] = useState<Submission["verdict"] | null>(null);

  useEffect(() => {
    if (!problem) return;
    setCode(problem.starterCode?.[lang] || DEFAULT_STARTERS[lang]);
    setResults([]);
    setVerdict(null);
  }, [problem?._id, lang]);

  if (!problem) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-3xl mx-auto p-8 text-center">
          <h1 className="text-xl font-bold text-foreground mb-2">Problem not found</h1>
          <Link to="/problems"><Button variant="outline" size="sm">Back to bank</Button></Link>
        </div>
      </div>
    );
  }

  const langInfo = LANGS.find((l) => l.id === lang)!;

  async function executeOne(input: string): Promise<{ stdout: string; stderr: string; compileError?: string }> {
    const res = await fetch("https://emkc.org/api/v2/piston/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: langInfo.piston.language,
        version: langInfo.piston.version,
        files: [{ name: langInfo.filename, content: code }],
        stdin: input,
      }),
    });
    if (!res.ok) throw new Error(`Runner HTTP ${res.status}`);
    const j = await res.json();
    const compileError = j.compile?.code !== 0 ? (j.compile?.stderr || j.compile?.output) : undefined;
    return {
      stdout: (j.run?.stdout ?? "").toString(),
      stderr: (j.run?.stderr ?? "").toString(),
      compileError,
    };
  }

  async function runTests(opts: { onlyVisible: boolean }) {
    if (!problem) return;
    setResults([]);
    setVerdict(null);
    const cases = problem.testCases.length
      ? (opts.onlyVisible ? problem.testCases.filter((c) => !c.hidden) : problem.testCases)
      : problem.examples.map((e) => ({ input: e.input, expectedOutput: e.output, hidden: false }));
    if (cases.length === 0) {
      toast({ title: "No test cases", description: "This problem has no test cases yet.", variant: "destructive" });
      return [];
    }
    const out: RunResult[] = [];
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      try {
        const r = await executeOne(c.input);
        if (r.compileError) {
          out.push({ testIndex: i, input: c.input, expected: c.expectedOutput, actual: "", passed: false, hidden: !!c.hidden, error: `Compile error: ${r.compileError}` });
          setResults([...out]);
          break;
        }
        const actual = r.stdout.trim();
        const expected = c.expectedOutput.trim();
        out.push({
          testIndex: i,
          input: c.input,
          expected,
          actual: actual || r.stderr,
          passed: actual === expected,
          hidden: !!c.hidden,
          error: r.stderr && !actual ? r.stderr : undefined,
        });
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Runtime error";
        out.push({ testIndex: i, input: c.input, expected: c.expectedOutput, actual: "", passed: false, hidden: !!c.hidden, error: msg });
      }
      setResults([...out]);
    }
    return out;
  }

  async function handleRun() {
    setRunning(true);
    try { await runTests({ onlyVisible: true }); }
    finally { setRunning(false); }
  }

  async function handleSubmit() {
    if (!user) return;
    setSubmitting(true);
    try {
      const out = (await runTests({ onlyVisible: false })) ?? [];
      if (out.length === 0) return;
      let v: Submission["verdict"] = "accepted";
      if (out.some((r) => r.error?.startsWith("Compile error"))) v = "compile-error";
      else if (out.some((r) => r.error)) v = "runtime-error";
      else if (out.some((r) => !r.passed)) v = "wrong-answer";
      setVerdict(v);
      SubmissionsAPI.create({
        userId: user._id,
        problemId: problem._id,
        language: lang,
        sourceCode: code,
        verdict: v,
        runtimeMs: 0,
        memoryKb: 0,
      });
      toast({
        title: v === "accepted" ? "Accepted 🎉" : v.replace("-", " ").replace(/\b\w/g, (m) => m.toUpperCase()),
        description: v === "accepted" ? "All test cases passed." : `${out.filter((r) => r.passed).length}/${out.length} passed`,
        variant: v === "accepted" ? "default" : "destructive",
      });
    } finally { setSubmitting(false); }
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
                {problem.companyTags.map((c) => <Badge key={c} variant="outline" className="text-xs">{c}</Badge>)}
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
            </CardContent>
          </Card>

          {/* Editor */}
          <Card className="glass-card border-white/5">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex rounded-lg border border-border overflow-hidden">
                  {LANGS.map((l) => (
                    <button
                      key={l.id}
                      onClick={() => setLang(l.id)}
                      className={`px-3 py-1.5 text-xs ${lang === l.id ? "bg-white/10 text-foreground" : "text-muted-foreground hover:bg-white/5"}`}
                    >{l.label}</button>
                  ))}
                </div>
                {verdict && (
                  <Badge className={verdict === "accepted" ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" : "bg-rose-500/20 text-rose-300 border-rose-500/30"} variant="outline">
                    {verdict.replace("-", " ")}
                  </Badge>
                )}
              </div>

              <Textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                spellCheck={false}
                className="font-mono text-xs h-[340px] bg-[#0a0a0f] border-white/10 leading-relaxed"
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
                  {results.map((r) => (
                    <div key={r.testIndex} className={`rounded-lg border p-2.5 text-xs ${r.passed ? "border-emerald-500/30 bg-emerald-500/5" : "border-rose-500/30 bg-rose-500/5"}`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold flex items-center gap-1.5">
                          {r.passed ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-rose-400" />}
                          Test {r.testIndex + 1} {r.hidden && <span className="text-muted-foreground">(hidden)</span>}
                        </span>
                      </div>
                      {!r.hidden && (
                        <div className="grid grid-cols-1 gap-1 font-mono text-[11px] text-muted-foreground">
                          <div><span className="text-foreground/70">in:</span> {r.input}</div>
                          <div><span className="text-foreground/70">expected:</span> {r.expected}</div>
                          <div><span className="text-foreground/70">got:</span> {r.actual || "—"}</div>
                        </div>
                      )}
                      {r.error && <div className="mt-1 text-rose-300 text-[11px] whitespace-pre-wrap">{r.error}</div>}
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