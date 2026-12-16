// @vitest-environment jsdom
import { runTestCase } from "./runner";
import type { TestCase } from "./schema";

function caseWith(
  steps: TestCase["steps"],
  name = "Case",
): TestCase {
  return {
    id: "case-1",
    name,
    steps,
    updatedAt: 1,
  };
}

describe("runTestCase", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <button id="save">Save</button>
      <div class="toast">saved successfully</div>
      <input id="email" value="a@b.com" />
    `;
  });

  it("runs click → assert in order (positive)", async () => {
    const report = await runTestCase({
      testCase: caseWith([
        { id: "s1", action: "click", target: "Save" },
        {
          id: "s2",
          action: "assert",
          target: ".toast",
          value: "saved",
          assertKind: "textContains",
        },
      ]),
    });
    expect(report.passed).toBe(true);
    expect(report.results.map((r) => r.status)).toEqual(["passed", "passed"]);
  });

  it("fails fast and skips remaining steps (negative)", async () => {
    const report = await runTestCase({
      testCase: caseWith([
        { id: "s1", action: "click", target: "Missing" },
        { id: "s2", action: "assert", target: ".toast", assertKind: "visible" },
      ]),
    });
    expect(report.passed).toBe(false);
    expect(report.results[0]?.status).toBe("failed");
    expect(report.results[1]?.status).toBe("skipped");
  });

  it("cancels mid-run via AbortSignal (edge)", async () => {
    const controller = new AbortController();
    const pending = runTestCase({
      testCase: caseWith([
        { id: "s1", action: "wait", value: "500" },
        { id: "s2", action: "click", target: "Save" },
      ]),
      signal: controller.signal,
    });
    controller.abort();
    const report = await pending;
    expect(report.cancelled).toBe(true);
    expect(report.passed).toBe(false);
    expect(report.results.some((r) => r.status === "cancelled")).toBe(true);
  });

  it("reports progress callbacks in order (positive)", async () => {
    const seen: string[] = [];
    await runTestCase({
      testCase: caseWith([
        { id: "s1", action: "wait", value: "10" },
        {
          id: "s2",
          action: "assert",
          target: "#email",
          value: "a@b.com",
          assertKind: "valueEquals",
        },
      ]),
      onStepComplete: (result) => {
        seen.push(`${result.stepId}:${result.status}`);
      },
    });
    expect(seen).toEqual(["s1:passed", "s2:passed"]);
  });
});
