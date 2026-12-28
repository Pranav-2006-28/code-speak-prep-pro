import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ArrowLeft, Brain, Mic, Trash2, History as HistoryIcon, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { InterviewsAPI } from "@/lib/api/interviews";
import { useToast } from "@/hooks/use-toast";
import type { InterviewSession } from "@/types";

function fmtDate(iso?: string) {
  if (!iso) return "";
  try { return new Date(iso).toLocaleString(); } catch { return iso; }
}

function scoreColor(n: number) {
  if (n >= 80) return "text-emerald-500";
  if (n >= 60) return "text-primary";
  if (n >= 40) return "text-amber-500";
  return "text-destructive";
}

function SessionCard({ s, onDelete }: { s: InterviewSession; onDelete: (id: string) => void }) {
  const Icon = s.type === "technical" ? Brain : Mic;
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg gradient-brand flex items-center justify-center">
              <Icon className="h-5 w-5 text-white" />
            </div>
            <div>
              <CardTitle className="text-base capitalize">
                {s.type} Interview{s.role ? ` · ${s.role}` : ""}
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">{fmtDate(s.createdAt)}</p>
            </div>
          </div>
          <div className="text-right">
            <div className={`text-2xl font-bold ${scoreColor(s.overallScore)}`}>{s.overallScore}</div>
            <div className="text-[10px] uppercase text-muted-foreground">overall</div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {Object.entries(s.scores ?? {})
            .filter(([, v]) => typeof v === "number")
            .map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border p-2 text-center">
                <div className="text-[10px] uppercase text-muted-foreground truncate">{k}</div>
                <div className={`text-sm font-bold ${scoreColor(v as number)}`}>{v as number}</div>
              </div>
            ))}
        </div>

        <Accordion type="single" collapsible>
          <AccordionItem value="qs" className="border-border">
            <AccordionTrigger className="text-sm">
              View {s.questions.length} question{s.questions.length === 1 ? "" : "s"} &amp; feedback
            </AccordionTrigger>
            <AccordionContent>
              <div className="space-y-3">
                {s.questions.map((q, i) => (
                  <div key={i} className="rounded-lg border border-border p-3 bg-muted/30">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex items-start gap-2">
                        <Badge variant="outline" className="shrink-0">Q{i + 1}</Badge>
                        <p className="text-sm font-medium">{q.question}</p>
                      </div>
                      <Badge className="gradient-brand border-0 text-white shrink-0">{q.score}</Badge>
                    </div>
                    {q.answer && (
                      <div className="mt-2">
                        <div className="text-[10px] uppercase text-muted-foreground mb-1">Your answer</div>
                        <div className="text-xs bg-background rounded p-2 border border-border whitespace-pre-wrap">{q.answer}</div>
                      </div>
                    )}
                    {q.feedback && (
                      <div className="mt-2">
                        <div className="text-[10px] uppercase text-muted-foreground mb-1">Feedback</div>
                        <div className="text-xs bg-primary/5 border border-primary/20 rounded p-2">{q.feedback}</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => onDelete(s._id)}>
            <Trash2 className="h-4 w-4 mr-1" /> Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function History() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    setError(null);
    InterviewsAPI.listByUser(user._id)
      .then((data) => {
        if (active) setSessions(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load history");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [user]);

  const hr = sessions.filter((s) => s.type === "hr");
  const tech = sessions.filter((s) => s.type === "technical");

  const del = async (id: string) => {
    try {
      await InterviewsAPI.remove(id);
      setSessions((prev) => prev.filter((s) => s._id !== id));
      toast({ title: "Session deleted" });
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete session",
        variant: "destructive",
      });
    }
  };

  const renderList = (list: InterviewSession[]) => {
    if (loading) {
      return (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      );
    }
    if (error) {
      return (
        <div className="text-center py-16 text-destructive text-sm">
          {error}
        </div>
      );
    }
    if (list.length === 0) {
      return (
        <div className="text-center py-16 text-muted-foreground text-sm">
          No attempts yet. Complete an interview to see it here.
        </div>
      );
    }
    return (
      <div className="space-y-4">
        {list.map((s) => <SessionCard key={s._id} s={s} onDelete={del} />)}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="border-b border-border bg-card px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/dashboard"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1" />Dashboard</Button></Link>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 gradient-brand rounded-lg flex items-center justify-center"><HistoryIcon className="h-4 w-4 text-white" /></div>
              <span className="font-bold">Interview History</span>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Total: {sessions.length}</span>
          </div>
        </div>
      </div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto p-4">
        <Tabs defaultValue="all" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="all">All ({sessions.length})</TabsTrigger>
            <TabsTrigger value="tech">Technical ({tech.length})</TabsTrigger>
            <TabsTrigger value="hr">HR ({hr.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="all">{renderList(sessions)}</TabsContent>
          <TabsContent value="tech">{renderList(tech)}</TabsContent>
          <TabsContent value="hr">{renderList(hr)}</TabsContent>
        </Tabs>
      </motion.div>
    </div>
  );
}
