/**
 * Interview Ace — End-to-End API Integration Test
 *
 * Usage:
 *   cd backend
 *   npm run test:e2e
 */
import axios, { AxiosInstance } from "axios";

const BASE = (process.env.API_URL ?? "http://localhost:5000/api").replace(/\/+$/, "");
const ORIGIN = BASE.replace(/\/api$/, "");

let api: AxiosInstance;
let testQuestionId = "";
let testQuestionSlug = "";
let createdSessionId = "";

const email = `e2e-ace-${Date.now()}@test.com`;
const password = "TestPassword123";

let passCount = 0;
let failCount = 0;
let skipCount = 0;

function pass(step: string, detail?: string) {
  passCount++;
  console.log(`  ✅ ${step}${detail ? ` — ${detail}` : ""}`);
}

function skip(step: string, reason: string) {
  skipCount++;
  console.log(`  ⏭️  ${step} — SKIPPED (${reason})`);
}

function fail(step: string, err: any) {
  failCount++;
  const msg = err?.response?.data?.message ?? err?.message ?? String(err);
  console.log(`  ❌ ${step} — ${msg}`);
}

async function run() {
  console.log("🧪 Interview Ace End-to-End API Test");
  console.log("=".repeat(60));
  console.log(`📡 Target: ${BASE}`);

  // 1. Health Check
  try {
    const { data } = await axios.get(`${ORIGIN}/health`, { timeout: 10000 });
    if (data.status !== "ok") throw new Error(`Status=${data.status}, db=${data.database}`);
    pass("Health Check", `db=${data.database}, ai=${data.features?.ai}, storage=${data.features?.storage}`);
  } catch (err) {
    fail("Health Check", err);
    process.exit(1);
  }

  // 2. Register
  try {
    const { data } = await axios.post(`${BASE}/auth/register`, {
      name: "E2E Ace Tester",
      email,
      password,
    });
    if (!data.accessToken || !data.refreshToken || !data.user) {
      throw new Error("Incomplete auth session");
    }
    api = axios.create({
      baseURL: BASE,
      headers: { Authorization: `Bearer ${data.accessToken}` },
      timeout: 30000,
    });
    pass("Auth Register", `role=${data.user.role}`);
  } catch (err) {
    fail("Auth Register", err);
    process.exit(1);
  }

  // 3. Invalid Login
  try {
    await axios.post(`${BASE}/auth/login`, { email, password: "WrongPassword123" });
    fail("Auth Invalid Login", "Expected 401 but succeeded");
  } catch (err: any) {
    if (err?.response?.status === 401) pass("Auth Invalid Login", "Correctly rejected (401)");
    else fail("Auth Invalid Login", err);
  }

  // 4. Valid Login + Refresh Rotation
  try {
    const { data } = await axios.post(`${BASE}/auth/login`, { email, password });
    const refRes = await axios.post(`${BASE}/auth/refresh`, { refreshToken: data.refreshToken });
    if (!refRes.data.accessToken || !refRes.data.refreshToken) throw new Error("Missing rotated tokens");
    api.defaults.headers.Authorization = `Bearer ${refRes.data.accessToken}`;
    pass("Auth Login & Refresh Rotation", "New token pair issued");
  } catch (err) {
    fail("Auth Login & Refresh Rotation", err);
  }

  // 5. Profile Update
  try {
    const { data } = await api.patch("/auth/me", {
      targetRole: "Frontend Engineer",
      targetCompanies: ["Google", "Amazon"],
    });
    if (data.targetRole !== "Frontend Engineer") throw new Error("Profile update did not persist");
    pass("Profile Update", `targetRole=${data.targetRole}`);
  } catch (err) {
    fail("Profile Update", err);
  }

  // 6. Questions List & Next
  try {
    const { data } = await api.get("/questions?limit=50");
    pass("Questions List", `total=${data.total}, returned=${data.questions?.length}`);
    if (data.questions?.length > 0) {
      testQuestionId = data.questions[0]._id;
      testQuestionSlug = data.questions[0].slug;
    }
    const nextRes = await api.get("/questions/next");
    pass("Questions Next (unseen)", nextRes.data.question ? `"${nextRes.data.question.title}"` : "none available");
  } catch (err) {
    fail("Questions List/Next", err);
  }

  // 7. Question Details
  if (testQuestionSlug) {
    try {
      const { data } = await api.get(`/questions/${testQuestionSlug}`);
      pass("Question Details", `"${data.title}" (${data.testCases?.length ?? 0} visible tests)`);
    } catch (err) {
      fail("Question Details", err);
    }
  } else {
    skip("Question Details", "No questions seeded in DB");
  }

  // 8. Code Submission & Stats
  if (testQuestionId) {
    try {
      const { data } = await api.post("/submissions", {
        problemId: testQuestionId,
        language: "javascript",
        sourceCode: `console.log("test");`,
      });
      pass("Code Submission", `verdict=${data.verdict}, tests=${data.testResults?.length}`);
    } catch (err) {
      fail("Code Submission", err);
    }
  } else {
    skip("Code Submission", "No questions seeded in DB");
  }

  try {
    const { data } = await api.get("/submissions/stats");
    pass("Submission Stats", `total=${data.total}, solvedCount=${data.solvedCount}`);
  } catch (err) {
    fail("Submission Stats", err);
  }

  // 9. HR & Technical Interview
  try {
    const hrStart = await api.post("/interviews/hr/start");
    const techStart = await api.post("/interviews/technical/start?role=Frontend%20Engineer");
    if (techStart.data.bankKey !== "frontend") {
      throw new Error(`Expected bankKey=frontend, got ${techStart.data.bankKey}`);
    }
    const ans = await api.post("/interviews/answer", {
      question: hrStart.data.questions[0],
      answer: "In my last project the challenge was slow builds. My action was introducing caching and incremental compilation. As a result our team cut build time by 50%.",
      type: "hr",
    });
    const finish = await api.post("/interviews/finish", {
      type: "hr",
      questions: [{
        question: hrStart.data.questions[0],
        answer: "Test response",
        score: ans.data.score,
        feedback: ans.data.feedback,
      }],
      durationMinutes: 5,
    });
    createdSessionId = finish.data._id;
    pass("Interview Flow", `bankKey=${techStart.data.bankKey}, score=${ans.data.score}, mode=${ans.data.scoringMode}`);
  } catch (err) {
    fail("Interview Flow", err);
  }

  // 10. Interview History & Delete
  if (createdSessionId) {
    try {
      const listRes = await api.get("/interviews/mine");
      if (!listRes.data.some((s: any) => s._id === createdSessionId)) {
        throw new Error("Created session missing from history");
      }
      await api.delete(`/interviews/${createdSessionId}`);
      pass("Interview History & Delete", "Persisted and deleted cleanly");
    } catch (err) {
      fail("Interview History & Delete", err);
    }
  } else {
    skip("Interview History & Delete", "No interview session created");
  }

  // 11. Readiness, Company Readiness, Heatmap, Leaderboard
  try {
    const [r, comp, heat, lb] = await Promise.all([
      api.get("/readiness"),
      api.get("/readiness/company/Google"),
      api.get("/activity/heatmap?days=30"),
      api.get("/leaderboard"),
    ]);
    pass(
      "Analytics & Readiness",
      `overall=${r.data.overall}, google=${comp.data.score}%, heatDays=${heat.data.length}, lb=${lb.data.length}`
    );
  } catch (err) {
    fail("Analytics & Readiness", err);
  }

  // 12. Cleanup test user
  try {
    await api.delete("/auth/account", { data: { password } });
    pass("Cleanup Test Account", "Deleted user + cascaded data");
  } catch (err) {
    fail("Cleanup Test Account", err);
  }

  console.log("\n" + "=".repeat(60));
  console.log(`Passed: ${passCount} | Failed: ${failCount} | Skipped: ${skipCount}`);
  process.exit(failCount > 0 ? 1 : 0);
}

run();
