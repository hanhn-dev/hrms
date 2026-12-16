import type { ConditionWindow, ErrorLayer } from "./types.ts";

const LOOKBACK_LINES = 80;
const LOOKAHEAD_LINES = 12;

const GUARD_START =
  /^\s*(?:else\s+)?if\s*\(|^\s*else\s+if\b|^\s*IF\b|^\s*ELSE\s+IF\b|^\s*WHEN\b|^\s*throw\b|^\s*RAISERROR\b|^\s*THROW\b/i;
const ASSIGN_START =
  /ErrorMessage\s*=|ErrorMsg\s*=|UnProcessedIDs\s*=|(?:^|[^\w])message\s*[:=]/i;

const TABLE_RE = /\b(T[A-Za-z][A-Za-z0-9_]+|t[A-Z][A-Za-z0-9_]+)\b/g;
const PROCEDURE_RE = /\b((?:SP|USP|usp|sp)_[A-Za-z0-9_]+)\b/;

const FEATURE_RULES: ReadonlyArray<{ feature: string; patterns: RegExp[] }> = [
  { feature: "leave", patterns: [/\bleave\b/i, /\btLeaveBalance\b/i, /\bSP_.*Leave/i] },
  {
    feature: "login",
    patterns: [/\blogin\b/i, /\bpassword\b/i, /\block(?:ed|out)\b/i, /\bTUsers\b/i],
  },
  {
    feature: "access",
    patterns: [/\baccess\b/i, /\brole\b/i, /\bpermission\b/i, /\bTRolePagesMapping\b/i],
  },
  {
    feature: "workflows",
    patterns: [/\bworkflow\b/i, /\bapprover\b/i, /\bchange\s*request\b/i, /\bTWorkflow/i],
  },
  { feature: "uploads", patterns: [/\bupload\b/i, /\bbulk\b/i, /\bstaging\b/i, /\bimport\b/i] },
  { feature: "fields", patterns: [/\bfield\b/i, /\bvalidation\b/i, /\bTEmployeeDetail_Fields\b/i] },
  { feature: "settings", patterns: [/\bsettings?\b/i, /\bTCustomerSettings\b/i] },
  { feature: "menu", patterns: [/\bmenu\b/i, /\bTMenuHierarchy\b/i, /\btMenuDetails\b/i] },
  {
    feature: "my-details",
    patterns: [
      /\bmy\s*details\b/i,
      /mydetails/i,
      /\bTEmployeeSkillDetails\b/i,
      /\bTEducationDetails\b/i,
    ],
  },
  {
    feature: "separation",
    patterns: [/\bseparation\b/i, /\bresignation\b/i, /\btermination\b/i, /\bLWD\b/],
  },
];

export function classifyLayer(filePath: string): ErrorLayer {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  if (
    normalized.endsWith(".sql") ||
    normalized.includes("/storeprocedure/") ||
    normalized.includes("/stored procedures/") ||
    normalized.includes("/stored_procedure/") ||
    normalized.includes("hrms-database")
  ) {
    return "database";
  }
  if (
    normalized.includes("webapi") ||
    normalized.includes("/controllers/") ||
    normalized.includes("/handlers/") ||
    normalized.includes("/dal/") ||
    normalized.includes("dataaccesslayer") ||
    normalized.includes("coreapi") ||
    /\/features\/[^/]+\/[^/]+\/(handlers|utils|services)\//i.test(normalized)
  ) {
    return "api";
  }
  if (
    normalized.includes("hrms.web") ||
    normalized.includes("_react/") ||
    normalized.endsWith(".tsx") ||
    normalized.endsWith(".aspx") ||
    normalized.includes("/components/") ||
    normalized.includes("/screens/")
  ) {
    return "ui";
  }
  if (normalized.endsWith(".cs") && normalized.includes("/models/")) {
    return "api";
  }
  return "unknown";
}

export function extractConditionWindow(text: string, line: number): ConditionWindow {
  const lines = text.split(/\r?\n/);
  const index = Math.max(0, Math.min(lines.length - 1, line - 1));
  let start = index;
  const lookbackStart = Math.max(0, index - LOOKBACK_LINES);
  // Prefer a real guard above the emit line; skip the emit line itself so
  // `message:` / ErrorMessage on that line does not stop the walk immediately.
  for (let i = index - 1; i >= lookbackStart; i -= 1) {
    const current = lines[i] ?? "";
    if (GUARD_START.test(current) || ASSIGN_START.test(current)) {
      start = i;
      break;
    }
  }
  let end = Math.min(lines.length - 1, index + LOOKAHEAD_LINES);
  // Prefer closing a brace/block when nearby
  for (let i = index; i <= Math.min(lines.length - 1, index + LOOKAHEAD_LINES); i += 1) {
    const trimmed = (lines[i] ?? "").trim();
    if (trimmed === "}" || trimmed === "END" || trimmed === "END;" || /^END\s+IF\b/i.test(trimmed)) {
      end = i;
      break;
    }
  }
  const excerpt = lines.slice(start, end + 1).join("\n");
  return {
    startLine: start + 1,
    endLine: end + 1,
    excerpt,
  };
}

export function summarizeCondition(window: ConditionWindow | string): string {
  const text = typeof window === "string" ? window : window.excerpt;
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length === 0) {
    return "No surrounding condition found near the error string.";
  }
  if (/\bnull\b|\bundefined\b|\bis\s+null\b|\b==\s*null\b|\b!=\s*null\b/i.test(text)) {
    return "Emitted when a null / missing value check fails.";
  }
  if (/\bErrorCode\b|\b@@ERROR\b|\b@@ROWCOUNT\b/i.test(text)) {
    return "Emitted when a SQL error code or row-count guard fails.";
  }
  if (/\bconcurren|\bTransId\b|\boptimistic\b|\bversion\b/i.test(text)) {
    return "Emitted on an optimistic concurrency / version conflict.";
  }
  if (/\bvalidat|\brequired\b|\bmandatory\b|\binvalid\b/i.test(text)) {
    return "Emitted by a validation rule rejecting the input.";
  }
  if (/\bpermission\b|\bunauthori|\baccess\s+denied\b|\brole\b/i.test(text)) {
    return "Emitted when an access or permission check fails.";
  }
  if (/\balready\s+exists\b|\bduplicate\b|\bunique\b/i.test(text)) {
    return "Emitted when a duplicate / uniqueness check fails.";
  }
  if (/\bnot\s+found\b|\bdoes\s+not\s+exist\b|\bno\s+rows?\b/i.test(text)) {
    return "Emitted when a required row or entity is missing.";
  }
  if (/\bRAISERROR\b|\bTHROW\b/i.test(text)) {
    return "Emitted by an explicit SQL RAISERROR / THROW.";
  }
  if (/\bthrow\s+new\b/i.test(text)) {
    return "Emitted by an explicit thrown exception.";
  }
  if (/\bif\s*\(|^\s*IF\b/im.test(text)) {
    return "Emitted inside a conditional branch near the matched string.";
  }
  return "Error string is defined here; surrounding guard is unclear.";
}

export function featureHintFromPath(path: string, text = ""): string | null {
  const haystack = `${path}\n${text}`;
  for (const rule of FEATURE_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(haystack))) {
      return rule.feature;
    }
  }
  return null;
}

