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
  RefreshCw,
  Search,
  ShieldCheck,
  Target,
  TrendingUp,
  Upload,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { ResumeAPI } from "@/lib/api/resume";
import { useAuth } from "@/contexts/AuthContext";

interface ATSResult {
  score: number;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
  keywords_found: string[];
  keywords_missing: string[];
  formatting_issues: string[];
  overall_summary: string;
  section_scores: {
    contact: number;
    experience: number;
    skills: number;
    education: number;
    formatting: number;
  };
}

const roleKeywordBank: Record<string, string[]> = {
  frontend: ["react", "typescript", "javascript", "html", "css", "tailwind", "redux", "vite", "responsive", "ui"],
  backend: ["node", "api", "sql", "postgres", "express", "auth", "redis", "docker", "testing", "microservices"],
  data: ["python", "sql", "pandas", "machine learning", "statistics", "dashboard", "analysis", "tableau", "power bi", "etl"],
  product: ["roadmap", "stakeholders", "metrics", "experiments", "prioritization", "strategy", "user research", "launch", "kpi", "backlog"],
  design: ["figma", "prototype", "design system", "wireframe", "ux", "ui", "research", "accessibility", "journey", "visual design"],
};

const universalKeywords = ["leadership", "communication", "collaboration", "problem solving", "agile", "testing", "performance", "impact"];
const actionVerbs = ["built", "led", "improved", "created", "delivered", "designed", "optimized", "increased", "reduced", "launched"];

const normalize = (value: string) => value.toLowerCase();

const pickRoleKeywords = (role: string) => {
  const normalized = normalize(role);
  if (normalized.includes("front")) return roleKeywordBank.frontend;
  if (normalized.includes("back")) return roleKeywordBank.backend;
  if (normalized.includes("data") || normalized.includes("analyst") || normalized.includes("scientist")) return roleKeywordBank.data;
  if (normalized.includes("product")) return roleKeywordBank.product;
  if (normalized.includes("design") || normalized.includes("ux") || normalized.includes("ui")) return roleKeywordBank.design;
  return [...roleKeywordBank.frontend.slice(0, 5), ...universalKeywords.slice(0, 3)];
};

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

