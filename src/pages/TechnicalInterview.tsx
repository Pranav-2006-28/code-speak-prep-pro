import { useState, useRef, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Mic, Square, Volume2, ChevronRight, Type, Brain, ArrowLeft, Play, Pause, RotateCcw, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { transcribeAudio, scoreAnswer, type AnswerScores } from "@/lib/google";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import { InterviewsAPI } from "@/lib/api/interviews";
import { useAuth } from "@/contexts/AuthContext";
import VoiceWaveform from "@/components/VoiceWaveform";

const ROLE_BANK: Record<string, string[]> = {
  "Frontend Engineer": [
    "Explain the difference between let, const, and var in JavaScript.",
    "How does the React virtual DOM work and why is it useful?",
    "Describe how you would optimize the performance of a slow React page.",
    "What is the difference between controlled and uncontrolled components?",
    "Explain event bubbling, capturing, and delegation.",
    "How would you implement debouncing and throttling? When would you use each?",
    "What are CSS specificity and cascade? Walk me through a resolution example.",
    "How do you handle accessibility (a11y) in a web app?",
    "Explain how useEffect works and common pitfalls.",
    "How would you architect a large-scale React application?",
  ],
  "Backend Engineer": [
    "Explain the difference between SQL and NoSQL databases with real examples.",
    "How does indexing work in databases, and when can it hurt performance?",
    "Explain REST vs GraphQL vs gRPC and trade-offs.",
    "How would you design a rate limiter?",
    "What is idempotency and why is it critical in APIs?",
    "Explain optimistic vs pessimistic locking.",
    "Walk through how you would debug a slow endpoint in production.",
    "How would you handle authentication and authorization in a microservice architecture?",
    "Explain database transactions and ACID properties.",
    "How does horizontal scaling differ from vertical scaling?",
  ],
  "Full-Stack Engineer": [
    "Walk me through the lifecycle of an HTTP request from browser to database and back.",
    "How would you design a URL shortener like bit.ly?",
    "How do you handle authentication end-to-end (JWT, cookies, refresh)?",
    "Explain CORS and how to configure it safely.",
    "How do you approach optimistic UI updates with server errors?",
    "Explain server-side rendering vs static generation vs client rendering.",
    "How would you design an infinite scroll feed?",
    "Describe how you would deploy a full-stack app with zero downtime.",
    "How do you handle file uploads securely?",
    "Explain how WebSockets differ from long polling.",
  ],
  "Data Scientist": [
    "Explain bias vs variance and how to control them.",
    "What is the difference between supervised, unsupervised, and reinforcement learning?",
    "Explain precision, recall, F1, and when each matters.",
    "How would you handle a dataset with severe class imbalance?",
    "Explain gradient descent and its variants.",
    "Describe how a decision tree makes splits.",
    "What is regularization? Explain L1 vs L2.",
    "How would you validate a machine learning model in production?",
    "Explain the curse of dimensionality.",
    "Walk me through a project you're most proud of and what went wrong.",
  ],
  "DevOps / SRE": [
    "Explain the difference between containers and virtual machines.",
    "How does Kubernetes handle scheduling and self-healing?",
    "Walk through a blue/green vs canary deployment strategy.",
    "How would you set up observability for a new microservice?",
    "Explain infrastructure as code and its benefits.",
    "How do you handle secret management in CI/CD?",
    "What are SLIs, SLOs and SLAs?",
    "How would you debug a production outage?",
    "Explain how DNS works.",
    "How do you approach cost optimization on cloud platforms?",
  ],
  "Mobile Engineer": [
    "Compare native vs React Native vs Flutter for a new app.",
    "How do you handle offline-first data sync?",
    "Explain the mobile app release process (App Store / Play Store).",
    "How would you profile and reduce app startup time?",
    "Explain memory management on iOS or Android.",
    "How do you handle push notifications end-to-end?",
    "Describe how you'd secure sensitive data on a mobile device.",
    "How do you test on multiple screen sizes and OS versions?",
    "Explain your approach to state management in mobile apps.",
    "How do you keep an app performant on low-end devices?",
  ],
};

const TECH_KEYWORDS = /\b(algorithm|complexity|O\(|time|space|api|database|index|cache|scal|latency|throughput|async|thread|memory|state|component|render|http|https|json|schema|hash|tree|graph|stack|queue|heap|token|jwt|oauth|deploy|docker|kubernetes|test|unit|integration|mutex|lock|transaction)\b/gi;

export default function TechnicalInterview() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [role, setRole] = useState<string>(user?.targetRole && ROLE_BANK[user.targetRole] ? user.targetRole : "Frontend Engineer");
  const [customRole, setCustomRole] = useState("");
  const questions = useMemo(() => ROLE_BANK[role] ?? ROLE_BANK["Frontend Engineer"], [role]);
  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [typed, setTyped] = useState("");
  const [loading, setLoading] = useState(false);
  const [scores, setScores] = useState<(AnswerScores & { technical: number }) | null>(null);
  const [feedback, setFeedback] = useState("");
  const [answers, setAnswers] = useState<{ question: string; answer: string; score: number; feedback: string; scores: AnswerScores & { technical: number } }[]>([]);
  const [saved, setSaved] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (recRef.current && recRef.current.state !== "inactive") {
        recRef.current.stop();
        recRef.current.stream.getTracks().forEach((t) => t.stop());
      }
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scoreTech = (text: string) => {
    const base = scoreAnswer("", text);
    const hits = (text.match(TECH_KEYWORDS) ?? []).length;
    const technical = Math.min(100, 40 + hits * 8 + (text.length > 200 ? 15 : 0));
    const overall = Math.round(base.overall * 0.6 + technical * 0.4);
    return { ...base, technical, overall };
  };

  const buildFeedback = (text: string, s: AnswerScores & { technical: number }) => {
    const bits: string[] = [];
    if (s.technical < 55) bits.push("Add more concrete technical terminology, trade-offs, and complexity analysis.");
    else bits.push("Solid technical depth — keep grounding answers in specifics.");
    if (text.length < 150) bits.push("Extend the answer with an example or a short walk-through.");
    if (s.confidence < 70) bits.push("Reduce filler words and pause instead — it reads more confident.");
    if (s.communication < 65) bits.push("Structure the answer: state the concept, give an example, then a trade-off.");
    return bits.join(" ");
  };

  const analyze = async (text: string) => {
    setTranscript(text);
    const s = scoreTech(text);
    setScores(s);
    setFeedback(buildFeedback(text, s));
    toast({ title: "Analyzed", description: `Score ${s.overall}/100 · Tech ${s.technical}/100` });
  };

  const startRec = async () => {
    // reset any previous take
    if (audioUrl) { URL.revokeObjectURL(audioUrl); setAudioUrl(null); }
    setAudioBlob(null); setTranscript(""); setFeedback(""); setScores(null); setElapsed(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicStream(stream);
      let rec: MediaRecorder;
      try { rec = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" }); }
      catch { rec = new MediaRecorder(stream); }
      recRef.current = rec;
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
      };
      rec.start();
      setIsRecording(true);
      timerRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    } catch {
      toast({ title: "Mic error", description: "Allow microphone access.", variant: "destructive" });
    }
  };

  const stopRec = () => {
    if (recRef.current && isRecording) {
      recRef.current.stop();
      setIsRecording(false);
      recRef.current.stream.getTracks().forEach((t) => t.stop());
    }
    setMicStream(null);
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) audioRef.current.pause();
    else audioRef.current.play();
  };

  const reRecord = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null); setAudioBlob(null); setElapsed(0);
    setTranscript(""); setFeedback(""); setScores(null);
  };

  const submitRecording = async () => {
    if (!audioBlob) return;
    setLoading(true);
    try { await analyze(await transcribeAudio(audioBlob)); }
    finally { setLoading(false); }
  };

  const submitTyped = async () => {
    if (typed.trim().length < 10) {
      toast({ title: "Add more detail", variant: "destructive" });
      return;
    }
    setLoading(true);
    try { await analyze(typed); } finally { setLoading(false); }
  };

  const next = () => {
    if (!scores) return;
    setAnswers((prev) => [...prev, { question: questions[current], answer: transcript, score: scores.overall, feedback, scores }]);
    if (current < questions.length - 1) {
      setCurrent((c) => c + 1);
      setTranscript(""); setFeedback(""); setScores(null); setTyped("");
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(null); setAudioBlob(null); setElapsed(0);
    }
  };

  const finish = () => {
    if (!user || !scores) return;
    const final = [...answers, { question: questions[current], answer: transcript, score: scores.overall, feedback, scores }];
    const avg = (k: keyof (AnswerScores & { technical: number })) =>
      Math.round(final.reduce((a, b) => a + (b.scores[k] as number), 0) / final.length);
    const overall = avg("overall");
    InterviewsAPI.create({
      userId: user._id,
      type: "technical",
      role,
      questions: final.map((f) => ({ question: f.question, answer: f.answer, score: f.score, feedback: f.feedback })),
      scores: {
        confidence: avg("confidence"),
        communication: avg("communication"),
        grammar: avg("grammar"),
        vocabulary: avg("vocabulary"),
        professionalism: avg("professionalism"),
        technical: avg("technical"),
      },
      overallScore: overall,
    });
    setAnswers(final);
    setSaved(true);
    toast({ title: "🎉 Session saved", description: `Overall ${overall}/100` });
  };

  const reset = () => {
    setStarted(false); setCurrent(0); setTranscript(""); setFeedback(""); setScores(null);
    setAnswers([]); setTyped(""); setSaved(false);
  };

  const speak = (q: string) => { const u = new SpeechSynthesisUtterance(q); u.rate = 0.9; speechSynthesis.speak(u); };
  const progress = ((current + (feedback ? 1 : 0)) / questions.length) * 100;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="border-b border-border bg-card px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/dashboard"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1" />Dashboard</Button></Link>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 gradient-brand rounded-lg flex items-center justify-center"><Brain className="h-4 w-4" /></div>
              <span className="font-bold">Technical Interview</span>
            </div>
          </div>
          {started && <Badge variant="outline" className="text-xs">Q{current + 1}/{questions.length} · {role}</Badge>}
        </div>
      </div>

      <div className="max-w-5xl mx-auto p-4">
        {!started ? (
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="max-w-lg mx-auto mt-10">
            <Card>
              <CardHeader className="text-center">
                <div className="w-16 h-16 gradient-brand rounded-2xl flex items-center justify-center mx-auto mb-3"><Brain className="h-8 w-8" /></div>
                <CardTitle className="text-2xl">Role-based Technical Interview</CardTitle>
                <p className="text-sm text-muted-foreground mt-1">AI generates questions for your role, you record or type answers, and get scored on technical depth & communication.</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Pick your target role</Label>
                  <Select value={role} onValueChange={(v) => setRole(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.keys(ROLE_BANK).map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Or type a custom role (uses Full-Stack question bank)</Label>
                  <Input value={customRole} onChange={(e) => setCustomRole(e.target.value)} placeholder="e.g. ML Platform Engineer" />
                </div>
                <Button size="lg" className="w-full gradient-brand font-semibold" onClick={() => {
                  if (customRole.trim()) setRole("Full-Stack Engineer");
                  setStarted(true);
                }}>Start Interview</Button>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            <Card>
              <CardContent className="py-3 px-4 flex items-center gap-3">
                <span className="text-xs font-semibold">Progress</span>
                <Progress value={progress} className="flex-1 h-2" />
                <span className="text-xs text-muted-foreground">{Math.round(progress)}%</span>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">Question {current + 1}</CardTitle>
                    <Button variant="ghost" size="sm" onClick={() => speak(questions[current])}><Volume2 className="h-4 w-4 mr-1" />Listen</Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="bg-muted rounded-xl p-4 border border-border">
                    <p className="text-base font-medium">{questions[current]}</p>
                  </div>
                  <div className="flex flex-col items-center gap-3">
                    {!isRecording && !audioUrl && (
                      <Button onClick={startRec} disabled={loading} size="lg" className="gradient-brand font-semibold">
                        <Mic className="h-5 w-5 mr-2" />Record answer
                      </Button>
                    )}
                    {isRecording && (
                      <>
                        <div className="w-full space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 bg-destructive rounded-full animate-pulse" />
                              <span className="text-xs font-semibold text-destructive uppercase tracking-wide">Recording</span>
                            </div>
                            <span className="text-sm font-mono">
                              {String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}
                            </span>
                          </div>
                          <VoiceWaveform stream={micStream} active={isRecording} />
                        </div>
                        <Button onClick={stopRec} size="lg" variant="destructive">
                          <Square className="h-5 w-5 mr-2" />Stop recording
                        </Button>
                      </>
                    )}
                    {!isRecording && audioUrl && (
                      <div className="w-full space-y-3">
                        <div className="rounded-xl border border-border bg-muted/40 p-3 flex items-center gap-3">
                          <Button size="icon" variant="secondary" onClick={togglePlay} className="shrink-0">
                            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          </Button>
                          <audio
                            ref={audioRef}
                            src={audioUrl}
                            controls
                            className="flex-1 h-9"
                            onPlay={() => setIsPlaying(true)}
                            onPause={() => setIsPlaying(false)}
                            onEnded={() => setIsPlaying(false)}
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button onClick={reRecord} variant="outline" className="flex-1" disabled={loading}>
                            <RotateCcw className="h-4 w-4 mr-2" />Re-record
                          </Button>
                          <Button onClick={submitRecording} disabled={loading || !!feedback} className="flex-1 gradient-brand font-semibold">
                            <Sparkles className="h-4 w-4 mr-2" />
                            {feedback ? "Analyzed" : "Submit for AI analysis"}
                          </Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground text-center">
                          Listen back to your take. Re-record until you're happy, then submit for AI feedback.
                        </p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-lg">Response & AI feedback</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  {loading && (
                    <div className="text-center py-8">
                      <div className="animate-spin w-10 h-10 border-4 border-primary border-t-transparent rounded-full mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground">Analyzing…</p>
                    </div>
                  )}
                  {transcript && (
                    <div>
                      <h4 className="text-sm font-semibold mb-1.5">Your Response</h4>
                      <div className="bg-muted rounded-xl p-3 text-sm">{transcript}</div>
                    </div>
                  )}
                  {feedback && (
                    <div>
                      <h4 className="text-sm font-semibold mb-1.5">Where to improve</h4>
                      <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 text-sm">{feedback}</div>
                    </div>
                  )}
                  {scores && (
                    <div className="grid grid-cols-3 gap-2 pt-2">
                      {(["technical","communication","confidence"] as const).map((k) => (
                        <div key={k} className="rounded-lg border border-border p-2 text-center">
                          <div className="text-[10px] uppercase text-muted-foreground">{k}</div>
                          <div className="text-lg font-bold">{scores[k]}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {feedback && current < questions.length - 1 && (
                    <Button onClick={next} className="w-full gradient-brand font-semibold">Next Question <ChevronRight className="h-4 w-4 ml-1" /></Button>
                  )}
                  {current === questions.length - 1 && feedback && !saved && (
                    <Button onClick={finish} className="w-full gradient-brand font-semibold">Finish & Save</Button>
                  )}
                  {saved && (
                    <div className="text-center py-3 space-y-2">
                      <p className="text-primary font-bold">Saved to your readiness</p>
                      <Button onClick={reset} variant="outline">Start new interview</Button>
                    </div>
                  )}
                  {!loading && !transcript && !feedback && (
                    <div className="space-y-2">
                      <div className="text-center text-muted-foreground text-xs flex items-center justify-center gap-2"><Type className="h-3.5 w-3.5" />Prefer typing? Write below.</div>
                      <Textarea value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type your answer…" rows={6} />
                      <Button onClick={submitTyped} variant="secondary" className="w-full">Analyze typed answer</Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {answers.length > 0 && (
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Session so far</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {answers.map((a, i) => (
                    <div key={i} className="flex items-start gap-3 text-sm border-b border-border pb-2 last:border-0">
                      <Badge variant="outline" className="shrink-0">Q{i + 1}</Badge>
                      <div className="flex-1 text-muted-foreground line-clamp-1">{a.question}</div>
                      <Badge className="gradient-brand border-0">{a.score}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}