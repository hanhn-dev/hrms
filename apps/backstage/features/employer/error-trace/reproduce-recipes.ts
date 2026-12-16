import type { ReproFeatureId } from "@hrms/db";
import type { SetupSubjectKind } from "@/features/employer/error-trace/resolve-setup-features";

export type ReproduceRecipe = {
  feature: ReproFeatureId | null;
  subjectKind: SetupSubjectKind;
  whyItFires: string;
  hrmsSteps: string[];
};

function normalizeMessage(message: string): string {
  return message.trim().replace(/\s+/g, " ").toLowerCase();
}

const MESSAGE_RECIPES: ReadonlyArray<{
  match: string;
  recipe: Omit<ReproduceRecipe, "feature" | "subjectKind"> & {
    feature?: ReproFeatureId;
    subjectKind?: SetupSubjectKind;
  };
}> = [
  {
    match: "the record was unprocessed due to invalid data",
    recipe: {
      feature: "my-details",
      subjectKind: "employee",
      whyItFires:
        "My Details Current Employment update hits Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails; when processing throws or approval validation fails, the SP sets UnProcessedIDs to this toast.",
      hrmsSteps: [
        "Open HRMS on the same lower environment as the Backstage cookie.",
        "Open My Details → Current Employment for the Employment Number shown below.",
        "Edit employment fields and click Update with isValid / a processable row so the SP enters its TRY path.",
        "Use values that fail employment validation (or Effective Date / Auto Present Effective From combinations that error) so the CATCH / approval path raises this message.",
      ],
    },
  },
];

const PROCEDURE_RECIPES: ReadonlyArray<{
  match: RegExp;
  recipe: Omit<ReproduceRecipe, "feature" | "subjectKind"> & {
    feature?: ReproFeatureId;
    subjectKind?: SetupSubjectKind;
  };
}> = [
  {
    match: /UpdateCurrentEmploymentDetails/i,
    recipe: {
      feature: "my-details",
      subjectKind: "employee",
      whyItFires:
        "Emitted from Current Employment update when a row is left unprocessed after validation or a SQL error.",
      hrmsSteps: [
        "Open My Details → Current Employment for the subject employee.",
        "Submit an Update that triggers validation failure or a processing exception.",
        "Confirm the toast matches the traced message.",
      ],
    },
  },
];

const FEATURE_RECIPES: Record<
  Exclude<ReproFeatureId, "identity">,
  Omit<ReproduceRecipe, "feature">
> = {
  leave: {
    subjectKind: "employee",
    whyItFires: "Leave flows read/write leave balances and related leave procedures for this employee.",
    hrmsSteps: [
      "Open Leave for the subject employee on the lower environment.",
      "Run the same leave action that produced the client error (apply, cancel, or balance view).",
      "Confirm the toast or API error matches the traced message.",
    ],
  },
  login: {
    subjectKind: "employee",
    whyItFires: "Login / lockout paths use TUsers and related auth checks for this employee.",
    hrmsSteps: [
      "Sign in (or attempt sign-in) as the subject employee on the lower environment.",
      "Reproduce the failing login step (wrong password, locked account, or MFA path as applicable).",
      "Confirm the error text matches the catalog hit.",
    ],
  },
  access: {
    subjectKind: "employee",
    whyItFires: "Access checks use role / page mappings for this employee’s user.",
    hrmsSteps: [
      "Sign in as the subject employee (or impersonate via admin tools if your process allows).",
      "Open the menu or page that returned the access error.",
      "Confirm the denial message matches the traced error.",
    ],
  },
  workflows: {
    subjectKind: "employee",
    whyItFires: "Workflow / change-request processing for this employee raises the traced message.",
    hrmsSteps: [
      "Open the change request or workflow action for the subject employee.",
      "Submit or approve the same step that failed for the client.",
      "Confirm the error matches.",
    ],
  },
  uploads: {
    subjectKind: "employee",
    whyItFires: "Bulk upload / staging processing raises this message for the subject or batch.",
    hrmsSteps: [
      "Open the upload / bulk import screen for this employer.",
      "Submit a file or row set that hits the same validation as the client.",
      "Confirm the error text matches.",
    ],
  },
  fields: {
    subjectKind: "employer",
    whyItFires: "Field configuration / validation for this employer rejects the input.",
    hrmsSteps: [
      "Open Fields / employee detail field setup for this employer.",
      "Change or save the field configuration that matches the traced path.",
      "Or open the employee form that uses that field and submit the invalid value.",
    ],
  },
  settings: {
    subjectKind: "employer",
    whyItFires: "Customer settings for this employer drive the failing branch.",
    hrmsSteps: [
      "Open Customer Settings for this employer on the lower environment.",
      "Confirm the allowlisted settings from Setup data match the source intent.",
      "Run the product action that reads those settings and produced the error.",
    ],
  },
  menu: {
    subjectKind: "employer",
    whyItFires: "Menu hierarchy / page mapping for this employer surfaces the error.",
    hrmsSteps: [
      "Open Menu configuration for this employer.",
      "Navigate the menu path implicated by the traced file or message.",
      "Confirm the error matches.",
    ],
  },
  "my-details": {
    subjectKind: "employee",
    whyItFires: "A My Details section update / validation path emits this client message.",
    hrmsSteps: [
      "Open My Details for the subject employee on the lower environment.",
      "Open the section implicated by the origin file (Employment, Education, Bank, …).",
      "Submit Update with values that hit the same validation or processing failure.",
    ],
  },
  separation: {
    subjectKind: "employee",
    whyItFires: "Separation / resignation / termination processing raises this message.",
    hrmsSteps: [
      "Open Separation for the subject employee.",
      "Submit or process the same separation step that failed.",
      "Confirm the toast matches the traced message.",
    ],
  },
};

