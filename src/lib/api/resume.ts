import type { ResumeAnalysis } from "@/types";
import { makeStore } from "./store";

const store = makeStore<ResumeAnalysis>("iv_resume_analyses");

export const ResumeAPI = {
  listByUser: (userId: string) => store.list((r) => r.userId === userId).sort(
    (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
  ),
  latest: (userId: string): ResumeAnalysis | undefined =>
    ResumeAPI.listByUser(userId)[0],
  create: (r: Omit<ResumeAnalysis, "_id" | "createdAt">) => store.insert(r as ResumeAnalysis),
  remove: (id: string) => store.remove(id),
};