export function extractProcedureName(path: string, text: string): string | null {
  const fromPath = /((?:SP|USP|usp|sp)_[A-Za-z0-9_]+)/i.exec(path.replace(/\\/g, "/"));
  if (fromPath?.[1]) {
    return fromPath[1];
  }
  const fromText = PROCEDURE_RE.exec(text);
  return fromText?.[1] ?? null;
}

const SQL_OBJECT_RE =
  /CREATE\s+(?:OR\s+ALTER\s+)?(?:PROC(?:EDURE)?|FUNCTION)\s+(?:\[?(?:dbo)\]?\.)?\[?([A-Za-z_][\w]*)\]?/i;
const JS_FUNCTION_RE =
  /(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_][\w]*)\s*\(|(?:export\s+)?(?:const|let|var)\s+([A-Za-z_][\w]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_][\w]*)\s*=>/;
const CS_METHOD_RE =
  /(?:public|private|protected|internal)\s+(?:static\s+|async\s+|virtual\s+|override\s+)*(?:[\w.<>,\[\]]+\s+)+([A-Za-z_][\w]*)\s*\([^;]*\)\s*\{?\s*$/;

/**
 * Nearest enclosing procedure / function / method above the error line.
 * Falls back to SQL object name from the file path when present.
 */
export function extractContainingFunction(
  filePath: string,
  text: string,
  line: number,
): string | null {
  const lines = text.split(/\r?\n/);
  const index = Math.max(0, Math.min(lines.length - 1, line - 1));
  for (let i = index; i >= 0; i -= 1) {
    const current = lines[i] ?? "";
    const sql = SQL_OBJECT_RE.exec(current);
    if (sql?.[1]) {
      return sql[1];
    }
    const js = JS_FUNCTION_RE.exec(current);
    if (js?.[1] || js?.[2]) {
      return js[1] ?? js[2] ?? null;
    }
    const cs = CS_METHOD_RE.exec(current);
    if (cs?.[1] && !/^(if|while|for|switch|catch|using|lock)$/i.test(cs[1])) {
      return cs[1];
    }
  }
  return extractProcedureName(filePath, text);
}

export function extractTableNames(text: string, limit = 8): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(TABLE_RE)) {
    const name = match[1];
    if (!name || name.length < 4) {
      continue;
    }
    // Skip common non-table identifiers
    if (/^(True|False|This|Type|Text|Try|Then|Table)$/i.test(name)) {
      continue;
    }
    found.add(name);
    if (found.size >= limit) {
      break;
    }
  }
  return [...found];
}

export function snippetAroundLine(text: string, line: number, radius = 1): string {
  const lines = text.split(/\r?\n/);
  const index = Math.max(0, Math.min(lines.length - 1, line - 1));
  const start = Math.max(0, index - radius);
  const end = Math.min(lines.length - 1, index + radius);
  return lines.slice(start, end + 1).join("\n");
}
