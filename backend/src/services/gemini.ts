import { GoogleGenerativeAI } from "@google/generative-ai";
import { env, isGeminiConfigured } from "../config/env";
import axios from "axios";

function getGenAI(): GoogleGenerativeAI {
  if (!isGeminiConfigured()) {
    const err: any = new Error("Gemini AI is not configured. Please set GEMINI_API_KEY in backend/.env.");
    err.status = 503;
    throw err;
  }
  return new GoogleGenerativeAI(env.GEMINI_API_KEY);
}

export async function generateText(prompt: string): Promise<string> {
  const model = getGenAI().getGenerativeModel({ model: "gemini-1.5-flash" });
  const result = await model.generateContent(prompt);
  return result.response.text();
}

export async function generateJSON<T>(prompt: string): Promise<T> {
  const model = getGenAI().getGenerativeModel({ model: "gemini-1.5-flash" });
  const fullPrompt = `${prompt}\n\nRespond ONLY with valid JSON. No markdown, no explanation, no code fences.`;
  const result = await model.generateContent(fullPrompt);
  const text = result.response.text().trim();
  const cleaned = text.replace(/^```[\w]*\n?/, "").replace(/\n?```$/, "").trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Deterministic heuristic fallback for typed answers when Gemini is unavailable.
 * Clearly labeled with scoringMode: "heuristic" so callers never confuse it with AI scoring.
 */
function heuristicInterviewScore(answer: string, type: "hr" | "technical"): { score: number; feedback: string } {
  const text = answer.trim();
  const words = text.split(/\s+/).filter(Boolean);
  const wc = words.length;
  const fillers = (text.match(/\b(um|uh|like|maybe|sort of|kind of|you know|basically)\b/gi) ?? []).length;
  const hasStar = /\b(situation|task|action|result|challenge|approach|outcome|impact)\b/gi.test(text);
  const hasTech = /\b(algorithm|complexity|O\(|time|space|api|database|index|cache|async|memory|state|component|http|schema|hash|tree|graph|stack|queue|heap|token|docker|test)\b/gi.test(text);
  const hasImpact = /\b(team|project|result|learned|improved|built|led|delivered|increased|reduced|launched|\d+%)\b/gi.test(text);

  let score = 35;
  score += Math.min(30, wc * 0.6);
  if (hasImpact) score += 12;
  if (type === "hr" && hasStar) score += 12;
  if (type === "technical" && hasTech) score += 15;
  score -= fillers * 4;
  score = Math.max(10, Math.min(92, Math.round(score)));

  const tips: string[] = [];
  if (wc < 40) tips.push("Expand your answer with more concrete details (aim for 60-150 words).");
  if (type === "hr" && !hasStar) tips.push("Use the STAR method (Situation, Task, Action, Result) to structure your response.");
  if (type === "technical" && !hasTech) tips.push("Include relevant technical concepts, trade-offs, and time/space complexity.");
  if (!hasImpact) tips.push("Mention measurable outcomes or concrete impact.");
  if (fillers > 0) tips.push("Avoid filler phrases to sound more concise and confident.");

  const feedback = (tips.length ? tips.join(" ") : "Good structure and detail.") +
    " (Scored using heuristic analysis because Gemini AI is unavailable.)";

  return { score, feedback };
}

export async function scoreInterviewAnswer(
  question: string,
  answer: string,
  type: "hr" | "technical"
): Promise<{ score: number; feedback: string; transcript?: string; scoringMode: "ai" | "heuristic" }> {
  if (!answer || answer.trim().length < 5) {
    return { score: 0, feedback: "No answer provided", scoringMode: "heuristic" };
  }

  if (!isGeminiConfigured()) {
    return { ...heuristicInterviewScore(answer, type), scoringMode: "heuristic" };
  }

  const prompt = `
You are an expert ${type === "technical" ? "technical" : "HR"} interviewer.
Evaluate the following interview answer:

Question: ${question}
Answer: ${answer}

Rate the answer from 0 to 100 based on:
${type === "hr"
      ? "- Clarity and communication (25%)\n- Relevance to question (25%)\n- Professional tone (25%)\n- Depth of response (25%)"
      : "- Technical accuracy (40%)\n- Problem-solving approach (30%)\n- Communication clarity (20%)\n- Completeness (10%)"}

Return JSON: { "score": <number 0-100>, "feedback": "<2-3 sentence constructive feedback>" }
`;

  try {
    const result = await generateJSON<{ score: number; feedback: string }>(prompt);
    return {
      score: Math.max(0, Math.min(100, Number(result.score) || 0)),
      feedback: String(result.feedback || "Good effort."),
      scoringMode: "ai",
    };
  } catch (err: any) {
    console.warn("Gemini interview scoring failed, falling back to heuristic:", err.message);
    return { ...heuristicInterviewScore(answer, type), scoringMode: "heuristic" };
  }
}

export async function parsePDFToQuestions(text: string): Promise<any[]> {
  const prompt = `
Extract DSA (Data Structures and Algorithms) coding problems from the following text.
Return a JSON array of question objects. Each object must have:
{
  "title": "string",
  "description": "string (full problem statement)",
  "difficulty": "easy" | "medium" | "hard",
  "topic": one of ["arrays","strings","linked-lists","stacks","queues","trees","bst","heaps","hashmaps","recursion","backtracking","greedy","dp","graphs","tries","segment-trees"],
  "companyTags": ["string"],
  "constraints": ["string"],
  "examples": [{"input": "string", "output": "string", "explanation": "string"}],
  "hints": ["string"],
  "expectedConcepts": ["string"]
}

Text:
${text.slice(0, 15000)}

Return ONLY the JSON array.
`;
  return generateJSON<any[]>(prompt);
}

export async function generateDSAQuestion(
  difficulty: string,
  topic: string,
  targetCompany?: string,
  existingTitles: string[] = []
): Promise<any> {
  const exclusionBlock =
    existingTitles.length > 0
      ? `\n\nIMPORTANT — The following questions ALREADY EXIST in our database. You MUST NOT generate any question with the same title, concept, or similar problem statement as any of these:\n${existingTitles.map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\nGenerate a COMPLETELY DIFFERENT and ORIGINAL problem that is NOT a rephrasing of any question above.\n`
      : "";

  const prompt = `
Generate a unique ${difficulty} difficulty ${topic} coding problem${targetCompany ? ` commonly asked at ${targetCompany}` : ""}.
${exclusionBlock}
Return a JSON object with:
{
  "title": "string (must be unique and creative — NOT a common LeetCode title)",
  "description": "string (full problem statement with clear examples)",
  "difficulty": "${difficulty}",
  "topic": "${topic}",
  "companyTags": ["${targetCompany ?? "Google"}"],
  "constraints": ["1 <= n <= 10^5", "..."],
  "examples": [
    {"input": "string", "output": "string", "explanation": "string"},
    {"input": "string", "output": "string", "explanation": "string"}
  ],
  "testCases": [
    {"input": "string", "expectedOutput": "string", "hidden": false},
    {"input": "string", "expectedOutput": "string", "hidden": true},
    {"input": "string", "expectedOutput": "string", "hidden": true}
  ],
  "starterCode": {
    "javascript": "const fs = require('fs');\\nconst input = fs.readFileSync(0, 'utf8').trim();\\n// Parse input and print result",
    "python": "import sys\\ndata = sys.stdin.read().strip()\\n# Parse input and print result",
    "java": "import java.util.*;\\npublic class Solution {\\n    public static void main(String[] args) {\\n        Scanner sc = new Scanner(System.in);\\n    }\\n}",
    "cpp": "#include <bits/stdc++.h>\\nusing namespace std;\\nint main() {\\n    // Parse input and print result\\n    return 0;\\n}"
  },
  "hints": ["string", "string"],
  "expectedConcepts": ["string", "string"],
  "pattern": "string"
}
`;
  return generateJSON<any>(prompt);
}

export async function generateATSSuggestions(
  resumeText: string,
  targetRole?: string
): Promise<{
  suggestions: string[];
  aiRewrites: { original: string; improved: string }[];
  atsScore: number;
  formattingScore: number;
  keywordScore: number;
  projectScore: number;
  experienceScore: number;
  missingKeywords: string[];
}> {
  const prompt = `
Analyze this resume text for ATS (Applicant Tracking System) optimization${targetRole ? ` for a ${targetRole} role` : ""}.

Resume:
${resumeText.slice(0, 8000)}

Return JSON:
{
  "atsScore": <number 0-100 (overall score)>,
  "formattingScore": <number 0-100>,
  "keywordScore": <number 0-100>,
  "projectScore": <number 0-100>,
  "experienceScore": <number 0-100>,
  "missingKeywords": ["string", "string", ...],
  "suggestions": ["string (actionable suggestion)", ...],
  "aiRewrites": [
    {"original": "weak bullet point from resume", "improved": "stronger ATS-optimized version"},
    ...
  ]
}

Provide accurate scoring based on industry standards. Provide 5-8 suggestions and 3-5 rewrites.
`;
  return generateJSON<any>(prompt);
}

async function scoreAudioBufferWithGemini(
  question: string,
  buffer: Buffer,
  mimeType: string,
  type: "hr" | "technical"
): Promise<{ score: number; feedback: string; transcript: string; scoringMode: "ai" }> {
  const prompt = `
You are an expert ${type === "technical" ? "technical" : "HR"} interviewer.
Listen to the audio answer for this question: "${question}"

Provide a JSON response with:
{
  "transcript": "<exact transcription of the audio>",
  "score": <number 0-100>,
  "feedback": "<2-3 sentence constructive feedback>"
}

Score based on:
${type === "hr"
      ? "- Clarity and communication (25%)\n- Relevance to question (25%)\n- Professional tone (25%)\n- Depth of response (25%)"
      : "- Technical accuracy (40%)\n- Problem-solving approach (30%)\n- Communication clarity (20%)\n- Completeness (10%)"}

Respond ONLY with valid JSON.
`;

  const base64 = buffer.toString("base64");
  const candidates = [mimeType, "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg"]
    .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

  for (const mt of candidates) {
    try {
      const model = getGenAI().getGenerativeModel({ model: "gemini-1.5-flash" });
      const result = await model.generateContent([
        { inlineData: { mimeType: mt, data: base64 } },
        prompt,
      ]);

      const text = result.response.text().trim();
      const cleaned = text.replace(/^```[\w]*\n?/, "").replace(/\n?```$/, "").trim();
      const parsed = JSON.parse(cleaned);

      return {
        transcript: parsed.transcript || "",
        score: Math.max(0, Math.min(100, Number(parsed.score) || 0)),
        feedback: parsed.feedback || "Good effort.",
        scoringMode: "ai",
      };
    } catch (err: any) {
      console.error(`Audio scoring with MIME ${mt} failed:`, err.message);
      continue;
    }
  }

  throw new Error("Gemini could not process the audio with any supported format");
}

export async function scoreAudioBuffer(
  question: string,
  buffer: Buffer,
  mimeType: string,
  type: "hr" | "technical"
): Promise<{ score: number; feedback: string; transcript: string; scoringMode: "ai" }> {
  return scoreAudioBufferWithGemini(question, buffer, mimeType || "audio/webm", type);
}

export async function scoreAudioAnswer(
  question: string,
  audioUrl: string,
  type: "hr" | "technical"
): Promise<{ score: number; feedback: string; transcript: string; scoringMode: "ai" }> {
  let buffer: Buffer;
  let mimeType = "audio/webm";
  try {
    const resp = await axios.get(audioUrl, { responseType: "arraybuffer", timeout: 15000 });
    buffer = Buffer.from(resp.data);
    if (resp.headers["content-type"]) mimeType = String(resp.headers["content-type"]).split(";")[0];
  } catch (dlErr) {
    console.error("Failed to download audio from Cloudinary:", dlErr);
    throw new Error("Could not download audio file");
  }
  return scoreAudioBufferWithGemini(question, buffer, mimeType, type);
}
