/**
 * Phase 2 — Task 2.2: AI Generation Stress Test
 *
 * This script simulates a user generating 20 questions in a row.
 * It proves that the deduplication logic from Phase 1 works under load.
 *
 * Usage:
 *   cd backend
 *   npx tsx src/scripts/stress-test-ai.ts
 *
 * Prerequisites:
 *   - Backend must be running (npm run dev)
 *   - A user account must exist (the script will register one if needed)
 */
import axios from "axios";

const BASE = process.env.API_URL ?? "http://localhost:5000/api";

const TOPICS = ["arrays", "strings", "linked-lists", "dp", "trees", "graphs", "hashmaps", "stacks"];
const DIFFICULTIES = ["easy", "medium", "hard"];

interface TestResult {
  attempt: number;
  title: string;
  slug: string;
  topic: string;
  difficulty: string;
  success: boolean;
  error?: string;
  durationMs: number;
}

async function getToken(): Promise<string> {
  const email = `stress-test-${Date.now()}@test.com`;
  try {
    const { data } = await axios.post(`${BASE}/auth/register`, {
      name: "Stress Test User",
      email,
      password: "Test1234!",
    });
    return data.accessToken;
  } catch (err: any) {
    console.error("❌ Could not create test user:", err.response?.data?.message ?? err.message);
    process.exit(1);
  }
}

async function main() {
  console.log("🏋️  Interview Ace AI Generation Stress Test");
  console.log("=".repeat(60));
  console.log(`📡 Target: ${BASE}`);
  console.log(`🎯 Generating 20 questions across ${TOPICS.length} topics\n`);

  const token = await getToken();
  console.log("✅ Test user created, token acquired.\n");

  const results: TestResult[] = [];
  const seenTitles = new Set<string>();
  const seenSlugs = new Set<string>();
  let duplicates = 0;

  for (let i = 1; i <= 20; i++) {
    const topic = TOPICS[(i - 1) % TOPICS.length];
    const difficulty = DIFFICULTIES[(i - 1) % DIFFICULTIES.length];

    const start = Date.now();
    try {
      const { data } = await axios.post(
        `${BASE}/questions/generate-ai`,
        { difficulty, topic, targetCompany: "Google" },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 60000 }
      );

      const durationMs = Date.now() - start;
      const title = data.title ?? "(no title)";
      const slug = data.slug ?? "(no slug)";

      // Check for duplicates in this session
      const isDuplicate = seenTitles.has(title.toLowerCase()) || seenSlugs.has(slug);
      if (isDuplicate) duplicates++;

      seenTitles.add(title.toLowerCase());
      seenSlugs.add(slug);

      results.push({ attempt: i, title, slug, topic, difficulty, success: true, durationMs });
      console.log(`  ✅ [${i}/20] ${difficulty.padEnd(6)} ${topic.padEnd(14)} → "${title}" (${durationMs}ms)${isDuplicate ? " ⚠️ DUPLICATE!" : ""}`);
    } catch (err: any) {
      const durationMs = Date.now() - start;
      const msg = err.response?.data?.message ?? err.message;
      results.push({ attempt: i, title: "", slug: "", topic, difficulty, success: false, error: msg, durationMs });
      console.log(`  ❌ [${i}/20] ${difficulty.padEnd(6)} ${topic.padEnd(14)} → FAILED: ${msg} (${durationMs}ms)`);
    }
  }

  // Summary
  console.log("\n" + "=".repeat(60));
  console.log("📊 STRESS TEST RESULTS");
  console.log("=".repeat(60));
  const passed = results.filter((r) => r.success).length;
  const failed = results.filter((r) => !r.success).length;
  const avgMs = Math.round(results.reduce((s, r) => s + r.durationMs, 0) / results.length);

  console.log(`  Total attempts:    20`);
  console.log(`  Successful:        ${passed}`);
  console.log(`  Failed:            ${failed}`);
  console.log(`  Duplicates found:  ${duplicates}`);
  console.log(`  Avg response time: ${avgMs}ms`);
  console.log(`  Unique titles:     ${seenTitles.size}`);
  console.log();

  if (duplicates === 0 && passed >= 18) {
    console.log("🎉 PASS — Deduplication logic is working correctly under load!");
  } else if (duplicates > 0) {
    console.log("⚠️  WARN — Duplicates were detected! Review the deduplication logic.");
  } else {
    console.log("❌ FAIL — Too many generation failures. Check Gemini API key and connectivity.");
  }

  process.exit(0);
}

main();
