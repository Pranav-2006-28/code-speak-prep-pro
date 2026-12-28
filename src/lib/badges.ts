import { SubmissionsAPI } from "./api/submissions";
import { InterviewsAPI } from "./api/interviews";
import { ResumeAPI } from "./api/resume";

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  earned: boolean;
  progress?: string;
}

export interface UserStats {
  streak: number;
  longestStreak: number;
  activeDays: number;
  totalSubmissions: number;
  acceptedSubmissions: number;
  hrSessions: number;
  techSessions: number;
  resumeAnalyses: number;
}

export async function computeStats(userId: string): Promise<UserStats> {
  const [subs, sessions, resumes] = await Promise.all([
    SubmissionsAPI.listByUser(userId).catch(() => []),
    InterviewsAPI.listByUser(userId).catch(() => []),
    ResumeAPI.listByUser(userId).catch(() => []),
  ]);

  const safeSubs = Array.isArray(subs) ? subs : [];
  const safeSessions = Array.isArray(sessions) ? sessions : [];
  const safeResumes = Array.isArray(resumes) ? resumes : [];

  const dates = [
    ...safeSubs.map((s) => s.createdAt),
    ...safeSessions.map((s) => s.createdAt),
    ...safeResumes.map((r) => r.createdAt),
  ]
    .filter(Boolean)
    .map((d) => d.slice(0, 10));

  const daySet = new Set(dates);
  const sorted = [...daySet].sort();
  let longest = 0;
  let cur = 0;
  let streak = 0;
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let prev: string | null = null;
  for (const d of sorted) {
    if (prev) {
      const diff = Math.round((new Date(d).getTime() - new Date(prev).getTime()) / 86400000);
      cur = diff === 1 ? cur + 1 : 1;
    } else cur = 1;
    longest = Math.max(longest, cur);
    prev = d;
  }
  if (daySet.has(today) || daySet.has(yesterday)) {
    let d = daySet.has(today) ? today : yesterday;
    while (daySet.has(d)) {
      streak++;
      d = new Date(new Date(d).getTime() - 86400000).toISOString().slice(0, 10);
    }
  }

  const uniqueSolved = new Set(
    safeSubs.filter((s) => s.verdict === "accepted").map((s) => String(s.problemId))
  ).size;

  return {
    streak,
    longestStreak: longest,
    activeDays: daySet.size,
    totalSubmissions: safeSubs.length,
    acceptedSubmissions: uniqueSolved,
    hrSessions: safeSessions.filter((s) => s.type === "hr").length,
    techSessions: safeSessions.filter((s) => s.type === "technical").length,
    resumeAnalyses: safeResumes.length,
  };
}

export async function computeBadges(userId: string): Promise<Badge[]> {
  const s = await computeStats(userId);
  const defs: Array<Omit<Badge, "earned" | "progress"> & { check: () => boolean; progress?: string }> = [
    { id: "first-blood", name: "First Blood", description: "Solve your first problem", icon: "🩸", check: () => s.acceptedSubmissions >= 1, progress: `${s.acceptedSubmissions}/1` },
    { id: "ten-solved", name: "Getting Serious", description: "Solve 10 problems", icon: "⚡", check: () => s.acceptedSubmissions >= 10, progress: `${s.acceptedSubmissions}/10` },
    { id: "fifty-solved", name: "Grinder", description: "Solve 50 problems", icon: "🔥", check: () => s.acceptedSubmissions >= 50, progress: `${s.acceptedSubmissions}/50` },
    { id: "hundred-solved", name: "Century", description: "Solve 100 problems", icon: "💯", check: () => s.acceptedSubmissions >= 100, progress: `${s.acceptedSubmissions}/100` },
    { id: "streak-3", name: "Consistent", description: "3-day streak", icon: "📅", check: () => s.streak >= 3 || s.longestStreak >= 3, progress: `${s.streak}/3` },
    { id: "streak-7", name: "Week Warrior", description: "7-day streak", icon: "🗓️", check: () => s.streak >= 7 || s.longestStreak >= 7, progress: `${s.streak}/7` },
    { id: "streak-30", name: "Unstoppable", description: "30-day streak", icon: "🏆", check: () => s.streak >= 30 || s.longestStreak >= 30, progress: `${s.streak}/30` },
    { id: "hr-5", name: "Smooth Talker", description: "5 HR interviews", icon: "🎤", check: () => s.hrSessions >= 5, progress: `${s.hrSessions}/5` },
    { id: "tech-5", name: "Tech Ready", description: "5 technical interviews", icon: "🧠", check: () => s.techSessions >= 5, progress: `${s.techSessions}/5` },
    { id: "resume-3", name: "Resume Pro", description: "Analyze 3 resumes", icon: "📄", check: () => s.resumeAnalyses >= 3, progress: `${s.resumeAnalyses}/3` },
    { id: "all-rounder", name: "All-Rounder", description: "DSA + HR + Tech + Resume", icon: "🎖️", check: () => s.acceptedSubmissions >= 1 && s.hrSessions >= 1 && s.techSessions >= 1 && s.resumeAnalyses >= 1 },
  ];
  return defs.map((d) => ({ id: d.id, name: d.name, description: d.description, icon: d.icon, earned: d.check(), progress: d.progress }));
}
