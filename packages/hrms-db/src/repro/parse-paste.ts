import {
  DIAGNOSTIC_FEATURES,
  type DiagnosticFeatureId,
} from "../diagnostics/types";

const FEATURE_IDS = DIAGNOSTIC_FEATURES.map((f) => f.id).filter(
  (id): id is Exclude<DiagnosticFeatureId, "all"> => id !== "all",
);

export type ParsedGraylogPaste = {
  employerId: number | null;
  employeeId: number | null;
  employmentNumber: string | null;
  procedureName: string | null;
  exceptionType: string | null;
  featureHints: Array<Exclude<DiagnosticFeatureId, "all">>;
  rawSnippets: string[];
  needsOverride: string[];
};

const EMPLOYER_RE =
  /\bEmployerI[Dd]\s*[=:]\s*(\d+)\b/i;
const EMPLOYEE_ID_RE =
  /\bEmployeeI[Dd]\s*[=:]\s*(\d+)\b/i;
const EMPLOYMENT_NUMBER_RE =
  /\b(?:EmploymentNumber|Emp(?:loyee)?No(?:\.|mber)?|User(?:Name)?)\s*[=:]\s*([A-Za-z0-9._\-/]{2,50})\b/i;
const PROCEDURE_RE =
  /\b((?:SP|USP|usp|sp)_[A-Za-z0-9_]+)\b/;
const EXCEPTION_TYPE_RE =
  /\b((?:System\.)?[A-Za-z0-9_.]*?(?:Exception|Error))\b/;

const FEATURE_KEYWORD_RULES: ReadonlyArray<{
  feature: Exclude<DiagnosticFeatureId, "all">;
  patterns: RegExp[];
}> = [
  {
    feature: "leave",
    patterns: [
      /\bleave\b/i,
      /\btLeaveBalance\b/i,
      /\bTLeaveType/i,
      /\bSP_.*Leave/i,
    ],
  },
  {
    feature: "login",
    patterns: [
      /\blogin\b/i,
      /\bpassword\b/i,
      /\block(?:ed|out)\b/i,
      /\bTUsers\b/i,
      /\bInvalidLoginAttempt/i,
    ],
  },
  {
    feature: "access",
    patterns: [
      /\baccess\b/i,
      /\brole\b/i,
      /\bpermission\b/i,
      /\bTRolePagesMapping\b/i,
      /\bTRollWisePageAccess\b/i,
    ],
  },
  {
    feature: "workflows",
    patterns: [
      /\bworkflow\b/i,
      /Workflow/i,
      /\bapprover\b/i,
      /\bchange\s*request\b/i,
      /\bTWorkflow/i,
      /\bTMyDetailsChangeRequests\b/i,
    ],
  },
  {
    feature: "uploads",
    patterns: [
      /\bupload\b/i,
      /\bbulk\b/i,
      /\bstaging\b/i,
      /\bimport\b/i,
    ],
  },
  {
    feature: "fields",
    patterns: [
      /\bfield\b/i,
      /\bvalidation\b/i,
      /\bTEmployeeDetail_Fields\b/i,
    ],
  },
  {
    feature: "settings",
    patterns: [
      /\bsettings?\b/i,
      /\bTCustomerSettings\b/i,
      /\bcustomer\s*config/i,
    ],
  },
  {
    feature: "menu",
    patterns: [/\bmenu\b/i, /\bTMenuHierarchy\b/i, /\btMenuDetails\b/i],
  },
  {
    feature: "my-details",
    patterns: [
      /\bmy\s*details\b/i,
      /\bTEmployeeSkillDetails\b/i,
      /\bTEducationDetails\b/i,
      /\bTEmployeeBankDetails\b/i,
    ],
  },
  {
    feature: "separation",
    patterns: [
      /\bseparation\b/i,
      /\bresignation\b/i,
      /\btermination\b/i,
      /\bLWD\b/,
      /\bfinal\s*settlement\b/i,
    ],
  },
];

function firstMatch(text: string, re: RegExp): string | null {
  const match = re.exec(text);
  return match?.[1]?.trim() || null;
}

function parsePositiveInt(raw: string | null): number | null {
  if (raw == null) {
    return null;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    return null;
  }
  return value;
}

function inferFeatureHints(text: string): Array<Exclude<DiagnosticFeatureId, "all">> {
  const hits = new Set<Exclude<DiagnosticFeatureId, "all">>();
  for (const rule of FEATURE_KEYWORD_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) {
      hits.add(rule.feature);
    }
  }
  return FEATURE_IDS.filter((id) => hits.has(id));
}

function collectSnippets(text: string): string[] {
  const snippets: string[] = [];
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const line of lines.slice(0, 8)) {
    if (line.length > 200) {
      snippets.push(`${line.slice(0, 197)}...`);
    } else {
      snippets.push(line);
    }
  }
  return snippets;
}

/**
 * Parse a pasted Graylog (or similar) error blob into subject/feature hints.
 * Never invents ids when ambiguous — callers must override.
 */
export function parseGraylogPaste(raw: string): ParsedGraylogPaste {
  const text = raw.trim();
  if (!text) {
    return {
      employerId: null,
      employeeId: null,
      employmentNumber: null,
      procedureName: null,
      exceptionType: null,
      featureHints: [],
      rawSnippets: [],
      needsOverride: ["paste"],
    };
  }

  const employerId = parsePositiveInt(firstMatch(text, EMPLOYER_RE));
  const employeeId = parsePositiveInt(firstMatch(text, EMPLOYEE_ID_RE));
  let employmentNumber = firstMatch(text, EMPLOYMENT_NUMBER_RE);
  if (employmentNumber && /^test$/i.test(employmentNumber)) {
    employmentNumber = null;
  }

  const procedureName = firstMatch(text, PROCEDURE_RE);
  const exceptionType = firstMatch(text, EXCEPTION_TYPE_RE);
  const featureHints = inferFeatureHints(text);
  const needsOverride: string[] = [];
  if (employerId == null) {
    needsOverride.push("employerId");
  }
  if (employmentNumber == null && employeeId == null) {
    needsOverride.push("employmentNumber");
  }

  return {
    employerId,
    employeeId,
    employmentNumber,
    procedureName,
    exceptionType,
    featureHints,
    rawSnippets: collectSnippets(text),
    needsOverride,
  };
}

export function isReproFeatureId(
  value: string,
): value is Exclude<DiagnosticFeatureId, "all"> {
  return FEATURE_IDS.includes(value as Exclude<DiagnosticFeatureId, "all">);
}
