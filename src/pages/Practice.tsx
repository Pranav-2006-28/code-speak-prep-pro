import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, Clock, Code, Play, RotateCcw, Sparkles, Trophy, Lightbulb, ChevronDown, ChevronUp } from "lucide-react";
import { Link } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { generateDSAProblem } from "@/lib/google";
import { motion } from "framer-motion";

const Practice = () => {
  const [selectedLanguage, setSelectedLanguage] = useState("javascript");
  const [selectedDifficulty, setSelectedDifficulty] = useState("beginner");
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [currentProblem, setCurrentProblem] = useState<any>({
    title: "Two Sum",
    description: "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
    difficulty: "beginner",
    examples: [
      {
        input: "nums = [2,7,11,15], target = 9",
        output: "[0,1]",
        explanation: "Because nums[0] + nums[1] == 9, we return [0, 1]."
      }
    ],
    constraints: ["2 <= nums.length <= 10^4", "-10^9 <= nums[i] <= 10^9"],
    hints: ["Try using a hash map to store seen values", "For each number, check if target - num exists in the map"]
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [code, setCode] = useState("");
  const [output, setOutput] = useState("");
  const [isExecuting, setIsExecuting] = useState(false);
  const [pyodide, setPyodide] = useState<any>(null);
  const [solvedCount, setSolvedCount] = useState(0);
  const [totalAttempted, setTotalAttempted] = useState(0);
  const [showHints, setShowHints] = useState(false);
  const GOAL = 10;
  const { toast } = useToast();

  // Timer
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isRunning) {
      interval = setInterval(() => setTimeElapsed(t => t + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [isRunning]);

  useEffect(() => {
    if (code.trim() && !isRunning) setIsRunning(true);
  }, [code, isRunning]);

  useEffect(() => {
    if (!code) setCode(getCodeTemplate(selectedLanguage));
  }, [selectedLanguage]);

  const languages = [
    { id: "javascript", name: "JS", icon: "⚡" },
    { id: "python", name: "PY", icon: "🐍" },
    { id: "java", name: "Java", icon: "☕" },
    { id: "cpp", name: "C++", icon: "⚙️" }
  ];

  const difficulties = [
    { id: "beginner", label: "Beginner", color: "bg-[hsl(142,71%,45%)]" },
    { id: "intermediate", label: "Intermediate", color: "bg-[hsl(38,92%,50%)]" },
    { id: "advanced", label: "Advanced", color: "bg-[hsl(0,84%,60%)]" },
  ];

  const generateNewProblem = async () => {
    setIsGenerating(true);
    try {
      const newProblem = await generateDSAProblem(selectedDifficulty);
      setCurrentProblem(newProblem);
      setCode(getCodeTemplate(selectedLanguage));
      setOutput("");
      setTimeElapsed(0);
      setIsRunning(false);
      setShowHints(false);
      setTotalAttempted(prev => prev + 1);
      toast({ title: "✨ New Problem Generated!", description: `${newProblem.title} — ${selectedDifficulty}` });
    } catch (error: any) {
      toast({ title: "Generation Failed", description: error.message, variant: "destructive", duration: 8000 });
    } finally {
      setIsGenerating(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getCodeTemplate = (language: string) => {
    switch (language) {
      case 'python':
        return `def solve():\n    # Your code here\n    pass\n\n# Test\nresult = solve()\nprint("Result:", result)`;
      case 'java':
        return `public class Solution {\n    public static void main(String[] args) {\n        // Your code here\n        System.out.println("Result: ");\n    }\n}`;
      case 'cpp':
        return `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Your code here\n    cout << "Result: " << endl;\n    return 0;\n}`;
      default:
        return `function solve() {\n    // Your code here\n}\n\nconst result = solve();\nconsole.log("Result:", result);`;
    }
  };

  // Load Pyodide
  useEffect(() => {
    let isMounted = true;
    const loadPyodide = async () => {
      try {
        if (typeof window !== 'undefined' && (window as any).loadPyodide && isMounted) {
          const instance = await (window as any).loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.24.1/full/" });
          if (isMounted) setPyodide(instance);
        }
      } catch (e) { console.log("Pyodide loading failed"); }
    };
    loadPyodide();
    return () => { isMounted = false; };
  }, []);

  const executeCode = async () => {
    if (!code.trim()) {
      toast({ title: "No Code", description: "Write some code first!", variant: "destructive" });
      return;
    }
    setIsExecuting(true);
    setOutput("Running...");
    try {
      if (selectedLanguage === 'javascript') {
        const origLog = console.log;
        let captured = "";
        console.log = (...args) => { captured += args.join(" ") + "\n"; };
        try { new Function(code)(); setOutput(captured || "✅ Executed (no output)"); }
        catch (e: any) { setOutput(`❌ Error: ${e.message}`); }
        finally { console.log = origLog; }
      } else if (selectedLanguage === 'python') {
        if (!pyodide) { setOutput("⏳ Python is loading..."); return; }
        try {
          pyodide.runPython(`import sys\nfrom io import StringIO\nsys.stdout = StringIO()`);
          pyodide.runPython(code);
          setOutput(pyodide.runPython("sys.stdout.getvalue()") || "✅ Executed (no output)");
        } catch (e: any) { setOutput(`❌ Python Error: ${e.message}`); }
      } else if (selectedLanguage === 'java' || selectedLanguage === 'cpp') {
        // Use Piston API for Java and C++ execution
        try {
          const langMap: Record<string, { language: string; version: string }> = {
            java: { language: "java", version: "15.0.2" },
            cpp: { language: "c++", version: "10.2.0" },
          };
          const langInfo = langMap[selectedLanguage];
          const pistonResponse = await fetch("https://emkc.org/api/v2/piston/execute", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              language: langInfo.language,
              version: langInfo.version,
              files: [{ name: selectedLanguage === "java" ? "Solution.java" : "main.cpp", content: code }],
            }),
          });
          if (!pistonResponse.ok) throw new Error(`Compiler error: ${pistonResponse.status}`);
          const pistonResult = await pistonResponse.json();
          const compileOut = pistonResult.compile?.stderr || pistonResult.compile?.output || "";
          const runOut = pistonResult.run?.stdout || "";
          const runErr = pistonResult.run?.stderr || "";
          if (compileOut && pistonResult.compile?.code !== 0) {
            setOutput(`❌ Compilation Error:\n${compileOut}`);
          } else {
            setOutput((runOut || "✅ Executed (no output)") + (runErr ? `\n⚠️ ${runErr}` : ""));
          }
        } catch (e: any) {
          setOutput(`❌ ${selectedLanguage.toUpperCase()} Error: ${e.message}\n\nTip: Check your internet connection.`);
        }
      } else {
        setOutput(`📝 Language not supported yet.`);
      }
      toast({ title: "Code Executed" });
    } catch (e: any) {
      setOutput(`❌ Error: ${e.message}`);
    } finally { setIsExecuting(false); }
  };

  const diffColor = difficulties.find(d => d.id === (currentProblem.difficulty || selectedDifficulty));

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-4 w-4 mr-1" /> Home
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 gradient-primary rounded-lg flex items-center justify-center">
                <Code className="h-4 w-4 text-white" />
              </div>
              <span className="font-bold text-foreground">DSA Practice</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-muted rounded-lg px-3 py-1.5">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className={`font-mono text-sm font-semibold ${isRunning ? 'text-[hsl(142,71%,45%)]' : 'text-foreground'}`}>
                {formatTime(timeElapsed)}
              </span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => { setTimeElapsed(0); setIsRunning(false); }}>
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-4">
        {/* Progress Bar */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
          <Card className="border-border/50">
            <CardContent className="py-3 px-4">
              <div className="flex items-center gap-4">
                <Trophy className="h-5 w-5 text-[hsl(38,92%,50%)]" />
                <div className="flex-1">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-foreground">Daily Progress</span>
                    <span className="text-muted-foreground">{solvedCount}/{GOAL} solved</span>
                  </div>
                  <Progress value={(solvedCount / GOAL) * 100} className="h-2.5" />
                </div>
                <Badge variant={solvedCount >= GOAL ? "default" : "secondary"} className="text-xs">
                  {solvedCount >= GOAL ? "🎉 Goal!" : `${totalAttempted} tried`}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Problem Panel */}
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
            <Card className="border-border/50 h-full">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-2">
                  <CardTitle className="text-lg font-bold">{String(currentProblem.title)}</CardTitle>
                  <Badge className={`${diffColor?.color || 'bg-primary'} text-white text-xs capitalize`}>
                    {String(currentProblem.difficulty || selectedDifficulty)}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">{String(currentProblem.description)}</p>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Examples */}
                <div>
                  <h4 className="text-sm font-semibold text-foreground mb-2">Examples:</h4>
                  <div className="space-y-2">
                    {(currentProblem.examples || []).map((ex: any, i: number) => (
                      <div key={i} className="bg-muted/50 rounded-lg p-3 text-sm space-y-1 border border-border/30">
                        <div><span className="font-semibold text-foreground">Input:</span> <code className="text-primary">{String(ex.input)}</code></div>
                        <div><span className="font-semibold text-foreground">Output:</span> <code className="text-[hsl(142,71%,45%)]">{String(ex.output)}</code></div>
                        {ex.explanation && <div className="text-muted-foreground text-xs mt-1">{String(ex.explanation)}</div>}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Constraints */}
                {currentProblem.constraints && currentProblem.constraints.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold text-foreground mb-1.5">Constraints:</h4>
                    <ul className="text-xs text-muted-foreground space-y-0.5">
                      {currentProblem.constraints.map((c: any, i: number) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-primary" />
                          <code>{String(c)}</code>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Hints toggle */}
                {currentProblem.hints && currentProblem.hints.length > 0 && (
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
                        {currentProblem.hints.map((h: any, i: number) => (
                          <div key={i} className="text-xs bg-[hsl(38,92%,50%,0.08)] border border-[hsl(38,92%,50%,0.2)] rounded-lg p-2.5 text-foreground">
                            💡 {String(h)}
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </div>
                )}

                {/* Generate Controls */}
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
                      <><Sparkles className="h-4 w-4 mr-1.5" /> Generate New</>
                    )}
                  </Button>
                  <div className="flex rounded-lg overflow-hidden border border-border">
                    {difficulties.map(d => (
                      <button
                        key={d.id}
                        onClick={() => setSelectedDifficulty(d.id)}
                        className={`px-3 py-1.5 text-xs font-medium transition-all ${
                          selectedDifficulty === d.id
                            ? `${d.color} text-white`
                            : 'bg-card text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* Code Editor Panel */}
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }}>
            <Card className="border-border/50 h-full">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-bold">Code Editor</CardTitle>
                  <div className="flex rounded-lg overflow-hidden border border-border">
                    {languages.map(lang => (
                      <button
                        key={lang.id}
                        onClick={() => { setSelectedLanguage(lang.id); setCode(getCodeTemplate(lang.id)); setOutput(""); }}
                        className={`px-3 py-1.5 text-xs font-medium transition-all ${
                          selectedLanguage === lang.id
                            ? 'gradient-primary text-white'
                            : 'bg-card text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        {lang.icon} {lang.name}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Editor */}
                <div className="border border-border rounded-xl overflow-hidden">
                  <div className="bg-muted px-3 py-1.5 border-b border-border text-xs text-muted-foreground font-mono flex items-center gap-2">
                    <div className="flex gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[hsl(0,84%,60%)]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[hsl(38,92%,50%)]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[hsl(142,71%,45%)]" />
                    </div>
                    <span className="ml-2">{selectedLanguage}.{selectedLanguage === 'python' ? 'py' : selectedLanguage === 'java' ? 'java' : selectedLanguage === 'cpp' ? 'cpp' : 'js'}</span>
                  </div>
                  <Textarea
                    className="min-h-[280px] border-0 rounded-none font-mono text-sm resize-none focus-visible:ring-0 bg-[hsl(224,71%,4%)] text-[hsl(142,71%,65%)]"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    onPaste={(e) => {
                      e.preventDefault();
                      toast({ title: "🚫 Paste Blocked!", description: "Type manually to simulate interview conditions.", variant: "destructive" });
                    }}
                    style={{ fontFamily: "'JetBrains Mono', Consolas, monospace", tabSize: 2 }}
                  />
                </div>

                {/* Output */}
                {output && (
                  <div className="bg-[hsl(224,71%,4%)] text-[hsl(142,71%,65%)] p-4 rounded-xl font-mono text-sm border border-border/30">
                    <div className="text-[hsl(262,83%,68%)] text-xs mb-2 font-semibold">▸ Output</div>
                    <pre className="whitespace-pre-wrap">{output}</pre>
                  </div>
                )}

                {/* Action Buttons */}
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

                  {selectedLanguage === 'python' && !pyodide && (
                    <Badge variant="outline" className="text-[hsl(38,92%,50%)] border-[hsl(38,92%,50%,0.3)]">
                      <div className="animate-spin w-3 h-3 border border-[hsl(38,92%,50%)] border-t-transparent rounded-full mr-1.5" />
                      Loading Python...
                    </Badge>
                  )}
                  {selectedLanguage === 'python' && pyodide && (
                    <Badge variant="outline" className="text-[hsl(142,71%,45%)] border-[hsl(142,71%,45%,0.3)]">✅ Python Ready</Badge>
                  )}

                  <Button
                    variant="outline"
                    onClick={() => {
                      setIsRunning(false);
                      setSolvedCount(prev => prev + 1);
                      toast({ title: "✅ Submitted!", description: `Time: ${formatTime(timeElapsed)} | Solved: ${solvedCount + 1}/${GOAL}` });
                    }}
                    className="border-primary/30 text-primary hover:bg-primary/10"
                  >
                    Submit Solution
                  </Button>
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
