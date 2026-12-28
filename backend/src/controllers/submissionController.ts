import { Response, NextFunction } from "express";
import mongoose from "mongoose";
import { Question } from "../models/Question";
import { Submission } from "../models/Submission";
import { UserProgress } from "../models/UserProgress";
import { DailyActivity } from "../models/DailyActivity";
import { runTestCases } from "../services/piston";
import { AuthRequest } from "../middleware/auth";

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

const VALID_LANGUAGES = ["javascript", "python", "java", "cpp"];

export async function runCode(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { problemId, language, sourceCode, code } = req.body ?? {};
    const finalCode = sourceCode ?? code;

    if (!problemId || !language || !finalCode) {
      return res.status(400).json({ message: "problemId, language, and sourceCode are required" });
    }
    if (!VALID_LANGUAGES.includes(language)) {
      return res.status(400).json({ message: `Unsupported language: ${language}` });
    }
    if (!mongoose.isValidObjectId(problemId)) {
      return res.status(400).json({ message: "Invalid problemId" });
    }

    const question = await Question.findById(problemId);
    if (!question) return res.status(404).json({ message: "Question not found" });

    const visibleCases = question.testCases.filter((tc) => !tc.hidden);
    const cases = visibleCases.length
      ? visibleCases.map((tc) => ({ input: tc.input, expectedOutput: tc.expectedOutput }))
      : question.examples.map((ex) => ({ input: ex.input, expectedOutput: ex.output }));

    const { verdict, results, runtimeMs } = await runTestCases(language, finalCode, cases);
    return res.json({
      verdict,
      runtimeMs,
      testResults: results.map((r) => ({
        passed: r.passed,
        input: r.input,
        expected: r.expected,
        actual: r.actual,
        runtimeMs: r.runtimeMs,
        hidden: false,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function submitCode(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { problemId, language, sourceCode, code } = req.body ?? {};
    const finalCode = sourceCode ?? code;

    if (!problemId || !language || !finalCode) {
      return res.status(400).json({ message: "problemId, language, and sourceCode are required" });
    }
    if (!VALID_LANGUAGES.includes(language)) {
      return res.status(400).json({ message: `Unsupported language: ${language}` });
    }
    if (!mongoose.isValidObjectId(problemId)) {
      return res.status(400).json({ message: "Invalid problemId" });
    }

    const question = await Question.findById(problemId);
    if (!question) return res.status(404).json({ message: "Question not found" });

    const allCases = question.testCases.map((tc) => ({
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      hidden: Boolean(tc.hidden),
    }));

    const { verdict, results, runtimeMs } = await runTestCases(
      language,
      finalCode,
      allCases.map((tc) => ({ input: tc.input, expectedOutput: tc.expectedOutput }))
    );

    const userId = req.user!.userId;
    const isAdmin = req.user?.role === "admin";

    const submission = await Submission.create({
      userId,
      problemId,
      language,
      sourceCode: finalCode,
      verdict,
      runtimeMs,
      memoryKb: 0,
      testResults: results,
    });

    // Preserve solved status — never downgrade from "solved" to "attempted"
    const existing = await UserProgress.findOne({ userId, problemId });
    const wasAlreadySolved = existing?.status === "solved";
    const newlySolved = verdict === "accepted" && !wasAlreadySolved;

    if (existing) {
      existing.attempts += 1;
      existing.lastSubmissionId = submission._id.toString();
      if (verdict === "accepted") existing.status = "solved";
      await existing.save();
    } else {
      await UserProgress.create({
        userId,
        problemId,
        status: verdict === "accepted" ? "solved" : "attempted",
        attempts: 1,
        lastSubmissionId: submission._id,
      });
    }

    await DailyActivity.findOneAndUpdate(
      { userId, date: todayStr() },
      {
        $inc: {
          submissions: 1,
          solved: newlySolved ? 1 : 0,
        },
      },
      { upsert: true }
    );

    return res.json({
      verdict,
      submission: {
        _id: submission._id,
        verdict,
        runtimeMs,
        language,
        createdAt: submission.createdAt,
      },
      testResults: results.map((r, idx) => {
        const isHidden = allCases[idx]?.hidden ?? false;
        if (isHidden && !isAdmin) {
          return { passed: r.passed, input: "", expected: "", actual: "", runtimeMs: r.runtimeMs, hidden: true };
        }
        return {
          passed: r.passed,
          input: r.input,
          expected: r.expected,
          actual: r.actual,
          runtimeMs: r.runtimeMs,
          hidden: isHidden,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
}

export async function getMySubmissions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { problemId } = req.query;
    const query: Record<string, any> = { userId: req.user!.userId };
    if (problemId && mongoose.isValidObjectId(problemId as string)) {
      query.problemId = problemId;
    }

    const submissions = await Submission.find(query)
      .select("-sourceCode -testResults")
      .sort({ createdAt: -1 })
      .limit(100);

    return res.json(submissions);
  } catch (err) {
    next(err);
  }
}

export async function getStats(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const userObjId = new mongoose.Types.ObjectId(userId);

    const [all, accepted, solvedCount, byDiff, byTopic] = await Promise.all([
      Submission.countDocuments({ userId }),
      Submission.countDocuments({ userId, verdict: "accepted" }),
      UserProgress.countDocuments({ userId, status: "solved" }),
      UserProgress.aggregate([
        { $match: { userId: userObjId, status: "solved" } },
        { $lookup: { from: "questions", localField: "problemId", foreignField: "_id", as: "q" } },
        { $unwind: "$q" },
        { $group: { _id: "$q.difficulty", count: { $sum: 1 } } },
      ]),
      UserProgress.aggregate([
        { $match: { userId: userObjId, status: "solved" } },
        { $lookup: { from: "questions", localField: "problemId", foreignField: "_id", as: "q" } },
        { $unwind: "$q" },
        { $group: { _id: "$q.topic", count: { $sum: 1 } } },
      ]),
    ]);

    return res.json({
      total: all,
      accepted,
      solvedCount,
      byDifficulty: byDiff.reduce((acc: Record<string, number>, d: any) => ({ ...acc, [d._id]: d.count }), {}),
      byTopic: byTopic.reduce((acc: Record<string, number>, d: any) => ({ ...acc, [d._id]: d.count }), {}),
    });
  } catch (err) {
    next(err);
  }
}
