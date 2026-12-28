import { Response, NextFunction } from "express";
import mongoose from "mongoose";
import { InterviewSession } from "../models/InterviewSession";
import { DailyActivity } from "../models/DailyActivity";
import { scoreInterviewAnswer, scoreAudioBuffer } from "../services/gemini";
import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary";
import { isGeminiConfigured } from "../config/env";
import { AuthRequest } from "../middleware/auth";

const HR_QUESTIONS = [
  "Tell me about yourself.",
  "What are your greatest strengths?",
  "What is your biggest weakness?",
  "Why do you want to work here?",
  "Where do you see yourself in 5 years?",
  "Describe a challenge you faced and how you overcame it.",
  "Tell me about a time you worked in a team.",
  "How do you handle stress and pressure?",
  "What motivates you?",
  "Why are you leaving your current job?",
  "What are your salary expectations?",
  "How do you prioritize your work?",
  "Describe a situation where you showed leadership.",
  "Tell me about a time you failed and what you learned.",
  "What do you know about our company?",
  "How do you handle disagreements with a teammate?",
  "What is your greatest professional achievement?",
  "How do you stay updated with industry trends?",
  "Tell me about a time you went above and beyond.",
  "What soft skills do you think are most important?",
  "How do you handle feedback and criticism?",
  "Describe your ideal work environment.",
  "Tell me about a time you managed multiple priorities.",
  "What questions do you have for us?",
  "What makes you unique compared to other candidates?",
];

const TECHNICAL_QUESTIONS: Record<string, string[]> = {
  frontend: [
    "Explain the difference between var, let, and const in JavaScript.",
    "What is the virtual DOM in React and why is it useful?",
    "Explain event delegation in JavaScript.",
    "What is CSS specificity and how is it calculated?",
    "What are React hooks and why were they introduced?",
    "Explain the concept of closure in JavaScript.",
    "What is the difference between == and === in JavaScript?",
    "How does CSS Flexbox work? Explain the main properties.",
    "What is async/await and how does it work?",
    "Explain the difference between localStorage, sessionStorage, and cookies.",
    "What is CORS and how is it handled?",
    "Explain the concept of debouncing and throttling.",
    "What is the difference between null and undefined?",
    "How does the JavaScript event loop work?",
    "What are Web APIs and service workers?",
  ],
  backend: [
    "Explain the difference between REST and GraphQL.",
    "What is middleware in Express.js?",
    "How does JWT authentication work?",
    "Explain the difference between SQL and NoSQL databases.",
    "What is an index in a database and why is it important?",
    "Explain ACID properties in databases.",
    "What is the N+1 query problem?",
    "How do you handle rate limiting in APIs?",
    "What is the difference between authentication and authorization?",
    "Explain horizontal vs vertical scaling.",
    "What are microservices and their trade-offs?",
    "How does Redis work and when would you use it?",
    "What is a message queue and when would you use one?",
    "Explain database normalization.",
    "What is connection pooling?",
  ],
  fullstack: [
    "Explain the MVC architecture pattern.",
    "What is the difference between server-side rendering and client-side rendering?",
    "How do you handle state management in a large React application?",
    "What is CI/CD and why is it important?",
    "How do you approach API versioning?",
    "Explain the concept of a RESTful API.",
    "What security practices do you follow when building web applications?",
    "How do you optimize database queries?",
    "What is Docker and why is it useful?",
    "How do you approach testing in a fullstack application?",
    "Explain the difference between monolithic and microservices architecture.",
    "What is WebSocket and when would you use it?",
    "How do you handle errors in a production application?",
    "What is caching and what are different caching strategies?",
    "Explain the concept of eventual consistency.",
  ],
  default: [
    "What is object-oriented programming?",
    "Explain the SOLID principles.",
    "What is the difference between a stack and a queue?",
    "How does garbage collection work?",
    "What is a hash table?",
    "Explain time complexity notation (Big O).",
    "What is recursion and when would you use it?",
    "What is the difference between synchronous and asynchronous programming?",
    "How does HTTP work?",
    "What is a RESTful API?",
    "Explain the concept of version control.",
    "What is a design pattern? Name a few common ones.",
    "What is the difference between a process and a thread?",
    "Explain database indexing.",
    "What is a load balancer?",
  ],
};

function resolveRoleKey(role?: string): string {
  if (!role) return "default";
  const r = role.toLowerCase();
  if (r.includes("front")) return "frontend";
  if (r.includes("back")) return "backend";
  if (r.includes("full")) return "fullstack";
  return TECHNICAL_QUESTIONS[r] ? r : "default";
}

function pickRandom<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

export async function startHRInterview(_req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const questions = pickRandom(HR_QUESTIONS, 5);
    return res.json({ questions, type: "hr" });
  } catch (err) {
    next(err);
  }
}

export async function startTechnicalInterview(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const roleLabel = (req.query.role as string) ?? "General";
    const roleKey = resolveRoleKey(roleLabel);
    const bank = TECHNICAL_QUESTIONS[roleKey] ?? TECHNICAL_QUESTIONS.default;
    const questions = pickRandom(bank, 5);
    return res.json({ questions, type: "technical", role: roleLabel, bankKey: roleKey });
  } catch (err) {
    next(err);
  }
}

