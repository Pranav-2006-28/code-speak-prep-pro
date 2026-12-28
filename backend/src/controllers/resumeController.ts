import { Response, NextFunction } from "express";
import { ResumeAnalysis } from "../models/ResumeAnalysis";
import { extractTextFromPDF } from "../services/pdfParser";
import { computeATSScore } from "../services/scoring";
import { generateATSSuggestions } from "../services/gemini";
import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary";
import { isGeminiConfigured } from "../config/env";
import { AuthRequest } from "../middleware/auth";

export async function analyzeResume(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!req.file) return res.status(400).json({ message: "PDF file is required" });

    const file = req.file as Express.Multer.File;
    const targetRole = typeof req.body?.targetRole === "string" ? req.body.targetRole.trim().slice(0, 100) : undefined;

    // Upload to Cloudinary only if configured
    let cloudinaryUrl = "";
    if (isCloudinaryConfigured()) {
      try {
        const uploadResult = await new Promise<any>((resolve, reject) => {
          const stream = cloudinary.v2.uploader.upload_stream(
            { folder: "interview-ace/resumes", resource_type: "raw" },
            (err, result) => {
              if (err) reject(err);
              else resolve(result);
            }
          );
          stream.end(file.buffer);
        });
        cloudinaryUrl = uploadResult?.secure_url ?? "";
      } catch (uploadErr: any) {
        console.warn("Cloudinary resume upload failed (continuing analysis):", uploadErr.message);
      }
    }

    // Parse PDF text
    let text = "";
    try {
      text = await extractTextFromPDF(file.buffer);
    } catch (parseErr: any) {
      console.error("PDF parse failed:", parseErr.message);
      return res.status(400).json({ message: "Could not read this PDF file. Please upload a valid, text-based PDF." });
    }

    if (!text || text.trim().length < 30) {
      return res.status(400).json({
        message: "Not enough selectable text found in this PDF. Scanned image-only resumes are not supported.",
      });
    }

    let scoringMode: "ai" | "heuristic" = "heuristic";
    let aiResult: any;

    if (isGeminiConfigured()) {
      try {
        aiResult = await generateATSSuggestions(text, targetRole);
        scoringMode = "ai";
      } catch (err: any) {
        console.warn("AI ATS generation failed, falling back to heuristic:", err.message);
      }
    }

    if (!aiResult) {
      const fallbackScores = computeATSScore(text, targetRole);
      aiResult = {
        ...fallbackScores,
        suggestions: [
          "Use strong action verbs like 'Led', 'Built', 'Optimized', and 'Architected'.",
          "Quantify achievements with numbers, percentages, or scale metrics.",
          "Include relevant technical keywords from your target job description.",
          "Note: Analysis used deterministic keyword heuristics because Gemini AI is unavailable.",
        ],
        aiRewrites: [],
      };
    }

    const clamp = (n: unknown) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

    const analysis = await ResumeAnalysis.create({
      userId: req.user!.userId,
      fileName: req.file.originalname,
      cloudinaryUrl,
      atsScore: clamp(aiResult.atsScore),
      formattingScore: clamp(aiResult.formattingScore),
      keywordScore: clamp(aiResult.keywordScore),
      projectScore: clamp(aiResult.projectScore),
      experienceScore: clamp(aiResult.experienceScore),
      missingKeywords: Array.isArray(aiResult.missingKeywords) ? aiResult.missingKeywords : [],
      suggestions: Array.isArray(aiResult.suggestions) ? aiResult.suggestions : [],
      aiRewrites: Array.isArray(aiResult.aiRewrites) ? aiResult.aiRewrites : [],
    });

    return res.status(201).json({ ...analysis.toJSON(), scoringMode });
  } catch (err) {
    next(err);
  }
}

export async function getMyAnalyses(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const analyses = await ResumeAnalysis.find({ userId: req.user!.userId })
      .sort({ createdAt: -1 })
      .limit(10);
    return res.json(analyses);
  } catch (err) {
    next(err);
  }
}

export async function getLatestAnalysis(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const analysis = await ResumeAnalysis.findOne({ userId: req.user!.userId }).sort({ createdAt: -1 });
    return res.json(analysis);
  } catch (err) {
    next(err);
  }
}
