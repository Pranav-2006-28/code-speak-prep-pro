// Heuristic ATS scoring

const TECH_KEYWORDS = [
  "react", "node", "python", "javascript", "typescript", "java", "c++",
  "sql", "mongodb", "aws", "docker", "kubernetes", "git", "rest", "api",
  "machine learning", "data structures", "algorithms", "agile", "scrum",
  "html", "css", "express", "django", "spring", "tensorflow", "pytorch",
  "linux", "ci/cd", "microservices", "graphql", "redux", "next.js", "vue",
];

const SOFT_KEYWORDS = [
  "led", "built", "designed", "implemented", "optimized", "improved",
  "collaborated", "managed", "developed", "architected", "mentored",
  "delivered", "achieved", "reduced", "increased", "automated",
];

const SECTION_KEYWORDS = [
  "experience", "education", "skills", "projects", "summary", "objective",
  "certifications", "achievements", "internship", "work history",
];

export interface ATSScoreResult {
  atsScore: number;
  formattingScore: number;
  keywordScore: number;
  projectScore: number;
  experienceScore: number;
  missingKeywords: string[];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsKeyword(lower: string, kw: string): boolean {
  // Use boundary matching so "java" doesn't match "javascript", "git" doesn't match "digital", etc.
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(kw)}([^a-z0-9]|$)`, "i");
  return pattern.test(lower);
}

export function computeATSScore(text: string, _targetRole?: string): ATSScoreResult {
  const lower = (text ?? "").toLowerCase();

  if (!lower.trim()) {
    return {
      atsScore: 0,
      formattingScore: 0,
      keywordScore: 0,
      projectScore: 0,
      experienceScore: 0,
      missingKeywords: TECH_KEYWORDS.slice(0, 10),
    };
  }

  // Formatting score (0-100): sections present, reasonable length
  const sectionsFound = SECTION_KEYWORDS.filter((s) => containsKeyword(lower, s)).length;
  const formattingScore = Math.min(100, (sectionsFound / SECTION_KEYWORDS.length) * 100 + (text.length > 500 ? 20 : 0));

  // Keyword score (0-100)
  const foundKeywords = TECH_KEYWORDS.filter((kw) => containsKeyword(lower, kw));
  const missingKeywords = TECH_KEYWORDS.filter((kw) => !containsKeyword(lower, kw)).slice(0, 10);
  const keywordScore = Math.min(100, (foundKeywords.length / 12) * 100);

  // Experience score: action verbs, quantification
  const foundVerbs = SOFT_KEYWORDS.filter((v) => containsKeyword(lower, v));
  const hasNumbers = /\d+%|\d+\s+(users|engineers|systems|projects|months|years|requests)/.test(lower);
  const experienceScore = Math.min(100, foundVerbs.length * 10 + (hasNumbers ? 20 : 0));

  // Project score: project-specific signals
  const hasGithub = containsKeyword(lower, "github") || containsKeyword(lower, "gitlab");
  const hasProjects = containsKeyword(lower, "projects") || containsKeyword(lower, "project");
  const hasLiveUrl = /https?:\/\//.test(lower);
  const projectScore = Math.min(100, (hasProjects ? 40 : 0) + (hasGithub ? 30 : 0) + (hasLiveUrl ? 30 : 0));

  const atsScore = Math.round(
    formattingScore * 0.25 +
    keywordScore * 0.35 +
    experienceScore * 0.25 +
    projectScore * 0.15
  );

  return {
    atsScore: Math.min(100, Math.max(0, atsScore)),
    formattingScore: Math.round(formattingScore),
    keywordScore: Math.round(keywordScore),
    projectScore: Math.round(projectScore),
    experienceScore: Math.round(experienceScore),
    missingKeywords,
  };
}
