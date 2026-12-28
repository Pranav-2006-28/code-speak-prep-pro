# Interview Ace — Project Audit Report

> Generated during Phase 1 inspection of the existing repository (`interviewverse-ai-codebase`).

## 1. Architecture Overview

| Layer | Technology | Entrypoint |
|-------|-----------|------------|
| **Frontend** | React 18, TypeScript, Vite 5, Tailwind CSS, shadcn/ui, React Router v6, React Query v5, Framer Motion | `src/main.tsx` → `src/App.tsx` |
| **Backend** | Node.js (v22), Express 4, TypeScript, Mongoose 8 (MongoDB Atlas) | `backend/src/server.ts` → `backend/src/app.ts` |
| **Auth** | JWT (access + refresh tokens with bcryptjs hash rotation), Google OAuth (`google-auth-library`), account lockout | `backend/src/controllers/authController.ts` |
| **AI** | Google Gemini (`@google/generative-ai`, `gemini-1.5-flash`) | `backend/src/services/gemini.ts` |
| **Code Execution** | Piston API (`https://emkc.org/api/v2/piston/execute`) + client-side JS/Pyodide in Playground | `backend/src/services/piston.ts`, `src/pages/Practice.tsx` |
| **Storage / Files** | Multer + Cloudinary (PDF resumes, WebM audio, avatars) + `pdf-parse` | `backend/src/middleware/upload.ts`, `backend/src/services/pdfParser.ts` |
| **Email** | Resend (`resend`) for password reset emails | `backend/src/services/email.ts` |
| **Testing** | Vitest + Testing Library (frontend); custom scripts `e2e-test.ts`, `stress-test-ai.ts` (backend) | `vitest.config.ts`, `backend/src/scripts/` |

## 2. Critical Bugs Found

### A. Frontend ↔ Backend API Contract Mismatches (Production-Breaking)
1. **`src/lib/api/questions.ts`**: Called `/admin/questions`, `/admin/questions/bulk` (wrapped in `{ questions }`), and `DELETE /admin/questions/:id`. Backend mounts admin CRUD at `/api/questions`, `/api/questions/bulk` (raw JSON array), and was **missing** `DELETE /api/questions/:id` and `PATCH /api/questions/:id`.
2. **`src/lib/api/submissions.ts`**: Called `GET /submissions` and sent `{ code }` on `POST /submissions`. Backend exposes `GET /api/submissions/mine` and expects `{ sourceCode }`.
3. **`src/lib/api/readiness.ts`**: Called `/readiness/my-stats`, `POST /readiness/refresh`, and `/readiness/companies`. Backend exposes `GET /api/readiness` and `GET /api/readiness/company/:name`.
4. **`src/lib/api/client.ts`**: Refresh-token interceptor stored the new `accessToken` but discarded the newly rotated `refreshToken`, causing the second refresh attempt to fail and log users out.
5. **`src/lib/api/auth.ts`**: `logout()` only cleared `localStorage` without calling `POST /api/auth/logout` to revoke the server-side refresh token.

### B. Backend Runtime & Data Bugs
6. **`questionController.ts` → `getNextQuestion()`**: Compared string `req.user.userId` directly against `ObjectId` `$userId` in `$lookup` `$expr`, so solved questions were **never excluded**. Also did not mask hidden `testCases` for non-admin users.
7. **`submissionController.ts` → `getStats()`**: Matched string `userId` inside `.aggregate()` where Mongoose does not auto-cast to `ObjectId`, causing `byDifficulty` and `byTopic` breakdowns to always return `{}`. Counted accepted *submissions* instead of distinct solved problems.
8. **`submissionController.ts` → `submitCode()`**: Overwrote `UserProgress.status` from `"solved"` back to `"attempted"` on subsequent failed attempts; incremented `DailyActivity.solved` on repeat solves; leaked hidden test case inputs/outputs to non-admins.
9. **`authController.ts` → `forgotPassword()`**: Spam cooldown compared `passwordResetExpires` (1h ahead) against `now - 2m`, blocking password reset retries for ~62 minutes instead of 2 minutes. Also lacked `typeof` checks on `email`/`name` before string methods.
10. **`authController.ts` → `deleteAccount()`**: Left orphaned records across `Submission`, `UserProgress`, `DailyActivity`, `ResumeAnalysis`, and `InterviewSession`.
11. **`interviewController.ts`**: Coupled `uploadAudio` (CloudinaryStorage) directly onto the route middleware, causing even fallback/text flows to fail if Cloudinary credentials are absent or unreachable.
12. **`readinessController.ts`**: Hardcoded `missingSkills` list in `getCompanyReadiness`; N+1 DB query in `getLeaderboard` (2 queries per user). Also unescaped regex in `company`/`search` queries across `questionController` and `readinessController`.
13. **`piston.ts`**: Missing request timeout on axios call; sent Java file named `"main"` instead of `"Solution.java"`; did not handle `compile` stderr separately from `run` stderr.

