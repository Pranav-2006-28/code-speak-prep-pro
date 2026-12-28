import { api, USE_MOCK } from "./client";
import type { DSAQuestion } from "@/types";
import { makeStore } from "./store";

const store = makeStore<DSAQuestion>("iv_questions");

function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export interface QuestionListParams {
  difficulty?: string;
  topic?: string;
  company?: string;
  search?: string;
  page?: number;
  limit?: number;
  unseen?: boolean;
}

export const QuestionsAPI = {
  list: async (params?: QuestionListParams): Promise<DSAQuestion[]> => {
    if (!USE_MOCK) {
      const { data } = await api.get<{ questions: DSAQuestion[]; total: number } | DSAQuestion[]>("/questions", {
        params: { limit: 200, ...params },
      });
      return Array.isArray(data) ? data : (data.questions ?? []);
    }
    return store.list();
  },

  getNext: async (params?: { difficulty?: string; topic?: string }): Promise<DSAQuestion | null> => {
    if (!USE_MOCK) {
      const { data } = await api.get<{ question: DSAQuestion | null }>("/questions/next", { params });
      return data.question ?? null;
    }
    const all = store.list().filter((q) => {
      if (params?.difficulty && q.difficulty !== params.difficulty) return false;
      if (params?.topic && q.topic !== params.topic) return false;
      return true;
    });
    return all.length ? all[Math.floor(Math.random() * all.length)] : null;
  },

  get: async (id: string): Promise<DSAQuestion | undefined> => {
    if (!USE_MOCK) {
      const list = await QuestionsAPI.list({ limit: 200 });
      return list.find((q) => q._id === id);
    }
    return store.get(id);
  },

  getBySlug: async (slug: string): Promise<DSAQuestion | undefined> => {
    if (!USE_MOCK) {
      const { data } = await api.get<DSAQuestion>(`/questions/${encodeURIComponent(slug)}`);
      return data;
    }
    return store.list((q) => q.slug === slug)[0];
  },

  remove: async (id: string): Promise<void> => {
    if (!USE_MOCK) {
      await api.delete(`/questions/${encodeURIComponent(id)}`);
      return;
    }
    store.remove(id);
  },

  clear: () => store.clear(),

  create: async (
    input: Partial<DSAQuestion> & Pick<DSAQuestion, "title" | "description" | "difficulty" | "topic">
  ): Promise<DSAQuestion> => {
    const qData = {
      title: input.title,
      slug: input.slug ?? slugify(input.title),
      description: input.description,
      difficulty: input.difficulty,
      topic: input.topic,
      pattern: input.pattern,
      companyTags: input.companyTags ?? [],
      constraints: input.constraints ?? [],
      examples: input.examples ?? [],
      testCases: input.testCases ?? [],
      starterCode: input.starterCode ?? {},
      solution: input.solution,
      hints: input.hints ?? [],
      expectedConcepts: input.expectedConcepts ?? [],
    };
    if (!USE_MOCK) {
      const { data } = await api.post<DSAQuestion>("/questions", qData);
      return data;
    }
    return store.insert(qData as DSAQuestion);
  },

  update: async (id: string, patch: Partial<DSAQuestion>): Promise<DSAQuestion> => {
    if (!USE_MOCK) {
      const { data } = await api.patch<DSAQuestion>(`/questions/${encodeURIComponent(id)}`, patch);
      return data;
    }
    return store.update(id, patch) as DSAQuestion;
  },

  generateAI: async (payload: { difficulty: string; topic: string; targetCompany?: string }): Promise<DSAQuestion> => {
    if (!USE_MOCK) {
      const { data } = await api.post<DSAQuestion>("/questions/generate-ai", payload);
      return data;
    }
    throw new Error("AI question generation requires the backend to be connected.");
  },

  uploadPDF: async (file: File): Promise<{ inserted: number; skipped?: number; errors: string[] }> => {
    if (!USE_MOCK) {
      const formData = new FormData();
      formData.append("pdf", file);
      const { data } = await api.post<{ inserted: number; skipped?: number; errors: string[] }>(
        "/questions/upload-pdf",
        formData
      );
      return data;
    }
    throw new Error("PDF import requires the backend to be connected.");
  },

  bulkImport: async (raw: unknown): Promise<{ inserted: number; skipped?: number; errors: string[] }> => {
    if (!USE_MOCK) {
      const items = Array.isArray(raw) ? raw : [raw];
      const { data } = await api.post<{ inserted: number; skipped?: number; errors: string[] }>(
        "/questions/bulk",
        items
      );
      return data;
    }

    const errors: string[] = [];
    const items = Array.isArray(raw) ? raw : [raw];
    const valid: DSAQuestion[] = [];
    items.forEach((it, idx) => {
      const r = it as Partial<DSAQuestion>;
      if (!r?.title || !r?.description || !r?.difficulty || !r?.topic) {
        errors.push(`#${idx + 1}: missing required field`);
        return;
      }
      valid.push({
        _id: crypto.randomUUID(),
        title: r.title,
        slug: r.slug ?? slugify(r.title),
        description: r.description,
        difficulty: r.difficulty,
        topic: r.topic,
        pattern: r.pattern,
        companyTags: r.companyTags ?? [],
        constraints: r.constraints ?? [],
        examples: r.examples ?? [],
        testCases: r.testCases ?? [],
        starterCode: r.starterCode ?? {},
        solution: r.solution,
        hints: r.hints ?? [],
        expectedConcepts: r.expectedConcepts ?? [],
        createdAt: new Date().toISOString(),
      } as DSAQuestion);
    });
    const inserted = store.bulkInsert(valid);
    return { inserted, skipped: valid.length - inserted, errors };
  },
};
