/** Zod schemas and helpers for step-based UI test cases. */

import { z } from "zod";

export const STEP_ACTIONS = [
  "fill",
  "type",
  "click",
  "wait",
  "assert",
] as const;

export type StepAction = (typeof STEP_ACTIONS)[number];

export const ASSERT_KINDS = [
  "visible",
  "textContains",
  "valueEquals",
] as const;

export type AssertKind = (typeof ASSERT_KINDS)[number];

export const STEP_RESULT_STATUSES = [
  "passed",
  "failed",
  "skipped",
  "cancelled",
] as const;

export type StepResultStatus = (typeof STEP_RESULT_STATUSES)[number];

export const testStepSchema = z.object({
  id: z.string().min(1),
  action: z.enum(STEP_ACTIONS),
  target: z.string().optional(),
  value: z.string().optional(),
  note: z.string().optional(),
  assertKind: z.enum(ASSERT_KINDS).optional(),
});

export type TestStep = z.infer<typeof testStepSchema>;

export const testCaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  steps: z.array(testStepSchema),
  updatedAt: z.number().finite(),
});

export type TestCase = z.infer<typeof testCaseSchema>;

export const testCasesListSchema = z.array(testCaseSchema);

export const stepResultSchema = z.object({
  stepId: z.string(),
  action: z.enum(STEP_ACTIONS),
  status: z.enum(STEP_RESULT_STATUSES),
  message: z.string().optional(),
  durationMs: z.number().nonnegative().optional(),
});

export type StepResult = z.infer<typeof stepResultSchema>;

export const testCaseReportSchema = z.object({
  testCaseId: z.string(),
  name: z.string(),
  passed: z.boolean(),
  cancelled: z.boolean().optional(),
  results: z.array(stepResultSchema),
  at: z.number().finite(),
  url: z.string().optional(),
});

export type TestCaseReport = z.infer<typeof testCaseReportSchema>;

export function parseTestCases(input: unknown): TestCase[] {
  if (!Array.isArray(input)) {
    return [];
  }
  return input
    .map((entry) => parseTestCase(entry))
    .filter((entry): entry is TestCase => entry != null);
}

export function parseTestCase(input: unknown): TestCase | null {
  const parsed = testCaseSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

export function createStepId(): string {
  return `step-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createTestCaseId(): string {
  return `case-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyStep(
  action: StepAction = "click",
): TestStep {
  return {
    id: createStepId(),
    action,
  };
}

export function createEmptyTestCase(name = "New test case"): TestCase {
  return {
    id: createTestCaseId(),
    name,
    steps: [createEmptyStep("fill")],
    updatedAt: Date.now(),
  };
}
