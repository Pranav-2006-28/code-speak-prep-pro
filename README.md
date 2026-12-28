# Interview Ace

**AI-Powered Placement & Interview Preparation Platform** — a full-stack TypeScript web application that combines a DSA problem bank & code judge, resume ATS analyzer, HR & technical mock interviews (voice and text), and weighted placement-readiness analytics.

> Built for **engineering review & real-world usability**: every section below documents how the system works end to end, the design decisions and trade-offs made, security controls, and honest limitations.

---

## Table of Contents
1. [Problem & Solution](#problem--solution)
2. [System Architecture](#system-architecture)
3. [How Core Workflows Work](#how-core-workflows-work)
4. [Data Model & Indexing](#data-model--indexing)
5. [Key Engineering Decisions & Trade-Offs](#key-engineering-decisions--trade-offs)
6. [Security Posture](#security-posture)
7. [API Reference](#api-reference)
8. [Folder Structure](#folder-structure)
9. [Quick Start (Local & Docker)](#quick-start-local--docker)
10. [Environment Variables](#environment-variables)
11. [Testing & Verification](#testing--verification)
12. [Known Limitations](#known-limitations)

---

## Problem & Solution

Interview prep is usually split across disconnected tools (coding judges, resume checkers, mock interview sheets, and ad-hoc notes). **Interview Ace** unifies them into one full-stack workspace powered by a single weighted **Placement Readiness** engine:

| Module | What It Does |
|--------|--------------|
| **DSA Problem Bank & Judge** (`/problems`, `/problems/:slug`) | 47 curated seed problems across Easy/Medium/Hard, topic/company/difficulty filters, unseen-problem picker (`$lookup`), admin CSV/JSON/AI-PDF import, and backend-proxied Piston code grading with hidden test masking. |
| **DSA Playground** (`/practice`) | Freestyle coding with JavaScript executed inside an isolated **Blob Web Worker** (3s timeout), lazy-loaded **Pyodide WASM** for Python, and backend Piston execution for Java/C++ bank problems. |
| **Resume ATS Scanner** (`/resume-ats`) | Extracts text from uploaded PDFs (`pdf-parse`), scores formatting/keywords/experience/projects using Gemini AI with deterministic word-boundary heuristic fallback, generates bullet rewrites, and archives PDFs in Cloudinary (when configured). |
| **HR & Technical Mock Interviews** (`/hr-interview`, `/tech-interview`) | 25 HR questions + role-mapped technical banks (Frontend, Backend, Full-Stack, General). Supports Web Audio API waveform recording (`MediaRecorder`) + Gemini transcription/scoring (or typed answers with transparent `scoringMode: "ai" | "heuristic"`). |
| **Readiness Dashboard & History** (`/dashboard`, `/history`, `/profile`) | Computes weighted readiness (DSA 30%, Technical 25%, HR 15%, Resume 15%, Communication 10%, Consistency 5%), company gap analysis from unsolved question topics, streaks/badges, and persistent session history with deletion. |

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["Frontend (React 18 + Vite + TypeScript)"]
    UI["Pages & shadcn/ui Components"]
    API["Axios Client + Token Rotation"]
    WW["Blob Web Worker (JS) / Pyodide WASM (Python)"]
  end

  subgraph Server["Backend (Node.js 22 + Express 4 + TypeScript)"]
    MW["Helmet · CORS · Rate Limiters · JWT Auth · Admin Guard"]
    CTRL["Controllers (Auth · Questions · Submissions · Interviews · Resume · Readiness)"]
    SVC["Services (Gemini · Piston · pdf-parse · Scoring · Resend)"]
  end

  subgraph Data["Persistence & External Services"]
    DB[("MongoDB Atlas / Mongoose 8")]
    PISTON["Piston Code Sandbox API"]
    GEMINI["Google Gemini 1.5 Flash"]
    CLOUD["Cloudinary (PDFs / Audio / Avatars)"]
    RESEND["Resend Email API"]
  end

  UI --> API
  UI --> WW
  API -->|"HTTPS / REST + Bearer JWT"| MW
  MW --> CTRL
  CTRL --> DB
  CTRL --> SVC
  SVC --> PISTON
  SVC --> GEMINI
  SVC --> CLOUD
  SVC --> RESEND
```

---

## How Core Workflows Work

### 1. Authentication & Refresh-Token Rotation
```mermaid
sequenceDiagram
  participant C as React Client
  participant A as Auth API
  participant DB as MongoDB

  C->>A: POST /api/auth/login (email, password)
  A->>DB: Check lockout & bcrypt.compare(passwordHash)
  A->>DB: Save bcrypt hash of new refreshToken
  A-->>C: { user, accessToken, refreshToken }
  C->>A: Protected request (expired accessToken)
  A-->>C: 401 Unauthorized
  C->>A: POST /api/auth/refresh (single-flight lock)
  A->>DB: Verify hash & rotate refreshTokenHash
  A-->>C: New { accessToken, refreshToken }
  C->>A: Retry original request transparently
```
- Failed login attempts lock the account for **15 minutes after 5 attempts** (`HTTP 423`).
- Concurrent `401` responses share a **single in-flight refresh promise** on the frontend (`src/lib/api/client.ts`) so parallel requests never invalidate each other's rotated token.
- Password reset tokens are generated with `crypto.randomBytes(32)` and stored **SHA-256 hashed** with a 1-hour expiry and 2-minute resend cooldown.
- Account deletion cascades across `Submission`, `UserProgress`, `DailyActivity`, `ResumeAnalysis`, and `InterviewSession`.

### 2. DSA Code Judging & Progress Integrity
- Users submit code from `/problems/:slug` to `POST /api/submissions/run` (visible sample tests) or `POST /api/submissions` (full grading including hidden tests).
- The backend proxies execution to **Piston API** (`PISTON_URL`) with a **15s timeout**, proper language filenames (`main.js`, `main.py`, `Solution.java`, `main.cpp`), and separate compile-error detection.
- Hidden test case inputs/expected outputs are stripped for non-admin users.
- `UserProgress.status` is **monotonic**: once a problem is `"solved"`, subsequent failed attempts increment `attempts` without downgrading `"solved"` back to `"attempted"`.
- `DailyActivity.solved` only increments the **first time** a problem is solved.
- `GET /api/questions/next` uses a MongoDB `$lookup` aggregation with `mongoose.Types.ObjectId` casting to reliably exclude already-solved questions.

### 3. Speaking & Mock Interviews
- Frontend captures audio via `navigator.mediaDevices.getUserMedia` and renders a real-time oscilloscope/RMS meter using the **Web Audio API** (`src/components/VoiceWaveform.tsx`).
- Audio uploads use Multer **memory storage** (25MB cap, MIME validated) so text-only answers never fail if Cloudinary is absent.
- When `GEMINI_API_KEY` is configured, Gemini transcribes and grades audio directly (`scoringMode: "ai"`). If missing, the API returns an **explicit `503`** instead of faking a transcript or score.
- Typed answers use Gemini when configured, or transparently fall back to deterministic keyword/STAR heuristics labeled `scoringMode: "heuristic"`.

### 4. Resume ATS Analysis
- PDF buffer is parsed via `pdf-parse` (rejects empty/scanned image-only PDFs with `400`).
- Word-boundary regex matching prevents false positives (e.g., `"java"` never matches `"javascript"`, `"git"` never matches `"digital"`).
- Optional Cloudinary archival runs cleanly in `try/catch` when credentials exist.

### 5. Readiness Scoring Formula
```text
Overall = 0.30 * DSA
        + 0.25 * Technical
        + 0.15 * HR
        + 0.15 * Resume
        + 0.10 * Communication
        + 0.05 * Consistency (30-day active ratio)
```
Company readiness (`GET /api/readiness/company/:name`) compares solved vs. total questions tagged with that company and derives `missingSkills` from the most frequent **unsolved** topics.

---

## Data Model & Indexing

| Collection | Key Fields | Indexes |
|------------|------------|---------|
| `users` | `name`, `email`, `passwordHash`, `googleId`, `role`, `targetCompanies`, lockout & reset fields | `email` (unique), `googleId` (unique, sparse) |
| `questions` | `title`, `slug`, `description`, `difficulty`, `topic`, `companyTags`, `testCases[]`, `starterCode`, `source` | `slug` (unique), `{topic, difficulty}`, `companyTags`, text index on `title` |
| `submissions` | `userId`, `problemId`, `language`, `sourceCode`, `verdict`, `runtimeMs`, `testResults[]` | `{userId, problemId}`, `{userId, createdAt: -1}` |
| `userprogresses` | `userId`, `problemId`, `status` (`solved`/`attempted`), `attempts`, `lastSubmissionId` | `{userId, problemId}` (unique) |
| `dailyactivities` | `userId`, `date` (`YYYY-MM-DD`), `submissions`, `solved`, `interviewMinutes` | `{userId, date}` (unique) |
| `resumeanalyses` | `userId`, `fileName`, `cloudinaryUrl`, ATS sub-scores, `missingKeywords`, `suggestions`, `aiRewrites` | `{userId, createdAt: -1}` |
| `interviewsessions` | `userId`, `type` (`hr`/`technical`/`gd`), `role`, `questions[]`, `scores`, `overallScore`, `durationMinutes` | `{userId, createdAt: -1}` |

Sensitive fields (`passwordHash`, `refreshTokenHash`, reset tokens, lockout metadata) use `select: false` and are stripped in `toJSON()`.

---

## Key Engineering Decisions & Trade-Offs

1. **Graceful Optional Integrations**: `MONGO_URI` and JWT secrets are required at startup (fail-fast with Zod). `GEMINI_API_KEY`, `CLOUDINARY_*`, `GOOGLE_*`, and `RESEND_API_KEY` are optional at boot so the core API and `/health` check remain usable; dependent endpoints return honest `503` errors or explicitly labeled heuristic fallbacks.
2. **Never Fake Results**: Audio transcription never returns mock transcripts or dummy scores. Heuristic scoring is always flagged via `scoringMode: "heuristic"`.
3. **No Direct Arbitrary Code Execution on Server**: Server-side code execution is delegated to Piston API; Playground JS runs in a disposable Blob Web Worker terminated after 3s to prevent browser freezes.
4. **Memory Storage Uploads**: Switched Multer from direct CloudinaryStorage middleware to `memoryStorage()` so controllers validate, gracefully skip archival if unconfigured, and keep text/typed flows resilient.
5. **Single-Query Leaderboard**: Eliminated N+1 queries (previously `2 * N` calls) using batched MongoDB `$group` aggregations on `UserProgress` and `InterviewSession`.

---

## Security Posture

- **Secrets excluded from Git**: `.env`, `.env.*`, `backend/.env` are ignored in `.gitignore`. Only placeholder `.env.example` files are committed.
- **Auth hardening**: bcryptjs (12 rounds for passwords, 10 for refresh hashes), account lockout (5 attempts / 15 min), single-flight token rotation, hashed reset tokens.
- **Input & injection protection**: `typeof` validation on auth payloads (blocks NoSQL `{ $ne: "" }` operator injection), regex escaping on search/company filters (ReDoS mitigation), HTML tag stripping on profile strings, HTML escaping in reset emails.
- **HTTP & edge protection**: `helmet`, strict production CORS allowlist (`FRONTEND_URL` supports comma-separated origins), `trust proxy` for accurate rate-limit IPs behind reverse proxies, layered `express-rate-limit` (`global`, `auth`, `aiGeneration`, `resumeUpload`, `interviewAnswer`) with `ipKeyGenerator`.
- **RBAC**: `requireAdmin` enforced on both Express routes and React `<ProtectedRoute requireAdmin>`.
- **Frontend headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` in both `vercel.json` and `nginx.conf`.

---

## API Reference

| Group | Endpoints |
|-------|-----------|
| **Health** | `GET /health` |
| **Auth** | `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/google` · `POST /api/auth/refresh` · `POST /api/auth/logout` · `GET /api/auth/me` · `PATCH /api/auth/me` · `POST /api/auth/change-password` · `DELETE /api/auth/account` · `POST /api/auth/forgot-password` · `POST /api/auth/reset-password` |
| **Questions** | `GET /api/questions` · `GET /api/questions/next` · `GET /api/questions/:slug` · `POST /api/questions/generate-ai` · `POST /api/questions` *(admin)* · `POST /api/questions/bulk` *(admin)* · `POST /api/questions/upload-pdf` *(admin)* · `PATCH /api/questions/:id` *(admin)* · `DELETE /api/questions/:id` *(admin)* |
| **Submissions** | `POST /api/submissions/run` · `POST /api/submissions` · `GET /api/submissions/mine` · `GET /api/submissions/stats` |
| **Interviews** | `POST /api/interviews/hr/start` · `POST /api/interviews/technical/start` · `POST /api/interviews/answer` · `POST /api/interviews/finish` · `GET /api/interviews/mine` · `DELETE /api/interviews/:id` |
| **Resume** | `POST /api/resume/analyze` · `GET /api/resume/mine` · `GET /api/resume/latest` |
| **Analytics** | `GET /api/readiness` · `GET /api/readiness/company/:name` · `GET /api/activity/heatmap` · `GET /api/leaderboard` |

---

## Folder Structure

```text
.
├── src/                        # React 18 + Vite frontend
│   ├── components/             # Navbar (responsive), Hero, Footer, AuthShell, ProtectedRoute, VoiceWaveform, ui/
│   ├── contexts/               # AuthContext, ThemeContext
│   ├── lib/api/                # Axios client + typed API modules
│   ├── pages/                  # Dashboard, Problems, ProblemSolve, Practice, HRInterview, TechnicalInterview, ResumeATS, History, Profile, admin/, auth/
│   └── test/                   # Vitest + Testing Library specs
├── backend/                    # Express 4 + Mongoose 8 API
│   ├── src/config/             # Zod env schema, MongoDB retry/shutdown, Cloudinary
│   ├── src/controllers/        # auth, question, submission, resume, interview, readiness
│   ├── src/middleware/         # auth, admin, error, rateLimiter, upload
│   ├── src/models/             # 7 Mongoose schemas with indexes
│   ├── src/routes/             # Express routers
│   ├── src/services/           # gemini, piston, pdfParser, scoring, email
│   ├── src/scripts/            # seed.ts (47 DSA problems), e2e-test.ts, stress-test-ai.ts
│   └── Dockerfile
├── Dockerfile.frontend
├── docker-compose.yml
├── nginx.conf
├── render.yaml                 # Render backend deployment blueprint
├── vercel.json                 # Vercel SPA rewrites + security headers
├── .env.example
├── PROJECT_AUDIT.md
├── TEST_REPORT.md
└── DEPLOYMENT_GUIDE.md
```

---

## Quick Start (Local & Docker)

### Local Development
```bash
# 1. Install frontend + backend dependencies
npm run install:all

# 2. Copy environment templates and configure secrets
cp .env.example .env
cp backend/.env.example backend/.env

# 3. Seed 47 curated DSA questions (idempotent)
npm run backend:seed

# 4. Run in two terminals
npm run backend:dev     # http://localhost:5000/health
npm run dev             # http://localhost:8080
```

### One-Command Docker Compose
```bash
cp backend/.env.example backend/.env
# Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (and optional API keys)
docker compose up --build
```
Serves the app at `http://localhost:8080` with MongoDB 7, the Express API, and Nginx reverse-proxying `/api/` and `/health`.

---

## Environment Variables

See [.env.example](.env.example) and [backend/.env.example](backend/.env.example) for full details.

| File | Required | Optional |
|------|----------|----------|
| `.env` | `VITE_API_URL`, `VITE_USE_MOCK_API` | — |
| `backend/.env` | `MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | `GEMINI_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `PISTON_URL`, `FRONTEND_URL` |

---

## Testing & Verification

| Command | Scope |
|---------|-------|
| `npm run typecheck` | Frontend TypeScript (`tsc --noEmit`) |
| `npm run backend:build` | Backend TypeScript compile (`tsc`) |
| `npm run build` | Frontend Vite production bundle |
| `npm run lint` | ESLint across frontend source |
| `npm run test` | Vitest + React Testing Library unit/component tests |
| `npm run test:e2e` | End-to-end API suite (requires running backend + MongoDB) |

See [TEST_REPORT.md](TEST_REPORT.md) for executed results and [PROJECT_AUDIT.md](PROJECT_AUDIT.md) for the full list of bugs identified and resolved during the engineering pass.

---

## Known Limitations

- **No live system terminal**: code runs in Web Worker (JS), Pyodide WASM (Python), or external Piston API sandbox.
- **Seeded starter code vs. stdin runner**: `backend/src/scripts/seed.ts` uses function-style starter stubs (`function twoSum(...)`), while Piston executes `stdin`/`stdout` programs.
- **External API dependencies**: AI question generation, PDF question extraction, AI resume rewrites, and voice transcription require `GEMINI_API_KEY`.
- **Scanned PDFs**: Image-only PDF resumes are rejected cleanly because `pdf-parse` requires selectable text.
- **First-user admin bootstrap**: The very first user registered against an empty database receives the `admin` role.

---

## Additional Docs
- [PROJECT_AUDIT.md](PROJECT_AUDIT.md) — full audit of defects & architecture review
- [TEST_REPORT.md](TEST_REPORT.md) — exact test execution report
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) — Vercel + Render + MongoDB Atlas & Docker deployment steps
