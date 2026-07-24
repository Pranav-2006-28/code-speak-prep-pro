import { useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { QuestionsAPI } from "@/lib/api/questions";
import { useToast } from "@/hooks/use-toast";
import { Trash2, Upload, Download, Plus, FileSpreadsheet } from "lucide-react";
import Papa from "papaparse";
import type { DSAQuestion, DSATestCase, DSAExample, Difficulty, DSATopic } from "@/types";

const SAMPLE = `[
  {
    "title": "Two Sum",
    "description": "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.\\n\\nInput format: first line N and target, second line N integers.",
    "difficulty": "easy",
    "topic": "arrays",
    "pattern": "Hash Map",
    "companyTags": ["Google", "Amazon"],
    "constraints": ["2 <= n <= 10^4", "-10^9 <= nums[i] <= 10^9"],
    "examples": [
      { "input": "4 9\\n2 7 11 15", "output": "0 1", "explanation": "nums[0]+nums[1]=9" }
    ],
    "testCases": [
      { "input": "4 9\\n2 7 11 15", "expectedOutput": "0 1" },
      { "input": "3 6\\n3 2 4", "expectedOutput": "1 2", "hidden": true }
    ],
    "hints": ["Use a hash map for O(n) lookup"],
    "expectedConcepts": ["hash-map"]
  }
]`;

export default function AdminQuestions() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [json, setJson] = useState("");
  const [questions, setQuestions] = useState(QuestionsAPI.list());
  const [tab, setTab] = useState<"list" | "import" | "sheet">("list");
  const fileRef = useRef<HTMLInputElement>(null);

  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") return <Navigate to="/dashboard" replace />;

  function refresh() { setQuestions(QuestionsAPI.list()); }

  function handleImport() {
    let parsed: unknown;
    try { parsed = JSON.parse(json); }
    catch (e) {
      toast({ title: "Invalid JSON", description: (e as Error).message, variant: "destructive" });
      return;
    }
    const { inserted, errors } = QuestionsAPI.bulkImport(parsed);
    if (errors.length) toast({ title: `Imported ${inserted}, ${errors.length} errors`, description: errors.slice(0, 3).join(" · "), variant: "destructive" });
    else toast({ title: `Imported ${inserted} question(s)` });
    setJson("");
    setTab("list");
    refresh();
  }

  function exportAll() {
    const blob = new Blob([JSON.stringify(QuestionsAPI.list(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "interviewverse-questions.json"; a.click();
    URL.revokeObjectURL(url);
  }

  function deleteOne(id: string) {
    if (!confirm("Delete this question?")) return;
    QuestionsAPI.remove(id);
    refresh();
  }

  function splitList(s: unknown): string[] {
    if (!s) return [];
    return String(s).split(/[,;|]/).map((x) => x.trim()).filter(Boolean);
  }

  function normDifficulty(s: unknown): Difficulty {
    const v = String(s ?? "").toLowerCase().trim();
    if (v.startsWith("e")) return "easy";
    if (v.startsWith("h")) return "hard";
    return "medium";
  }

  function normTopic(s: unknown): DSATopic {
    const v = String(s ?? "arrays").toLowerCase().trim().replace(/\s+/g, "-");
    const allowed: DSATopic[] = [
      "arrays","strings","linked-lists","stacks","queues","trees","bst","heaps",
      "hashmaps","recursion","backtracking","greedy","dp","graphs","tries","segment-trees",
    ];
    return (allowed.find((t) => t === v || t.startsWith(v)) ?? "arrays") as DSATopic;
  }

  function rowToQuestion(row: Record<string, unknown>): Partial<DSAQuestion> | null {
    const title = (row.title ?? row.Title ?? row.name ?? row.Name ?? row.problem)?.toString().trim();
    if (!title) return null;
    const description = (row.description ?? row.Description ?? row.statement ?? row.problem_statement ?? title).toString();
    const exIn = row.example_input ?? row.exampleInput ?? row.sample_input;
    const exOut = row.example_output ?? row.exampleOutput ?? row.sample_output;
    const examples: DSAExample[] = exIn && exOut ? [{ input: String(exIn), output: String(exOut) }] : [];
    const tcIn = row.test_input ?? row.testInput;
    const tcOut = row.test_output ?? row.testOutput;
    const testCases: DSATestCase[] = tcIn && tcOut ? [{ input: String(tcIn), expectedOutput: String(tcOut) }] : examples.map((e) => ({ input: e.input, expectedOutput: e.output }));
    return {
      title,
      description,
      difficulty: normDifficulty(row.difficulty ?? row.Difficulty ?? row.level),
      topic: normTopic(row.topic ?? row.Topic ?? row.category ?? row.tag),
      pattern: row.pattern?.toString(),
      companyTags: splitList(row.companies ?? row.company ?? row.companyTags ?? row.Company),
      constraints: splitList(row.constraints ?? row.Constraints),
      examples,
      testCases,
      hints: splitList(row.hints ?? row.Hints),
      expectedConcepts: splitList(row.concepts ?? row.expectedConcepts ?? row.tags),
    };
  }

  function handleSheetFile(file: File) {
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const rows = res.data.map(rowToQuestion).filter(Boolean) as Partial<DSAQuestion>[];
        if (!rows.length) {
          toast({ title: "No valid rows", description: "Sheet needs at least a 'title' column.", variant: "destructive" });
          return;
        }
        const { inserted, errors } = QuestionsAPI.bulkImport(rows as unknown);
        toast({
          title: `Imported ${inserted} question(s)`,
          description: errors.length ? `${errors.length} rows skipped` : `From ${file.name}`,
        });
        setTab("list");
        refresh();
      },
      error: (err) => toast({ title: "Parse error", description: err.message, variant: "destructive" }),
    });
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Question Bank Admin</h1>
            <p className="text-sm text-muted-foreground">{questions.length} question(s) in the bank.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={exportAll} disabled={!questions.length}>
              <Download className="h-4 w-4 mr-1.5" /> Export JSON
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setTab("import"); setJson(SAMPLE); }}>
              <Plus className="h-4 w-4 mr-1.5" /> Load sample
            </Button>
          </div>
        </div>

        <div className="flex gap-1 border-b border-white/5">
          {(["list", "sheet", "import"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm capitalize ${tab === t ? "border-b-2 border-primary text-foreground" : "text-muted-foreground"}`}
            >{t === "list" ? "Existing" : t === "sheet" ? "Upload Sheet (CSV)" : "Import JSON"}</button>
          ))}
        </div>

        {tab === "list" ? (
          <Card className="glass-card border-white/5">
            <CardContent className="p-0">
              {questions.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  No questions yet. Switch to <strong>Import / add</strong> to upload some.
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-white/[0.02] text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="text-left px-4 py-3">Title</th>
                      <th className="text-left px-4 py-3">Topic</th>
                      <th className="text-left px-4 py-3">Difficulty</th>
                      <th className="text-left px-4 py-3">Tests</th>
                      <th className="text-right px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {questions.map((q) => (
                      <tr key={q._id} className="border-t border-white/5">
                        <td className="px-4 py-3 font-medium text-foreground">{q.title}</td>
                        <td className="px-4 py-3 text-muted-foreground">{q.topic}</td>
                        <td className="px-4 py-3"><Badge variant="outline" className="capitalize text-xs">{q.difficulty}</Badge></td>
                        <td className="px-4 py-3 text-muted-foreground">{q.testCases.length}</td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="ghost" onClick={() => deleteOne(q._id)}>
                            <Trash2 className="h-4 w-4 text-rose-400" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        ) : tab === "sheet" ? (
          <Card className="glass-card border-white/5">
            <CardContent className="p-6 space-y-4">
              <div>
                <Label className="text-sm text-foreground">Upload a DSA sheet (CSV)</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  Required column: <code>title</code>. Recognized columns:
                  <code> title, description, difficulty, topic, companies, pattern, constraints, hints, example_input, example_output, test_input, test_output, concepts</code>.
                  Difficulty auto-normalises to easy / medium / hard. Multiple companies separated by <code>,</code> <code>;</code> or <code>|</code>.
                </p>
              </div>

              <div
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleSheetFile(f);
                }}
                className="border-2 border-dashed border-border rounded-xl p-10 text-center cursor-pointer hover:border-primary/50 transition-colors"
              >
                <FileSpreadsheet className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                <p className="text-sm text-foreground font-medium">Drop your CSV here or click to browse</p>
                <p className="text-xs text-muted-foreground mt-1">Compatible with Striver, Love Babbar, NeetCode sheets, etc.</p>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSheetFile(f);
                    e.target.value = "";
                  }}
                />
              </div>

              <div className="text-xs text-muted-foreground">
                <p className="font-medium text-foreground mb-1">Example row:</p>
                <pre className="bg-muted/30 rounded p-2 overflow-x-auto">title,difficulty,topic,companies{"\n"}Two Sum,easy,arrays,"Google,Amazon"</pre>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="glass-card border-white/5">
            <CardContent className="p-5 space-y-3">
              <div>
                <Label className="text-sm text-foreground">JSON payload (object or array)</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Required fields per question: <code>title, description, difficulty, topic</code>. Optional:{" "}
                  <code>pattern, companyTags, constraints, examples, testCases, hints, expectedConcepts, starterCode</code>.
                </p>
              </div>
              <Textarea
                value={json}
                onChange={(e) => setJson(e.target.value)}
                spellCheck={false}
                placeholder='Paste JSON here…'
                className="font-mono text-xs h-[420px] bg-[#0a0a0f] border-white/10"
              />
              <div className="flex gap-2 justify-end">
                <Button variant="outline" size="sm" onClick={() => setJson("")}>Clear</Button>
                <Button size="sm" className="gradient-brand text-white" onClick={handleImport} disabled={!json.trim()}>
                  <Upload className="h-4 w-4 mr-1.5" /> Import
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}