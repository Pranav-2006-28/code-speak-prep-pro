import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../config/env";

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);

export async function generateText(prompt: string): Promise<string> {
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
  const result = await model.generateContent(prompt);
  return result.response.text();
}

export async function generateJSON<T>(prompt: string): Promise<T> {
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
  const fullPrompt = `${prompt}\n\nRespond ONLY with valid JSON. No markdown, no explanation, no code fences.`;
  const result = await model.generateContent(fullPrompt);
  const text = result.response.text().trim();
  // Strip markdown code fences if model includes them anyway
  const cleaned = text.replace(/^```[\w]*\n?/, "").replace(/\n?```$/, "").trim();
  return JSON.parse(cleaned) as T;
}

export async function scoreInterviewAnswer(
  question: string,
  answer: string,
  type: "hr" | "technical"
): Promise<{ score: number; feedback: string; transcript?: string }> {
  if (!answer || answer.trim().length < 5) {
    return { score: 0, feedback: "No answer provided" };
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
      score: Math.max(0, Math.min(100, result.score)),
      feedback: result.feedback,
    };
  } catch {
    // Fallback heuristic scoring
    const wordCount = answer.trim().split(/\s+/).length;
    const score = Math.min(70, 20 + wordCount * 2);
    return {
      score,
      feedback: "Your answer shows effort. Try to be more specific and structured in your response.",
    };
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
  targetCompany?: string
): Promise<any> {
  const prompt = `
Generate a unique ${difficulty} difficulty ${topic} coding problem${targetCompany ? ` commonly asked at ${targetCompany}` : ""}.

Return a JSON object with:
{
  "title": "string",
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
    "javascript": "/**\\n * @param {number[]} nums\\n * @return {number}\\n */\\nfunction solution(nums) {\\n  // Your code here\\n};",
    "python": "def solution(nums):\\n    # Your code here\\n    pass",
    "java": "class Solution {\\n    public int solution(int[] nums) {\\n        // Your code here\\n        return 0;\\n    }\\n}",
    "cpp": "#include<vector>\\nusing namespace std;\\nint solution(vector<int>& nums) {\\n    // Your code here\\n    return 0;\\n}"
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
): Promise<{ suggestions: string[]; aiRewrites: { original: string; improved: string }[] }> {
  const prompt = `
Analyze this resume text for ATS (Applicant Tracking System) optimization${targetRole ? ` for a ${targetRole} role` : ""}.

Resume:
${resumeText.slice(0, 8000)}

Return JSON:
{
  "suggestions": ["string (actionable suggestion)", ...],
  "aiRewrites": [
    {"original": "weak bullet point from resume", "improved": "stronger ATS-optimized version"},
    ...
  ]
}

Provide 5-8 suggestions and 3-5 rewrites.
`;
  return generateJSON<{ suggestions: string[]; aiRewrites: { original: string; improved: string }[] }>(prompt);
}
