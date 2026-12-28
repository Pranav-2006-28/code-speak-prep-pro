import { Response, NextFunction } from "express";
import { UserProgress } from "../models/UserProgress";
import { InterviewSession } from "../models/InterviewSession";
import { ResumeAnalysis } from "../models/ResumeAnalysis";
import { DailyActivity } from "../models/DailyActivity";
import { Question } from "../models/Question";
import { User } from "../models/User";
import { AuthRequest } from "../middleware/auth";

const WEIGHTS = {
  dsa: 0.30,
  technical: 0.25,
  hr: 0.15,
  resume: 0.15,
  communication: 0.10,
  consistency: 0.05,
};

function getCategory(score: number): string {
  if (score >= 80) return "Highly Competitive";
  if (score >= 60) return "Interview Ready";
  if (score >= 40) return "Intermediate";
  return "Beginner";
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getReadiness(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;

    const [totalQuestions, solvedProgress, techSessions, hrSessions, latestResume, activityDays] =
      await Promise.all([
        Question.countDocuments(),
        UserProgress.find({ userId, status: "solved" }).populate("problemId", "difficulty topic"),
        InterviewSession.find({ userId, type: "technical" }),
        InterviewSession.find({ userId, type: "hr" }),
        ResumeAnalysis.findOne({ userId }).sort({ createdAt: -1 }),
        (() => {
          const thirtyDaysAgo = new Date();
          thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
          return DailyActivity.countDocuments({
            userId,
            date: { $gte: thirtyDaysAgo.toISOString().split("T")[0] },
          });
        })(),
      ]);

    const solvedCount = solvedProgress.length;
    const dsaRaw = totalQuestions > 0 ? Math.min(100, (solvedCount / totalQuestions) * 100) : 0;

    const byDifficulty = { easy: 0, medium: 0, hard: 0 };
    const topicCounts: Record<string, number> = {};
    let difficultyBonus = 0;

    for (const p of solvedProgress) {
      const q = p.problemId as any;
      if (!q) continue;
      if (q.difficulty === "hard") { byDifficulty.hard++; difficultyBonus += 3; }
      else if (q.difficulty === "medium") { byDifficulty.medium++; difficultyBonus += 1.5; }
      else if (q.difficulty === "easy") { byDifficulty.easy++; }
      if (q.topic) topicCounts[q.topic] = (topicCounts[q.topic] ?? 0) + 1;
    }

    const dsa = Math.min(100, dsaRaw + Math.min(30, difficultyBonus));

    const topicEntries = Object.entries(topicCounts).sort((a, b) => b[1] - a[1]);
    const strongest = topicEntries[0]?.[0] ?? "—";
    const weakest = topicEntries.length > 1 ? topicEntries[topicEntries.length - 1][0] : "—";

    const technical = techSessions.length > 0
      ? Math.round(techSessions.reduce((s, i) => s + i.overallScore, 0) / techSessions.length)
      : 0;

    const hr = hrSessions.length > 0
      ? Math.round(hrSessions.reduce((s, i) => s + i.overallScore, 0) / hrSessions.length)
      : 0;

    const allSessions = [...techSessions, ...hrSessions];
    const communication = allSessions.length > 0
      ? Math.round(allSessions.reduce((s, i) => s + (i.scores.communication ?? 0), 0) / allSessions.length)
      : 0;

    const resume = latestResume?.atsScore ?? 0;
    const consistency = Math.min(100, (activityDays / 30) * 100);

    const overall = Math.round(
      dsa * WEIGHTS.dsa +
      technical * WEIGHTS.technical +
      hr * WEIGHTS.hr +
      resume * WEIGHTS.resume +
      communication * WEIGHTS.communication +
      consistency * WEIGHTS.consistency
    );

    return res.json({
      userId,
      dsa: Math.round(dsa),
      technical,
      hr,
      resume,
      communication,
      consistency: Math.round(consistency),
      overall,
      category: getCategory(overall),
      breakdown: {
        solvedCount,
        totalQuestions,
        techSessions: techSessions.length,
        hrSessions: hrSessions.length,
      },
      dsaStats: {
        byDifficulty,
        byTopic: topicCounts,
        strongest,
        weakest,
        totalSolved: solvedCount,
      },
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getCompanyReadiness(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const name = String(req.params.name ?? "");
    const userId = req.user!.userId;
    const rx = new RegExp(escapeRegExp(name), "i");

    const [companyQuestions, solvedProgress] = await Promise.all([
      Question.find({ companyTags: rx }).select("_id topic").lean(),
      UserProgress.find({ userId, status: "solved" }).select("problemId").lean(),
    ]);

    const solvedIds = new Set(solvedProgress.map((p) => p.problemId.toString()));
    const totalCompanyQuestions = companyQuestions.length;
    const solvedCompany = companyQuestions.filter((q) => solvedIds.has(q._id.toString())).length;

    const companyScore = totalCompanyQuestions > 0
      ? Math.round((solvedCompany / totalCompanyQuestions) * 100)
      : 0;

    const unsolvedTopics = new Map<string, number>();
    for (const q of companyQuestions) {
      if (!solvedIds.has(q._id.toString()) && q.topic) {
        unsolvedTopics.set(q.topic, (unsolvedTopics.get(q.topic) ?? 0) + 1);
      }
    }
    const missingSkills = [...unsolvedTopics.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([topic]) => topic);

    return res.json({
      userId,
      company: name,
      score: companyScore,
      solvedCount: solvedCompany,
      totalCompanyQuestions,
      missingSkills,
      recommendedTimelineWeeks: totalCompanyQuestions > 0 ? Math.max(2, Math.ceil((100 - companyScore) / 10)) : 0,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getHeatmap(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const days = Math.min(365, Math.max(1, parseInt((req.query.days as string) ?? "180", 10) || 180));
    const from = new Date();
    from.setDate(from.getDate() - days);
    const fromStr = from.toISOString().split("T")[0];

    const activity = await DailyActivity.find({
      userId: req.user!.userId,
      date: { $gte: fromStr },
    }).sort({ date: 1 });

    return res.json(activity);
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboard(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { scope = "global" } = req.query;
    const currentUser = await User.findById(req.user!.userId);

    const userFilter: Record<string, any> = {};
    if (scope === "college" && currentUser?.college) {
      userFilter.college = currentUser.college;
    }

    const users = await User.find(userFilter).select("_id name college profilePhoto").limit(100).lean();
    const userIds = users.map((u) => u._id);

    const [solvedAgg, interviewAgg] = await Promise.all([
      UserProgress.aggregate([
        { $match: { userId: { $in: userIds }, status: "solved" } },
        { $group: { _id: "$userId", count: { $sum: 1 } } },
      ]),
      InterviewSession.aggregate([
        { $match: { userId: { $in: userIds } } },
        { $group: { _id: "$userId", avgScore: { $avg: "$overallScore" } } },
      ]),
    ]);

    const solvedMap = new Map(solvedAgg.map((r: any) => [r._id.toString(), r.count]));
    const interviewMap = new Map(interviewAgg.map((r: any) => [r._id.toString(), r.avgScore]));

    const leaderboard = users.map((u) => {
      const id = u._id.toString();
      const solved = solvedMap.get(id) ?? 0;
      const avgInterview = interviewMap.get(id) ?? 0;
      const score = Math.round(solved * 2 + avgInterview * 0.5);
      return { user: u, solved, score };
    });

    leaderboard.sort((a, b) => b.score - a.score);
    return res.json(leaderboard.slice(0, 50));
  } catch (err) {
    next(err);
  }
}