const ResumeATS = () => {
  const [resumeText, setResumeText] = useState("");
  const [fileName, setFileName] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<ATSResult | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [targetRole, setTargetRole] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { user } = useAuth();

  const persist = (a: ATSResult, name: string) => {
    if (!user) return;
    ResumeAPI.create({
      userId: user._id,
      fileName: name,
      atsScore: a.score,
      formattingScore: a.section_scores?.formatting ?? 0,
      keywordScore: Math.round(((a.keywords_found?.length ?? 0) / Math.max(1, (a.keywords_found?.length ?? 0) + (a.keywords_missing?.length ?? 0))) * 100),
      projectScore: a.section_scores?.experience ?? 0,
      experienceScore: a.section_scores?.experience ?? 0,
      missingKeywords: a.keywords_missing ?? [],
      suggestions: a.suggestions ?? [],
    });
  };

  const extractTextFromFile = async (file: File): Promise<string> => {
    if (file.type === "text/plain" || file.name.endsWith(".txt")) {
      return file.text();
    }

    if (file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || file.name.endsWith(".docx")) {
      const mammoth = await import("mammoth/mammoth.browser");
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value;
    }

    if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
      const pdfjsLib = await import("pdfjs-dist");
      const pdfjs = pdfjsLib as unknown as {
        version: string;
        GlobalWorkerOptions: { workerSrc: string };
        getDocument: (options: { data: ArrayBuffer }) => { promise: Promise<any> };
      };
      pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      let text = "";
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        text += `${content.items.map((item: any) => item.str || "").join(" ")}\n`;
      }
      return text;
    }

    throw new Error("Please upload a PDF, DOCX, or TXT file.");
  };

  const analyzeResume = (text: string): ATSResult => {
    const lower = normalize(text);
    const roleKeywords = pickRoleKeywords(targetRole);
    const targetKeywords = [...roleKeywords, ...universalKeywords];
    const keywordsFound = targetKeywords.filter((keyword, index) => lower.includes(keyword) && targetKeywords.indexOf(keyword) === index);
    const keywordsMissing = targetKeywords.filter((keyword, index) => !lower.includes(keyword) && targetKeywords.indexOf(keyword) === index).slice(0, 8);

    const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text);
    const hasPhone = /(\+?\d[\d\s().-]{7,}\d)/.test(text);
    const hasLinkedIn = /linkedin/i.test(text);
    const hasPortfolio = /(github|portfolio|behance|dribbble|website)/i.test(text);
    const hasEducationSection = /education|university|college|bachelor|master/i.test(lower);
    const hasExperienceSection = /experience|employment|work history|professional experience/i.test(lower);
    const hasSkillsSection = /skills|tech stack|tools|technologies/i.test(lower);
    const bulletCount = (text.match(/[•●▪◦\-]\s/g) || []).length;
    const metricsCount = (text.match(/\b\d+%|\$\d+[kKmM]?|\b\d+\+|\b\d+ years?\b/g) || []).length;
    const actionVerbCount = actionVerbs.filter((verb) => lower.includes(verb)).length;
    const lineCount = text.split(/\n+/).filter(Boolean).length;
    const denseParagraphs = text.split("\n").filter((line) => line.length > 180).length;

    const section_scores = {
      contact: clamp((hasEmail ? 30 : 0) + (hasPhone ? 25 : 0) + (hasLinkedIn ? 20 : 0) + (hasPortfolio ? 15 : 0) + (lineCount > 3 ? 10 : 0)),
      experience: clamp((hasExperienceSection ? 30 : 0) + Math.min(metricsCount * 12, 35) + Math.min(actionVerbCount * 7, 25) + (bulletCount >= 4 ? 10 : 0)),
      skills: clamp((hasSkillsSection ? 25 : 0) + Math.min(keywordsFound.length * 8, 55) + (targetRole.trim() ? 10 : 0)),
      education: clamp((hasEducationSection ? 70 : 25) + (/certification|course|bootcamp/i.test(lower) ? 15 : 0)),
      formatting: clamp(80 - denseParagraphs * 15 + (bulletCount >= 4 ? 10 : 0) + (lineCount >= 8 ? 10 : 0)),
    };

    const score = clamp(
      section_scores.contact * 0.18 +
        section_scores.experience * 0.32 +
        section_scores.skills * 0.24 +
        section_scores.education * 0.12 +
        section_scores.formatting * 0.14,
    );

    const strengths: string[] = [];
    const weaknesses: string[] = [];
    const suggestions: string[] = [];
    const formatting_issues: string[] = [];

    if (section_scores.contact >= 75) strengths.push("Strong contact section with recruiter-friendly details.");
    else weaknesses.push("Contact details are incomplete or hard for ATS systems to parse.");

    if (metricsCount >= 2) strengths.push("Experience includes measurable outcomes, which is excellent for ATS and recruiters.");
    else weaknesses.push("Work history needs more quantified impact such as percentages, revenue, scale, or time saved.");

    if (keywordsFound.length >= 5) strengths.push("Good role-relevant keyword coverage for ATS matching.");
    else weaknesses.push("Keyword coverage is thin for the target role.");

    if (bulletCount >= 4) strengths.push("Bullet formatting is scannable and ATS-friendly.");
    else weaknesses.push("Resume could be easier to scan with clearer bullet points.");

    if (!hasLinkedIn && !hasPortfolio) formatting_issues.push("Consider adding LinkedIn, GitHub, portfolio, or website links.");
    if (denseParagraphs > 0) formatting_issues.push("Some lines are too long and may reduce readability.");
    if (!hasSkillsSection) formatting_issues.push("A dedicated skills or tools section is missing.");
    if (!hasExperienceSection) formatting_issues.push("The experience section heading is missing or unclear.");

    suggestions.push("Add 3-5 bullet points per recent role using action verbs plus measurable impact.");
    suggestions.push("Mirror the exact keywords from the job description where they are genuinely accurate.");
    if (!hasSkillsSection) suggestions.push("Create a clear skills section with technical tools, frameworks, and domain knowledge.");
    if (!hasLinkedIn) suggestions.push("Add a LinkedIn profile link near the top of the resume.");
    if (!hasPortfolio && /front|design|developer|engineer/i.test(targetRole || text)) suggestions.push("Include a GitHub or portfolio link so recruiters can validate your work quickly.");
    if (metricsCount < 2) suggestions.push("Rewrite achievements with numbers like conversion uplift, response time, revenue, users, or cost savings.");
    if (!hasEducationSection) suggestions.push("Add an education section or relevant certifications if applicable.");

    const summaryLead = score >= 85 ? "This resume is strong and already ATS-friendly." : score >= 70 ? "This resume has a solid base but needs sharper optimization." : "This resume needs clearer ATS optimization to compete better.";
    const summaryRole = targetRole.trim() ? ` It was reviewed against the ${targetRole.trim()} role.` : " It was reviewed using general ATS best practices.";
    const summaryFocus = keywordsMissing.length ? ` The biggest opportunity is adding missing keywords like ${keywordsMissing.slice(0, 3).join(", ")}.` : " Keyword coverage is already in a healthy range.";

    return {
      score,
      strengths: strengths.slice(0, 4),
      weaknesses: weaknesses.slice(0, 4),
      suggestions: suggestions.slice(0, 6),
      keywords_found: keywordsFound.slice(0, 10),
      keywords_missing: keywordsMissing,
      formatting_issues: formatting_issues.length ? formatting_issues : ["No major formatting issues detected in the extracted text."],
      overall_summary: `${summaryLead}${summaryRole}${summaryFocus}`,
      section_scores,
    };
  };

  const handleFile = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "File Too Large", description: "Maximum 10MB allowed.", variant: "destructive" });
      return;
    }

    setFileName(file.name);
    setResult(null);
    setIsAnalyzing(true);

    try {
      const text = await extractTextFromFile(file);
      if (!text.trim() || text.trim().length < 50) {
        throw new Error("Could not extract enough readable text from this file.");
      }
      setResumeText(text);
      const analysis = analyzeResume(text);
      setResult(analysis);
      persist(analysis, file.name);
      toast({ title: "Analysis Complete", description: `ATS Score: ${analysis.score}/100` });
    } catch (error: any) {
      toast({ title: "Analysis Failed", description: error.message || "Please try a different file.", variant: "destructive" });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const getScoreLabel = (score: number) => {
    if (score >= 90) return "Outstanding";
    if (score >= 75) return "Strong";
    if (score >= 60) return "Average";
    if (score >= 40) return "Needs Work";
    return "Critical Issues";
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) await handleFile(file);
  };

  const reAnalyze = async () => {
    if (!resumeText) return;
    setIsAnalyzing(true);
    try {
      const analysis = analyzeResume(resumeText);
      setResult(analysis);
      persist(analysis, fileName || "Untitled");
      toast({ title: "Re-analysis Complete", description: `ATS Score: ${analysis.score}/100` });
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[hsl(224,71%,4%)]">
      <div className="relative z-10 bg-white/[0.03] backdrop-blur-xl border-b border-white/[0.06] px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/">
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
                <span className="text-white/40 text-xs">Recovered project version</span>
              </div>
            </div>
          </div>
          {fileName && (
            <Button size="sm" onClick={reAnalyze} disabled={isAnalyzing} className="bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-500 text-white border-0 hover:opacity-90 shadow-lg shadow-pink-500/20">
              <RefreshCw className={`h-4 w-4 mr-1.5 ${isAnalyzing ? "animate-spin" : ""}`} /> Re-analyze
            </Button>
          )}
        </div>
      </div>

      <div className="relative z-10 max-w-6xl mx-auto p-4 md:p-6 space-y-6">
        {!result && !isAnalyzing && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="pt-8">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-2 glass rounded-full px-5 py-2 mb-5 text-sm">
                <Award className="h-4 w-4 text-pink-400" />
                <span className="text-white/70">Local ATS analysis with safe fallback logic</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-black text-white mb-3">
                Resume <span className="bg-gradient-to-r from-rose-400 via-pink-400 to-fuchsia-400 bg-clip-text text-transparent">ATS Scanner</span>
              </h1>
              <p className="text-white/50 text-lg max-w-xl mx-auto mb-6">
                Upload your resume to score structure, keywords, formatting, and role fit.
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
                <p className="text-white/40 mb-6 text-sm">PDF, DOCX, or TXT • Max 10MB</p>
                <Button size="lg" className="bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-500 text-white border-0 px-10 py-6 text-base font-bold shadow-2xl shadow-pink-500/30 hover:shadow-pink-500/50 hover:scale-105 transition-all rounded-2xl">
                  <Upload className="h-5 w-5 mr-2" /> Choose File
                </Button>
                <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt" onChange={handleUpload} className="hidden" />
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
                  <h3 className="text-xl font-bold text-white mb-3">Analyzing Resume</h3>
                  <p className="text-white/50 text-center">Scoring keywords, structure, formatting, and role match.</p>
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
                    <p className="text-5xl font-black mb-2">{result.score}</p>
                    <p className="text-xl font-semibold mb-2">{getScoreLabel(result.score)}</p>
                    <p className="text-sm opacity-90 max-w-xl">{result.overall_summary}</p>
                    <div className="flex items-center gap-2 mt-4 justify-center md:justify-start flex-wrap">
                      <Badge className="bg-white/15 text-white border-white/20">{fileName}</Badge>
                      {targetRole.trim() && <Badge className="bg-white/15 text-white border-white/20">{targetRole.trim()}</Badge>}
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="bg-white/[0.03] backdrop-blur-xl border-white/10">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2"><BarChart3 className="h-4 w-4 text-pink-400" /> Section Scores</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                {Object.entries(result.section_scores).map(([label, score]) => (
                  <div key={label} className="rounded-xl bg-white/[0.04] p-4 border border-white/10">
                    <div className="flex items-center justify-between mb-2 text-sm text-white/70 capitalize">
                      <span>{label}</span>
                      <span>{score}</span>
                    </div>
                    <Progress value={score} className="h-2" />
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <Card className="bg-white/[0.03] backdrop-blur-xl border-emerald-500/10">
                <CardHeader><CardTitle className="text-emerald-400 flex items-center gap-2"><CheckCircle className="h-4 w-4" /> Strengths</CardTitle></CardHeader>
                <CardContent className="space-y-3">{result.strengths.map((item) => <div key={item} className="text-white/80 text-sm">• {item}</div>)}</CardContent>
              </Card>
              <Card className="bg-white/[0.03] backdrop-blur-xl border-rose-500/10">
                <CardHeader><CardTitle className="text-rose-400 flex items-center gap-2"><XCircle className="h-4 w-4" /> Weaknesses</CardTitle></CardHeader>
                <CardContent className="space-y-3">{result.weaknesses.map((item) => <div key={item} className="text-white/80 text-sm">• {item}</div>)}</CardContent>
              </Card>
              <Card className="bg-white/[0.03] backdrop-blur-xl border-amber-500/10">
                <CardHeader><CardTitle className="text-amber-300 flex items-center gap-2"><Lightbulb className="h-4 w-4" /> Suggestions</CardTitle></CardHeader>
                <CardContent className="space-y-3">{result.suggestions.map((item) => <div key={item} className="text-white/80 text-sm">• {item}</div>)}</CardContent>
              </Card>
              <Card className="bg-white/[0.03] backdrop-blur-xl border-cyan-500/10">
                <CardHeader><CardTitle className="text-cyan-300 flex items-center gap-2"><Search className="h-4 w-4" /> Keywords</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="text-white text-sm font-medium mb-2">Found</div>
                    <div className="flex flex-wrap gap-2">{result.keywords_found.map((item) => <Badge key={item} className="bg-emerald-500/10 text-emerald-300 border-emerald-500/20">{item}</Badge>)}</div>
                  </div>
                  <div>
                    <div className="text-white text-sm font-medium mb-2">Missing</div>
                    <div className="flex flex-wrap gap-2">{result.keywords_missing.map((item) => <Badge key={item} className="bg-rose-500/10 text-rose-300 border-rose-500/20">{item}</Badge>)}</div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="bg-white/[0.03] backdrop-blur-xl border-white/10">
              <CardHeader><CardTitle className="text-white flex items-center gap-2"><FileText className="h-4 w-4 text-pink-400" /> Formatting Notes</CardTitle></CardHeader>
              <CardContent className="space-y-2">{result.formatting_issues.map((item) => <div key={item} className="text-white/75 text-sm">• {item}</div>)}</CardContent>
            </Card>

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
};

export default ResumeATS;
