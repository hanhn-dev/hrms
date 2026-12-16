"use server";

import {
  applyReproPackages,
  previewReproPackages,
  type ReproFeatureId,
  type ReproPackage,
} from "@hrms/db";
import { z } from "zod";
import {
  assertCommitWritesEnabled,
  assertWritesEnabled,
  createConfirmToken,
  requireFeature,
  verifyConfirmToken,
} from "@/shared/auth";
import {
  assertSameEnvironment,
  getHrmsDb,
  getSelectedEnvironment,
} from "@/shared/db";
import { parseEnvironmentName } from "@/shared/db/environments";
import {
  loadSetupSubjectCard,
  prepareErrorTraceSetup,
  type ErrorTraceSetupHitInput,
} from "@/features/employer/error-trace/setup-subject";
import type { SetupSubjectCard } from "@/features/employer/error-trace/setup-types";

const hitSchema = z.object({
  message: z.string().min(1),
  path: z.string().min(1),
  featureHint: z.string().nullable(),
  procedureName: z.string().nullable(),
  functionName: z.string().nullable(),
  conditionSummary: z.string(),
});

const previewInputSchema = z.object({
  employerId: z.number().int().positive(),
  employmentNumber: z.string().trim().max(50).nullable(),
  sourceEnv: z.string().trim().min(1).default("REPLICA"),
  hit: hitSchema,
});

const recipeSchema = z.object({
  feature: z.string().nullable(),
  subjectKind: z.enum(["employee", "employer"]),
  whyItFires: z.string(),
  hrmsSteps: z.array(z.string()),
});

const reproPackageSchema = z.object({
  feature: z.string().min(1),
  label: z.string().min(1),
  ops: z.array(z.unknown()),
  notes: z.array(z.string()),
});

const setupTokenSchema = z.object({
  action: z.literal("error-trace-setup"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  employmentNumber: z.string().nullable(),
  sourceEnv: z.string().min(1),
  packageHash: z.string().min(1),
  features: z.array(z.string().min(1)),
  willApplyLabel: z.string().min(1),
  packageNotes: z.array(z.string()),
  recipe: recipeSchema,
  subjectKind: z.enum(["employee", "employer"]),
  packages: z.array(reproPackageSchema),
});

function packageHash(packages: ReproPackage[]): string {
  return Buffer.from(JSON.stringify(packages)).toString("base64url").slice(0, 64);
}

function subjectToAfterRows(subject: SetupSubjectCard): Array<Record<string, unknown>> {
  return [
    {
      SubjectKind: subject.subjectKind,
      EmployerId: String(subject.employerId),
      EmploymentNumber: subject.employmentNumber ?? "",
      EmployeeId: subject.employeeId != null ? String(subject.employeeId) : "",
      FullName: subject.fullName ?? "",
      WorkEmail: subject.workEmail ?? "",
      TargetEnv: subject.targetEnv,
      Features: subject.willApplyLabel,
    },
  ];
}

export async function previewErrorTraceSetup(input: unknown): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note: string;
  subject: SetupSubjectCard;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);
  const parsed = previewInputSchema.parse(input);
  const sourceEnv = parseEnvironmentName(parsed.sourceEnv);
  if (!sourceEnv) {
    throw new Error(`Source environment ${parsed.sourceEnv} is not configured.`);
  }

  const hit = parsed.hit as ErrorTraceSetupHitInput;
  const prepared = await prepareErrorTraceSetup({
    sourceDb: await getHrmsDb(sourceEnv),
    employerId: parsed.employerId,
    employmentNumber: parsed.employmentNumber,
    hit,
    sourceEnv,
    targetEnv: env,
  });

  if (prepared.packages.length === 0) {
    throw new Error("No repro packages resolved for this error origin.");
  }

  const result = await previewReproPackages({
    targetDb: await getHrmsDb(),
    employerId: parsed.employerId,
    employmentNumber: prepared.employmentNumber,
    sourceEnv,
    targetEnv: env,
    packages: prepared.packages,
  });

  const preview = result.ops.map((op) => ({
    Feature: op.feature,
    Table: op.table,
    Status: op.status,
    Key: Object.entries(op.naturalKey)
      .map(([name, value]) => `${name}=${value ?? "NULL"}`)
      .join(", "),
    Reason: op.reason ?? op.note ?? "",
  }));

  const subject = await loadSetupSubjectCard({
    targetDb: await getHrmsDb(sourceEnv),
    employerId: parsed.employerId,
    employmentNumber: prepared.employmentNumber,
    subjectKind: prepared.routing.subjectKind,
    targetEnv: env,
    sourceEnv,
    features: prepared.routing.features,
    willApplyLabel: prepared.routing.willApplyLabel,
    packageNotes: prepared.packageNotes,
    recipe: prepared.recipe,
  });

  const note = [
    `Will apply ${prepared.routing.willApplyLabel} (${sourceEnv} → ${env}).`,
    `Insert ${result.counts.insert}, update ${result.counts.update}, skip ${result.counts.skip}, missing ${result.counts.missingTarget}, blocked ${result.counts.blocked}.`,
    prepared.employmentNumber
      ? `Subject employment number: ${prepared.employmentNumber}.`
      : `Employer-scoped setup for employer ${parsed.employerId}.`,
  ].join(" ");

  return {
    token: createConfirmToken({
      action: "error-trace-setup",
      env,
      employerId: parsed.employerId,
      employmentNumber: prepared.employmentNumber,
      sourceEnv,
      packageHash: packageHash(prepared.packages),
      features: prepared.routing.features,
      willApplyLabel: prepared.routing.willApplyLabel,
      packageNotes: prepared.packageNotes,
      recipe: prepared.recipe,
      subjectKind: prepared.routing.subjectKind,
      packages: prepared.packages,
    }),
    preview,
    note,
    subject,
  };
}

export async function commitErrorTraceSetup(token: string): Promise<{
  after: Array<Record<string, unknown>>;
  note: string;
  subject: SetupSubjectCard;
}> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, setupTokenSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
    detail: {
      sourceEnv: payload.sourceEnv,
      packageHash: payload.packageHash,
      features: payload.features,
    },
  });

  const packages = payload.packages as unknown as ReproPackage[];
  if (packageHash(packages) !== payload.packageHash) {
    throw new Error("Package payload changed. Preview again.");
  }

  const applied = await applyReproPackages({
    targetDb: await getHrmsDb(),
    employerId: payload.employerId,
    employmentNumber: payload.employmentNumber,
    sourceEnv: payload.sourceEnv,
    targetEnv: payload.env,
    packages,
  });

  const subject = await loadSetupSubjectCard({
    targetDb: await getHrmsDb(),
    employerId: payload.employerId,
    employmentNumber: payload.employmentNumber,
    subjectKind: payload.subjectKind,
    targetEnv: payload.env,
    sourceEnv: payload.sourceEnv,
    features: payload.features as ReproFeatureId[],
    willApplyLabel: payload.willApplyLabel,
    packageNotes: payload.packageNotes,
    recipe: {
      feature: payload.recipe.feature as ReproFeatureId | null,
      subjectKind: payload.recipe.subjectKind,
      whyItFires: payload.recipe.whyItFires,
      hrmsSteps: payload.recipe.hrmsSteps,
    },
  });

  return {
    after: subjectToAfterRows(subject),
    note: `Applied ${applied.applied} ops; skipped ${applied.skipped}. Ready on ${payload.env}: ${payload.willApplyLabel}.`,
    subject,
  };
}
