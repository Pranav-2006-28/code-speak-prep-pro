import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, Clock, Code, Play, RotateCcw, Sparkles, Trophy, Lightbulb, ChevronDown, ChevronUp } from "lucide-react";
import { Link } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { generateDSAProblem } from "@/lib/google";
import { QuestionsAPI } from "@/lib/api/questions";
import { SubmissionsAPI } from "@/lib/api/submissions";
import { motion } from "framer-motion";
import type { DSAQuestion } from "@/types";

interface PracticeProblem {
  _id?: string;
  slug?: string;
  title: string;
  description: string;
  difficulty: string;
  examples: Array<{ input: string; output: string; explanation?: string }>;
  constraints: string[];
  hints: string[];
}

function getCodeTemplate(language: string) {
  switch (language) {
    case "python":
      return `def solve():\n    # Your code here\n    return None\n\nresult = solve()\nprint("Result:", result)`;
    case "java":
      return `public class Solution {\n    public static void main(String[] args) {\n        // Your code here\n        System.out.println("Result: ");\n    }\n}`;
    case "cpp":
      return `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Your code here\n    cout << "Result: " << endl;\n    return 0;\n}`;
    default:
      return `function solve() {\n    // Your code here\n}\n\nconst result = solve();\nconsole.log("Result:", result);`;
  }
}

/**
 * Runs JavaScript inside an isolated Blob Web Worker with a 3-second timeout
 * so infinite loops or window mutations cannot freeze/compromise the main app.
 */
function runJavaScriptInWorker(code: string, timeoutMs = 3000): Promise<string> {
  return new Promise((resolve) => {
    const workerSource = `
      self.onmessage = function(e) {
        const logs = [];
        const safeConsole = {
          log: (...args) => logs.push(args.map((a) => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
          warn: (...args) => logs.push('WARN: ' + args.map(String).join(' ')),
          error: (...args) => logs.push('ERROR: ' + args.map(String).join(' ')),
        };
        try {
          const fn = new Function('console', e.data);
          fn(safeConsole);
          self.postMessage({ ok: true, output: logs.join('\\n') || '✅ Executed (no output)' });
        } catch (err) {
          self.postMessage({ ok: false, output: '❌ Error: ' + (err && err.message ? err.message : String(err)) });
        }
      };
    `;
    const blob = new Blob([workerSource], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    const timer = window.setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve("❌ Execution timed out (3s limit). Check for infinite loops.");
    }, timeoutMs);

    worker.onmessage = (e) => {
      window.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(e.data?.output ?? "");
    };
    worker.onerror = (err) => {
      window.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(`❌ Worker Error: ${err.message}`);
    };
    worker.postMessage(code);
  });
}

const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.24.1/full/";

function loadPyodideScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if ((window as unknown as { loadPyodide?: unknown }).loadPyodide) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-pyodide]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Failed to load Pyodide")));
      return;
    }
    const script = document.createElement("script");
    script.src = `${PYODIDE_URL}pyodide.js`;
    script.async = true;
    script.setAttribute("data-pyodide", "true");
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Pyodide CDN"));
    document.head.appendChild(script);
  });
}

