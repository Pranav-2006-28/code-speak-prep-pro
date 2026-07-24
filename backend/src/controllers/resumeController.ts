import { Response, NextFunction } from "express";
import { ResumeAnalysis } from "../models/ResumeAnalysis";
import { extractTextFromPDF } from "../services/pdfParser";
import { computeATSScore } from "../services/scoring";
import { generateATSSuggestions } from "../services/gemini";
import { AuthRequest } from "../middleware/auth";

export async function analyzeResume(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!req.file) return res.status(400).json({ message: "PDF file is required" });

    const file = req.file as Express.Multer.File & { path?: string };
    const cloudinaryUrl = (file as any).secure_url ?? (file as any).path ?? "";

    // Parse PDF text from buffer or from Cloudinary path
    let text = "";
    try {
      if (file.buffer) {
        text = await extractTextFromPDF(file.buffer);
      } else {
        // File was already uploaded to Cloudinary; fetch the raw bytes
        const axios = (await import("axios")).default;
        const resp = await axios.get(cloudinaryUrl, { responseType: "arraybuffer" });
        text = await extractTextFromPDF(Buffer.from(resp.data));
      }
    } catch {
      text = "";
    }

    // Heuristic scoring
    const scores = computeATSScore(text, req.body.targetRole);

    // AI suggestions (non-blocking — fall back gracefully)
    let suggestions: string[] = [];
    let aiRewrites: { original: string; improved: string }[] = [];
    try {
      const ai = await generateATSSuggestions(text, req.body.targetRole);
      suggestions = ai.suggestions;
      aiRewrites = ai.aiRewrites;
    } catch {
      suggestions = ["Use strong action verbs like 'Led', 'Built', 'Optimized'", "Add quantifiable achievements", "Include relevant technologies"];
    }

    const analysis = await ResumeAnalysis.create({
      userId: req.user!.userId,
      fileName: req.file.originalname,
      cloudinaryUrl,
      ...scores,
      suggestions,
      aiRewrites,
    });

    return res.status(201).json(analysis);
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
