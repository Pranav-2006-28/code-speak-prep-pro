import { Response, NextFunction } from "express";
import mongoose from "mongoose";
import { Question } from "../models/Question";
import { UserProgress } from "../models/UserProgress";
import { slugify } from "../utils/slugify";
import { parsePDFToQuestions, generateDSAQuestion } from "../services/gemini";
import { extractTextFromPDF } from "../services/pdfParser";
import { isGeminiConfigured } from "../config/env";
import { AuthRequest } from "../middleware/auth";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maskHiddenTests(q: any, isAdmin: boolean) {
  if (!isAdmin && Array.isArray(q.testCases)) {
    q.testCases = q.testCases.filter((tc: any) => !tc.hidden);
  }
  return q;
}

export async function getQuestions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { difficulty, topic, company, search, page = "1", limit = "50", unseen } = req.query as Record<string, string>;
    const query: Record<string, any> = {};

    if (difficulty && ["easy", "medium", "hard"].includes(difficulty)) query.difficulty = difficulty;
    if (topic) query.topic = topic;
    if (company) query.companyTags = { $in: [new RegExp(escapeRegExp(company), "i")] };
    if (search) query.title = { $regex: escapeRegExp(search), $options: "i" };

    if (unseen === "true" && req.user) {
      const solved = await UserProgress.find({ userId: req.user.userId, status: "solved" }).select("problemId");
      query._id = { $nin: solved.map((p) => p.problemId) };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [questions, total] = await Promise.all([
      Question.find(query)
        .select("-solution -starterCode")
        .skip(skip)
        .limit(limitNum)
        .sort({ createdAt: -1 })
        .lean(),
      Question.countDocuments(query),
    ]);

    const isAdmin = req.user?.role === "admin";
    const safeQuestions = questions.map((q) => ({
      ...q,
      testCaseCount: Array.isArray(q.testCases) ? q.testCases.length : 0,
      testCases: isAdmin ? q.testCases : (q.testCases ?? []).filter((tc: any) => !tc.hidden),
    }));

    return res.json({ questions: safeQuestions, total, page: pageNum, limit: limitNum });
  } catch (err) {
    next(err);
  }
}

export async function getNextQuestion(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { difficulty, topic } = req.query as Record<string, string>;
    const matchStage: Record<string, any> = {};
    if (difficulty && ["easy", "medium", "hard"].includes(difficulty)) matchStage.difficulty = difficulty;
    if (topic) matchStage.topic = topic;

    const pipeline: any[] = [{ $match: matchStage }];

    if (req.user && mongoose.isValidObjectId(req.user.userId)) {
      const userObjId = new mongoose.Types.ObjectId(req.user.userId);
      pipeline.push(
        {
          $lookup: {
            from: "userprogresses",
            let: { questionId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$problemId", "$$questionId"] },
                      { $eq: ["$userId", userObjId] },
                      { $eq: ["$status", "solved"] },
                    ],
                  },
                },
              },
            ],
            as: "userSolved",
          },
        },
        { $match: { userSolved: { $size: 0 } } }
      );
    }

    pipeline.push({ $sample: { size: 1 } });
    pipeline.push({ $project: { userSolved: 0, solution: 0 } });

    const results = await Question.aggregate(pipeline);
    if (results.length === 0) {
      return res.json({ question: null, message: "No unseen questions in this filter" });
    }

    const q = maskHiddenTests(results[0], req.user?.role === "admin");
    return res.json({ question: q });
  } catch (err) {
    next(err);
  }
}

export async function getQuestionBySlug(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const question = await Question.findOne({ slug: req.params.slug });
    if (!question) return res.status(404).json({ message: "Question not found" });

    const isAdmin = req.user?.role === "admin";
    const q = question.toJSON() as any;
    maskHiddenTests(q, isAdmin);
    if (!isAdmin) delete q.solution;

    return res.json(q);
  } catch (err) {
    next(err);
  }
}

export async function createQuestion(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const body = req.body ?? {};
    if (!body.title || !body.description || !body.difficulty || !body.topic) {
      return res.status(400).json({ message: "title, description, difficulty, and topic are required" });
    }
    body.slug = body.slug || slugify(body.title);
    body.createdBy = req.user!.userId;
    body.source = body.source ?? "manual";

    const question = await Question.create(body);
    return res.status(201).json(question);
  } catch (err: any) {
    if (err.code === 11000) return res.status(409).json({ message: "A question with that slug already exists" });
    next(err);
  }
}

