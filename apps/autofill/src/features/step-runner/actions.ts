/** DOM primitives for step-based UI test cases. */

import { fillFields, pointerClick, type FillResult } from "@/features/fill";
import {
  autoTypeFields,
  type AutoTypeFieldsResult,
} from "@/features/auto-type";
import {
  getMarkedScanRoot,
  resolveScanRoot,
} from "@/features/scan";
import type { PersonaId } from "@/features/personas";
import type { ScenarioId } from "@/features/scenarios";
import type { AssertKind, TestStep } from "./schema";

export class StepActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StepActionError";
  }
}

export function isStepActionError(error: unknown): error is StepActionError {
  return error instanceof StepActionError;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function looksLikeCssSelector(target: string): boolean {
  const trimmed = target.trim();
  if (!trimmed) {
    return false;
  }
  // Plain labels like "Save" must not be treated as tag selectors.
  return /[#.\[\]>+~:=]/.test(trimmed);
}

function elementLabel(el: Element): string {
  if (el instanceof HTMLElement) {
    const labelled = el.getAttribute("aria-label");
    if (labelled?.trim()) {
      return labelled;
    }
  }
  return (el.textContent || "").replace(/\s+/g, " ").trim();
}

function isVisible(el: Element): boolean {
  if (!(el instanceof HTMLElement)) {
    return false;
  }
  if (el.hidden || el.getAttribute("aria-hidden") === "true") {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.opacity === "0"
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  // jsdom (and some detached nodes) report empty boxes; CSS already passed.
  if (rect.width === 0 && rect.height === 0) {
    return true;
  }
  return rect.width > 0 && rect.height > 0;
}

/**
 * Resolve a CSS selector, or fall back to button/link/control text match.
 */
export function resolveTarget(
  target: string | undefined,
  root: ParentNode = document,
): Element | null {
  const trimmed = target?.trim() ?? "";
  if (!trimmed) {
    return null;
  }

  if (looksLikeCssSelector(trimmed)) {
    try {
      const bySelector = root.querySelector(trimmed);
      if (bySelector) {
        return bySelector;
      }
    } catch {
      // Invalid selector — fall through to text match.
    }
  }

  const needle = normalizeText(trimmed);
  const candidates = root.querySelectorAll(
    "button, a, [role='button'], input[type='button'], input[type='submit'], label, [aria-label]",
  );
  for (const candidate of candidates) {
    if (!isVisible(candidate)) {
      continue;
    }
    const label = normalizeText(elementLabel(candidate));
    const valueAttr =
      candidate instanceof HTMLInputElement
        ? normalizeText(candidate.value || "")
        : "";
    if (label === needle || label.includes(needle) || valueAttr === needle) {
      return candidate;
    }
  }

  // Last resort: any visible element whose text matches exactly.
  const all = root.querySelectorAll("body *");
  for (const candidate of all) {
    if (!isVisible(candidate)) {
      continue;
    }
    if (normalizeText(elementLabel(candidate)) === needle) {
      return candidate;
    }
  }

  return null;
}

export async function clickTarget(
  target: string | undefined,
  root: ParentNode = document,
): Promise<string> {
  const el = resolveTarget(target, root);
  if (!el) {
    throw new StepActionError(
      `Click target not found: ${target?.trim() || "(empty)"}`,
    );
  }
  if (!(el instanceof HTMLElement)) {
    throw new StepActionError(`Click target is not an HTMLElement: ${target}`);
  }
  if (typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ block: "center", inline: "nearest" });
  }
  try {
    pointerClick(el);
  } catch {
    // jsdom rejects MouseEvent({ view: window }); native click is enough there.
    el.click();
  }
  return elementLabel(el) || target?.trim() || "element";
}

export async function waitForStep(
  step: Pick<TestStep, "target" | "value">,
  root: ParentNode = document,
  signal?: AbortSignal,
): Promise<string> {
  const msRaw = step.value?.trim();
  const ms = msRaw ? Number(msRaw) : NaN;
  const hasMs = Number.isFinite(ms) && ms >= 0;
  const selector = step.target?.trim();

  if (!hasMs && !selector) {
    throw new StepActionError("Wait needs a duration (ms) and/or a target");
  }

  if (selector) {
    const timeoutMs = hasMs ? ms : 5000;
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      const el = resolveTarget(selector, root);
      if (el && isVisible(el)) {
        return `Found ${selector}`;
      }
      await sleep(50, signal);
    }
    throw new StepActionError(
      `Timed out waiting for visible target: ${selector}`,
    );
  }

  await sleep(ms, signal);
  return `Waited ${ms}ms`;
}

function resolveAssertKind(step: TestStep): AssertKind {
  if (step.assertKind) {
    return step.assertKind;
  }
  return step.value?.trim() ? "textContains" : "visible";
}

export async function assertStep(
  step: TestStep,
  root: ParentNode = document,
): Promise<string> {
  const kind = resolveAssertKind(step);
  const el = resolveTarget(step.target, root);
  if (!el) {
    throw new StepActionError(
      `Assert target not found: ${step.target?.trim() || "(empty)"}`,
    );
  }

  if (kind === "visible") {
    if (!isVisible(el)) {
      throw new StepActionError(`Element is not visible: ${step.target}`);
    }
    return `Visible: ${step.target}`;
  }

  if (kind === "textContains") {
    const expected = step.value?.trim() ?? "";
    if (!expected) {
      throw new StepActionError("textContains assert needs a value");
    }
    const actual = elementLabel(el);
    if (!normalizeText(actual).includes(normalizeText(expected))) {
      throw new StepActionError(
        `Expected text to contain "${expected}", got "${actual.slice(0, 80)}"`,
      );
    }
    return `Text contains "${expected}"`;
  }

  // valueEquals
  const expected = step.value ?? "";
  let actual = "";
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    actual = el.value;
  } else {
    actual = elementLabel(el);
  }
  if (actual !== expected) {
    throw new StepActionError(
      `Expected value "${expected}", got "${actual.slice(0, 80)}"`,
    );
  }
  return `Value equals "${expected}"`;
}

export interface FillStepOptions {
  root?: ParentNode;
  personaId?: PersonaId | null;
  scenarioId?: ScenarioId | null;
  overwriteExistingValues?: boolean;
}

export async function runFillStep(
  options: FillStepOptions = {},
): Promise<FillResult> {
  return fillFields({
    root: options.root ?? document,
    personaId: options.personaId,
    scenarioId: options.scenarioId,
    overwriteExistingValues: options.overwriteExistingValues,
  });
}

export interface TypeStepOptions {
  root?: ParentNode;
  typingDelayMs?: number;
  startWithInvalid?: boolean;
  overwriteExistingValues?: boolean;
  signal?: AbortSignal;
}

export async function runTypeStep(
  options: TypeStepOptions = {},
): Promise<AutoTypeFieldsResult> {
  return autoTypeFields({
    root: options.root ?? document,
    typingDelayMs: options.typingDelayMs,
    startWithInvalid: options.startWithInvalid,
    overwriteExistingValues: options.overwriteExistingValues,
    signal: options.signal,
  });
}

export function resolveStepRoot(
  rootSelector?: string,
  useMarkedRoot = true,
): ParentNode {
  if (rootSelector) {
    return resolveScanRoot(rootSelector);
  }
  if (useMarkedRoot) {
    const marked = getMarkedScanRoot();
    if (marked) {
      return marked;
    }
  }
  return document;
}

/** Exported for unit tests. */
export const __test__ = {
  looksLikeCssSelector,
  isVisible,
  normalizeText,
  elementLabel,
};
