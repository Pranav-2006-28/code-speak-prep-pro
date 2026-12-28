// ============================================================
// Interview Ace — Domain types
// These mirror the MongoDB schemas your backend will expose.
// ============================================================

export type ID = string;
export type ISODate = string;

export type Role = "user" | "admin";

export interface User {
  _id: ID;
  name: string;
  email: string;
  profilePhoto?: string;
  college?: string;
  branch?: string;
  graduationYear?: number;
  targetRole?: string;
  targetCompany?: string;
  targetCompanies?: string[];
  role: Role;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface AuthSession {
  user: User;
  accessToken: string;
  refreshToken?: string;
}

// ----- DSA -----
export type Difficulty = "easy" | "medium" | "hard";

export type DSATopic =
  | "arrays" | "strings" | "linked-lists" | "stacks" | "queues"
  | "trees" | "bst" | "heaps" | "hashmaps" | "recursion"
  | "backtracking" | "greedy" | "dp" | "graphs" | "tries" | "segment-trees";

export interface DSAExample { input: string; output: string; explanation?: string; }
export interface DSATestCase { input: string; expectedOutput: string; hidden?: boolean; }

export interface DSAQuestion {
  _id: ID;
  title: string;
  slug: string;
  description: string;
  difficulty: Difficulty;
  topic: DSATopic;
  pattern?: string;
  companyTags: string[];
  constraints: string[];
  examples: DSAExample[];
  testCases: DSATestCase[];
  starterCode: Record<string, string>;
  solution?: Record<string, string>;
  hints: string[];
  expectedConcepts: string[];
  createdAt: ISODate;
}

export interface Submission {
  _id: ID;
  userId: ID;
  problemId: ID;
  language: "javascript" | "python" | "java" | "cpp";
  sourceCode: string;
  verdict: "accepted" | "wrong-answer" | "tle" | "runtime-error" | "compile-error";
  runtimeMs: number;
  memoryKb: number;
  createdAt: ISODate;
}

// ----- Resume -----
export interface ResumeAnalysis {
  _id: ID;
  userId: ID;
  fileName: string;
  atsScore: number;
  formattingScore: number;
  keywordScore: number;
  projectScore: number;
  experienceScore: number;
  missingKeywords: string[];
  suggestions: string[];
  aiRewrites?: { original: string; improved: string }[];
  createdAt: ISODate;
}

// ----- Interviews -----
export interface InterviewSession {
  _id: ID;
  userId: ID;
  type: "hr" | "technical" | "gd";
  role?: string;
  questions: { question: string; answer: string; score: number; feedback: string }[];
  scores: {
    confidence: number;
    communication: number;
    grammar: number;
    vocabulary: number;
    professionalism: number;
    technical?: number;
  };
  overallScore: number;
  durationMinutes?: number;
  createdAt: ISODate;
}

// ----- Readiness -----
export interface PlacementReadiness {
  userId: ID;
  dsa: number;          // 0-100
  resume: number;
  technical: number;
  hr: number;
  communication: number;
  consistency: number;
  overall: number;
  category: "Beginner" | "Intermediate" | "Interview Ready" | "Highly Competitive";
  updatedAt: ISODate;
}

export interface CompanyReadiness {
  userId: ID;
  company: string;
  score: number;
  missingSkills: string[];
  recommendedTimelineWeeks: number;
  updatedAt: ISODate;
}