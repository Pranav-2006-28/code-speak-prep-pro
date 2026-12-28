import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import ProtectedRoute from "@/components/ProtectedRoute";
import Navbar from "@/components/Navbar";
import History from "@/pages/History";
import Dashboard from "@/pages/Dashboard";
import Problems from "@/pages/Problems";
import { scoreAnswer, generateInterviewFeedback, generateDSAProblem } from "@/lib/google";
import type { User, InterviewSession, DSAQuestion } from "@/types";

const mockUser: User = {
  _id: "user-1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "user",
  targetCompanies: ["Google"],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

let currentUser: User | null = mockUser;
let authLoading = false;

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: currentUser,
    loading: authLoading,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const mockSessions: InterviewSession[] = [
  {
    _id: "sess-1",
    userId: "user-1",
    type: "hr",
    questions: [{ question: "Tell me about yourself", answer: "I build reliable software.", score: 82, feedback: "Clear and concise." }],
    scores: { confidence: 80, communication: 84, grammar: 85, vocabulary: 78, professionalism: 82 },
    overallScore: 82,
    createdAt: "2026-02-01T10:00:00.000Z",
  },
  {
    _id: "sess-2",
    userId: "user-1",
    type: "technical",
    role: "Frontend Engineer",
    questions: [{ question: "Explain closures", answer: "Lexical scope retained by inner functions.", score: 90, feedback: "Accurate explanation." }],
    scores: { confidence: 88, communication: 90, grammar: 92, vocabulary: 87, professionalism: 90, technical: 91 },
    overallScore: 90,
    createdAt: "2026-02-02T10:00:00.000Z",
  },
];

const mockQuestions: DSAQuestion[] = [
  {
    _id: "q-1",
    title: "Two Sum",
    slug: "two-sum",
    description: "Find two numbers adding up to target.",
    difficulty: "easy",
    topic: "arrays",
    companyTags: ["Google", "Amazon"],
    constraints: [],
    examples: [],
    testCases: [],
    starterCode: {},
    hints: [],
    expectedConcepts: [],
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    _id: "q-2",
    title: "LRU Cache",
    slug: "lru-cache",
    description: "Design an LRU cache.",
    difficulty: "medium",
    topic: "hashmaps",
    companyTags: ["Meta"],
    constraints: [],
    examples: [],
    testCases: [],
    starterCode: {},
    hints: [],
    expectedConcepts: [],
    createdAt: "2026-01-02T00:00:00.000Z",
  },
];

const removeInterviewMock = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/api/interviews", () => ({
  InterviewsAPI: {
    listByUser: vi.fn().mockImplementation(() => Promise.resolve(mockSessions)),
    remove: (id: string) => removeInterviewMock(id),
    startHR: vi.fn().mockResolvedValue({ questions: ["Tell me about yourself."], type: "hr" }),
    startTechnical: vi.fn().mockResolvedValue({ questions: ["Explain event loop."], type: "technical" }),
  },
}));

vi.mock("@/lib/api/questions", () => ({
  QuestionsAPI: {
    list: vi.fn().mockImplementation(() => Promise.resolve(mockQuestions)),
  },
}));

