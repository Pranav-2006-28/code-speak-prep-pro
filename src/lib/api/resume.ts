import { api, USE_MOCK } from "./client";
import type { ResumeAnalysis } from "@/types";
import { makeStore } from "./store";

const store = makeStore<ResumeAnalysis>("iv_resume_analyses");

export const ResumeAPI = {
  listByUser: async (userId: string): Promise<ResumeAnalysis[]> => {
    if (!USE_MOCK) {
      const { data } = await api.get<ResumeAnalysis[]>("/resume/mine");
      return Array.isArray(data) ? data : [];
    }
    return store
      .list((s) => s.userId === userId)
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  },

  latest: async (): Promise<ResumeAnalysis | null> => {
    if (!USE_MOCK) {
      const { data } = await api.get<ResumeAnalysis | null>("/resume/latest");
      return data ?? null;
    }
    return null;
  },

  analyze: async (formData: FormData): Promise<ResumeAnalysis & { scoringMode?: "ai" | "heuristic" }> => {
    if (!USE_MOCK) {
      const { data } = await api.post<ResumeAnalysis & { scoringMode?: "ai" | "heuristic" }>(
        "/resume/analyze",
        formData
      );
      return data;
    }
    throw new Error("Resume analysis requires the backend to be connected.");
  },

  create: async (s: Omit<ResumeAnalysis, "_id" | "createdAt" | "updatedAt">) => {
    if (!USE_MOCK) {
      throw new Error("Use ResumeAPI.analyze() instead of creating analyses directly.");
    }
    return store.insert(s as ResumeAnalysis);
  },
};