export async function submitAnswer(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const question = req.body?.question;
    const answer = typeof req.body?.answer === "string" ? req.body.answer : "";
    const type = req.body?.type ?? "hr";
    const audioFile = req.file;

    if (!question || typeof question !== "string" || question.trim().length < 3) {
      return res.status(400).json({ message: "A valid question is required" });
    }
    if (!["hr", "technical"].includes(type)) {
      return res.status(400).json({ message: "type must be 'hr' or 'technical'" });
    }
    if (!answer.trim() && !audioFile) {
      return res.status(400).json({ message: "answer or audio is required" });
    }

    let audioUrl = "";

    if (audioFile) {
      if (audioFile.buffer.length < 1024) {
        if (answer.trim().length > 5) {
          const textRes = await scoreInterviewAnswer(question, answer, type as "hr" | "technical");
          return res.json({ ...textRes, transcript: answer, audioUrl });
        }
        return res.status(400).json({
          message: "Your audio recording appears to be empty or silent. Please try again or type your answer instead.",
        });
      }

      // Optional archive to Cloudinary (non-fatal if unconfigured)
      if (isCloudinaryConfigured()) {
        try {
          const uploadResult = await new Promise<any>((resolve, reject) => {
            const stream = cloudinary.v2.uploader.upload_stream(
              { folder: "interview-ace/audio", resource_type: "video" },
              (err, result) => (err ? reject(err) : resolve(result))
            );
            stream.end(audioFile.buffer);
          });
          audioUrl = uploadResult?.secure_url ?? "";
        } catch (uploadErr: any) {
          console.warn("Audio Cloudinary upload failed (continuing with direct transcription):", uploadErr.message);
        }
      }

      if (!isGeminiConfigured()) {
        return res.status(503).json({
          message: "Voice transcription requires GEMINI_API_KEY to be configured on the server. Please use the typed answer option or configure Gemini AI.",
          audioUrl,
        });
      }

      try {
        const result = await scoreAudioBuffer(
          question,
          audioFile.buffer,
          audioFile.mimetype || "audio/webm",
          type as "hr" | "technical"
        );
        return res.json({ ...result, score: Math.max(0, Math.min(100, result.score)), audioUrl });
      } catch (audioErr: any) {
        console.error("Audio scoring failed:", audioErr.message);
        if (answer.trim().length > 5) {
          const fallback = await scoreInterviewAnswer(question, answer, type as "hr" | "technical");
          return res.json({ ...fallback, transcript: answer, audioUrl });
        }
        return res.status(502).json({
          message: "Could not transcribe/score audio recording via AI. Please try recording again or type your answer.",
          audioUrl,
        });
      }
    }

    // Text-only answer
    if (answer.trim().length < 5) {
      return res.status(400).json({ message: "Please provide a more detailed answer (at least a few words)." });
    }
    const result = await scoreInterviewAnswer(question, answer, type as "hr" | "technical");
    return res.json({ ...result, score: Math.max(0, Math.min(100, result.score)), transcript: answer, audioUrl });
  } catch (err) {
    next(err);
  }
}

export async function finishInterview(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { type, role, questions: qs, durationMinutes } = req.body ?? {};

    if (!type || !["hr", "technical", "gd"].includes(type)) {
      return res.status(400).json({ message: "type must be 'hr', 'technical', or 'gd'" });
    }
    if (!Array.isArray(qs) || qs.length === 0 || qs.length > 10) {
      return res.status(400).json({ message: "questions must be an array of 1-10 items" });
    }
    for (let i = 0; i < qs.length; i++) {
      if (typeof qs[i]?.score !== "number") {
        return res.status(400).json({ message: `questions[${i}].score must be a number` });
      }
    }

    const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
    const incomingScores = req.body?.scores;
    const n = qs.length;
    const avgQScore = clamp(qs.reduce((acc: number, q: any) => acc + clamp(q.score ?? 0), 0) / n);

    const scores = incomingScores && typeof incomingScores === "object"
      ? {
          confidence: clamp(Number(incomingScores.confidence) || avgQScore),
          communication: clamp(Number(incomingScores.communication) || avgQScore),
          grammar: clamp(Number(incomingScores.grammar) || avgQScore),
          vocabulary: clamp(Number(incomingScores.vocabulary) || avgQScore),
          professionalism: clamp(Number(incomingScores.professionalism) || avgQScore),
          ...(type === "technical" ? { technical: clamp(Number(incomingScores.technical) || avgQScore) } : {}),
        }
      : {
          confidence: avgQScore,
          communication: avgQScore,
          grammar: avgQScore,
          vocabulary: avgQScore,
          professionalism: avgQScore,
          ...(type === "technical" ? { technical: avgQScore } : {}),
        };

    const overallScore = avgQScore;

    const session = await InterviewSession.create({
      userId: req.user!.userId,
      type,
      role,
      questions: qs,
      scores,
      overallScore,
      durationMinutes: Math.max(0, Number(durationMinutes) || 0),
    });

    const today = new Date().toISOString().split("T")[0];
    await DailyActivity.findOneAndUpdate(
      { userId: req.user!.userId, date: today },
      { $inc: { interviewMinutes: Math.max(1, Number(durationMinutes) || 15) } },
      { upsert: true }
    );

    return res.status(201).json(session);
  } catch (err) {
    next(err);
  }
}

export async function getMyInterviews(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { type } = req.query;
    const query: Record<string, any> = { userId: req.user!.userId };
    if (type && ["hr", "technical", "gd"].includes(type as string)) query.type = type;

    const sessions = await InterviewSession.find(query).sort({ createdAt: -1 }).limit(50);
    return res.json(sessions);
  } catch (err) {
    next(err);
  }
}

export async function deleteInterview(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid interview session ID" });
    }
    const deleted = await InterviewSession.findOneAndDelete({
      _id: req.params.id,
      userId: req.user!.userId,
    });
    if (!deleted) return res.status(404).json({ message: "Interview session not found" });
    return res.json({ message: "Interview session deleted", _id: deleted._id });
  } catch (err) {
    next(err);
  }
}
