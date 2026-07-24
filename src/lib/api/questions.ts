import type { DSAQuestion } from "@/types";
import { makeStore } from "./store";

const store = makeStore<DSAQuestion>("iv_questions");

function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const QuestionsAPI = {
  list: (filter?: (q: DSAQuestion) => boolean) => store.list(filter),
  get: (id: string) => store.get(id),
  getBySlug: (slug: string) => store.list((q) => q.slug === slug)[0],
  remove: (id: string) => store.remove(id),
  clear: () => store.clear(),

  create(input: Partial<DSAQuestion> & Pick<DSAQuestion, "title" | "description" | "difficulty" | "topic">) {
    return store.insert({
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
    } as DSAQuestion);
  },

  bulkImport(raw: unknown): { inserted: number; errors: string[] } {
    const errors: string[] = [];
    const items = Array.isArray(raw) ? raw : [raw];
    const valid: DSAQuestion[] = [];
    items.forEach((it, idx) => {
      const r = it as Partial<DSAQuestion>;
      if (!r?.title || !r?.description || !r?.difficulty || !r?.topic) {
        errors.push(`#${idx + 1}: missing required field (title, description, difficulty, topic)`);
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
    return { inserted, errors };
  },
};