import { api, USE_MOCK } from "./client";
import type { InterviewSession } from "@/types";
import { makeStore } from "./store";

const store = makeStore<InterviewSession>("iv_interview_sessions");

export interface InterviewAnswerResponse {
  transcript?: string;
  score: number;
  feedback: string;
  audioUrl?: string;
  scoringMode?: "ai" | "heuristic";
}

export const InterviewsAPI = {
  listByUser: async (userId: string): Promise<InterviewSession[]> => {
    if (!USE_MOCK) {
      const { data } = await api.get<InterviewSession[]>("/interviews/mine");
      return Array.isArray(data) ? data : [];
    }
    return store
      .list((s) => s.userId === userId)
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  },

  startHR: async (): Promise<{ questions: string[]; type: "hr" }> => {
    if (!USE_MOCK) {
      const { data } = await api.post<{ questions: string[]; type: "hr" }>("/interviews/hr/start");
      return data;
    }
    return {
      questions: [
        "Tell me about yourself.",
        "What are your greatest strengths?",
        "Describe a challenge you faced and how you overcame it.",
        "Tell me about a time you worked in a team.",
        "Where do you see yourself in 5 years?",
      ],
      type: "hr",
    };
  },

  startTechnical: async (role?: string): Promise<{ questions: string[]; type: "technical"; role?: string }> => {
    if (!USE_MOCK) {
      const { data } = await api.post<{ questions: string[]; type: "technical"; role?: string }>(
        "/interviews/technical/start",
        undefined,
        { params: role ? { role } : undefined }
      );
      return data;
    }
    return {
      questions: [
        "Explain the difference between var, let, and const.",
        "What is a RESTful API?",
        "Explain time complexity notation (Big O).",
        "What is the difference between SQL and NoSQL?",
        "Explain how JWT authentication works.",
      ],
      type: "technical",
      role,
    };
  },

  submitAnswer: async (formData: FormData): Promise<InterviewAnswerResponse> => {
    if (!USE_MOCK) {
      const { data } = await api.post<InterviewAnswerResponse>("/interviews/answer", formData);
      return data;
    }
    throw new Error("Voice transcription requires the backend to be connected.");
  },

  submitTypedAnswer: async (
    question: string,
    answer: string,
    type: string
  ): Promise<InterviewAnswerResponse> => {
    if (!USE_MOCK) {
      const { data } = await api.post<InterviewAnswerResponse>("/interviews/answer", {
        question,
        answer,
        type,
      });
      return data;
    }
    throw new Error("Answer evaluation requires the backend to be connected.");
  },

  create: async (s: Omit<InterviewSession, "_id" | "createdAt" | "updatedAt">): Promise<InterviewSession> => {
    if (!USE_MOCK) {
      const { data } = await api.post<InterviewSession>("/interviews/finish", s);
      return data;
    }
    return store.insert(s as InterviewSession);
  },

  remove: async (id: string): Promise<void> => {
    if (!USE_MOCK) {
      await api.delete(`/interviews/${encodeURIComponent(id)}`);
      return;
    }
    store.remove(id);
  },
};