vi.mock("@/lib/api/submissions", () => ({
  SubmissionsAPI: {
    solvedProblemIds: vi.fn().mockResolvedValue(["q-1"]),
    listByUser: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@/lib/api/resume", () => ({
  ResumeAPI: {
    listByUser: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@/lib/api/readiness", () => ({
  ReadinessAPI: {
    getStats: vi.fn().mockResolvedValue({
      userId: "user-1",
      dsa: 50,
      resume: 70,
      technical: 90,
      hr: 82,
      communication: 86,
      consistency: 40,
      overall: 68,
      category: "Interview Ready",
      dsaStats: {
        byDifficulty: { easy: 1, medium: 0, hard: 0 },
        byTopic: { arrays: 1 },
        strongest: "arrays",
        weakest: "—",
        totalSolved: 1,
      },
      updatedAt: "2026-02-02T10:00:00.000Z",
    }),
    getCompanyScores: vi.fn().mockResolvedValue([{ name: "Google", score: 50 }]),
  },
}));

function renderWithProviders(ui: React.ReactElement, initialRoute = "/") {
  return render(
    <ThemeProvider>
      <TooltipProvider>
        <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </ThemeProvider>
  );
}

describe("Interview Ace Frontend Tests", () => {
  beforeEach(() => {
    currentUser = mockUser;
    authLoading = false;
    removeInterviewMock.mockClear();
  });

  describe("ProtectedRoute", () => {
    it("redirects unauthenticated users to /login", () => {
      currentUser = null;
      renderWithProviders(
        <Routes>
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/dashboard" element={<ProtectedRoute><div>Secret</div></ProtectedRoute>} />
        </Routes>,
        "/dashboard"
      );
      expect(screen.getByText("Login Page")).toBeInTheDocument();
    });

    it("blocks non-admin users from requireAdmin routes", () => {
      currentUser = { ...mockUser, role: "user" };
      renderWithProviders(
        <Routes>
          <Route path="/dashboard" element={<div>Dashboard Fallback</div>} />
          <Route path="/admin" element={<ProtectedRoute requireAdmin><div>Admin Panel</div></ProtectedRoute>} />
        </Routes>,
        "/admin"
      );
      expect(screen.getByText("Dashboard Fallback")).toBeInTheDocument();
    });

    it("allows admin users on requireAdmin routes", () => {
      currentUser = { ...mockUser, role: "admin" };
      renderWithProviders(
        <Routes>
          <Route path="/admin" element={<ProtectedRoute requireAdmin><div>Admin Panel</div></ProtectedRoute>} />
        </Routes>,
        "/admin"
      );
      expect(screen.getByText("Admin Panel")).toBeInTheDocument();
    });
  });

  describe("Navbar", () => {
    it("renders Interview Ace branding and toggles mobile menu", () => {
      renderWithProviders(<Navbar />);
      expect(screen.getByText(/Interview/i)).toBeInTheDocument();
      const menuBtn = screen.getByLabelText("Open navigation menu");
      fireEvent.click(menuBtn);
      expect(screen.getByLabelText("Mobile navigation")).toBeInTheDocument();
    });
  });

  describe("History page", () => {
    it("loads interview sessions asynchronously and supports delete", async () => {
      renderWithProviders(<History />);
      await waitFor(() => {
        expect(screen.getByText(/hr Interview/i)).toBeInTheDocument();
        expect(screen.getByText(/technical Interview/i)).toBeInTheDocument();
      });
      const deleteButtons = screen.getAllByRole("button", { name: /delete/i });
      fireEvent.click(deleteButtons[0]);
      await waitFor(() => {
        expect(removeInterviewMock).toHaveBeenCalledWith("sess-1");
      });
    });
  });

  describe("Dashboard page", () => {
    it("renders readiness metrics and company scores safely", async () => {
      renderWithProviders(<Dashboard />);
      await waitFor(() => {
        expect(screen.getByText(/Interview Ready/i)).toBeInTheDocument();
        expect(screen.getByText("68")).toBeInTheDocument();
        expect(screen.getByText("arrays")).toBeInTheDocument();
      });
    });
  });

  describe("Problems page", () => {
    it("loads questions and filters by search and difficulty", async () => {
      renderWithProviders(<Problems />);
      await waitFor(() => {
        expect(screen.getByText("Two Sum")).toBeInTheDocument();
        expect(screen.getByText("LRU Cache")).toBeInTheDocument();
      });
      fireEvent.change(screen.getByPlaceholderText("Search problems…"), { target: { value: "LRU" } });
      expect(screen.queryByText("Two Sum")).not.toBeInTheDocument();
      expect(screen.getByText("LRU Cache")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Clear" }));
      expect(screen.getByText("Two Sum")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "easy" }));
      expect(screen.getByText("Two Sum")).toBeInTheDocument();
      expect(screen.queryByText("LRU Cache")).not.toBeInTheDocument();
    });
  });

  describe("Heuristic Interview Scoring Helpers", () => {
    it("scores a detailed answer higher than a vague answer with fillers", () => {
      const weak = scoreAnswer("Tell me about yourself", "um uh maybe like stuff");
      const strong = scoreAnswer(
        "Tell me about yourself",
        "In my previous project, the challenge was slow API latency. My action was to design a caching layer and index our database queries. As a result, our team improved performance by 40% and delivered a measurable impact for customers."
      );
      expect(strong.overall).toBeGreaterThan(weak.overall);
      expect(strong.confidence).toBeGreaterThan(weak.confidence);
    });

    it("generates constructive feedback and offline DSA problems", async () => {
      const fb = await generateInterviewFeedback("Strengths?", "I built a web app.");
      expect(fb).toContain("Question:");
      const prob = await generateDSAProblem("beginner");
      expect(prob.title).toBeTruthy();
      expect(prob.examples.length).toBeGreaterThan(0);
    });
  });
});
