import { Response, NextFunction } from "express";
import { UserProgress } from "../models/UserProgress";
import { InterviewSession } from "../models/InterviewSession";
import { ResumeAnalysis } from "../models/ResumeAnalysis";
import { DailyActivity } from "../models/DailyActivity";
import { Question } from "../models/Question";
import { User } from "../models/User";
import { AuthRequest } from "../middleware/auth";

// Weights from the implementation plan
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

export async function getReadiness(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;

    // DSA score: based on problems solved and difficulty
    const [totalQuestions, solvedProgress] = await Promise.all([
      Question.countDocuments(),
      UserProgress.find({ userId, status: "solved" }).populate("problemId", "difficulty"),
    ]);

    const solvedCount = solvedProgress.length;
    const dsaRaw = totalQuestions > 0 ? Math.min(100, (solvedCount / totalQuestions) * 100) : 0;

    // Difficulty bonus
    let difficultyBonus = 0;
    for (const p of solvedProgress) {
      const q = p.problemId as any;
      if (q?.difficulty === "hard") difficultyBonus += 3;
      else if (q?.difficulty === "medium") difficultyBonus += 1.5;
    }
    const dsa = Math.min(100, dsaRaw + Math.min(30, difficultyBonus));

    // Technical score: from technical interview sessions
    const techSessions = await InterviewSession.find({ userId, type: "technical" });
    const technical = techSessions.length > 0
      ? Math.round(techSessions.reduce((s, i) => s + i.overallScore, 0) / techSessions.length)
      : 0;

    // HR score
    const hrSessions = await InterviewSession.find({ userId, type: "hr" });
    const hr = hrSessions.length > 0
      ? Math.round(hrSessions.reduce((s, i) => s + i.overallScore, 0) / hrSessions.length)
      : 0;

    // Communication score: from interview scores breakdown
    const allSessions = [...techSessions, ...hrSessions];
    const communication = allSessions.length > 0
      ? Math.round(allSessions.reduce((s, i) => s + (i.scores.communication ?? 0), 0) / allSessions.length)
      : 0;

    // Resume score
    const latestResume = await ResumeAnalysis.findOne({ userId }).sort({ createdAt: -1 });
    const resume = latestResume?.atsScore ?? 0;

    // Consistency: based on 30-day streak activity
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const activityDays = await DailyActivity.countDocuments({
      userId,
      date: { $gte: thirtyDaysAgo.toISOString().split("T")[0] },
    });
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
      breakdown: { solvedCount, totalQuestions, techSessions: techSessions.length, hrSessions: hrSessions.length },
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getCompanyReadiness(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { name } = req.params;
    const userId = req.user!.userId;

    const [readinessData, companyQuestionsTotal, solvedCompanyProgress] = await Promise.all([
      // Get base readiness
      UserProgress.find({ userId, status: "solved" }).populate("problemId", "companyTags difficulty"),
      Question.countDocuments({ companyTags: { $regex: name, $options: "i" } }),
      UserProgress.find({ userId, status: "solved" })
        .populate({
          path: "problemId",
          match: { companyTags: { $regex: name, $options: "i" } },
          select: "companyTags",
        }),
    ]);

    const solvedCompany = solvedCompanyProgress.filter((p) => p.problemId != null).length;
    const companyScore = companyQuestionsTotal > 0
      ? Math.round((solvedCompany / companyQuestionsTotal) * 100)
      : 0;

    const missingSkills = [
      "System Design fundamentals",
      "Dynamic Programming patterns",
      "Graph algorithms (BFS/DFS)",
      "Binary Search variations",
      "Tree traversal patterns",
    ].slice(0, 5 - Math.min(4, Math.floor(companyScore / 20)));

    return res.json({
      userId,
      company: name,
      score: companyScore,
      solvedCount: solvedCompany,
      totalCompanyQuestions: companyQuestionsTotal,
      missingSkills,
      recommendedTimelineWeeks: Math.max(2, Math.ceil((100 - companyScore) / 10)),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getHeatmap(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const days = parseInt((req.query.days as string) ?? "180");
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

    // Get all users (with college filter for college scope)
    const userFilter: Record<string, any> = {};
    if (scope === "college" && currentUser?.college) {
      userFilter.college = currentUser.college;
    }

    const users = await User.find(userFilter).select("_id name college profilePhoto").limit(100);

    // Compute a simplified score for leaderboard (based on solved problems + interviews)
    const leaderboard = await Promise.all(
      users.map(async (u) => {
        const [solved, interviews] = await Promise.all([
          UserProgress.countDocuments({ userId: u._id, status: "solved" }),
          InterviewSession.find({ userId: u._id }).select("overallScore"),
        ]);
        const avgInterview = interviews.length > 0
          ? interviews.reduce((s, i) => s + i.overallScore, 0) / interviews.length
          : 0;
        const score = Math.round(solved * 2 + avgInterview * 0.5);
        return { user: u.toJSON(), solved, score };
      })
    );

    leaderboard.sort((a, b) => b.score - a.score);
    return res.json(leaderboard.slice(0, 50));
  } catch (err) {
    next(err);
  }
}
