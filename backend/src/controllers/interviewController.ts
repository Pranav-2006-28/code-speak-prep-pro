import { Response, NextFunction } from "express";
import { InterviewSession } from "../models/InterviewSession";
import { DailyActivity } from "../models/DailyActivity";
import { scoreInterviewAnswer } from "../services/gemini";
import { AuthRequest } from "../middleware/auth";

// ── HR Question Bank (25 questions) ─────────────────────────────────────────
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

// ── Technical Question Banks by Role ─────────────────────────────────────────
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

function pickRandom<T>(arr: T[], n: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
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
    const role = (req.query.role as string) ?? "default";
    const bank = TECHNICAL_QUESTIONS[role] ?? TECHNICAL_QUESTIONS.default;
    const questions = pickRandom(bank, 5);
    return res.json({ questions, type: "technical", role });
  } catch (err) {
    next(err);
  }
}

export async function submitAnswer(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { question, answer, type = "hr" } = req.body;
    if (!question || !answer) {
      return res.status(400).json({ message: "question and answer are required" });
    }

    // Check if audio was uploaded
    const audioUrl = (req.file as any)?.secure_url ?? (req.file as any)?.path ?? "";

    const result = await scoreInterviewAnswer(question, answer, type as "hr" | "technical");
    return res.json({ ...result, audioUrl });
  } catch (err) {
    next(err);
  }
}

export async function finishInterview(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { type, role, questions: qs, durationMinutes } = req.body;
    if (!type || !qs?.length) {
      return res.status(400).json({ message: "type and questions are required" });
    }

    // Aggregate scores
    const scores = {
      confidence: 0,
      communication: 0,
      grammar: 0,
      vocabulary: 0,
      professionalism: 0,
      technical: type === "technical" ? 0 : undefined,
    };
    let scoreTotal = 0;
    for (const q of qs) {
      scoreTotal += q.score ?? 0;
      scores.confidence += Math.min(100, (q.score ?? 0) + 5);
      scores.communication += q.score ?? 0;
      scores.grammar += Math.min(100, (q.score ?? 0) + 8);
      scores.vocabulary += Math.min(100, (q.score ?? 0) + 3);
      scores.professionalism += Math.min(100, (q.score ?? 0) + 10);
      if (type === "technical" && scores.technical !== undefined) {
        scores.technical += q.score ?? 0;
      }
    }
    const n = qs.length;
    scores.confidence = Math.round(scores.confidence / n);
    scores.communication = Math.round(scores.communication / n);
    scores.grammar = Math.round(scores.grammar / n);
    scores.vocabulary = Math.round(scores.vocabulary / n);
    scores.professionalism = Math.round(scores.professionalism / n);
    if (scores.technical !== undefined) scores.technical = Math.round(scores.technical / n);

    const overallScore = Math.round(scoreTotal / n);

    const session = await InterviewSession.create({
      userId: req.user!.userId,
      type,
      role,
      questions: qs,
      scores,
      overallScore,
      durationMinutes: durationMinutes ?? 0,
    });

    // Update daily activity
    const today = new Date().toISOString().split("T")[0];
    await DailyActivity.findOneAndUpdate(
      { userId: req.user!.userId, date: today },
      { $inc: { interviewMinutes: durationMinutes ?? 15 } },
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
    if (type) query.type = type;

    const sessions = await InterviewSession.find(query).sort({ createdAt: -1 }).limit(20);
    return res.json(sessions);
  } catch (err) {
    next(err);
  }
}
