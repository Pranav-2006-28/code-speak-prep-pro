# InterviewVerse AI — Backend Implementation Plan (Your 14 Steps)

This plan follows your exact step-by-step instructions. Each step is self-contained — I'll build them one at a time, waiting for your go-ahead between steps.

---

## 🔑 Things YOU Need To Do Before We Start

> [!CAUTION]
> **These are blocking prerequisites — I cannot proceed without them. Set these up while I code Step 1–3.**

### Free Account Signups (no credit card needed)

| Service | What to do | What you'll get |
|---------|-----------|-----------------|
| **MongoDB Atlas** | [mongodb.com/atlas](https://www.mongodb.com/atlas) → Create free M0 cluster → Database Access: create user → Network Access: whitelist `0.0.0.0/0` → Connect: copy connection string | `MONGO_URI=mongodb+srv://user:pass@cluster.mongodb.net/interviewverse` |
| **Cloudinary** | [cloudinary.com](https://cloudinary.com) → Sign up free (25GB) → Dashboard: copy cloud name, API key, API secret | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| **Google Cloud Console** | [console.cloud.google.com](https://console.cloud.google.com) → Create project → APIs & Services → OAuth consent screen → Credentials → Create OAuth client ID (Web) → Add `http://localhost:8080` as authorized origin | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| **Google AI Studio** | [aistudio.google.com](https://aistudio.google.com) → Get API key | `GEMINI_API_KEY` |
| **Resend** | [resend.com](https://resend.com) → Sign up → API Keys → Create key | `RESEND_API_KEY` |

### Generate Locally (run in terminal)

```bash
# JWT secrets — run these two commands and save the output
openssl rand -hex 32    # → JWT_ACCESS_SECRET
openssl rand -hex 32    # → JWT_REFRESH_SECRET
```

> [!TIP]
> On Windows without openssl, use PowerShell:
> ```powershell
> [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 }) -as [byte[]])
> ```

---

## Step-by-Step Execution Plan

---

### 📦 STEP 1 — Frontend Local Setup

**What I'll do:**
- Ensure frontend `node_modules` are installed
- Create `.env` file with `VITE_API_URL=http://localhost:5000/api` and `VITE_USE_MOCK_API=true`
- Verify frontend runs on port 8080

**Key detail:** Mock mode stays ON until the backend is fully wired (Step 11).

---

### 🏗️ STEP 2 — Backend Scaffold

**What I'll do:**
Create `interviewverse-backend/` as a **sibling folder** next to the frontend with:

```
interviewverse-backend/
├── package.json
├── tsconfig.json
├── nodemon.json
├── .env.example
├── src/
│   ├── app.ts                    # Express app setup (cors, helmet, morgan, routes)
│   ├── server.ts                 # MongoDB connect + listen on PORT
│   ├── config/
│   │   ├── db.ts                 # Mongoose connection
│   │   ├── env.ts                # Zod-validated env vars
│   │   └── cloudinary.ts         # Cloudinary SDK config
│   ├── models/                   # (Step 3)
│   ├── routes/                   # (Step 4+)
│   ├── controllers/              # (Step 4+)
│   ├── middleware/
│   │   ├── auth.ts               # JWT verify → req.user
│   │   ├── admin.ts              # role === 'admin' check
│   │   ├── error.ts              # Centralized { message } error handler
│   │   └── upload.ts             # Multer + Cloudinary storage
│   ├── services/
│   │   ├── gemini.ts             # Google Gemini API wrapper
│   │   ├── piston.ts             # Code execution API client
│   │   ├── pdfParser.ts          # pdf-parse wrapper
│   │   ├── scoring.ts            # Ported heuristic scoring from frontend
│   │   └── email.ts              # Resend wrapper
│   ├── utils/
│   │   ├── jwt.ts                # Sign/verify access + refresh tokens
│   │   └── slugify.ts            # Title → slug
│   └── scripts/
│       └── seed.ts               # (Step 12)
```

**Dependencies:**
```
Production: express cors helmet morgan dotenv mongoose bcryptjs jsonwebtoken zod
            multer cloudinary pdf-parse @google/generative-ai axios resend
            passport passport-google-oauth20
Dev:        typescript tsx @types/express @types/cors @types/morgan @types/bcryptjs
            @types/jsonwebtoken @types/multer @types/pdf-parse
            @types/passport @types/passport-google-oauth20 nodemon
```

**Scripts:** `dev` (nodemon + tsx), `build` (tsc), `start` (node dist), `seed` (tsx src/scripts/seed.ts)

---

### 🗄️ STEP 3 — Mongoose Models

**What I'll do:**
Create 7 models mirroring [src/types/index.ts](file:///c:/Users/prana/Downloads/interviewverse-ai-codebase/src/types/index.ts) exactly:

| Model | Key Fields | Special |
|-------|-----------|---------|
| **User** | name, email (unique), passwordHash, role `['user','admin']`, profilePhoto, college, branch, graduationYear, targetRole, targetCompanies, googleId | `timestamps: true`, password excluded from JSON |
| **Question** | title, slug (unique), description, difficulty `['easy','medium','hard']`, topic (all 16 DSATopic values), pattern, companyTags, constraints, examples, testCases (with hidden flag), starterCode (Map), solution (Map), hints, expectedConcepts, source `['seed','pdf','ai','manual']`, createdBy (ref User) | `timestamps: true` |
| **Submission** | userId, problemId, language, sourceCode, verdict, runtimeMs, memoryKb | `timestamps: true`, indexes on userId + problemId |
| **UserProgress** | userId, problemId, status `['solved','attempted']`, attempts, lastSubmissionId | **Compound unique index** on `(userId, problemId)` |
| **DailyActivity** | userId, date (string `YYYY-MM-DD`), submissions, solved, interviewMinutes | **Compound unique index** on `(userId, date)` — for streak heatmap |
| **ResumeAnalysis** | userId, fileName, cloudinaryUrl, atsScore, formattingScore, keywordScore, projectScore, experienceScore, missingKeywords, suggestions, aiRewrites | `timestamps: true` |
| **InterviewSession** | userId, type `['hr','technical','gd']`, role, questions `[{question, answer, audioUrl, score, feedback}]`, scores `{confidence, communication, grammar, vocabulary, professionalism, technical}`, overallScore | `timestamps: true` |

---

### 🔐 STEP 4 — Auth System

**What I'll do:**
Implement auth routes that return exactly `{ user, accessToken, refreshToken }` — matching [src/lib/api/auth.ts](file:///c:/Users/prana/Downloads/interviewverse-ai-codebase/src/lib/api/auth.ts):

| Endpoint | Details |
|----------|---------|
| `POST /api/auth/register` | bcrypt 12 rounds, first user → admin, return session |
| `POST /api/auth/login` | Find by email, bcrypt.compare, return session |
| `GET /api/auth/me` | JWT required → return User (no password) |
| `PATCH /api/auth/me` | JWT required → update profile fields, return updated User |
| `POST /api/auth/google` | Verify Google ID token via `google-auth-library`, upsert user, return session |
| `POST /api/auth/forgot-password` | Generate reset token, send email via Resend |
| `POST /api/auth/reset-password` | Validate token, hash new password, delete token |
| `POST /api/auth/refresh` | Verify refresh token, issue new pair |

**JWT config:** Access = 15 min, Refresh = 7 days. Hashed refresh token stored in User doc.

> [!IMPORTANT]
> **You need before this step:** `MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`

---

### 📚 STEP 5 — DSA Question System

**What I'll do:**
Build the LeetCode-style question flow with **no-repeat guarantee**:

| Endpoint | Details |
|----------|---------|
| `GET /api/questions` | Filters: `?difficulty=&topic=&company=&search=&page=&limit=&unseen=true`. When `unseen=true`, excludes problems the user has solved via UserProgress |
| `GET /api/questions/next` | `?difficulty=&topic=` → returns ONE random UNSEEN problem using MongoDB `$sample` minus UserProgress solved IDs |
| `GET /api/questions/:slug` | Get by slug |
| `POST /api/questions` | Admin only — create single question |
| `POST /api/questions/bulk` | Admin only — JSON array bulk insert, dedupe on slug |
| `POST /api/questions/upload-pdf` | Admin only — Multer upload PDF → `pdf-parse` extract text → Gemini prompt to structure into Question JSON → dedupe by title+slug → save with `source: 'pdf'` → return `{inserted, skipped, errors}` |
| `POST /api/questions/generate-ai` | `{difficulty, topic, targetCompany}` → Gemini generates ONE new problem → dedupe against existing titles → save with `source: 'ai'` → return the question |

> [!IMPORTANT]
> **You need before this step:** `GEMINI_API_KEY`

---

### ⚖️ STEP 6 — Code Execution & Verdicts

**What I'll do:**

| Endpoint | Details |
|----------|---------|
| `POST /api/submissions` | Body: `{problemId, language, sourceCode}`. Calls Piston API against ALL test cases. Computes verdict. Saves Submission, upserts UserProgress (marks solved if accepted), increments DailyActivity. Returns submission + per-test-case verdicts |
| `GET /api/submissions/mine` | `?problemId=` — user's submission history |
| `GET /api/submissions/stats` | Totals, accepted count, breakdown by difficulty + topic |

**Piston API:** `https://emkc.org/api/v2/piston/execute` — no API key needed.

---

### 📄 STEP 7 — Resume ATS

**What I'll do:**

| Endpoint | Details |
|----------|---------|
| `POST /api/resume/analyze` | Multer upload → Cloudinary (raw, `interviewverse/resumes`) → `pdf-parse` extract text → heuristic ATS scoring (ported from [ResumeATS.tsx](file:///c:/Users/prana/Downloads/interviewverse-ai-codebase/src/pages/ResumeATS.tsx#L131-L212)) → Gemini AI rewrites + suggestions → save ResumeAnalysis → return it |
| `GET /api/resume/mine` | User's analyses list |
| `GET /api/resume/latest` | Most recent analysis |

> [!IMPORTANT]
> **You need before this step:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

---

### 🎤 STEP 8 — Interview Engines

**What I'll do:**

| Endpoint | Details |
|----------|---------|
| `POST /api/interviews/hr/start` | Returns 5 random HR questions from a seeded bank (25 questions from [HRInterview.tsx](file:///c:/Users/prana/Downloads/interviewverse-ai-codebase/src/pages/HRInterview.tsx#L50-L76)) |
| `POST /api/interviews/technical/start` | `?role=frontend` → returns 5 role-based questions (from [TechnicalInterview.tsx](file:///c:/Users/prana/Downloads/interviewverse-ai-codebase/src/pages/TechnicalInterview.tsx#L20-L93)) |
| `POST /api/interviews/answer` | Multer audio upload → Cloudinary (`interviewverse/audio`, resource_type: video) → Gemini audio transcription → deterministic scoring (ported from [google.ts scoreAnswer](file:///c:/Users/prana/Downloads/interviewverse-ai-codebase/src/lib/google.ts#L118-L152)) → return `{transcript, score, feedback}` |
| `POST /api/interviews/finish` | Persist full InterviewSession with all Q&A + overallScore |
| `GET /api/interviews/mine` | For History page |

---

### 📊 STEP 9 — Readiness & Analytics

**What I'll do:**

| Endpoint | Details |
|----------|---------|
| `GET /api/readiness` | Recompute PlacementReadiness using weighted formula from [readiness.ts](file:///c:/Users/prana/Downloads/interviewverse-ai-codebase/src/lib/api/readiness.ts) — weights: DSA 30%, Technical 25%, HR 15%, Resume 15%, Communication 10%, Consistency 5%. Returns breakdown + category (Beginner/Intermediate/Interview Ready/Highly Competitive) |
| `GET /api/readiness/company/:name` | Company-specific gap analysis — fraction of solved questions tagged with company, averaged with overall readiness |
| `GET /api/activity/heatmap` | `?days=180` → DailyActivity documents for streak heatmap |
| `GET /api/leaderboard` | `?scope=global\|college` → top 50 users by overall readiness score |

---

### ☁️ STEP 10 — Cloudinary Config

**What I'll do:**
- Configure `multer-storage-cloudinary` (or manual multer + cloudinary upload) with two folders:
  - `interviewverse/resumes` → `resource_type: 'raw'` (for PDFs)
  - `interviewverse/audio` → `resource_type: 'video'` (for WebM audio blobs)
- Max file size: 10MB for resumes, 25MB for audio

> [!IMPORTANT]
> **You need:** Cloudinary credentials in `.env` — get from your Cloudinary dashboard.

---

### 🔑 STEP 11 — Environment Variables & Frontend Flip

**What I'll do:**

**Backend `.env`:**
```env
PORT=5000
MONGO_URI=mongodb+srv://...
JWT_ACCESS_SECRET=<your-generated-secret>
JWT_REFRESH_SECRET=<your-generated-secret>
GEMINI_API_KEY=<from-ai-studio>
GOOGLE_CLIENT_ID=<from-gcp-console>
GOOGLE_CLIENT_SECRET=<from-gcp-console>
CLOUDINARY_CLOUD_NAME=<from-dashboard>
CLOUDINARY_API_KEY=<from-dashboard>
CLOUDINARY_API_SECRET=<from-dashboard>
RESEND_API_KEY=<from-resend>
FRONTEND_URL=http://localhost:8080
```

**Frontend `.env` (the flip):**
```env
VITE_API_URL=http://localhost:5000/api
VITE_USE_MOCK_API=false
```

> [!WARNING]
> **This is the moment of truth.** Once you flip `VITE_USE_MOCK_API=false`, the frontend stops using localStorage and hits the real backend. All 14 API modules must be working.

---

### 🌱 STEP 12 — Seed Script

**What I'll do:**
Create `src/scripts/seed.ts` that inserts **~50 curated DSA questions** across all difficulties and topics:

- **Easy (15):** Two Sum, Valid Parentheses, Reverse Linked List, Max Subarray, Merge Sorted Arrays, Climbing Stairs, Best Time to Buy/Sell Stock, Valid Anagram, Linked List Cycle, Palindrome Number, etc.
- **Medium (20):** Longest Substring Without Repeating, 3Sum, Group Anagrams, Merge Intervals, Course Schedule, Number of Islands, LRU Cache, Binary Tree Level Order, Coin Change, Word Break, etc.
- **Hard (15):** Median of Two Sorted Arrays, Trapping Rain Water, Word Ladder, Serialize Binary Tree, Alien Dictionary, Minimum Window Substring, etc.

Each with: company tags (Google, Amazon, Meta, Microsoft, etc.), test cases, hints, starter code, constraints.

Run with: `npm run seed`

---

### 🚀 STEP 13 — Deploy (All Free Tier)

**What I'll do:**
- Prepare production configs (CORS whitelist, build script)
- Document deployment steps:

| Service | What | Cost |
|---------|------|------|
| **MongoDB Atlas** | Free M0 cluster, whitelist `0.0.0.0/0` | Free |
| **Render** or **Railway** | Backend web service, add all env vars | Free / $5 trial |
| **Vercel** | Frontend, set `VITE_API_URL` to production backend URL | Free |

> [!IMPORTANT]
> **You do:** Create accounts on Render/Railway + Vercel, connect your GitHub repos. I'll prepare the configs.

---

### ✅ STEP 14 — Testing Checklist

**What I'll verify:**

- [ ] Register → first user auto-admin
- [ ] Login → JWT stored, `/dashboard` loads
- [ ] Admin uploads PDF of questions → structured & saved via Gemini
- [ ] Problems page shows unseen only, filters work
- [ ] Solve a problem → Piston runs → verdict correct → problem disappears from "next"
- [ ] Resume upload → Cloudinary URL saved → ATS score returned
- [ ] HR interview → record → transcribe → score → history shows it
- [ ] Technical interview → role-based questions → scoring works
- [ ] Streak heatmap fills after daily activity
- [ ] Readiness score updates automatically
- [ ] Leaderboard shows rankings
- [ ] Password reset email flow works
- [ ] Google OAuth works
- [ ] Deploy: frontend on Vercel talks to backend on Render

---

## Execution Order & Dependencies

```mermaid
graph TD
    S1["STEP 1: Frontend Setup"] --> S2["STEP 2: Backend Scaffold"]
    S2 --> S3["STEP 3: Mongoose Models"]
    S3 --> S4["STEP 4: Auth System"]
    S4 --> S5["STEP 5: DSA Questions"]
    S4 --> S6["STEP 6: Code Execution"]
    S4 --> S7["STEP 7: Resume ATS"]
    S4 --> S8["STEP 8: Interviews"]
    S5 --> S9["STEP 9: Readiness"]
    S6 --> S9
    S7 --> S9
    S8 --> S9
    S10["STEP 10: Cloudinary"] -.->|"needed by"| S7
    S10 -.->|"needed by"| S8
    S11["STEP 11: Env Vars + Flip"] --> S14["STEP 14: Testing"]
    S9 --> S12["STEP 12: Seed Script"]
    S12 --> S11
    S11 --> S13["STEP 13: Deploy"]
    S13 --> S14
```

> [!NOTE]
> **Steps 5, 6, 7, 8 can be built in parallel** since they all just depend on Step 4 (auth). Step 9 (readiness) aggregates data from all of them, so it comes last.

---

## What I Build vs. What You Do

| I Build | You Do |
|---------|--------|
| All code for Steps 1–12 | Sign up for MongoDB Atlas, Cloudinary, Google Cloud, AI Studio, Resend |
| Backend scaffold, models, routes, services | Generate JWT secrets |
| Seed script with 50 questions | Fill in `.env` with real credentials |
| Deployment configs | Create Render/Railway + Vercel accounts, connect repos |
| Testing scripts | Final manual walkthrough |

---

**Ready? Say "go" or "start step 1" and I'll begin building.** I'll do one step at a time, show you the result, and wait for your approval before moving to the next.
