import type { Submission } from "@/types";
import { makeStore } from "./store";

const store = makeStore<Submission>("iv_submissions");

export const SubmissionsAPI = {
  listByUser: (userId: string) => store.list((s) => s.userId === userId),
  listByProblem: (userId: string, problemId: string) =>
    store.list((s) => s.userId === userId && s.problemId === problemId),
  create: (s: Omit<Submission, "_id" | "createdAt">) => store.insert(s as Submission),

  /** Unique problems with at least one accepted submission. */
  solvedProblemIds(userId: string): string[] {
    const ids = new Set<string>();
    store.list((s) => s.userId === userId && s.verdict === "accepted")
      .forEach((s) => ids.add(s.problemId));
    return Array.from(ids);
  },
};