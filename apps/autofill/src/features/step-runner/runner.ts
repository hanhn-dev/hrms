/** Sequential runner for declarative UI test cases. */

import { isAutoTypeCancelled } from "@/features/auto-type";
import type { PersonaId } from "@/features/personas";
import type { ScenarioId } from "@/features/scenarios";
import {
  assertStep,
  clickTarget,
  isStepActionError,
  resolveStepRoot,
  runFillStep,
  runTypeStep,
  waitForStep,
} from "./actions";
import type {
  StepResult,
  TestCase,
  TestCaseReport,
  TestStep,
} from "./schema";

export interface RunTestCaseOptions {
  testCase: TestCase;
  personaId?: PersonaId | null;
  scenarioId?: ScenarioId | null;
  typingDelayMs?: number;
  startWithInvalid?: boolean;
  overwriteExistingValues?: boolean;
  rootSelector?: string;
  useMarkedRoot?: boolean;
  signal?: AbortSignal;
  onStepComplete?: (
    result: StepResult,
    stepIndex: number,
    stepCount: number,
  ) => void;
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    isAutoTypeCancelled(error)
  );
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
}

async function executeStep(
  step: TestStep,
  root: ParentNode,
  options: RunTestCaseOptions,
): Promise<string> {
  switch (step.action) {
    case "fill": {
      const result = await runFillStep({
        root,
        personaId: options.personaId,
        scenarioId: options.scenarioId,
        overwriteExistingValues: options.overwriteExistingValues,
      });
      return `Filled ${result.filledCount}, skipped ${result.skippedCount}, failed ${result.failedCount}`;
    }
    case "type": {
      const result = await runTypeStep({
        root,
        typingDelayMs: options.typingDelayMs,
        startWithInvalid: options.startWithInvalid,
        overwriteExistingValues: options.overwriteExistingValues,
        signal: options.signal,
      });
      if (result.cancelled) {
        throw new DOMException("Aborted", "AbortError");
      }
      return `Typed ${result.typedCount}, skipped ${result.skippedCount}, failed ${result.failedCount}`;
    }
    case "click":
      return `Clicked ${await clickTarget(step.target, root)}`;
    case "wait":
      return waitForStep(step, root, options.signal);
    case "assert":
      return assertStep(step, root);
    default: {
      const exhaustive: never = step.action;
      throw new Error(`Unknown step action: ${String(exhaustive)}`);
    }
  }
}

export async function runTestCase(
  options: RunTestCaseOptions,
): Promise<TestCaseReport> {
  const { testCase, signal } = options;
  const root = resolveStepRoot(
    options.rootSelector,
    options.useMarkedRoot !== false,
  );
  const results: StepResult[] = [];
  const startedAt = Date.now();
  let cancelled = false;
  let passed = true;

  for (let index = 0; index < testCase.steps.length; index += 1) {
    const step = testCase.steps[index]!;
    throwIfAborted(signal);
    const stepStarted = Date.now();

    try {
      const message = await executeStep(step, root, options);
      const result: StepResult = {
        stepId: step.id,
        action: step.action,
        status: "passed",
        message,
        durationMs: Date.now() - stepStarted,
      };
      results.push(result);
      options.onStepComplete?.(result, index, testCase.steps.length);
    } catch (error) {
      if (isAbortError(error)) {
        cancelled = true;
        passed = false;
        const result: StepResult = {
          stepId: step.id,
          action: step.action,
          status: "cancelled",
          message: "Cancelled",
          durationMs: Date.now() - stepStarted,
        };
        results.push(result);
        options.onStepComplete?.(result, index, testCase.steps.length);
        for (let rest = index + 1; rest < testCase.steps.length; rest += 1) {
          const skipped = testCase.steps[rest]!;
          const skippedResult: StepResult = {
            stepId: skipped.id,
            action: skipped.action,
            status: "skipped",
            message: "Cancelled",
          };
          results.push(skippedResult);
          options.onStepComplete?.(
            skippedResult,
            rest,
            testCase.steps.length,
          );
        }
        break;
      }

      passed = false;
      const message = isStepActionError(error)
        ? error.message
        : error instanceof Error
          ? error.message
          : "Step failed";
      const result: StepResult = {
        stepId: step.id,
        action: step.action,
        status: "failed",
        message,
        durationMs: Date.now() - stepStarted,
      };
      results.push(result);
      options.onStepComplete?.(result, index, testCase.steps.length);

      for (let rest = index + 1; rest < testCase.steps.length; rest += 1) {
        const skipped = testCase.steps[rest]!;
        const skippedResult: StepResult = {
          stepId: skipped.id,
          action: skipped.action,
          status: "skipped",
          message: "Skipped after failure",
        };
        results.push(skippedResult);
        options.onStepComplete?.(skippedResult, rest, testCase.steps.length);
      }
      break;
    }
  }

  return {
    testCaseId: testCase.id,
    name: testCase.name,
    passed: passed && !cancelled,
    cancelled: cancelled || undefined,
    results,
    at: startedAt,
    url: typeof location !== "undefined" ? location.href : undefined,
  };
}
