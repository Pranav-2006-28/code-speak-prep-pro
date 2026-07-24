import { Response, NextFunction } from "express";
import { Question } from "../models/Question";
import { UserProgress } from "../models/UserProgress";
import { slugify } from "../utils/slugify";
import { parsePDFToQuestions, generateDSAQuestion } from "../services/gemini";
import { extractTextFromPDF } from "../services/pdfParser";
import { cloudinary } from "../config/cloudinary";
import { AuthRequest } from "../middleware/auth";

export async function getQuestions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { difficulty, topic, company, search, page = "1", limit = "20", unseen } = req.query as Record<string, string>;
    const query: Record<string, any> = {};

    if (difficulty) query.difficulty = difficulty;
    if (topic) query.topic = topic;
    if (company) query.companyTags = { $in: [new RegExp(company, "i")] };
    if (search) query.title = { $regex: search, $options: "i" };

    // Unseen: exclude already solved problems
    if (unseen === "true" && req.user) {
      const solved = await UserProgress.find({ userId: req.user.userId, status: "solved" }).select("problemId");
      const solvedIds = solved.map((p) => p.problemId);
      query._id = { $nin: solvedIds };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [questions, total] = await Promise.all([
      Question.find(query).select("-testCases -solution -starterCode").skip(skip).limit(parseInt(limit)).sort({ createdAt: -1 }),
      Question.countDocuments(query),
    ]);

    return res.json({ questions, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
}

export async function getNextQuestion(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { difficulty, topic } = req.query as Record<string, string>;
    const query: Record<string, any> = {};
    if (difficulty) query.difficulty = difficulty;
    if (topic) query.topic = topic;

    if (req.user) {
      const solved = await UserProgress.find({ userId: req.user.userId, status: "solved" }).select("problemId");
      const solvedIds = solved.map((p) => p.problemId);
      query._id = { $nin: solvedIds };
    }

    const count = await Question.countDocuments(query);
    if (count === 0) return res.json({ question: null, message: "No unseen questions in this filter" });

    const skip = Math.floor(Math.random() * count);
    const question = await Question.findOne(query).skip(skip);
    return res.json({ question });
  } catch (err) {
    next(err);
  }
}

export async function getQuestionBySlug(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const question = await Question.findOne({ slug: req.params.slug });
    if (!question) return res.status(404).json({ message: "Question not found" });

    // If user is logged in, mask hidden test cases
    const q = question.toJSON() as any;
    if (!req.user || req.user.role !== "admin") {
      q.testCases = q.testCases.filter((tc: any) => !tc.hidden);
    }

    return res.json(q);
  } catch (err) {
    next(err);
  }
}

export async function createQuestion(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const body = req.body;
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

export async function bulkCreateQuestions(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const questions = req.body as any[];
    if (!Array.isArray(questions)) return res.status(400).json({ message: "Body must be an array" });

    let inserted = 0, skipped = 0;
    const errors: string[] = [];

    for (const q of questions) {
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

    const text = await extractTextFromPDF(req.file.buffer);
    const parsed = await parsePDFToQuestions(text);

    let inserted = 0, skipped = 0;
    const errors: string[] = [];

    for (const q of parsed) {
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

export async function generateAIQuestion(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { difficulty = "medium", topic = "arrays", targetCompany } = req.body;
    const generated = await generateDSAQuestion(difficulty, topic, targetCompany);
    generated.slug = slugify(generated.title);
    generated.createdBy = req.user!.userId;
    generated.source = "ai";

    // Dedupe check
    const exists = await Question.findOne({ slug: generated.slug });
    if (exists) {
      return res.status(409).json({ message: "A similar question already exists", existing: exists });
    }

    const question = await Question.create(generated);
    return res.status(201).json(question);
  } catch (err) {
    next(err);
  }
}
