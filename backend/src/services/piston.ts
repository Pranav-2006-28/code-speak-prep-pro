import axios from "axios";
import { env } from "../config/env";

const PISTON_URL = (env.PISTON_URL || "https://emkc.org/api/v2/piston").replace(/\/+$/, "");

const LANGUAGE_MAP: Record<string, { language: string; version: string; filename: string }> = {
  javascript: { language: "javascript", version: "18.15.0", filename: "main.js" },
  python: { language: "python", version: "3.10.0", filename: "main.py" },
  java: { language: "java", version: "15.0.2", filename: "Solution.java" },
  cpp: { language: "c++", version: "10.2.0", filename: "main.cpp" },
};

export interface ExecutionResult {
  stdout: string;
  stderr: string;
  compileStderr: string;
  compileCode: number | null;
  code: number | null;
  signal: string | null;
}

export async function executeCode(
  language: string,
  sourceCode: string,
  stdin?: string
): Promise<ExecutionResult> {
  const lang = LANGUAGE_MAP[language];
  if (!lang) {
    const err: any = new Error(`Unsupported language: ${language}`);
    err.status = 400;
    throw err;
  }

  const response = await axios.post(
    `${PISTON_URL}/execute`,
    {
      language: lang.language,
      version: lang.version,
      files: [{ name: lang.filename, content: sourceCode }],
      stdin: stdin ?? "",
      run_timeout: 10000,
      compile_timeout: 10000,
    },
    { timeout: 15000 }
  );

  const compile = response.data?.compile;
  const run = response.data?.run ?? {};
  return {
    stdout: run.stdout ?? "",
    stderr: run.stderr ?? "",
    compileStderr: compile?.stderr ?? compile?.output ?? "",
    compileCode: typeof compile?.code === "number" ? compile.code : null,
    code: typeof run.code === "number" ? run.code : null,
    signal: run.signal ?? null,
  };
}

export async function runTestCases(
  language: string,
  sourceCode: string,
  testCases: { input: string; expectedOutput: string }[]
): Promise<{
  verdict: "accepted" | "wrong-answer" | "tle" | "runtime-error" | "compile-error";
  results: { passed: boolean; input: string; expected: string; actual: string; runtimeMs: number }[];
  runtimeMs: number;
}> {
  if (!testCases.length) {
    const err: any = new Error("This question has no test cases configured yet.");
    err.status = 400;
    throw err;
  }

  const results: { passed: boolean; input: string; expected: string; actual: string; runtimeMs: number }[] = [];
  let allPassed = true;
  let totalRuntime = 0;
  let finalVerdict: "accepted" | "wrong-answer" | "tle" | "runtime-error" | "compile-error" = "accepted";

  for (const tc of testCases) {
    const start = Date.now();
    try {
      const result = await executeCode(language, sourceCode, tc.input);
      const runtimeMs = Date.now() - start;
      totalRuntime += runtimeMs;

      if (result.compileCode !== null && result.compileCode !== 0) {
        finalVerdict = "compile-error";
        allPassed = false;
        results.push({
          passed: false,
          input: tc.input,
          expected: tc.expectedOutput,
          actual: (result.compileStderr || "Compilation failed").slice(0, 400),
          runtimeMs,
        });
        break; // No point re-compiling for remaining test cases
      }

      if (result.signal === "SIGKILL") {
        finalVerdict = "tle";
        allPassed = false;
        results.push({ passed: false, input: tc.input, expected: tc.expectedOutput, actual: "Time Limit Exceeded", runtimeMs });
        continue;
      }

      if (result.code !== 0 || (result.stderr && !result.stdout.trim())) {
        if (result.stderr.includes("SyntaxError") || result.stderr.includes("CompileError")) {
          finalVerdict = "compile-error";
        } else if (finalVerdict === "accepted") {
          finalVerdict = "runtime-error";
        }
        allPassed = false;
        results.push({ passed: false, input: tc.input, expected: tc.expectedOutput, actual: result.stderr.slice(0, 300), runtimeMs });
        continue;
      }

      const actual = result.stdout.trim();
      const expected = tc.expectedOutput.trim();
      const passed = actual === expected;

      if (!passed && finalVerdict === "accepted") finalVerdict = "wrong-answer";
      if (!passed) allPassed = false;

      results.push({ passed, input: tc.input, expected, actual, runtimeMs });
    } catch (err: any) {
      allPassed = false;
      const runtimeMs = Date.now() - start;
      totalRuntime += runtimeMs;
      const detail = err?.response?.data?.message || err?.message || "Execution service unavailable";
      if (finalVerdict === "accepted") finalVerdict = "runtime-error";
      results.push({ passed: false, input: tc.input, expected: tc.expectedOutput, actual: `Execution error: ${detail}`, runtimeMs });
    }
  }

  return {
    verdict: allPassed ? "accepted" : finalVerdict,
    results,
    runtimeMs: Math.round(totalRuntime / Math.max(1, results.length)),
  };
}
