import { api, USE_MOCK } from "./client";
import type { Submission } from "@/types";
import { makeStore } from "./store";

const store = makeStore<Submission>("iv_submissions");

export interface TestCaseResult {
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  runtimeMs: number;
  hidden?: boolean;
}

export interface RunCodeResponse {
  verdict: Submission["verdict"];
  runtimeMs: number;
  testResults: TestCaseResult[];
}

export interface SubmitCodeResponse {
  verdict: Submission["verdict"];
  submission: {
    _id: string;
    verdict: Submission["verdict"];
    runtimeMs: number;
    language: Submission["language"];
    createdAt: string;
  };
  testResults: TestCaseResult[];
}

export interface SubmissionStats {
  total: number;
  accepted: number;
  solvedCount: number;
  byDifficulty: Record<string, number>;
  byTopic: Record<string, number>;
}

export const SubmissionsAPI = {
  listByUser: async (userId: string): Promise<Submission[]> => {
    if (!USE_MOCK) {
      const { data } = await api.get<Submission[]>("/submissions/mine");
      return Array.isArray(data) ? data : [];
    }
    return store.list((s) => s.userId === userId);
  },

  listByProblem: async (userId: string, problemId: string): Promise<Submission[]> => {
    if (!USE_MOCK) {
      const { data } = await api.get<Submission[]>("/submissions/mine", { params: { problemId } });
      return Array.isArray(data) ? data : [];
    }
    return store.list((s) => s.userId === userId && s.problemId === problemId);
  },

  getStats: async (): Promise<SubmissionStats> => {
    if (!USE_MOCK) {
      const { data } = await api.get<SubmissionStats>("/submissions/stats");
      return data;
    }
    return { total: 0, accepted: 0, solvedCount: 0, byDifficulty: {}, byTopic: {} };
  },

  runCode: async (payload: {
    problemId: string;
    language: Submission["language"];
    sourceCode: string;
  }): Promise<RunCodeResponse> => {
    if (!USE_MOCK) {
      const { data } = await api.post<RunCodeResponse>("/submissions/run", payload);
      return data;
    }
    throw new Error("Running code against test cases requires the backend server.");
  },

  submitCode: async (payload: {
    problemId: string;
    language: Submission["language"];
    sourceCode: string;
  }): Promise<SubmitCodeResponse> => {
    if (!USE_MOCK) {
      const { data } = await api.post<SubmitCodeResponse>("/submissions", payload);
      return data;
    }
    throw new Error("Submitting solutions requires the backend server.");
  },

  /** Unique problems with at least one accepted submission. */
  solvedProblemIds: async (userId: string): Promise<string[]> => {
    if (!USE_MOCK) {
      const { data } = await api.get<Submission[]>("/submissions/mine");
      const ids = new Set<string>();
      (Array.isArray(data) ? data : [])
        .filter((s) => s.verdict === "accepted")
        .forEach((s) => ids.add(String(s.problemId)));
      return Array.from(ids);
    }
    const ids = new Set<string>();
    store.list((s) => s.userId === userId && s.verdict === "accepted").forEach((s) => ids.add(s.problemId));
    return Array.from(ids);
  },
};