export async function updateQuestion(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }
    const allowed = [
      "title", "description", "difficulty", "topic", "pattern",
      "companyTags", "constraints", "examples", "testCases",
      "starterCode", "solution", "hints", "expectedConcepts",
    ];
    const updates: Record<string, any> = {};
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.title) updates.slug = slugify(updates.title);

    const updated = await Question.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: "Question not found" });
    return res.json(updated);
  } catch (err: any) {
    if (err.code === 11000) return res.status(409).json({ message: "A question with that slug already exists" });
    next(err);
  }
}

export async function deleteQuestion(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }
    const deleted = await Question.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Question not found" });
    return res.json({ message: "Question deleted", _id: deleted._id });
  } catch (err) {
    next(err);
  }
}

export async function bulkCreateQuestions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const raw = Array.isArray(req.body) ? req.body : req.body?.questions;
    if (!Array.isArray(raw)) {
      return res.status(400).json({ message: "Body must be an array of questions or { questions: [...] }" });
    }

    let inserted = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const item of raw) {
      const q = { ...item };
      if (!q.title || !q.description || !q.difficulty || !q.topic) {
        errors.push(`${q.title ?? "(untitled)"}: missing required field`);
        continue;
      }
      try {
        q.slug = q.slug || slugify(q.title);
        q.createdBy = req.user!.userId;
        q.source = q.source ?? "manual";
        await Question.create(q);
        inserted++;
      } catch (e: any) {
        if (e.code === 11000) skipped++;
        else errors.push(`${q.title}: ${e.message}`);
      }
    }

    return res.json({ inserted, skipped, errors });
  } catch (err) {
    next(err);
  }
}

export async function uploadPDFQuestions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!req.file) return res.status(400).json({ message: "PDF file is required" });
    if (!isGeminiConfigured()) {
      return res.status(503).json({ message: "GEMINI_API_KEY is not configured. PDF question extraction requires Gemini AI." });
    }

    const text = await extractTextFromPDF(req.file.buffer);
    if (!text || text.trim().length < 20) {
      return res.status(400).json({ message: "Could not extract readable text from this PDF." });
    }
    const parsed = await parsePDFToQuestions(text);

    let inserted = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const item of parsed) {
      const q = { ...item };
      try {
        q.slug = q.slug || slugify(q.title);
        q.createdBy = req.user!.userId;
        q.source = "pdf";
        await Question.create(q);
        inserted++;
      } catch (e: any) {
        if (e.code === 11000) skipped++;
        else errors.push(`${q.title}: ${e.message}`);
      }
    }

    return res.json({ inserted, skipped, errors });
  } catch (err) {
    next(err);
  }
}

const MAX_AI_RETRIES = 3;

function isTitleTooSimilar(newTitle: string, existingTitles: string[]): boolean {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normalizedNew = normalize(newTitle);

  for (const existing of existingTitles) {
    const normalizedExisting = normalize(existing);
    if (normalizedNew === normalizedExisting) return true;
    if (
      (normalizedNew.includes(normalizedExisting) || normalizedExisting.includes(normalizedNew)) &&
      Math.min(normalizedNew.length, normalizedExisting.length) >= 8
    ) {
      return true;
    }
  }
  return false;
}

export async function generateAIQuestion(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({ message: "GEMINI_API_KEY is not configured. AI question generation requires Gemini AI." });
    }

    const { difficulty = "medium", topic = "arrays", targetCompany } = req.body ?? {};
    const existingQuestions = await Question.find({ topic }).select("title slug").lean();
    const existingTitles = existingQuestions.map((q) => q.title);
    const existingSlugs = new Set(existingQuestions.map((q) => q.slug));

    for (let attempt = 1; attempt <= MAX_AI_RETRIES; attempt++) {
      console.log(`[AI Gen] Attempt ${attempt}/${MAX_AI_RETRIES} for ${difficulty}/${topic}`);

      const generated = await generateDSAQuestion(difficulty, topic, targetCompany, existingTitles);
      generated.slug = slugify(generated.title);
      generated.createdBy = req.user!.userId;
      generated.source = "ai";

      if (existingSlugs.has(generated.slug) || isTitleTooSimilar(generated.title, existingTitles)) {
        existingTitles.push(generated.title);
        continue;
      }

      try {
        const question = await Question.create(generated);
        console.log(`[AI Gen] Successfully created: "${question.title}" on attempt ${attempt}`);
        return res.status(201).json(question);
      } catch (err: any) {
        if (err.code === 11000) {
          existingTitles.push(generated.title);
          continue;
        }
        throw err;
      }
    }

    return res.status(409).json({
      message: `Could not generate a unique question after ${MAX_AI_RETRIES} attempts. Try a different topic or difficulty.`,
    });
  } catch (err) {
    next(err);
  }
}