### C. Frontend Crashes & Broken Features
14. **`src/pages/History.tsx`**: Called `InterviewsAPI.listByUser(user._id)` inside `useMemo`, treating a `Promise` as an array → immediate crash (`sessions.filter is not a function`).
15. **`src/pages/Dashboard.tsx`**: Accessed `r?.dsaStats.strongest` and `r?.dsaStats.byDifficulty.easy` without optional chaining/matching the backend readiness schema → runtime crash when live backend responds.
16. **`src/pages/Practice.tsx`**: "Submit Solution" faked submission (`setSolvedCount(prev + 1)`) with no test execution or backend persistence. Executed JS via `new Function(code)()` in main browser context. Loaded Pyodide synchronously in `index.html`.
17. **`src/pages/ProblemSolve.tsx`**: Executed sample tests directly from browser against Piston API instead of routing through the backend; discarded backend `testResults` on submit and used wrong payload field `code` instead of `sourceCode`.
18. **`src/components/Navbar.tsx`**: No mobile navigation menu (`hidden md:flex` hides all links on `<768px` screens).
19. **`src/App.tsx`**: `/admin/questions` route relied only on page-level check instead of role-gated `<ProtectedRoute>`.
20. **Auth password validation mismatch**: Frontend Zod schemas allowed 6-char passwords while backend required 8+ chars with uppercase, lowercase, and digit.

### D. Security, Configuration & Build Issues
21. **`.gitignore`**: Root `.gitignore` did **not** ignore `.env` (and `.env` is tracked in Git!).
22. **`vercel.json`**: Missing SPA rewrite fallback (`/(.*) -> /index.html`), causing 404s on direct refreshes of nested routes.
23. **`eslint.config.js`**: Did not ignore `backend/dist` (or `backend/node_modules`), causing 150+ false lint errors from compiled `.d.ts` files.
24. **`backend/package.json`**: Major type mismatch (`@types/express: ^5.0.0` with `express: ^4.21.2`).
25. **`backend/src/config/env.ts`**: Required `GEMINI_API_KEY` and `CLOUDINARY_*` unconditionally at boot, preventing the API from starting in degraded mode when optional integrations aren't configured.
26. **`backend/src/app.ts`**: Missing `app.set("trust proxy", 1)` for accurate rate-limiter IPs behind Render/reverse proxies; single-origin CORS instead of comma-separated allowlist.
27. **Branding**: Mixed references to `InterviewVerse`, `InterviewAce`, and `Lovable` (`lovable-tagger`, Lovable OpenGraph images).
28. **Package lockfiles**: Root directory contains `package-lock.json`, `bun.lock`, and `bun.lockb` (recommend standardizing on npm).
29. **No remote Git repository**: `git remote -v` is empty; remote GitHub renaming cannot be performed automatically.

## 3. Incomplete / Limitation Notes
- **Code Execution / Terminal**: There is no real system terminal. Coding execution uses the external Piston API (or client-side JS / Pyodide WASM in Playground).
- **LeetCode-style Starter Code vs. Stdin Runner**: Seeded questions in `backend/src/scripts/seed.ts` provide function-style starter stubs (`function twoSum(nums, target)`), while Piston runs standalone stdin→stdout programs. Both `ProblemSolve.tsx` and `piston.ts` clearly need stdin/stdout expectations documented (or driver wrappers).
- **Speech-to-Text / Speaking Scores**: Audio transcription and scoring depend on Cloudinary (storage) + Google Gemini API (`GEMINI_API_KEY`). There is no silent fake scoring when the AI backend fails — the frontend must surface clear error messages when unavailable.
- **External Credentials**: Verification of live MongoDB Atlas, Gemini AI, Cloudinary, Google OAuth, and Resend integrations depends on valid keys in `backend/.env` and outbound network access.
