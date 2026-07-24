// Heuristic ATS scoring — ported from ResumeATS.tsx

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

export function computeATSScore(text: string, targetRole?: string): ATSScoreResult {
  const lower = text.toLowerCase();
  const words = lower.split(/\s+/);

  // Formatting score (0-100): sections present, reasonable length
  const sectionsFound = SECTION_KEYWORDS.filter((s) => lower.includes(s)).length;
  const formattingScore = Math.min(100, (sectionsFound / SECTION_KEYWORDS.length) * 100 + (text.length > 500 ? 20 : 0));

  // Keyword score (0-100)
  const foundKeywords = TECH_KEYWORDS.filter((kw) => lower.includes(kw));
  const missingKeywords = TECH_KEYWORDS.filter((kw) => !lower.includes(kw)).slice(0, 10);
  const keywordScore = Math.min(100, (foundKeywords.length / TECH_KEYWORDS.length) * 100);

  // Experience score: action verbs, quantification
  const foundVerbs = SOFT_KEYWORDS.filter((v) => lower.includes(v));
  const hasNumbers = /\d+%|\d+ (users|engineers|systems|projects|months|years)/.test(lower);
  const experienceScore = Math.min(100, (foundVerbs.length * 8) + (hasNumbers ? 20 : 0));

  // Project score: project-specific signals
  const hasGithub = lower.includes("github") || lower.includes("gitlab");
  const hasProjects = lower.includes("project");
  const hasLiveUrl = /https?:\/\//.test(lower);
  const projectScore = Math.min(100, (hasProjects ? 40 : 0) + (hasGithub ? 30 : 0) + (hasLiveUrl ? 30 : 0));

  // Weighted ATS score
  const atsScore = Math.round(
    formattingScore * 0.25 +
    keywordScore * 0.35 +
    experienceScore * 0.25 +
    projectScore * 0.15
  );

  return {
    atsScore: Math.min(100, atsScore),
    formattingScore: Math.round(formattingScore),
    keywordScore: Math.round(keywordScore),
    projectScore: Math.round(projectScore),
    experienceScore: Math.round(experienceScore),
    missingKeywords,
  };
}