function fallbackRecipe(input: {
  feature: ReproFeatureId | null;
  functionName: string | null;
  path: string;
  subjectKind: SetupSubjectKind;
}): ReproduceRecipe {
  const target = input.functionName || input.path;
  return {
    feature: input.feature,
    subjectKind: input.subjectKind,
    whyItFires:
      input.feature == null
        ? "Feature could not be inferred from the catalog hit; Setup data applies an identity shell so you have a subject employee."
        : `The traced origin belongs to the ${input.feature} feature area.`,
    hrmsSteps: [
      input.feature
        ? `Open the HRMS ${input.feature} area for the subject shown below.`
        : "Open HRMS for the subject employee on the lower environment.",
      `Exercise the action that hits ${target}.`,
      "Confirm the client error text matches this catalog entry.",
    ],
  };
}

export function lookupReproduceRecipe(input: {
  message: string;
  feature: ReproFeatureId | null;
  subjectKind: SetupSubjectKind;
  procedureName: string | null;
  functionName: string | null;
  path: string;
}): ReproduceRecipe {
  const normalized = normalizeMessage(input.message);
  for (const entry of MESSAGE_RECIPES) {
    if (normalized === entry.match || normalized.includes(entry.match)) {
      return {
        feature: entry.recipe.feature ?? input.feature,
        subjectKind: entry.recipe.subjectKind ?? input.subjectKind,
        whyItFires: entry.recipe.whyItFires,
        hrmsSteps: entry.recipe.hrmsSteps,
      };
    }
  }

  const procedureHaystack = `${input.procedureName ?? ""}\n${input.functionName ?? ""}\n${input.path}`;
  for (const entry of PROCEDURE_RECIPES) {
    if (entry.match.test(procedureHaystack)) {
      return {
        feature: entry.recipe.feature ?? input.feature,
        subjectKind: entry.recipe.subjectKind ?? input.subjectKind,
        whyItFires: entry.recipe.whyItFires,
        hrmsSteps: entry.recipe.hrmsSteps,
      };
    }
  }

  if (input.feature && input.feature !== "identity") {
    const featureRecipe = FEATURE_RECIPES[input.feature];
    if (featureRecipe) {
      return {
        feature: input.feature,
        subjectKind: featureRecipe.subjectKind,
        whyItFires: featureRecipe.whyItFires,
        hrmsSteps: featureRecipe.hrmsSteps,
      };
    }
  }

  return fallbackRecipe({
    feature: input.feature,
    functionName: input.functionName ?? input.procedureName,
    path: input.path,
    subjectKind: input.subjectKind,
  });
}
