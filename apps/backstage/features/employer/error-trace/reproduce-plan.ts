import {
  extractDataPreconditions,
  type DataPrecondition,
} from "./data-preconditions.ts";
import type { ErrorLayer } from "./types.ts";

export type ReproducePlanStep = {
  id: string;
  title: string;
  detail: string;
  /** Suggested tool to use for this step. */
  tool: "ops-desk" | "data-fix" | "inspector" | "manual";
};

export type ReproduceToolLink = {
  label: string;
  href: string;
  description: string;
};

export type ReproducePlan = {
  goal: string;
  layer: ErrorLayer;
  preconditions: DataPrecondition[];
  steps: ReproducePlanStep[];
  checklist: string[];
  suggestedSql: string[];
  toolLinks: ReproduceToolLink[];
};

function baseEmployerPath(employerId: number): string {
  return `/employers/${employerId}`;
}

export function buildReproduceToolLinks(input: {
  employerId: number | null;
  featureHint: string | null;
  procedureName: string | null;
  tables: readonly string[];
  employmentNumber?: string | null;
}): ReproduceToolLink[] {
  if (input.employerId == null || input.employerId <= 0) {
    return [];
  }
  const base = baseEmployerPath(input.employerId);
  const employee = input.employmentNumber?.trim() || null;
  const links: ReproduceToolLink[] = [
    {
      label: "Ops Desk",
      href:
        input.featureHint && input.featureHint !== "all"
          ? `${base}/ops-desk?feature=${encodeURIComponent(input.featureHint)}${
              employee ? `&employee=${encodeURIComponent(employee)}` : ""
            }`
          : employee
            ? `${base}/ops-desk?employee=${encodeURIComponent(employee)}`
            : `${base}/ops-desk`,
      description:
        "Preview and apply feature repro packages on the cookie-selected lower environment.",
    },
    {
      label: "Data Fix",
      href: `${base}/data-fix`,
      description:
        input.tables[0]
          ? `Browse and edit rows (start with ${input.tables[0]}) to match the precondition.`
          : "Browse and edit allowlisted tables to match the precondition.",
    },
    {
      label: "Inspector · SQL",
      href: `${base}/inspector?tab=sql`,
      description: "Run read-only SELECTs to verify the precondition before applying writes elsewhere.",
    },
  ];
  if (input.procedureName) {
    links.push({
      label: "Inspector · Script",
      href: `${base}/inspector?tab=script`,
      description: `Open Object script and search for ${input.procedureName} to inspect parameters and nested calls.`,
    });
  }
  if (employee) {
    links.push({
      label: "Inspector · Find value",
      href: `${base}/inspector?tab=value&value=${encodeURIComponent(employee)}`,
      description: "Locate the employment number across tables.",
    });
  }
  return links;
}

function stepsForPrecondition(
  precondition: DataPrecondition,
  context: {
    layer: ErrorLayer;
    procedureName: string | null;
    message: string;
  },
  index: number,
): ReproducePlanStep[] {
  const subject = precondition.subjects[0] ?? "the key input";
  const table = precondition.tables[0] ?? "the related table";
  const proc = context.procedureName ?? "the procedure / handler";
  const steps: ReproducePlanStep[] = [];

  switch (precondition.kind) {
    case "request_payload":
      steps.push({
        id: `payload-${index}`,
        title: "Send an empty or null payload",
        detail:
          context.layer === "api"
            ? `Call the API that surfaces "${context.message}" with a null/omitted body so the null-payload guard runs.`
            : `Invoke ${proc} without the required request payload.`,
        tool: "manual",
      });
      break;
    case "null_input":
      steps.push({
        id: `null-${index}`,
        title: `Omit or null out ${subject}`,
        detail: `Reproduce by calling ${proc} with ${subject} missing/null while other inputs stay valid.`,
        tool: context.layer === "database" ? "inspector" : "manual",
      });
      break;
    case "missing_row":
      steps.push({
        id: `missing-${index}`,
        title: `Remove or avoid the row in ${table}`,
        detail: `Ensure ${table} has no row matching the keys used by ${proc} (${precondition.subjects.join(", ") || "natural key"}). Then invoke the action.`,
        tool: "data-fix",
      });
      break;
    case "duplicate_row":
      steps.push({
        id: `dup-${index}`,
        title: `Seed a conflicting row in ${table}`,
        detail: `Insert (or keep) a row in ${table} with the same natural key the action will submit, then retry so the duplicate guard returns "${context.message}".`,
        tool: "data-fix",
      });
      break;
    case "empty_result":
      steps.push({
        id: `empty-${index}`,
        title: "Clear the working set",
        detail: `Arrange data so the query before this error returns zero rows (no matching ${table} / filter set), then run ${proc}.`,
        tool: "data-fix",
      });
      break;
    case "permission":
      steps.push({
        id: `perm-${index}`,
        title: "Use an unauthorized actor",
        detail:
          "Pick an employee/user who is not in the approval queue or lacks the role/page grant, then perform the same action.",
        tool: "ops-desk",
      });
      break;
    case "concurrency":
      steps.push({
        id: `conc-${index}`,
        title: "Submit a stale version",
        detail: `Load a record, change TransId/version out-of-band in ${table}, then save with the old token so concurrency fails.`,
        tool: "data-fix",
      });
      break;
    case "invalid_value":
      steps.push({
        id: `invalid-${index}`,
        title: "Submit invalid field values",
        detail: `Keep identity intact but set ${subject} (or related fields) to values the validation rejects, then submit.`,
        tool: "manual",
      });
      break;
    default:
      steps.push({
        id: `unknown-${index}`,
        title: "Match the guard in the excerpt",
        detail: `Read the condition excerpt and adjust rows/inputs until the branch that assigns "${context.message}" executes.`,
        tool: "inspector",
      });
  }
  return steps;
}

