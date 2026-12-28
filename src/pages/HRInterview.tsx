import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, Mic, Square, Volume2, ChevronRight, Type, Play, Pause, RotateCcw, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import type { AnswerScores } from "@/lib/google"; // Keep type only
import { motion } from "framer-motion";
import { Textarea } from "@/components/ui/textarea";
import { InterviewsAPI } from "@/lib/api/interviews";
import { useAuth } from "@/contexts/AuthContext";
import VoiceWaveform from "@/components/VoiceWaveform";

const HRInterview = () => {
  const { user } = useAuth();
  const [isRecording, setIsRecording] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [scores, setScores] = useState<AnswerScores | null>(null);
  const [answers, setAnswers] = useState<{ question: string; answer: string; score: number; feedback: string; scores: AnswerScores }[]>([]);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [sessionSaved, setSessionSaved] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      }
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [hrQuestions, setHrQuestions] = useState<string[]>([]);

  useEffect(() => {
    InterviewsAPI.startHR()
      .then((data) => setHrQuestions(data.questions))
      .catch((err) => {
        toast({
          title: "Failed to load questions",
          description: err instanceof Error ? err.message : "Could not reach backend",
          variant: "destructive",
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startRecording = async () => {
    if (audioUrl) { URL.revokeObjectURL(audioUrl); setAudioUrl(null); }
    setAudioBlob(null); setTranscript(""); setFeedback(""); setScores(null); setElapsed(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicStream(stream);
      let mediaRecorder: MediaRecorder;
      try { mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' }); }
      catch { mediaRecorder = new MediaRecorder(stream); }
      mediaRecorderRef.current = mediaRecorder;
      const chunks: BlobPart[] = [];
      mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
      };
      mediaRecorder.start();
      setIsRecording(true);
      timerRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000);
      toast({ title: "🎙️ Recording...", description: "Speak clearly into your microphone" });
    } catch {
      toast({ title: "Mic Error", description: "Allow microphone access to continue.", variant: "destructive" });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
    }
    setMicStream(null);
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
  };

  const processAudio = async (audioBlob: Blob) => {
    setIsLoading(true);
    try {
      const q = hrQuestions[currentQuestion];
      const formData = new FormData();
      formData.append("question", q);
      formData.append("type", "hr");
      formData.append("audio", audioBlob, "answer.webm");
      
      const result = await InterviewsAPI.submitAnswer(formData);
      setTranscript(result.transcript || "Audio received");
      setScores({ overall: result.score, confidence: result.score, communication: result.score, grammar: result.score, vocabulary: result.score, professionalism: result.score });
      setFeedback(result.feedback);
      toast({ title: "✅ Response Analyzed", description: `Score: ${result.score}/100` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to process audio.";
      toast({ title: "Audio analysis failed", description: msg, variant: "destructive", duration: 6000 });
    } finally { setIsLoading(false); }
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
    await processAudio(audioBlob);
  };

  const analyzeAnswer = async (text: string) => {
    const q = hrQuestions[currentQuestion];
    try {
      const result = await InterviewsAPI.submitTypedAnswer(q, text, "hr");
      setTranscript(text);
      setScores({ overall: result.score, confidence: result.score, communication: result.score, grammar: result.score, vocabulary: result.score, professionalism: result.score });
      setFeedback(result.feedback);
      toast({
        title: result.scoringMode === "heuristic" ? "Analyzed (Heuristic)" : "Response Analyzed",
        description: `Score: ${result.score}/100`,
      });
    } catch (err) {
      toast({
        title: "Analysis failed",
        description: err instanceof Error ? err.message : "Could not analyze answer",
        variant: "destructive",
      });
    }
  };

  const submitTyped = async () => {
    if (typedAnswer.trim().length < 5) {
      toast({ title: "Add more detail", description: "Type a longer answer.", variant: "destructive" });
      return;
    }
    setIsLoading(true);
    try { await analyzeAnswer(typedAnswer); } finally { setIsLoading(false); }
  };

  const nextQuestion = () => {
    if (!scores) return;
    const entry = { question: hrQuestions[currentQuestion], answer: transcript, score: scores.overall, feedback, scores };
    setAnswers((prev) => [...prev, entry]);
    if (currentQuestion < hrQuestions.length - 1) {
      setCurrentQuestion((p) => p + 1);
      setTranscript(""); setFeedback(""); setScores(null); setTypedAnswer("");
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(null); setAudioBlob(null); setElapsed(0);
    }
  };

  const finishInterview = async () => {
    if (!user || !scores) return;
    const final = [...answers, { question: hrQuestions[currentQuestion], answer: transcript, score: scores.overall, feedback, scores }];
    const avg = (k: keyof AnswerScores) => Math.round(final.reduce((a, b) => a + b.scores[k], 0) / final.length);
    const overall = avg("overall");
    const durationMinutes = Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 60000));
    setIsLoading(true);
    try {
      await InterviewsAPI.create({
        userId: user._id,
        type: "hr",
        questions: final.map((f) => ({ question: f.question, answer: f.answer, score: f.score, feedback: f.feedback })),
        scores: {
          confidence: avg("confidence"),
          communication: avg("communication"),
          grammar: avg("grammar"),
          vocabulary: avg("vocabulary"),
          professionalism: avg("professionalism"),
        },
        overallScore: overall,
        durationMinutes,
      } as any);
      setAnswers(final);
      setSessionSaved(true);
      toast({ title: "Session saved", description: `Overall ${overall}/100 added to your readiness.` });
    } catch (err) {
      toast({
        title: "Could not save session",
        description: err instanceof Error ? err.message : "Server error",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const resetInterview = () => {
    setIsInterviewStarted(false);
    setCurrentQuestion(0); setTranscript(""); setFeedback(""); setScores(null);
    setAnswers([]); setTypedAnswer(""); setSessionSaved(false);
  };

  const speakQuestion = (q: string) => {
    const u = new SpeechSynthesisUtterance(q);
    u.rate = 0.85;
    speechSynthesis.speak(u);
  };

  const progressPercent = hrQuestions.length > 0 ? ((currentQuestion + (feedback ? 1 : 0)) / hrQuestions.length) * 100 : 0;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/dashboard">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-4 w-4 mr-1" /> Home
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 gradient-success rounded-lg flex items-center justify-center">
                <Mic className="h-4 w-4 text-white" />
              </div>
              <span className="font-bold text-foreground">HR Interview</span>
            </div>
          </div>
          <Badge variant="outline" className="text-xs">
            Q{currentQuestion + 1}/{hrQuestions.length}
          </Badge>
        </div>
      </div>

      <div className="max-w-5xl mx-auto p-4">
        {!isInterviewStarted || hrQuestions.length === 0 ? (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-lg mx-auto mt-16">
            <Card className="border-border/50 text-center">
              <CardHeader>
                <div className="w-20 h-20 gradient-success rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Mic className="h-10 w-10 text-white" />
                </div>
                <CardTitle className="text-2xl">AI HR Interview</CardTitle>
                <p className="text-muted-foreground mt-2">Practice with voice — get real-time AI feedback</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-muted/50 rounded-xl p-4 text-left text-sm space-y-2 text-muted-foreground">
                  <p>🎤 AI asks common HR interview questions</p>
                  <p>🗣️ Record your voice answers</p>
                  <p>🤖 Get instant AI transcription & feedback</p>
                  <p>📈 Improve communication skills</p>
                </div>
                <Button onClick={() => setIsInterviewStarted(true)} disabled={hrQuestions.length === 0} size="lg" className="gradient-success text-white hover:opacity-90 w-full">
                  {hrQuestions.length === 0 ? "Loading questions..." : "Start Interview"}
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            {/* Progress */}
            <Card className="border-border/50">
              <CardContent className="py-3 px-4">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-foreground">Interview Progress</span>
                  <Progress value={progressPercent} className="flex-1 h-2" />
                  <span className="text-xs text-muted-foreground">{Math.round(progressPercent)}%</span>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Question Panel */}
              <Card className="border-border/50">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">Question {currentQuestion + 1}</CardTitle>
                    <Button variant="ghost" size="sm" onClick={() => speakQuestion(hrQuestions[currentQuestion])}>
                      <Volume2 className="h-4 w-4 mr-1" /> Listen
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="bg-muted/50 rounded-xl p-4 border border-border/30">
                    <p className="text-lg font-medium text-foreground">{hrQuestions[currentQuestion]}</p>
                  </div>

                  <div className="flex justify-center">
                    {!isRecording && !audioUrl && (
                      <Button onClick={startRecording} disabled={isLoading} size="lg" className="gradient-success text-white hover:opacity-90 shadow-glow-success">
                        <Mic className="h-5 w-5 mr-2" /> Start Recording
                      </Button>
                    )}
                    {isRecording && (
                      <Button onClick={stopRecording} size="lg" variant="destructive" className="shadow-lg">
                        <Square className="h-5 w-5 mr-2" /> Stop Recording
                      </Button>
                    )}
                  </div>

                  {isRecording && (
                    <div className="space-y-2">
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
                  )}

                  {!isRecording && audioUrl && (
                    <div className="space-y-3">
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
                        <Button onClick={reRecord} variant="outline" className="flex-1" disabled={isLoading}>
                          <RotateCcw className="h-4 w-4 mr-2" /> Re-record
                        </Button>
                        <Button onClick={submitRecording} disabled={isLoading || !!feedback} className="flex-1 gradient-success text-white">
                          <Sparkles className="h-4 w-4 mr-2" />
                          {feedback ? "Analyzed" : "Submit for AI analysis"}
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground text-center">
                        Play back your take. Re-record until you're happy, then submit for AI feedback.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Feedback Panel */}
              <Card className="border-border/50">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Response & Feedback</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {isLoading && (
                    <div className="text-center py-8">
                      <div className="animate-spin w-10 h-10 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
                      <p className="text-muted-foreground">AI is analyzing your response...</p>
                    </div>
                  )}

                  {transcript && (
                    <div>
                      <h4 className="text-sm font-semibold text-foreground mb-1.5">Your Response:</h4>
                      <div className="bg-[hsl(217,91%,60%,0.08)] border border-[hsl(217,91%,60%,0.15)] rounded-xl p-3 text-sm text-foreground">
                        {transcript}
                      </div>
                    </div>
                  )}

                  {feedback && (
                    <div>
                      <h4 className="text-sm font-semibold text-foreground mb-1.5">AI Feedback:</h4>
                      <div className="bg-[hsl(142,71%,45%,0.08)] border border-[hsl(142,71%,45%,0.15)] rounded-xl p-3 text-sm text-foreground">
                        {feedback}
                      </div>
                    </div>
                  )}

                  {feedback && currentQuestion < hrQuestions.length - 1 && (
                    <Button onClick={nextQuestion} className="w-full gradient-primary text-white hover:opacity-90">
                      Next Question <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  )}

                  {currentQuestion === hrQuestions.length - 1 && feedback && !sessionSaved && (
                    <Button onClick={finishInterview} className="w-full gradient-success text-white">
                      Finish & Save Session
                    </Button>
                  )}

                  {sessionSaved && (
                    <div className="text-center py-4 space-y-2">
                      <p className="text-[hsl(142,71%,45%)] font-bold text-lg">🎉 Saved to your profile</p>
                      <Button onClick={resetInterview} variant="outline">Start New Interview</Button>
                    </div>
                  )}

                  {!isLoading && !transcript && !feedback && (
                    <div className="space-y-3">
                      <div className="text-center text-muted-foreground text-xs flex items-center gap-2 justify-center">
                        <Type className="h-3.5 w-3.5" /> Prefer typing? Write your answer below.
                      </div>
                      <Textarea
                        value={typedAnswer}
                        onChange={(e) => setTypedAnswer(e.target.value)}
                        placeholder="Type your answer here..."
                        rows={6}
                      />
                      <Button onClick={submitTyped} disabled={isLoading} className="w-full" variant="secondary">
                        Analyze typed answer
                      </Button>
                    </div>
                  )}

                  {scores && (
                    <div className="grid grid-cols-5 gap-2 pt-2">
                      {(["communication","grammar","vocabulary","confidence","professionalism"] as const).map((k) => (
                        <div key={k} className="rounded-lg bg-white/[0.03] border border-white/5 p-2 text-center">
                          <div className="text-[10px] uppercase text-muted-foreground truncate">{k}</div>
                          <div className="text-sm font-bold text-foreground">{scores[k]}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {answers.length > 0 && (
              <Card className="border-border/50">
                <CardHeader className="pb-2"><CardTitle className="text-sm">Session so far</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {answers.map((a, i) => (
                    <div key={i} className="flex items-start gap-3 text-sm border-b border-border/30 pb-2 last:border-0">
                      <Badge variant="outline" className="shrink-0">Q{i + 1}</Badge>
                      <div className="flex-1 text-muted-foreground line-clamp-1">{a.question}</div>
                      <Badge className="gradient-primary text-white border-0">{a.score}</Badge>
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
};

export default HRInterview;