const Practice = () => {
  const [selectedLanguage, setSelectedLanguage] = useState("javascript");
  const [selectedDifficulty, setSelectedDifficulty] = useState("beginner");
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [currentProblem, setCurrentProblem] = useState<PracticeProblem>({
    title: "Two Sum",
    description:
      "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
    difficulty: "beginner",
    examples: [
      {
        input: "nums = [2,7,11,15], target = 9",
        output: "[0,1]",
        explanation: "Because nums[0] + nums[1] == 9, we return [0, 1].",
      },
    ],
    constraints: ["2 <= nums.length <= 10^4", "-10^9 <= nums[i] <= 10^9"],
    hints: ["Try using a hash map to store seen values", "For each number, check if target - num exists in the map"],
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [code, setCode] = useState(() => getCodeTemplate("javascript"));
  const [output, setOutput] = useState("");
  const [isExecuting, setIsExecuting] = useState(false);
  const [pyodide, setPyodide] = useState<{ runPython: (s: string) => unknown } | null>(null);
  const [pyodideLoading, setPyodideLoading] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);
  const [totalAttempted, setTotalAttempted] = useState(0);
  const [showHints, setShowHints] = useState(false);
  const GOAL = 10;
  const { toast } = useToast();

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => setTimeElapsed((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, [isRunning]);

  // Lazy-load Pyodide only when user switches to Python
  useEffect(() => {
    if (selectedLanguage !== "python" || pyodide || pyodideLoading) return;
    let active = true;
    setPyodideLoading(true);
    loadPyodideScript()
      .then(() => {
        const loader = (window as unknown as { loadPyodide?: (opts: { indexURL: string }) => Promise<{ runPython: (s: string) => unknown }> }).loadPyodide;
        if (!loader) throw new Error("Pyodide loader missing");
        return loader({ indexURL: PYODIDE_URL });
      })
      .then((instance) => {
        if (active) setPyodide(instance);
      })
      .catch(() => {
        if (active) setOutput("⚠️ Python runtime (Pyodide) could not be loaded from CDN. Check internet access.");
      })
      .finally(() => {
        if (active) setPyodideLoading(false);
      });
    return () => { active = false; };
  }, [selectedLanguage, pyodide, pyodideLoading]);

  const languages = [
    { id: "javascript", name: "JS", icon: "⚡" },
    { id: "python", name: "PY", icon: "🐍" },
    { id: "java", name: "Java", icon: "☕" },
    { id: "cpp", name: "C++", icon: "⚙️" },
  ];

  const difficulties = [
    { id: "beginner", label: "Beginner", color: "bg-[hsl(142,71%,45%)]" },
    { id: "intermediate", label: "Intermediate", color: "bg-[hsl(38,92%,50%)]" },
    { id: "advanced", label: "Advanced", color: "bg-[hsl(0,84%,60%)]" },
  ];

  const difficultyMap: Record<string, string> = {
    beginner: "easy",
    intermediate: "medium",
    advanced: "hard",
  };

  const applyProblem = useCallback(
    (q: Partial<DSAQuestion> & Pick<PracticeProblem, "title" | "description">) => {
      setCurrentProblem({
        _id: q._id,
        slug: q.slug,
        title: q.title,
        description: q.description,
        difficulty: selectedDifficulty,
        examples: q.examples ?? [],
        constraints: q.constraints ?? [],
        hints: q.hints ?? [],
      });
      setCode(getCodeTemplate(selectedLanguage));
      setOutput("");
      setTimeElapsed(0);
      setIsRunning(false);
      setShowHints(false);
      setTotalAttempted((prev) => prev + 1);
    },
    [selectedDifficulty, selectedLanguage]
  );

  const generateNewProblem = async () => {
    setIsGenerating(true);
    try {
      const backendDifficulty = difficultyMap[selectedDifficulty] || "easy";

      try {
        const nextQ = await QuestionsAPI.getNext({ difficulty: backendDifficulty });
        if (nextQ) {
          applyProblem(nextQ);
          toast({ title: "Problem from Bank", description: `${nextQ.title} — ${selectedDifficulty}` });
          return;
        }
      } catch {
        // Fallback below
      }

      try {
        const topics = ["arrays", "strings", "hashmaps", "stacks", "trees", "dp", "graphs", "recursion"];
        const randomTopic = topics[Math.floor(Math.random() * topics.length)];
        const aiQ = await QuestionsAPI.generateAI({ difficulty: backendDifficulty, topic: randomTopic });
        applyProblem(aiQ);
        toast({ title: "AI Generated Problem", description: `${aiQ.title} — ${selectedDifficulty}` });
        return;
      } catch {
        // Fallback to built-in practice bank
      }

      const localQ = await generateDSAProblem(selectedDifficulty);
      applyProblem(localQ);
      toast({ title: "Offline Practice Problem", description: `${localQ.title} — ${selectedDifficulty}` });
    } catch (error) {
      toast({
        title: "Generation Failed",
        description: error instanceof Error ? error.message : "Could not generate problem",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const executeCode = async () => {
    if (!code.trim()) {
      toast({ title: "No Code", description: "Write some code first!", variant: "destructive" });
      return;
    }
    setIsExecuting(true);
    setIsRunning(true);
    setOutput("Running...");
    try {
      if (selectedLanguage === "javascript") {
        const res = await runJavaScriptInWorker(code);
        setOutput(res);
      } else if (selectedLanguage === "python") {
        if (!pyodide) {
          setOutput(pyodideLoading ? "⏳ Python runtime is loading from CDN..." : "❌ Python runtime is unavailable.");
          return;
        }
        try {
          pyodide.runPython("import sys\nfrom io import StringIO\nsys.stdout = StringIO()");
          pyodide.runPython(code);
          const out = String(pyodide.runPython("sys.stdout.getvalue()") ?? "");
          setOutput(out || "✅ Executed (no output)");
        } catch (e) {
          setOutput(`❌ Python Error: ${e instanceof Error ? e.message : String(e)}`);
        }
      } else if (selectedLanguage === "java" || selectedLanguage === "cpp") {
        if (currentProblem._id) {
          try {
            const res = await SubmissionsAPI.runCode({
              problemId: currentProblem._id,
              language: selectedLanguage,
              sourceCode: code,
            });
            const formatted = res.testResults
              .map((r, i) => `Test ${i + 1}: ${r.passed ? "PASS" : "FAIL"} | got: ${r.actual} | expected: ${r.expected}`)
              .join("\n");
            setOutput(`Verdict: ${res.verdict}\n${formatted}`);
            return;
          } catch (err) {
            setOutput(`❌ Backend execution error: ${err instanceof Error ? err.message : String(err)}`);
            return;
          }
        }
        setOutput(
          `ℹ️ Freestyle ${selectedLanguage.toUpperCase()} execution requires a Problem Bank question.\nOpen the Problem Bank (/problems) to run Java/C++ via the backend Piston sandbox.`
        );
      }
    } catch (e) {
      setOutput(`❌ Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSubmitPractice = async () => {
    if (!currentProblem._id) {
      toast({
        title: "Open in Problem Bank for grading",
        description: "Freestyle problems do not have hidden test cases. Use the Problem Bank for verified submissions.",
      });
      return;
    }
    setIsExecuting(true);
    try {
      const res = await SubmissionsAPI.submitCode({
        problemId: currentProblem._id,
        language: selectedLanguage as "javascript" | "python" | "java" | "cpp",
        sourceCode: code,
      });
      if (res.verdict === "accepted") {
        setIsRunning(false);
        setSolvedCount((prev) => prev + 1);
        toast({ title: "Accepted!", description: `All test cases passed in ${formatTime(timeElapsed)}.` });
      } else {
        toast({
          title: `Verdict: ${res.verdict}`,
          description: "Some test cases failed. Check the output panel.",
          variant: "destructive",
        });
      }
      const formatted = res.testResults
        .map((r, i) => `Test ${i + 1}${r.hidden ? " (hidden)" : ""}: ${r.passed ? "PASS" : "FAIL"}${r.hidden ? "" : ` | got: ${r.actual}`}`)
        .join("\n");
      setOutput(`Verdict: ${res.verdict}\n${formatted}`);
    } catch (err) {
      toast({
        title: "Submission failed",
        description: err instanceof Error ? err.message : "Could not submit code",
        variant: "destructive",
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const diffColor = difficulties.find((d) => d.id === (currentProblem.difficulty || selectedDifficulty));

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-card border-b border-border px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/dashboard">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-4 w-4 mr-1" /> Home
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 gradient-primary rounded-lg flex items-center justify-center">
                <Code className="h-4 w-4 text-white" />
              </div>
              <span className="font-bold text-foreground">DSA Playground</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-muted rounded-lg px-3 py-1.5">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className={`font-mono text-sm font-semibold ${isRunning ? "text-[hsl(142,71%,45%)]" : "text-foreground"}`}>
                {formatTime(timeElapsed)}
              </span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => { setTimeElapsed(0); setIsRunning(false); }} aria-label="Reset timer">
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-4">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
          <Card className="border-border/50">
            <CardContent className="py-3 px-4">
              <div className="flex items-center gap-4">
                <Trophy className="h-5 w-5 text-[hsl(38,92%,50%)]" />
                <div className="flex-1">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-foreground">Session Progress</span>
                    <span className="text-muted-foreground">{solvedCount}/{GOAL} verified solves</span>
                  </div>
                  <Progress value={Math.min(100, (solvedCount / GOAL) * 100)} className="h-2.5" />
                </div>
                <Badge variant={solvedCount >= GOAL ? "default" : "secondary"} className="text-xs">
                  {solvedCount >= GOAL ? "Goal reached!" : `${totalAttempted} loaded`}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
            <Card className="border-border/50 h-full">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-2 gap-2">
                  <CardTitle className="text-lg font-bold">{currentProblem.title}</CardTitle>
                  <Badge className={`${diffColor?.color || "bg-primary"} text-white text-xs capitalize`}>
                    {currentProblem.difficulty || selectedDifficulty}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">{currentProblem.description}</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-foreground mb-2">Examples:</h4>
                  <div className="space-y-2">
                    {(currentProblem.examples || []).map((ex, i) => (
                      <div key={i} className="bg-muted/50 rounded-lg p-3 text-sm space-y-1 border border-border/30">
                        <div><span className="font-semibold text-foreground">Input:</span> <code className="text-primary">{String(ex.input)}</code></div>
                        <div><span className="font-semibold text-foreground">Output:</span> <code className="text-[hsl(142,71%,45%)]">{String(ex.output)}</code></div>
                        {ex.explanation && <div className="text-muted-foreground text-xs mt-1">{String(ex.explanation)}</div>}
                      </div>
                    ))}
                  </div>
                </div>

                {currentProblem.constraints.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold text-foreground mb-1.5">Constraints:</h4>
                    <ul className="text-xs text-muted-foreground space-y-0.5">
                      {currentProblem.constraints.map((c, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-primary" />
                          <code>{String(c)}</code>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {currentProblem.hints.length > 0 && (
                  <div>
                    <button
                      onClick={() => setShowHints(!showHints)}
                      className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                    >
                      <Lightbulb className="h-4 w-4" />
                      {showHints ? "Hide" : "Show"} Hints
                      {showHints ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                    {showHints && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="mt-2 space-y-1.5">
                        {currentProblem.hints.map((h, i) => (
                          <div key={i} className="text-xs bg-[hsl(38,92%,50%,0.08)] border border-[hsl(38,92%,50%,0.2)] rounded-lg p-2.5 text-foreground">
                            💡 {String(h)}
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-border/50">
                  <Button
                    size="sm"
                    onClick={generateNewProblem}
                    disabled={isGenerating}
                    className="gradient-primary text-white hover:opacity-90"
                  >
                    {isGenerating ? (
                      <><div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" /> Generating...</>
                    ) : (
                      <><Sparkles className="h-4 w-4 mr-1.5" /> Next Problem</>
                    )}
                  </Button>
                  <div className="flex rounded-lg overflow-hidden border border-border">
                    {difficulties.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => setSelectedDifficulty(d.id)}
                        className={`px-3 py-1.5 text-xs font-medium transition-all ${
                          selectedDifficulty === d.id ? `${d.color} text-white` : "bg-card text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                  {currentProblem.slug && (
                    <Link to={`/problems/${currentProblem.slug}`}>
                      <Button size="sm" variant="outline">Open full judge view</Button>
                    </Link>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }}>
            <Card className="border-border/50 h-full">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <CardTitle className="text-lg font-bold">Code Editor</CardTitle>
                  <div className="flex rounded-lg overflow-hidden border border-border">
                    {languages.map((lang) => (
                      <button
                        key={lang.id}
                        onClick={() => {
                          setSelectedLanguage(lang.id);
                          setCode(getCodeTemplate(lang.id));
                          setOutput("");
                        }}
                        className={`px-3 py-1.5 text-xs font-medium transition-all ${
                          selectedLanguage === lang.id ? "gradient-primary text-white" : "bg-card text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {lang.icon} {lang.name}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="border border-border rounded-xl overflow-hidden">
                  <div className="bg-muted px-3 py-1.5 border-b border-border text-xs text-muted-foreground font-mono flex items-center gap-2">
                    <div className="flex gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[hsl(0,84%,60%)]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[hsl(38,92%,50%)]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[hsl(142,71%,45%)]" />
                    </div>
                    <span className="ml-2">
                      {selectedLanguage}.{selectedLanguage === "python" ? "py" : selectedLanguage === "java" ? "java" : selectedLanguage === "cpp" ? "cpp" : "js"}
                    </span>
                    <span className="ml-auto text-[10px]">
                      {selectedLanguage === "javascript" ? "Sandboxed Web Worker" : selectedLanguage === "python" ? "Pyodide WASM" : "Backend Piston API"}
                    </span>
                  </div>
                  <Textarea
                    className="min-h-[280px] border-0 rounded-none font-mono text-sm resize-none focus-visible:ring-0 bg-[hsl(224,71%,4%)] text-[hsl(142,71%,65%)]"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      if (!isRunning && e.target.value.trim()) setIsRunning(true);
                    }}
                    style={{ fontFamily: "'JetBrains Mono', Consolas, monospace", tabSize: 2 }}
                    spellCheck={false}
                  />
                </div>

                {output && (
                  <div className="bg-[hsl(224,71%,4%)] text-[hsl(142,71%,65%)] p-4 rounded-xl font-mono text-sm border border-border/30">
                    <div className="text-[hsl(262,83%,68%)] text-xs mb-2 font-semibold">▸ Output</div>
                    <pre className="whitespace-pre-wrap">{output}</pre>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={executeCode}
                    disabled={isExecuting}
                    className="bg-[hsl(142,71%,45%)] hover:bg-[hsl(142,71%,40%)] text-white"
                  >
                    {isExecuting ? (
                      <><div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" /> Running...</>
                    ) : (
                      <><Play className="h-4 w-4 mr-1.5" /> Run Code</>
                    )}
                  </Button>

                  {selectedLanguage === "python" && pyodideLoading && (
                    <Badge variant="outline" className="text-[hsl(38,92%,50%)] border-[hsl(38,92%,50%,0.3)]">
                      Loading Python...
                    </Badge>
                  )}
                  {selectedLanguage === "python" && pyodide && (
                    <Badge variant="outline" className="text-[hsl(142,71%,45%)] border-[hsl(142,71%,45%,0.3)]">
                      Python Ready
                    </Badge>
                  )}

                  {currentProblem._id && (
                    <Button
                      variant="outline"
                      onClick={handleSubmitPractice}
                      disabled={isExecuting}
                      className="border-primary/30 text-primary hover:bg-primary/10"
                    >
                      Submit &amp; Judge
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => { setCode(getCodeTemplate(selectedLanguage)); setOutput(""); }}>
                    Reset
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
};

export default Practice;
