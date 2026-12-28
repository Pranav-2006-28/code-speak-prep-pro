import { api, USE_MOCK } from "./client";
import type { CompanyReadiness, PlacementReadiness } from "@/types";

export interface ReadinessResponse extends PlacementReadiness {
  breakdown?: {
    solvedCount: number;
    totalQuestions: number;
    techSessions: number;
    hrSessions: number;
  };
  dsaStats?: {
    byDifficulty: { easy: number; medium: number; hard: number };
    byTopic: Record<string, number>;
    strongest: string;
    weakest: string;
    totalSolved: number;
  };
}

export interface DailyActivityItem {
  _id?: string;
  date: string;
  submissions: number;
  solved: number;
  interviewMinutes: number;
}

const DEFAULT_COMPANIES = ["Google", "Amazon", "Microsoft", "Meta", "Adobe", "Uber", "Flipkart"];

export const ReadinessAPI = {
  getStats: async (): Promise<ReadinessResponse> => {
    if (!USE_MOCK) {
      const { data } = await api.get<ReadinessResponse>("/readiness");
      return data;
    }
    return {
      userId: "mock",
      dsa: 0,
      resume: 0,
      technical: 0,
      hr: 0,
      communication: 0,
      consistency: 0,
      overall: 0,
      category: "Beginner",
      dsaStats: {
        byDifficulty: { easy: 0, medium: 0, hard: 0 },
        byTopic: {},
        strongest: "—",
        weakest: "—",
        totalSolved: 0,
      },
      updatedAt: new Date().toISOString(),
    };
  },

  refresh: async (): Promise<ReadinessResponse> => {
    return ReadinessAPI.getStats();
  },

  getCompanyReadiness: async (company: string): Promise<CompanyReadiness> => {
    if (!USE_MOCK) {
      const { data } = await api.get<CompanyReadiness>(
        `/readiness/company/${encodeURIComponent(company)}`
      );
      return data;
    }
    return {
      userId: "mock",
      company,
      score: 0,
      missingSkills: [],
      recommendedTimelineWeeks: 0,
      updatedAt: new Date().toISOString(),
    };
  },

  getCompanyScores: async (companies?: string[]): Promise<{ name: string; score: number }[]> => {
    const list = companies?.length ? companies : DEFAULT_COMPANIES;
    if (!USE_MOCK) {
      const results = await Promise.all(
        list.map(async (name) => {
          try {
            const data = await ReadinessAPI.getCompanyReadiness(name);
            return { name, score: data.score ?? 0 };
          } catch {
            return { name, score: 0 };
          }
        })
      );
      return results;
    }
    return list.map((name) => ({ name, score: 0 }));
  },

  getHeatmap: async (days = 180): Promise<DailyActivityItem[]> => {
    if (!USE_MOCK) {
      const { data } = await api.get<DailyActivityItem[]>("/activity/heatmap", { params: { days } });
      return Array.isArray(data) ? data : [];
    }
    return [];
  },

  getLeaderboard: async (scope: "global" | "college" = "global") => {
    if (!USE_MOCK) {
      const { data } = await api.get("/leaderboard", { params: { scope } });
      return Array.isArray(data) ? data : [];
    }
    return [];
  },
};
