type DSAProblem = {
  title: string;
  description: string;
  difficulty: string;
  examples: Array<{ input: string; output: string; explanation?: string }>;
  constraints: string[];
  hints: string[];
};

const problems: Record<string, DSAProblem[]> = {
  beginner: [
    {
      title: "Two Sum",
      description: "Given an array of integers and a target, return the indices of the two numbers that add up to the target.",
      difficulty: "beginner",
      examples: [{ input: "nums = [2,7,11,15], target = 9", output: "[0,1]", explanation: "2 + 7 = 9" }],
      constraints: ["2 <= nums.length <= 10^4", "Exactly one valid answer exists"],
      hints: ["Use a hash map to store seen values.", "Check target - current for each index."]
    },
    {
      title: "Valid Parentheses",
      description: "Given a string containing brackets, determine if the input string is valid.",
      difficulty: "beginner",
      examples: [{ input: "s = '([])'", output: "true", explanation: "Each opening bracket is closed in the correct order." }],
      constraints: ["1 <= s.length <= 10^4", "s contains only bracket characters"],
      hints: ["A stack is useful here.", "Map closing brackets to their opening pair."]
    }
  ],
  intermediate: [
    {
      title: "Longest Substring Without Repeating Characters",
      description: "Return the length of the longest substring without repeating characters.",
      difficulty: "intermediate",
      examples: [{ input: "s = 'abcabcbb'", output: "3", explanation: "'abc' is the longest substring without repetition." }],
      constraints: ["0 <= s.length <= 5 * 10^4", "Use better than O(n^2) if possible"],
      hints: ["Try a sliding window.", "Track the last seen index of each character."]
    },
    {
      title: "Number of Islands",
      description: "Given a 2D grid of 1s and 0s, count the number of islands.",
      difficulty: "intermediate",
      examples: [{ input: "grid = [[1,1,0],[0,1,0],[1,0,1]]", output: "3" }],
      constraints: ["m, n <= 300", "Grid contains only 0 and 1"],
      hints: ["DFS or BFS both work well.", "Mark visited cells to avoid recounting."]
    }
  ],
  advanced: [
    {
      title: "LRU Cache",
      description: "Design a data structure that follows the constraints of a Least Recently Used cache.",
      difficulty: "advanced",
      examples: [{ input: "capacity = 2, put/get operations", output: "Return correct values while evicting least recently used items" }],
      constraints: ["get and put should run in O(1)", "1 <= capacity <= 3000"],
      hints: ["A hash map alone is not enough.", "Combine a doubly linked list with fast lookup."]
    },
    {
      title: "Word Ladder",
      description: "Find the length of the shortest transformation sequence from beginWord to endWord.",
      difficulty: "advanced",
      examples: [{ input: "beginWord = 'hit', endWord = 'cog'", output: "5" }],
      constraints: ["All words have the same length", "endWord may not always be reachable"],
      hints: ["This is a shortest path problem.", "Breadth-first search is a good fit."]
    }
  ]
};

export async function generateDSAProblem(difficulty: string): Promise<DSAProblem> {
  const bank = problems[difficulty] ?? problems.beginner;
  return bank[Math.floor(Math.random() * bank.length)];
}

export async function transcribeAudio(audioBlob: Blob): Promise<string> {
  const approxSeconds = Math.max(1, Math.round(audioBlob.size / 16000));
  return `Audio captured successfully (${approxSeconds}s). Automatic transcription needs a connected AI backend, so this restored version stores a placeholder transcript instead.`;
}

export async function generateInterviewFeedback(question: string, answer: string): Promise<string> {
  const answerLength = answer.trim().length;
  const feedback: string[] = [];

  if (answerLength < 80) {
    feedback.push("Try giving a longer answer with more structure using situation, action, and result.");
  } else {
    feedback.push("Your answer has a solid amount of detail; keep the structure clear from start to finish.");
  }

  if (!/\b(team|project|customer|result|learned|improved|built|led|delivered)\b/i.test(answer)) {
    feedback.push("Add one concrete example or measurable outcome to make the response more convincing.");
  } else {
    feedback.push("Good job referencing real work context; measurable impact would make it even stronger.");
  }

  if (/\b(um|uh|maybe|sort of|kind of)\b/i.test(answer)) {
    feedback.push("Reduce filler phrases and sound more confident and direct.");
  } else {
    feedback.push("The tone reads professional; keep your delivery concise and confident.");
  }

  return `Question: ${question} ${feedback.join(" ")}`;
}

// ------- Heuristic interview answer scoring (deterministic) -------
export interface AnswerScores {
  communication: number;
  grammar: number;
  vocabulary: number;
  confidence: number;
  professionalism: number;
  overall: number;
}

const FILLERS = /\b(um|uh|like|maybe|sort of|kind of|you know|basically)\b/gi;
const STAR = /\b(situation|task|action|result|challenge|approach|outcome|impact)\b/gi;
const IMPACT = /\b(team|project|customer|result|learned|improved|built|led|delivered|increased|reduced|launched|owned)\b/gi;

function clamp(n: number) { return Math.max(0, Math.min(100, Math.round(n))); }

export function scoreAnswer(_question: string, answer: string): AnswerScores {
  const text = (answer ?? "").trim();
  const words = text.split(/\s+/).filter(Boolean);
  const wc = words.length;
  const sentences = Math.max(1, (text.match(/[.!?]+/g) ?? []).length);
  const avgSentence = wc / sentences;
  const unique = new Set(words.map((w) => w.toLowerCase())).size;
  const lexicalDiversity = wc ? unique / wc : 0;
  const fillerHits = (text.match(FILLERS) ?? []).length;
  const starHits = (text.match(STAR) ?? []).length;
  const impactHits = (text.match(IMPACT) ?? []).length;

  // Communication: rewards adequate length (60-180 words) & STAR signals.
  const lengthScore = wc < 30 ? wc * 1.5 : wc <= 180 ? 70 + Math.min(20, (wc - 30) / 7.5) : Math.max(60, 100 - (wc - 180) / 6);
  const communication = clamp(lengthScore * 0.7 + Math.min(30, starHits * 10));

  // Grammar: penalise very long run-on sentences and very short fragments.
  const grammar = clamp(100 - Math.abs(avgSentence - 16) * 2.5);

  // Vocabulary: lexical diversity, capped sensibly.
  const vocabulary = clamp(40 + lexicalDiversity * 80);

  // Confidence: penalise filler words heavily.
  const confidence = clamp(95 - fillerHits * 12);

  // Professionalism: rewards concrete impact words, penalises slang.
  const slang = /\b(gonna|wanna|kinda|yeah|nope|stuff|thing)\b/gi;
  const slangHits = (text.match(slang) ?? []).length;
  const professionalism = clamp(70 + impactHits * 5 - slangHits * 8);

  const overall = clamp(
    communication * 0.3 + grammar * 0.15 + vocabulary * 0.15 + confidence * 0.2 + professionalism * 0.2,
  );
  return { communication, grammar, vocabulary, confidence, professionalism, overall };
}
