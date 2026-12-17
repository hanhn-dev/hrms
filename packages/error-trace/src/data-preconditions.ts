import { extractTableNames } from "./heuristics.ts";

export type DataPreconditionKind =
  | "null_input"
  | "missing_row"
  | "duplicate_row"
  | "invalid_value"
  | "permission"
  | "concurrency"
  | "empty_result"
  | "request_payload"
  | "unknown";

export type DataPrecondition = {
  kind: DataPreconditionKind;
  summary: string;
  /** Parameters / fields implicated (@EmployerId, employeeId, …). */
  subjects: string[];
  /** Tables implicated by EXISTS / FROM / JOIN near the emit site. */
  tables: string[];
  /** Short evidence line from the condition window. */
  evidence: string;
};

const PARAM_RE = /@([A-Za-z_][A-Za-z0-9_]*)/g;
const JS_IDENT_RE =
  /\b([A-Za-z_][A-Za-z0-9_]*)\s*(?:==|!=|===|!==)\s*(?:null|undefined)\b|\b(?:!|not\s+)([A-Za-z_][A-Za-z0-9_]*)\b|\b([A-Za-z_][A-Za-z0-9_]*)\s*==\s*false\b/gi;

const NOISE_TABLES = new Set([
  "TRY_CAST",
  "THROW",
  "TRANCOUNT",
  "TRANSACTION",
  "EXISTS",
  "SELECT",
  "INSERT",
  "UPDATE",
  "DELETE",
  "BEGIN",
  "END",
  "NULL",
  "CAST",
  "CONVERT",
  "ISNULL",
  "COUNT",
  "GETDATE",
  "GETUTCDATE",
]);

function unique(values: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(value);
  }
  return out;
}

function firstLine(text: string): string {
  const line = text
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find((part) => part.length > 0);
  return line ? (line.length > 160 ? `${line.slice(0, 157)}…` : line) : "";
}

function extractSqlParams(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(PARAM_RE)) {
    const name = match[1];
    if (!name) {
      continue;
    }
    found.push(`@${name}`);
  }
  return unique(found).slice(0, 8);
}

function extractJsSubjects(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(JS_IDENT_RE)) {
    const name = match[1] ?? match[2] ?? match[3];
    if (!name || /^(null|undefined|true|false|if|return)$/i.test(name)) {
      continue;
    }
    found.push(name);
  }
  return unique(found).slice(0, 8);
}

function filterTables(tables: string[]): string[] {
  return tables.filter((table) => {
    if (NOISE_TABLES.has(table.toUpperCase())) {
      return false;
    }
    if (table.startsWith("#")) {
      return false;
    }
    return /^[Tt][A-Za-z]/.test(table) || /_/g.test(table);
  });
}

/**
 * Heuristically turn an emit-site condition window into data preconditions
 * that explain what state triggers the error.
 */
export function extractDataPreconditions(input: {
  message: string;
  conditionExcerpt: string;
  tables?: readonly string[];
}): DataPrecondition[] {
  const text = input.conditionExcerpt || input.message;
  const message = input.message;
  const evidence = firstLine(text);
  const sqlParams = extractSqlParams(text);
  const jsSubjects = extractJsSubjects(text);
  const tables = filterTables([
    ...(input.tables ?? []),
    ...extractTableNames(text, 10),
  ]).slice(0, 8);
  const subjects = unique([...sqlParams, ...jsSubjects]).slice(0, 8);
  const preconditions: DataPrecondition[] = [];

  const push = (
    kind: DataPreconditionKind,
    summary: string,
    extraSubjects: string[] = [],
  ): void => {
    preconditions.push({
      kind,
      summary,
      subjects: unique([...subjects, ...extraSubjects]).slice(0, 8),
      tables,
      evidence,
    });
  };

  if (/\brequestData\s*==\s*null\b|\brequest\s*==\s*null\b|\bbody\s*==\s*null\b/i.test(text)) {
    push(
      "request_payload",
      "Trigger with a missing or null request body / payload.",
      ["requestData"],
    );
  }

  if (
    /\bIS\s+NULL\b|\b==\s*null\b|\b!=\s*null\b|\bundefined\b|\b!\s*[A-Za-z_]/i.test(text) &&
    !/\bIS\s+NOT\s+NULL\b/i.test(text.split(/\n/)[0] ?? "")
  ) {
    const focus = subjects[0] ?? "the required input";
    push(
      "null_input",
      `Trigger when ${focus} is null, empty, or omitted.`,
    );
  }

  if (/\bIF\s+NOT\s+EXISTS\b|\bNOT\s+EXISTS\s*\(/i.test(text)) {
    const table = tables[0] ?? "the related table";
    push(
      "missing_row",
      `Trigger when no matching row exists in ${table} for the procedure keys.`,
    );
  } else if (
    /\bIF\s+EXISTS\b|\bEXISTS\s*\(/i.test(text) ||
    /\balready\s+exists\b|\bduplicate\b/i.test(message)
  ) {
    const table = tables[0] ?? "the related table";
    push(
      "duplicate_row",
      `Trigger when a conflicting row already exists in ${table} (duplicate / uniqueness guard).`,
    );
  }

  if (/\b@@ROWCOUNT\s*<\s*1\b|\b@@ROWCOUNT\s*=\s*0\b|\bno\s+rows?\b|\bno\s+valid\s+records\b/i.test(text + message)) {
    push(
      "empty_result",
      "Trigger when a prior query returns zero rows (empty working set).",
    );
  }

  if (/\bpermission\b|\bunauthori|\baccess\s+denied\b|\bnot\s+in\s+your\s+approval\s+queue\b/i.test(text + message)) {
    push(
      "permission",
      "Trigger with an actor who lacks approval rights or page access for this action.",
    );
  }

  if (/\bTransId\b|\bconcurren|\boptimistic\b|\bversion\b/i.test(text + message)) {
    push(
      "concurrency",
      "Trigger with a stale TransId / version so the optimistic concurrency check fails.",
    );
  }

  if (
    /\binvalid\b|\bvalidation\b|\brequired\b|\b_valid\w+\s*==\s*false\b/i.test(text + message) &&
    preconditions.every((item) => item.kind !== "request_payload")
  ) {
    push(
      "invalid_value",
      "Trigger with invalid field values so validation rejects the request.",
    );
  }

  if (preconditions.length === 0) {
    push(
      "unknown",
      "Use the condition excerpt to craft inputs/rows that satisfy the guard around this error string.",
    );
  }

  return preconditions;
}
