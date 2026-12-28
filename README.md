# Interview Ace

A full-stack interview preparation platform combining a DSA problem bank and code judge, AI resume ATS analysis, HR and technical mock interviews (voice & text), and placement readiness analytics.

---

## Features

- **DSA Problem Bank & Code Judge** — Browse and filter 47 curated problems by topic, difficulty, and company tags. Run visible sample tests or submit against full test suites via the backend-proxied Piston sandbox (`JavaScript`, `Python`, `Java`, `C++`), with hidden test masking and unseen-problem selection.
- **Coding Playground** — Practice freestanding problems with JavaScript running inside an isolated Blob Web Worker (3s timeout), lazy-loaded Python via Pyodide WASM, and backend execution for Java/C++ bank questions.
- **HR & Technical Mock Interviews** — Role-based technical question banks (Frontend, Backend, Full-Stack, General) and 25 behavioral HR questions. Record voice answers with a live Web Audio API waveform (`MediaRecorder`) for Gemini transcription and feedback, or submit typed answers. Full session history with delete support.
- **Resume ATS Scanner** — Upload PDF resumes (`pdf-parse`) to get formatting, keyword, project, and experience scores, missing keywords, and AI bullet rewrites via Gemini (with deterministic word-boundary keyword fallback when AI is unavailable).
- **Readiness Dashboard & Streaks** — Weighted placement readiness score across DSA (30%), Technical (25%), HR (15%), Resume (15%), Communication (10%), and Consistency (5%), plus company-specific gap analysis, streaks, badges, and leaderboard API.
- **Auth & Admin Panel** — JWT access/refresh rotation, account lockout, password reset flow, Google OAuth support, profile management, account deletion with cascade cleanup, and a role-gated admin panel supporting JSON, CSV, and AI PDF question imports.

---

## Architecture

```mermaid
flowchart LR
  UI["React 18 + Vite + TypeScript"] -->|"REST / Bearer JWT"| API["Express 4 + TypeScript API"]
  UI --> Sandbox["Web Worker (JS) / Pyodide (Python)"]
  API --> DB[("MongoDB / Mongoose")]
  API --> Piston["Piston Code Runner"]
  API --> Gemini["Google Gemini API"]
  API --> Cloud["Cloudinary (PDFs & Audio)"]
  API --> Resend["Resend (Email)"]
```

- **Frontend (`src/`)**: React 18, TypeScript, Vite 5, Tailwind CSS, shadcn/ui, React Router v6, TanStack Query, Framer Motion, Recharts.
- **Backend (`backend/`)**: Node.js 22, Express 4, TypeScript, Mongoose 8, Zod, Helmet, CORS, `express-rate-limit`, Multer.
- **Database**: 7 Mongoose collections (`User`, `Question`, `Submission`, `UserProgress`, `DailyActivity`, `ResumeAnalysis`, `InterviewSession`) with compound/unique/text indexes.
- **Testing**: Vitest & React Testing Library (`src/test/interview-ace.test.tsx`) + backend E2E script (`backend/src/scripts/e2e-test.ts`).

---

## Engineering Highlights

- **Single-flight refresh token rotation** — Concurrent `401` responses share one refresh request so parallel API calls don't invalidate each other's rotated refresh token.
- **Monotonic progress tracking** — Solving a problem stays marked `"solved"` even after a later failed submission; daily solved counts only increment once per unique problem.
- **Safe sandboxing** — Arbitrary JavaScript in the playground runs in a disposable Blob Web Worker with a hard 3-second terminate timeout instead of executing on the main thread; graded submissions run in Piston.
- **Graceful optional integrations** — Core API, auth, DSA, and `/health` work without optional keys. Missing `GEMINI_API_KEY` returns an explicit `503` for audio transcription/AI generation and transparently tags heuristic fallbacks with `scoringMode: "heuristic"`.
- **Security hardening** — Bcrypt password/refresh hashing, 5-attempt lockout, SHA-256 hashed reset tokens, `typeof` checks against NoSQL operator injection, regex escaping against ReDoS, HTML sanitization, RBAC on both API and routes, and security headers in `vercel.json` / `nginx.conf`.
- **Optimized queries** — Leaderboard uses batched MongoDB `$group` aggregations instead of per-user N+1 queries; unseen question lookup casts user IDs properly for `$expr` matching.

---

## Project Structure

