import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Award,
  BarChart3,
  Briefcase,
  CheckCircle,
  FileText,
  Lightbulb,
  Search,
  ShieldCheck,
  Target,
  TrendingUp,
  Upload,
  RefreshCw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { ResumeAPI } from "@/lib/api/resume";
import type { ResumeAnalysis } from "@/types";

const getScoreLabel = (score: number) => {
  if (score >= 90) return "Outstanding";
  if (score >= 75) return "Strong";
  if (score >= 60) return "Average";
  if (score >= 40) return "Needs Work";
  return "Critical Issues";
};

export default function ResumeATS() {
  const [fileName, setFileName] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<(ResumeAnalysis & { scoringMode?: "ai" | "heuristic" }) | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [targetRole, setTargetRole] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      toast({ title: "Invalid File", description: "Only PDF resumes are supported.", variant: "destructive" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "File Too Large", description: "Maximum 10MB allowed.", variant: "destructive" });
      return;
    }

    setFileName(file.name);
    setResult(null);
    setIsAnalyzing(true);

    try {
      const formData = new FormData();
      formData.append("resume", file);
      if (targetRole.trim()) {
        formData.append("targetRole", targetRole.trim());
      }
      
      const analysis = await ResumeAPI.analyze(formData);
      setResult(analysis);
      toast({ title: "Analysis Complete", description: `ATS Score: ${analysis.atsScore}/100` });
    } catch (error: any) {
      toast({ title: "Analysis Failed", description: error.message || "Please try a different file.", variant: "destructive" });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) await handleFile(file);
    event.target.value = "";
  };

  return (
    <div className="min-h-screen bg-[hsl(224,71%,4%)]">
      <div className="relative z-10 bg-white/[0.03] backdrop-blur-xl border-b border-white/[0.06] px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/dashboard">
              <Button variant="ghost" size="sm" className="text-white/60 hover:text-white hover:bg-white/10">
                <ArrowLeft className="h-4 w-4 mr-1" /> Home
              </Button>
            </Link>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-pink-500/30">
                <ShieldCheck className="h-5 w-5 text-white" />
              </div>
              <div>
                <span className="font-bold text-white text-lg block leading-tight">ATS Resume Scanner</span>
                <span className="text-white/40 text-xs">Live Cloud Integration</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 max-w-6xl mx-auto p-4 md:p-6 space-y-6">
        {!result && !isAnalyzing && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="pt-8">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-2 glass rounded-full px-5 py-2 mb-5 text-sm">
                <Award className="h-4 w-4 text-pink-400" />
                <span className="text-white/70">Powered by Gemini AI</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-black text-white mb-3">
                Resume <span className="bg-gradient-to-r from-rose-400 via-pink-400 to-fuchsia-400 bg-clip-text text-transparent">ATS Scanner</span>
              </h1>
              <p className="text-white/50 text-lg max-w-xl mx-auto mb-6">
                Upload your resume (PDF) to score structure, keywords, and get AI rewrites for your bullet points.
              </p>
            </div>

            <div className="max-w-md mx-auto mb-8">
              <label className="text-white/60 text-sm font-medium mb-2 flex items-center gap-2 justify-center">
                <Briefcase className="h-4 w-4 text-pink-400" />
                Target Job Role
              </label>
              <Input
                value={targetRole}
                onChange={(event) => setTargetRole(event.target.value)}
                placeholder="e.g. Frontend Developer"
                className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30 text-center h-12 rounded-xl focus:border-pink-500/50 focus:ring-pink-500/20"
              />
            </div>

            <Card
              className={`border-2 transition-all duration-300 cursor-pointer bg-white/[0.03] backdrop-blur-xl max-w-2xl mx-auto ${dragActive ? "border-pink-400 shadow-2xl shadow-pink-500/20 scale-[1.02]" : "border-white/10 hover:border-pink-500/40 hover:shadow-xl hover:shadow-pink-500/10"}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={async (event) => {
                event.preventDefault();
                setDragActive(false);
                const file = event.dataTransfer.files?.[0];
                if (file) await handleFile(file);
              }}
            >
              <CardContent className="py-16 flex flex-col items-center justify-center text-center">
                <div className="w-28 h-28 rounded-3xl bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600 flex items-center justify-center mb-6 shadow-2xl shadow-pink-500/40">
                  <Upload className="h-14 w-14 text-white" />
                </div>
                <h2 className="text-2xl font-bold text-white mb-2">Drop Your Resume Here</h2>
                <p className="text-white/40 mb-6 text-sm">PDF format only • Max 10MB</p>
                <Button size="lg" className="bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-500 text-white border-0 px-10 py-6 text-base font-bold shadow-2xl shadow-pink-500/30 hover:shadow-pink-500/50 hover:scale-105 transition-all rounded-2xl">
                  <Upload className="h-5 w-5 mr-2" /> Choose File
                </Button>
                <input ref={fileInputRef} type="file" accept=".pdf" onChange={handleUpload} className="hidden" />
              </CardContent>
            </Card>
          </motion.div>
        )}

        <AnimatePresence>
          {isAnalyzing && (
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <Card className="bg-white/[0.03] backdrop-blur-xl border-white/10 max-w-lg mx-auto mt-12">
                <CardContent className="py-14 flex flex-col items-center justify-center">
                  <div className="w-16 h-16 border-4 border-pink-500/20 border-t-pink-500 rounded-full animate-spin mb-6" />
                  <h3 className="text-xl font-bold text-white mb-3">AI is Scanning</h3>
                  <p className="text-white/50 text-center">Uploading to Cloudinary, parsing PDF, and running Gemini AI analysis.</p>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {result && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            <Card className="overflow-hidden border-0 shadow-2xl">
              <div className="bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600 p-8 md:p-10 text-white relative overflow-hidden">
                <div className="relative z-10 flex flex-col md:flex-row items-center gap-8">
                  <div className="text-center md:text-left flex-1">
                    <p className="text-sm opacity-60 uppercase tracking-widest font-medium mb-1">ATS Compatibility</p>
                    <p className="text-5xl font-black mb-2">{result.atsScore}</p>
                    <p className="text-xl font-semibold mb-2">{getScoreLabel(result.atsScore)}</p>
                    <div className="flex items-center gap-2 mt-4 justify-center md:justify-start flex-wrap">
                      <Badge className="bg-white/15 text-white border-white/20">{fileName}</Badge>
                      {result.scoringMode && (
                        <Badge className="bg-white/15 text-white border-white/20">
                          {result.scoringMode === "ai" ? "Gemini AI Analysis" : "Heuristic Analysis"}
                        </Badge>
                      )}
                      {targetRole.trim() && <Badge className="bg-white/15 text-white border-white/20">{targetRole.trim()}</Badge>}
                      <Button variant="outline" size="sm" onClick={() => setResult(null)} className="ml-2 bg-transparent text-white border-white/30 hover:bg-white/10">
                         Scan Another Resume
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="bg-white/[0.03] backdrop-blur-xl border-white/10">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2"><BarChart3 className="h-4 w-4 text-pink-400" /> Section Scores</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: "Formatting", score: result.formattingScore },
                  { label: "Keywords", score: result.keywordScore },
                  { label: "Projects", score: result.projectScore },
                  { label: "Experience", score: result.experienceScore }
                ].map((s) => (
                  <div key={s.label} className="rounded-xl bg-white/[0.04] p-4 border border-white/10">
                    <div className="flex items-center justify-between mb-2 text-sm text-white/70 capitalize">
                      <span>{s.label}</span>
                      <span>{s.score}</span>
                    </div>
                    <Progress value={s.score} className="h-2" />
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <Card className="bg-white/[0.03] backdrop-blur-xl border-amber-500/10">
                <CardHeader><CardTitle className="text-amber-300 flex items-center gap-2"><Lightbulb className="h-4 w-4" /> AI Suggestions</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {result.suggestions?.map((item, i) => <div key={i} className="text-white/80 text-sm">• {item}</div>)}
                </CardContent>
              </Card>
              <Card className="bg-white/[0.03] backdrop-blur-xl border-cyan-500/10">
                <CardHeader><CardTitle className="text-cyan-300 flex items-center gap-2"><Search className="h-4 w-4" /> Missing Keywords</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {result.missingKeywords?.length > 0 ? (
                      result.missingKeywords.map((item, i) => <Badge key={i} className="bg-rose-500/10 text-rose-300 border-rose-500/20">{item}</Badge>)
                    ) : (
                      <div className="text-white/60 text-sm">No critical keywords missing!</div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {result.aiRewrites && result.aiRewrites.length > 0 && (
              <Card className="bg-white/[0.03] backdrop-blur-xl border-emerald-500/10">
                <CardHeader><CardTitle className="text-emerald-400 flex items-center gap-2"><CheckCircle className="h-4 w-4" /> AI Resume Rewrites</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                   {result.aiRewrites.map((rw, i) => (
                     <div key={i} className="bg-black/20 p-4 rounded-xl border border-white/5 space-y-2">
                       <div><span className="text-rose-400 text-xs uppercase font-bold tracking-wider mr-2">Original</span> <span className="text-white/60 text-sm">{rw.original}</span></div>
                       <div><span className="text-emerald-400 text-xs uppercase font-bold tracking-wider mr-2">Improved</span> <span className="text-white font-medium text-sm">{rw.improved}</span></div>
                     </div>
                   ))}
                </CardContent>
              </Card>
            )}

            <div className="grid grid-cols-3 gap-3">
              <Card className="bg-white/[0.03] backdrop-blur-xl border-white/10"><CardContent className="p-4 text-center"><Target className="h-5 w-5 text-pink-400 mx-auto mb-2" /><div className="text-white text-sm font-medium">Role Match</div></CardContent></Card>
              <Card className="bg-white/[0.03] backdrop-blur-xl border-white/10"><CardContent className="p-4 text-center"><TrendingUp className="h-5 w-5 text-cyan-400 mx-auto mb-2" /><div className="text-white text-sm font-medium">Actionable Score</div></CardContent></Card>
              <Card className="bg-white/[0.03] backdrop-blur-xl border-white/10"><CardContent className="p-4 text-center"><ShieldCheck className="h-5 w-5 text-emerald-400 mx-auto mb-2" /><div className="text-white text-sm font-medium">ATS Ready</div></CardContent></Card>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
