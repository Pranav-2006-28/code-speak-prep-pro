import { Response, NextFunction } from "express";
import { Question } from "../models/Question";
import { Submission } from "../models/Submission";
import { UserProgress } from "../models/UserProgress";
import { DailyActivity } from "../models/DailyActivity";
import { runTestCases } from "../services/piston";
import { AuthRequest } from "../middleware/auth";

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

export async function submitCode(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { problemId, language, sourceCode } = req.body;
    if (!problemId || !language || !sourceCode) {
      return res.status(400).json({ message: "problemId, language, and sourceCode are required" });
    }

    const question = await Question.findById(problemId);
    if (!question) return res.status(404).json({ message: "Question not found" });

    // Run against all test cases
    const { verdict, results, runtimeMs } = await runTestCases(
      language,
      sourceCode,
      question.testCases.map((tc) => ({ input: tc.input, expectedOutput: tc.expectedOutput }))
    );

    const submission = await Submission.create({
      userId: req.user!.userId,
      problemId,
      language,
      sourceCode,
      verdict,
      runtimeMs,
      memoryKb: 0,
      testResults: results,
    });

    // Upsert user progress
    await UserProgress.findOneAndUpdate(
      { userId: req.user!.userId, problemId },
      {
        $set: {
          status: verdict === "accepted" ? "solved" : "attempted",
          lastSubmissionId: submission._id,
        },
        $inc: { attempts: 1 },
      },
      { upsert: true, new: true }
    );

    // Update daily activity
    const today = todayStr();
    await DailyActivity.findOneAndUpdate(
      { userId: req.user!.userId, date: today },
      {
        $inc: {
          submissions: 1,
          solved: verdict === "accepted" ? 1 : 0,
        },
      },
      { upsert: true }
    );

    return res.json({
      submission: {
        _id: submission._id,
        verdict,
        runtimeMs,
        language,
        createdAt: submission.createdAt,
      },
      testResults: results.map((r) => ({
        passed: r.passed,
        input: r.input,
        expected: r.expected,
        actual: r.actual,
        runtimeMs: r.runtimeMs,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function getMySubmissions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { problemId } = req.query;
    const query: Record<string, any> = { userId: req.user!.userId };
    if (problemId) query.problemId = problemId;

    const submissions = await Submission.find(query)
      .select("-sourceCode -testResults")
      .sort({ createdAt: -1 })
      .limit(50);

    return res.json(submissions);
  } catch (err) {
    next(err);
  }
}

export async function getStats(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;

    const [all, accepted, byDiff, byTopic] = await Promise.all([
      Submission.countDocuments({ userId }),
      Submission.countDocuments({ userId, verdict: "accepted" }),
      Submission.aggregate([
        { $match: { userId, verdict: "accepted" } },
        { $lookup: { from: "questions", localField: "problemId", foreignField: "_id", as: "q" } },
        { $unwind: "$q" },
        { $group: { _id: "$q.difficulty", count: { $sum: 1 } } },
      ]),
      Submission.aggregate([
        { $match: { userId, verdict: "accepted" } },
        { $lookup: { from: "questions", localField: "problemId", foreignField: "_id", as: "q" } },
        { $unwind: "$q" },
        { $group: { _id: "$q.topic", count: { $sum: 1 } } },
      ]),
    ]);

    return res.json({
      total: all,
      accepted,
      byDifficulty: byDiff.reduce((acc: any, d: any) => ({ ...acc, [d._id]: d.count }), {}),
      byTopic: byTopic.reduce((acc: any, d: any) => ({ ...acc, [d._id]: d.count }), {}),
    });
  } catch (err) {
    next(err);
  }
}
