import type { InterviewSession } from "@/types";
import { makeStore } from "./store";

const store = makeStore<InterviewSession>("iv_interview_sessions");

export const InterviewsAPI = {
  listByUser: (userId: string) => store.list((s) => s.userId === userId).sort(
    (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
  ),
  create: (s: Omit<InterviewSession, "_id" | "createdAt">) => store.insert(s as InterviewSession),
  remove: (id: string) => store.remove(id),
};