```text
.
├── src/                    # Frontend React application
│   ├── components/         # Navbar, Hero, Footer, AuthShell, ProtectedRoute, VoiceWaveform, ui/
│   ├── contexts/           # AuthContext, ThemeContext
│   ├── lib/api/            # Axios client & domain API modules
│   ├── pages/              # Dashboard, Problems, ProblemSolve, Practice, HR/Tech Interviews, ResumeATS, History, Profile, admin/, auth/
│   └── test/               # Vitest test suite
├── backend/                # Express + Mongoose API
│   ├── src/config/         # Zod env validation, MongoDB retry/shutdown, Cloudinary
│   ├── src/controllers/    # auth, question, submission, resume, interview, readiness
│   ├── src/middleware/     # auth, admin, error, rateLimiter, upload
│   ├── src/models/         # Mongoose schemas
│   ├── src/routes/         # Express routers
│   ├── src/services/       # gemini, piston, pdfParser, scoring, email
│   ├── src/scripts/        # seed.ts (47 problems), e2e-test.ts, stress-test-ai.ts
│   └── Dockerfile
├── Dockerfile.frontend
├── docker-compose.yml
├── nginx.conf
├── render.yaml
├── vercel.json
└── .env.example
```

---

## Getting Started

### Local Setup

```bash
# 1. Install frontend and backend dependencies
npm run install:all

# 2. Configure environment variables
cp .env.example .env
cp backend/.env.example backend/.env
```

Set the required variables in `backend/.env`:
- `MONGO_URI` — MongoDB Atlas or local MongoDB connection string
- `JWT_ACCESS_SECRET` — random secret (min 16 chars)
- `JWT_REFRESH_SECRET` — separate random secret (min 16 chars)

Optional variables (enable AI, storage, email, OAuth):
- `GEMINI_API_KEY` — AI questions, PDF extraction, AI resume rewrites, voice transcription
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — file uploads
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` — Google Sign-In
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` — password reset emails
- `PISTON_URL` — defaults to `https://emkc.org/api/v2/piston`

```bash
# 3. Seed 47 DSA questions (idempotent)
npm run backend:seed

# 4. Run backend and frontend in separate terminals
npm run backend:dev     # http://localhost:5000 (health: /health)
npm run dev             # http://localhost:8080
```

### Docker Compose

```bash
cp backend/.env.example backend/.env
# Fill JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (plus any optional keys)
docker compose up --build
```

The app will be available at `http://localhost:8080` with MongoDB, the Express API, and Nginx proxying `/api/` and `/health`.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run install:all` | Install frontend and backend dependencies |
| `npm run dev` | Start Vite dev server (`8080`) |
| `npm run backend:dev` | Start Express backend in watch mode (`5000`) |
| `npm run backend:seed` | Seed 47 curated DSA questions |
| `npm run build:all` | Build frontend (`dist/`) and backend (`backend/dist/`) |
| `npm run typecheck` | Typecheck frontend with `tsc --noEmit` |
| `npm run lint` | Run ESLint on frontend source |
| `npm run test` | Run Vitest unit & component tests |
| `npm run test:e2e` | Run backend API E2E suite (requires running server + DB) |

---

## API Overview

| Domain | Endpoints |
|--------|-----------|
| **Health** | `GET /health` |
| **Auth** | `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/google` · `POST /api/auth/refresh` · `POST /api/auth/logout` · `GET /api/auth/me` · `PATCH /api/auth/me` · `POST /api/auth/change-password` · `DELETE /api/auth/account` · `POST /api/auth/forgot-password` · `POST /api/auth/reset-password` |
| **Questions** | `GET /api/questions` · `GET /api/questions/next` · `GET /api/questions/:slug` · `POST /api/questions/generate-ai` · `POST /api/questions` *(admin)* · `POST /api/questions/bulk` *(admin)* · `POST /api/questions/upload-pdf` *(admin)* · `PATCH /api/questions/:id` *(admin)* · `DELETE /api/questions/:id` *(admin)* |
| **Submissions** | `POST /api/submissions/run` · `POST /api/submissions` · `GET /api/submissions/mine` · `GET /api/submissions/stats` |
| **Interviews** | `POST /api/interviews/hr/start` · `POST /api/interviews/technical/start` · `POST /api/interviews/answer` · `POST /api/interviews/finish` · `GET /api/interviews/mine` · `DELETE /api/interviews/:id` |
| **Resume** | `POST /api/resume/analyze` · `GET /api/resume/mine` · `GET /api/resume/latest` |
| **Analytics** | `GET /api/readiness` · `GET /api/readiness/company/:name` · `GET /api/activity/heatmap` · `GET /api/leaderboard` |

---

## Deployment

- **Frontend (Vercel)**: `vercel.json` is pre-configured with Vite build settings, SPA route rewrites, and security headers. Set `VITE_API_URL` to your deployed backend URL and `VITE_USE_MOCK_API=false`.
- **Backend (Render)**: `render.yaml` deploys `backend/` as a Node web service with health check `/health`. Add your environment secrets and set `FRONTEND_URL` to your production origin(s).

---

## Known Limitations

- Seeded DSA starter code uses function-style stubs while Piston evaluates `stdin`/`stdout` programs (driver wrappers are a planned improvement).
- Voice transcription and AI features require `GEMINI_API_KEY`; scanned image-only PDFs are rejected because `pdf-parse` reads embedded text.
- No live system shell/terminal is included; code execution runs in Web Worker / Pyodide / Piston sandboxes.
