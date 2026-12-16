import {
  buildReproPackages,
  resolveEmployee,
  type ReproFeatureId,
  type ReproPackage,
} from "@hrms/db";
import type { HrmsDb } from "@/shared/db";
import {
  resolveSetupFeatures,
  type ResolvedSetupFeatures,
  type SetupSubjectKind,
} from "@/features/employer/error-trace/resolve-setup-features";
import {
  lookupReproduceRecipe,
  type ReproduceRecipe,
} from "@/features/employer/error-trace/reproduce-recipes";
import type { SetupSubjectCard } from "@/features/employer/error-trace/setup-types";

export type { SetupSubjectCard } from "@/features/employer/error-trace/setup-types";

export type ErrorTraceSetupHitInput = {
  message: string;
  path: string;
  featureHint: string | null;
  procedureName: string | null;
  functionName: string | null;
  conditionSummary: string;
};

export async function pickActiveEmploymentNumber(
  sourceDb: HrmsDb,
  employerId: number,
): Promise<string | null> {
  const rows = await sourceDb.$queryRaw<Array<{ EmploymentNumber: string }>>`
    SELECT TOP (1) Info.EmploymentNumber
    FROM dbo.TEmployee AS Employee
    INNER JOIN dbo.TEmployeeInfo AS Info
      ON Info.EmployeeId = Employee.EmployeeId
    WHERE Employee.Employerid = ${employerId}
      AND Employee.IsActive = 'Y'
    ORDER BY Info.EmploymentNumber
  `;
  return rows[0]?.EmploymentNumber ?? null;
}

export async function prepareErrorTraceSetup(input: {
  sourceDb: HrmsDb;
  employerId: number;
  employmentNumber: string | null;
  hit: ErrorTraceSetupHitInput;
  sourceEnv: string;
  targetEnv: string;
}): Promise<{
  routing: ResolvedSetupFeatures;
  employmentNumber: string | null;
  packages: ReproPackage[];
  recipe: ReproduceRecipe;
  packageNotes: string[];
}> {
  let employmentNumber = input.employmentNumber?.trim() || null;
  let routing = resolveSetupFeatures({
    featureHint: input.hit.featureHint,
    path: input.hit.path,
    message: input.hit.message,
    procedureName: input.hit.procedureName,
    functionName: input.hit.functionName,
    employmentNumber,
  });

  if (routing.subjectKind === "employee" && !employmentNumber) {
    employmentNumber = await pickActiveEmploymentNumber(input.sourceDb, input.employerId);
    if (!employmentNumber) {
      throw new Error(
        "No active employee found on the source environment for this employer. Enter an Employment number that exists on Replica.",
      );
    }
    routing = resolveSetupFeatures({
      featureHint: input.hit.featureHint,
      path: input.hit.path,
      message: input.hit.message,
      procedureName: input.hit.procedureName,
      functionName: input.hit.functionName,
      employmentNumber,
    });
  }

  if (routing.subjectKind === "employee" && employmentNumber) {
    const resolved = await resolveEmployee(
      input.sourceDb,
      input.employerId,
      employmentNumber,
    );
    if (!resolved) {
      throw new Error(
        `Employee ${employmentNumber} was not found on ${input.sourceEnv} for employer ${input.employerId}.`,
      );
    }
  }

  const built = await buildReproPackages({
    sourceDb: input.sourceDb,
    employerId: input.employerId,
    employmentNumber,
    features: routing.features,
    auditUserId: 0,
  });

  const packageNotes = built.packages.flatMap((pack) =>
    pack.notes.map((note) => `${pack.label}: ${note}`),
  );

  const recipe = lookupReproduceRecipe({
    message: input.hit.message,
    feature: routing.primaryFeature,
    subjectKind: routing.subjectKind,
    procedureName: input.hit.procedureName,
    functionName: input.hit.functionName,
    path: input.hit.path,
  });

  return {
    routing,
    employmentNumber: built.employmentNumber ?? employmentNumber,
    packages: built.packages,
    recipe,
    packageNotes,
  };
}

export async function loadSetupSubjectCard(input: {
  targetDb: HrmsDb;
  employerId: number;
  employmentNumber: string | null;
  subjectKind: SetupSubjectKind;
  targetEnv: string;
  sourceEnv: string;
  features: ReproFeatureId[];
  willApplyLabel: string;
  packageNotes: string[];
  recipe: ReproduceRecipe;
}): Promise<SetupSubjectCard> {
  if (input.subjectKind === "employee" && input.employmentNumber) {
    const resolved = await resolveEmployee(
      input.targetDb,
      input.employerId,
      input.employmentNumber,
    );
    return {
      subjectKind: "employee",
      employerId: input.employerId,
      employmentNumber: input.employmentNumber,
      employeeId: resolved?.employeeId ?? null,
      fullName: resolved?.fullName ?? null,
      workEmail: resolved?.workEmail ?? null,
      targetEnv: input.targetEnv,
      sourceEnv: input.sourceEnv,
      features: input.features,
      willApplyLabel: input.willApplyLabel,
      packageNotes: input.packageNotes,
      recipe: input.recipe,
    };
  }

  return {
    subjectKind: input.subjectKind,
    employerId: input.employerId,
    employmentNumber: input.employmentNumber,
    employeeId: null,
    fullName: null,
    workEmail: null,
    targetEnv: input.targetEnv,
    sourceEnv: input.sourceEnv,
    features: input.features,
    willApplyLabel: input.willApplyLabel,
    packageNotes: input.packageNotes,
    recipe: input.recipe,
  };
}
