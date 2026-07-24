import axios from "axios";

const PISTON_URL = "https://emkc.org/api/v2/piston";

const LANGUAGE_MAP: Record<string, { language: string; version: string }> = {
  javascript: { language: "javascript", version: "18.15.0" },
  python: { language: "python", version: "3.10.0" },
  java: { language: "java", version: "15.0.2" },
  cpp: { language: "c++", version: "10.2.0" },
};

export interface ExecutionResult {
  stdout: string;
  stderr: string;
  code: number | null;
  signal: string | null;
}

export async function executeCode(
  language: string,
  sourceCode: string,
  stdin?: string
): Promise<ExecutionResult> {
  const lang = LANGUAGE_MAP[language];
  if (!lang) throw new Error(`Unsupported language: ${language}`);

  const response = await axios.post(`${PISTON_URL}/execute`, {
    language: lang.language,
    version: lang.version,
    files: [{ name: "main", content: sourceCode }],
    stdin: stdin ?? "",
    run_timeout: 10000,
    compile_timeout: 10000,
  });

  const run = response.data.run;
  return {
    stdout: run.stdout ?? "",
    stderr: run.stderr ?? "",
    code: run.code,
    signal: run.signal,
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
  const results = [];
  let allPassed = true;
  let totalRuntime = 0;
  let finalVerdict: "accepted" | "wrong-answer" | "tle" | "runtime-error" | "compile-error" = "accepted";

  for (const tc of testCases) {
    const start = Date.now();
    try {
      const result = await executeCode(language, sourceCode, tc.input);
      const runtimeMs = Date.now() - start;
      totalRuntime += runtimeMs;

      if (result.signal === "SIGKILL") {
        finalVerdict = "tle";
        allPassed = false;
        results.push({ passed: false, input: tc.input, expected: tc.expectedOutput, actual: "Time Limit Exceeded", runtimeMs });
        continue;
      }

      if (result.code !== 0 || result.stderr) {
        // Check if it's a compile error or runtime error
        if (result.stderr.includes("SyntaxError") || result.stderr.includes("CompileError")) {
          finalVerdict = "compile-error";
        } else {
          if (finalVerdict === "accepted") finalVerdict = "runtime-error";
        }
        allPassed = false;
        results.push({ passed: false, input: tc.input, expected: tc.expectedOutput, actual: result.stderr.slice(0, 200), runtimeMs });
        continue;
      }

      const actual = result.stdout.trim();
      const expected = tc.expectedOutput.trim();
      const passed = actual === expected;

      if (!passed && finalVerdict === "accepted") finalVerdict = "wrong-answer";
      if (!passed) allPassed = false;

      results.push({ passed, input: tc.input, expected, actual, runtimeMs });
    } catch (err) {
      allPassed = false;
      if (finalVerdict === "accepted") finalVerdict = "runtime-error";
      results.push({ passed: false, input: tc.input, expected: tc.expectedOutput, actual: "Execution error", runtimeMs: Date.now() - start });
    }
  }

  return {
    verdict: allPassed ? "accepted" : finalVerdict,
    results,
    runtimeMs: Math.round(totalRuntime / testCases.length),
  };
}
