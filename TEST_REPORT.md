# Interview Ace — Test Report

> Every result below reflects **actual command execution** in this environment on 2026-12-29.

## 1. Test Summary

| Test Suite | Executed | Passed | Failed | Skipped / Blocked | Result |
|------------|----------|--------|--------|-------------------|--------|
| **Frontend TypeScript (`npm run typecheck`)** | 1 | 1 | 0 | 0 | PASS |
| **Backend TypeScript (`npm run backend:build`)** | 1 | 1 | 0 | 0 | PASS |
| **Frontend Production Build (`npm run build`)** | 1 | 1 | 0 | 0 | PASS |
| **ESLint (`npm run lint`)** | 1 | 1 (0 errors, 19 warnings) | 0 | 0 | PASS |
| **Frontend Vitest (`npm run test`)** | 10 | 10 | 0 | 0 | PASS |
| **Backend Unit & HTTP Smoke/Security (`backend-smoke.js`)** | 14 | 14 | 0 | 0 | PASS |
| **Live DB / External API E2E (`npm run test:e2e`)** | — | — | — | Blocked (no outbound network / sandboxed DB access) | BLOCKED |
| **Live Browser / Microphone / Playwright E2E** | — | — | — | Not executed (Playwright not installed; mic hardware unavailable in headless shell) | BLOCKED |

---

## 2. Executed Tests & Evidence

### A. Build, Typecheck, and Lint
- **`npm run typecheck` (`tsc --noEmit`)**: Exit code `0`, 0 errors.
- **`npm run backend:build` (`tsc`)**: Exit code `0`, 0 errors (fixed `req.params.name` type narrowing in `backend/src/controllers/readinessController.ts`).
- **`npm run build` (`vite build`)**: Exit code `0`, built in 17.47s with clean code-splitting (`vendor-1dTgQfP-.js` 164.51 kB, `ui-BBJLapbj.js` 152.39 kB, `index-BCyDX9Pp.js` 478.30 kB; zero chunk-size warnings).
- **`npm run lint` (`eslint .`)**: Exit code `0`, **0 errors**, 19 non-blocking warnings (down from 205 errors before fixing `eslint.config.js`, `command.tsx`, `textarea.tsx`, and `tailwind.config.ts`).

### B. Frontend Automated Tests (`npm run test` — Vitest + Testing Library)
**Result:** 2 test files passed, **10/10 tests passed** (14.44s).
- `src/test/example.test.ts` (1 test): PASS
- `src/test/interview-ace.test.tsx` (9 tests):
  1. `ProtectedRoute` redirects unauthenticated users to `/login` — PASS
  2. `ProtectedRoute` blocks non-admin users from `requireAdmin` routes — PASS
  3. `ProtectedRoute` allows admin users on `requireAdmin` routes — PASS
  4. `Navbar` renders Interview Ace branding and toggles mobile menu — PASS
  5. `History` page loads interview sessions asynchronously (no Promise crash) and calls delete API — PASS
  6. `Dashboard` page renders readiness metrics, tier, topic stats, and company scores safely — PASS
  7. `Problems` page loads questions and filters by search, clear, and difficulty — PASS
  8. `scoreAnswer` scores detailed STAR answer higher than vague answer with fillers — PASS
  9. `generateInterviewFeedback` and `generateDSAProblem` return valid structures — PASS

### C. Backend Unit & HTTP Smoke/Security Tests (`backend-smoke.js`)
Executed against compiled `backend/dist/` with Express listening on `127.0.0.1:0` and **real middleware/routers/rate limiters**:
1. Unit: `slugify("Two Sum — Easy!") === "two-sum-easy"` — PASS
2. Unit: `computeATSScore("Experienced in JavaScript and digital marketing.")` does not falsely match `"java"` or `"git"` (`keywordScore === 8`) — PASS
3. Unit: `signAccessToken` / `verifyAccessToken` / `signRefreshToken` / `verifyRefreshToken` — PASS
4. `GET /health` → `503` (accurately reports `status: "degraded"`, `database: "disconnected"`, feature flags `{ ai: false, storage: false, email: false }`, `service: "interview-ace-backend"`) — PASS
5. `GET /api/questions` (no token) → `401` — PASS
6. `POST /api/auth/login` (empty body) → `400` — PASS
7. `POST /api/auth/register` (weak/invalid input) → `400` — PASS
8. `GET /api/does-not-exist` → `404` — PASS
9. `POST /api/interviews/hr/start` (authed) → `200`, 5 questions — PASS
10. `POST /api/interviews/technical/start?role=Frontend%20Engineer` (authed) → `200`, `bankKey: "frontend"`, 5 questions — PASS
11. `POST /api/interviews/answer` (typed, no Gemini key) → `200`, `scoringMode: "heuristic"`, `score: 75` — PASS
12. `POST /api/questions/generate-ai` (no Gemini key) → `503` explicit error — PASS
13. `POST /api/interviews/answer` (audio upload, no Gemini key) → `503` explicit error — PASS
14. `POST /api/questions` (non-admin token) → `403` — PASS
15. `POST /api/auth/login` (NoSQL injection `{ email: { $ne: "" } }`) → `400` — PASS
16. `DELETE /api/interviews/not-an-objectid` → `400` — PASS
17. `POST /api/submissions/run` (unsupported language `"ruby"`) → `400` — PASS

---

## 3. Not Verified / Blocked in This Environment
- **MongoDB Atlas persistence, seeding (`npm run backend:seed`), and full live E2E (`npm run test:e2e`)**: Cannot verify outbound network connectivity to MongoDB Atlas, Gemini AI, Cloudinary, Resend, or Piston API from inside the isolated shell sandbox.
- **Browser UI & Microphone recording**: Playwright is not installed and real microphone hardware is not accessible here.
- **Remote GitHub repository renaming**: `git remote -v` is empty (no remote repository configured).
- **Docker Compose execution**: Docker CLI is not installed in this environment.