function suggestedSqlFor(input: {
  preconditions: DataPrecondition[];
  procedureName: string | null;
  employerId: number | null;
}): string[] {
  const statements: string[] = [];
  const employerPredicate =
    input.employerId && input.employerId > 0
      ? `EmployerId = ${input.employerId}`
      : "EmployerId = @EmployerId";

  for (const precondition of input.preconditions) {
    const table = precondition.tables[0];
    if (!table) {
      continue;
    }
    if (precondition.kind === "duplicate_row" || precondition.kind === "missing_row") {
      statements.push(
        `-- Inspect current rows that feed the ${precondition.kind.replace("_", " ")} guard\nSELECT TOP (50) *\nFROM ${table} WITH (NOLOCK)\nWHERE ${employerPredicate};`,
      );
    }
    if (precondition.kind === "empty_result") {
      statements.push(
        `-- Confirm the working set is empty before invoking the action\nSELECT COUNT(*) AS RowCount\nFROM ${table} WITH (NOLOCK)\nWHERE ${employerPredicate};`,
      );
    }
  }

  if (input.procedureName) {
    statements.push(
      `-- Review the procedure definition (Inspector → Object script)\n-- ${input.procedureName}`,
    );
  }

  return uniqueStrings(statements).slice(0, 4);
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}

/**
 * Build a concrete, read-only reproduce plan from an error catalog hit.
 * Writes stay in Ops Desk / Data Fix — this only tells you what to set up.
 */
export function buildReproducePlan(input: {
  message: string;
  layer: ErrorLayer;
  conditionExcerpt: string;
  conditionSummary: string;
  tables: readonly string[];
  procedureName: string | null;
  featureHint: string | null;
  employerId: number | null;
  employmentNumber?: string | null;
}): ReproducePlan {
  const preconditions = extractDataPreconditions({
    message: input.message,
    conditionExcerpt: input.conditionExcerpt,
    tables: input.tables,
  });

  const steps: ReproducePlanStep[] = [
    {
      id: "identity",
      title: "Pick subject employer / employee",
      detail:
        "Choose a lower-environment employer (and employment number when the flow is employee-scoped) that you are allowed to mutate via Ops Desk or Data Fix.",
      tool: "ops-desk",
    },
  ];

  preconditions.forEach((precondition, index) => {
    steps.push(
      ...stepsForPrecondition(
        precondition,
        {
          layer: input.layer,
          procedureName: input.procedureName,
          message: input.message,
        },
        index,
      ),
    );
  });

  steps.push({
    id: "invoke",
    title: "Invoke the same UI / API / procedure path",
    detail: input.procedureName
      ? `Run the product action that calls ${input.procedureName} (or execute it in Inspector after params match the precondition). Expect: "${input.message}".`
      : `Run the product action that hits this ${input.layer} code path. Expect: "${input.message}".`,
    tool: input.layer === "database" ? "inspector" : "manual",
  });

  const checklist = [
    ...preconditions.map((item) => item.summary),
    ...steps
      .filter((step) => step.id !== "identity")
      .map((step) => `${step.title}: ${step.detail}`),
  ].slice(0, 12);

  const tables = uniqueStrings(preconditions.flatMap((item) => item.tables)).slice(0, 8);

  return {
    goal: `Make "${input.message}" fire by satisfying the data guard (${input.conditionSummary})`,
    layer: input.layer,
    preconditions,
    steps,
    checklist,
    suggestedSql: suggestedSqlFor({
      preconditions,
      procedureName: input.procedureName,
      employerId: input.employerId,
    }),
    toolLinks: buildReproduceToolLinks({
      employerId: input.employerId,
      featureHint: input.featureHint,
      procedureName: input.procedureName,
      tables,
      employmentNumber: input.employmentNumber,
    }),
  };
}
