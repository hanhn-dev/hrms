"use server";

import {
  applyReproPackages,
  previewReproPackages,
  type ReproPackage,
  type ReproPreviewResult,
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

const reproPackageSchema = z.object({
  feature: z.string().min(1),
  label: z.string().min(1),
  ops: z.array(z.unknown()),
  notes: z.array(z.string()),
});

const previewInputSchema = z.object({
  employerId: z.number().int().positive(),
  employmentNumber: z.string().trim().max(50).nullable(),
  sourceEnv: z.string().trim().min(1),
  packages: z.array(reproPackageSchema).min(1),
});

const reproTokenSchema = z.object({
  action: z.literal("ops-desk-repro"),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  employmentNumber: z.string().nullable(),
  sourceEnv: z.string().min(1),
  packageHash: z.string().min(1),
  packages: z.array(reproPackageSchema),
});

function packageHash(packages: ReproPackage[]): string {
  return Buffer.from(JSON.stringify(packages)).toString("base64url").slice(0, 64);
}

export async function previewOpsDeskReproduce(input: unknown): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note: string;
  result: ReproPreviewResult;
}> {
  await requireFeature("employers");
  const env = await getSelectedEnvironment();
  assertWritesEnabled(env);
  const parsed = previewInputSchema.parse(input);
  const sourceEnv = parseEnvironmentName(parsed.sourceEnv);
  if (!sourceEnv) {
    throw new Error(`Source environment ${parsed.sourceEnv} is not configured.`);
  }

  const packages = parsed.packages as unknown as ReproPackage[];
  const result = await previewReproPackages({
    targetDb: await getHrmsDb(),
    employerId: parsed.employerId,
    employmentNumber: parsed.employmentNumber,
    sourceEnv,
    targetEnv: env,
    packages,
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

  const note = `Insert ${result.counts.insert}, update ${result.counts.update}, skip ${result.counts.skip}, missing ${result.counts.missingTarget}, blocked ${result.counts.blocked}. Source ${sourceEnv} → target ${env}.`;

  return {
    token: createConfirmToken({
      action: "ops-desk-repro",
      env,
      employerId: parsed.employerId,
      employmentNumber: parsed.employmentNumber,
      sourceEnv,
      packageHash: packageHash(packages),
      packages,
    }),
    preview,
    note,
    result,
  };
}

export async function commitOpsDeskReproduce(token: string): Promise<{
  after: Array<Record<string, unknown>>;
  note: string;
}> {
  await requireFeature("employers");
  const payload = verifyConfirmToken(token, reproTokenSchema);
  await assertSameEnvironment(payload.env);
  await assertCommitWritesEnabled(payload.env, {
    action: payload.action,
    employerId: payload.employerId,
    detail: {
      sourceEnv: payload.sourceEnv,
      packageHash: payload.packageHash,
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

  return {
    after: [
      {
        Applied: String(applied.applied),
        Skipped: String(applied.skipped),
        Target: payload.env,
      },
    ],
    note: `Applied ${applied.applied} ops; skipped ${applied.skipped}.`,
  };
}
