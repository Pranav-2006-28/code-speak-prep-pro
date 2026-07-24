import type { PlacementReadiness } from "@/types";
import { QuestionsAPI } from "./questions";
import { SubmissionsAPI } from "./submissions";
import { ResumeAPI } from "./resume";
import { InterviewsAPI } from "./interviews";

/**
 * Platform-computed Placement Readiness.
 * Deterministic, not AI. Inputs: questions solved (weighted by difficulty),
 * resume ATS, interview averages, and recent activity consistency.
 */

const WEIGHTS = { dsa: 0.30, resume: 0.20, technical: 0.15, hr: 0.15, communication: 0.10, consistency: 0.10 };
const DIFFICULTY_POINTS: Record<string, number> = { easy: 1, medium: 2.5, hard: 5 };

export interface DSAStats {
  score: number;
  solved: number;
  attempted: number;
  byDifficulty: { easy: number; medium: number; hard: number };
  byTopic: Record<string, number>;
  strongest?: string;
  weakest?: string;
}

export function computeDSAStats(userId: string): DSAStats {
  const subs = SubmissionsAPI.listByUser(userId);
  const solvedIds = new Set(SubmissionsAPI.solvedProblemIds(userId));
  const attemptedIds = new Set(subs.map((s) => s.problemId));
  const allQs = QuestionsAPI.list();
  const solvedQs = allQs.filter((q) => solvedIds.has(q._id));

  const byDifficulty = { easy: 0, medium: 0, hard: 0 };
  const byTopic: Record<string, { solved: number; total: number }> = {};
  let points = 0;

  solvedQs.forEach((q) => {
    byDifficulty[q.difficulty] = (byDifficulty[q.difficulty] ?? 0) + 1;
    points += DIFFICULTY_POINTS[q.difficulty] ?? 1;
  });
  allQs.forEach((q) => {
    byTopic[q.topic] ??= { solved: 0, total: 0 };
    byTopic[q.topic].total += 1;
    if (solvedIds.has(q._id)) byTopic[q.topic].solved += 1;
  });

  // Score: 50 pts for breadth (% of bank solved), 50 pts for weighted depth.
  const breadth = allQs.length ? (solvedQs.length / allQs.length) * 50 : 0;
  const maxPoints = allQs.reduce((a, q) => a + (DIFFICULTY_POINTS[q.difficulty] ?? 1), 0);
  const depth = maxPoints ? (points / maxPoints) * 50 : Math.min(50, points * 2);
  const score = Math.round(Math.min(100, breadth + depth));

  const topicScores = Object.entries(byTopic)
    .filter(([, v]) => v.total > 0)
    .map(([t, v]) => ({ topic: t, ratio: v.solved / v.total }));
  topicScores.sort((a, b) => b.ratio - a.ratio);
  const topicRatios: Record<string, number> = {};
  topicScores.forEach((t) => (topicRatios[t.topic] = Math.round(t.ratio * 100)));

  return {
    score,
    solved: solvedQs.length,
    attempted: attemptedIds.size,
    byDifficulty,
    byTopic: topicRatios,
    strongest: topicScores[0]?.topic,
    weakest: topicScores[topicScores.length - 1]?.topic,
  };
}

export function computeConsistency(userId: string): number {
  const all = [
    ...SubmissionsAPI.listByUser(userId).map((s) => s.createdAt),
    ...ResumeAPI.listByUser(userId).map((r) => r.createdAt ?? ""),
    ...InterviewsAPI.listByUser(userId).map((i) => i.createdAt ?? ""),
  ].filter(Boolean);
  if (all.length === 0) return 0;
  const days = new Set(all.map((d) => d!.slice(0, 10)));
  const activeDays = days.size;
  // 14 active days in last 30 == 100
  return Math.min(100, Math.round((activeDays / 14) * 100));
}

export function computeReadiness(userId: string): PlacementReadiness & { dsaStats: DSAStats } {
  const dsaStats = computeDSAStats(userId);
  const resume = ResumeAPI.latest(userId)?.atsScore ?? 0;

  const sessions = InterviewsAPI.listByUser(userId);
  const hrSessions = sessions.filter((s) => s.type === "hr");
  const techSessions = sessions.filter((s) => s.type === "technical");
  const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);
  const hr = avg(hrSessions.map((s) => s.overallScore));
  const technical = avg(techSessions.map((s) => s.overallScore));
  const communication = avg(
    sessions.flatMap((s) => [s.scores?.communication ?? 0, s.scores?.grammar ?? 0, s.scores?.vocabulary ?? 0]),
  );
  const consistency = computeConsistency(userId);

  const overall = Math.round(
    dsaStats.score * WEIGHTS.dsa +
      resume * WEIGHTS.resume +
      technical * WEIGHTS.technical +
      hr * WEIGHTS.hr +
      communication * WEIGHTS.communication +
      consistency * WEIGHTS.consistency,
  );

  const category: PlacementReadiness["category"] =
    overall >= 80 ? "Highly Competitive"
    : overall >= 65 ? "Interview Ready"
    : overall >= 40 ? "Intermediate"
    : "Beginner";

  return {
    userId,
    dsa: dsaStats.score,
    resume,
    technical,
    hr,
    communication,
    consistency,
    overall,
    category,
    updatedAt: new Date().toISOString(),
    dsaStats,
  };
}

export function computeCompanyReadiness(userId: string, company: string) {
  // Lightweight: fraction of solved questions tagged with this company,
  // averaged with overall readiness.
  const solvedIds = new Set(SubmissionsAPI.solvedProblemIds(userId));
  const companyQs = QuestionsAPI.list((q) =>
    q.companyTags?.some((t) => t.toLowerCase() === company.toLowerCase()),
  );
  const solvedHere = companyQs.filter((q) => solvedIds.has(q._id)).length;
  const coverage = companyQs.length ? (solvedHere / companyQs.length) * 100 : 0;
  const overall = computeReadiness(userId).overall;
  return Math.round(coverage * 0.5 + overall * 0.5);
}