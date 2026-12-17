import type { DatabaseMcpConfig } from '@hrms/database-inspector';
import {
  buildReproducePlan,
  lookupReproduceRecipe,
  resolveSetupFeatures,
  type ReproduceRecipe,
  type SetupSubjectKind,
} from '@hrms/error-trace';
// Relative source imports so tsdown bundles repro/client while Prisma stays external.
import { applyReproPackages } from '../../../../packages/hrms-db/src/repro/apply.ts';
import { buildReproPackages } from '../../../../packages/hrms-db/src/repro/extract.ts';
import { previewReproPackages } from '../../../../packages/hrms-db/src/repro/preview.ts';
import type { ReproFeatureId, ReproPackage } from '../../../../packages/hrms-db/src/repro/types.ts';
import { createHrmsDb, type HrmsDb } from '../../../../packages/hrms-db/src/shared/client.ts';
import { resolveEmployee } from '../../../../packages/hrms-db/src/shared/employee/resolve.ts';
import { z } from 'zod';

import {
  assertErrorSetupAllowed,
  hrmsConfigFromMcp,
  loadErrorSetupEnvConfig,
} from './config.js';
import { createConfirmToken, verifyConfirmToken } from './token.js';

export type ErrorTraceSetupHitInput = {
  message: string;
  path: string;
  featureHint: string | null;
  procedureName: string | null;
  functionName: string | null;
  conditionSummary: string;
  conditionExcerpt?: string | null;
  tables?: string[] | null;
  layer?: string | null;
};

export type SetupSubjectCard = {
  subjectKind: SetupSubjectKind;
  employerId: number;
  employmentNumber: string | null;
  employeeId: number | null;
  fullName: string | null;
  workEmail: string | null;
  targetEnv: string;
  sourceEnv: string;
  features: ReproFeatureId[];
  willApplyLabel: string;
  packageNotes: string[];
  recipe: ReproduceRecipe;
};

const recipeSchema = z.object({
  feature: z.string().nullable(),
  subjectKind: z.enum(['employee', 'employer']),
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
  action: z.literal('error-trace-setup'),
  env: z.string().min(1),
  employerId: z.number().int().positive(),
  employmentNumber: z.string().nullable(),
  sourceEnv: z.string().min(1),
  packageHash: z.string().min(1),
  features: z.array(z.string().min(1)),
  willApplyLabel: z.string().min(1),
  packageNotes: z.array(z.string()),
  recipe: recipeSchema,
  subjectKind: z.enum(['employee', 'employer']),
  packages: z.array(reproPackageSchema),
});

function packageHash(packages: ReproPackage[]): string {
  return Buffer.from(JSON.stringify(packages)).toString('base64url').slice(0, 64);
}

async function pickActiveEmploymentNumber(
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

async function withDb<T>(
  config: Parameters<typeof createHrmsDb>[0],
  run: (db: HrmsDb) => Promise<T>,
): Promise<T> {
  const db = createHrmsDb(config);
  try {
    return await run(db);
  } finally {
    await db.$disconnect().catch(() => undefined);
  }
}

async function loadSetupSubjectCard(input: {
  db: HrmsDb;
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
  if (input.subjectKind === 'employee' && input.employmentNumber) {
    const resolved = await resolveEmployee(
      input.db,
      input.employerId,
      input.employmentNumber,
    );
    return {
      subjectKind: 'employee',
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

export async function previewErrorSetup(input: {
  mcpConfig: DatabaseMcpConfig;
  employerId: number;
  employmentNumber: string | null;
  hit: ErrorTraceSetupHitInput;
  env?: Record<string, string | undefined>;
}): Promise<{
  token: string;
  preview: Array<Record<string, unknown>>;
  note: string;
  subject: SetupSubjectCard;
  plan: ReturnType<typeof buildReproducePlan>;
}> {
  const setup = loadErrorSetupEnvConfig(input.env);
  assertErrorSetupAllowed(input.mcpConfig, setup);
  const sourceConfig = setup.reproSource!;
  const targetConfig = hrmsConfigFromMcp(input.mcpConfig);
  const sourceEnv = setup.sourceEnvLabel;
  const targetEnv = setup.targetEnvLabel;

  return withDb(sourceConfig, async (sourceDb) => {
    let employmentNumber = input.employmentNumber?.trim() || null;
    let routing = resolveSetupFeatures({
      featureHint: input.hit.featureHint,
      path: input.hit.path,
      message: input.hit.message,
      procedureName: input.hit.procedureName,
      functionName: input.hit.functionName,
      employmentNumber,
    });

    if (routing.subjectKind === 'employee' && !employmentNumber) {
      employmentNumber = await pickActiveEmploymentNumber(sourceDb, input.employerId);
      if (!employmentNumber) {
        throw new Error(
          'No active employee found on Replica for this employer. Pass employmentNumber.',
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

    if (routing.subjectKind === 'employee' && employmentNumber) {
      const resolved = await resolveEmployee(sourceDb, input.employerId, employmentNumber);
      if (!resolved) {
        throw new Error(
          `Employee ${employmentNumber} was not found on ${sourceEnv} for employer ${input.employerId}.`,
        );
      }
    }

    const features = routing.features as ReproFeatureId[];
    const built = await buildReproPackages({
      sourceDb,
      employerId: input.employerId,
      employmentNumber,
      features,
      auditUserId: 0,
    });
    const packages = built.packages;
    if (packages.length === 0) {
      throw new Error('No repro packages resolved for this error origin.');
    }

    const packageNotes = packages.flatMap((pack) =>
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
    employmentNumber = built.employmentNumber ?? employmentNumber;

    const result = await withDb(targetConfig, async (targetDb) =>
      previewReproPackages({
        targetDb,
        employerId: input.employerId,
        employmentNumber,
        sourceEnv,
        targetEnv,
        packages,
      }),
    );

    const subject = await loadSetupSubjectCard({
      db: sourceDb,
      employerId: input.employerId,
      employmentNumber,
      subjectKind: routing.subjectKind,
      targetEnv,
      sourceEnv,
      features,
      willApplyLabel: routing.willApplyLabel,
      packageNotes,
      recipe,
    });

    const plan = buildReproducePlan({
      message: input.hit.message,
      layer: (input.hit.layer as 'ui' | 'api' | 'database' | 'unknown') ?? 'database',
      conditionExcerpt: input.hit.conditionExcerpt ?? input.hit.conditionSummary,
      conditionSummary: input.hit.conditionSummary,
      tables: input.hit.tables ?? [],
      procedureName: input.hit.procedureName,
      featureHint: input.hit.featureHint,
      employerId: input.employerId,
      employmentNumber,
    });

    const preview = result.ops.map((op) => ({
      Feature: op.feature,
      Table: op.table,
      Status: op.status,
      Key: Object.entries(op.naturalKey)
        .map(([name, value]) => `${name}=${value ?? 'NULL'}`)
        .join(', '),
      Reason: op.reason ?? op.note ?? '',
    }));

    const note = [
      `Will apply ${routing.willApplyLabel} (${sourceEnv} → ${targetEnv}).`,
      `Insert ${result.counts.insert}, update ${result.counts.update}, skip ${result.counts.skip}, missing ${result.counts.missingTarget}, blocked ${result.counts.blocked}.`,
      employmentNumber
        ? `Subject employment number: ${employmentNumber}.`
        : `Employer-scoped setup for employer ${input.employerId}.`,
    ].join(' ');

    return {
      token: createConfirmToken(setup.confirmSecret!, {
        action: 'error-trace-setup',
        env: targetEnv,
        employerId: input.employerId,
        employmentNumber,
        sourceEnv,
        packageHash: packageHash(packages),
        features,
        willApplyLabel: routing.willApplyLabel,
        packageNotes,
        recipe,
        subjectKind: routing.subjectKind,
        packages,
      }),
      preview,
      note,
      subject,
      plan,
    };
  });
}

export async function applyErrorSetup(input: {
  mcpConfig: DatabaseMcpConfig;
  token: string;
  env?: Record<string, string | undefined>;
}): Promise<{
  after: Array<Record<string, unknown>>;
  note: string;
  subject: SetupSubjectCard;
}> {
  const setup = loadErrorSetupEnvConfig(input.env);
  assertErrorSetupAllowed(input.mcpConfig, setup);
  const payload = verifyConfirmToken(setup.confirmSecret!, input.token, setupTokenSchema);
  if (payload.env !== setup.targetEnvLabel) {
    throw new Error(
      `Confirm token target ${payload.env} does not match this MCP process (${setup.targetEnvLabel}).`,
    );
  }

  const packages = payload.packages as unknown as ReproPackage[];
  if (packageHash(packages) !== payload.packageHash) {
    throw new Error('Package payload changed. Preview again.');
  }

  const targetConfig = hrmsConfigFromMcp(input.mcpConfig);
  return withDb(targetConfig, async (targetDb) => {
    const applied = await applyReproPackages({
      targetDb,
      employerId: payload.employerId,
      employmentNumber: payload.employmentNumber,
      sourceEnv: payload.sourceEnv,
      targetEnv: payload.env,
      packages,
    });

    const subject = await loadSetupSubjectCard({
      db: targetDb,
      employerId: payload.employerId,
      employmentNumber: payload.employmentNumber,
      subjectKind: payload.subjectKind,
      targetEnv: payload.env,
      sourceEnv: payload.sourceEnv,
      features: payload.features as ReproFeatureId[],
      willApplyLabel: payload.willApplyLabel,
      packageNotes: payload.packageNotes,
      recipe: {
        feature: payload.recipe.feature as ReproduceRecipe['feature'],
        subjectKind: payload.recipe.subjectKind,
        whyItFires: payload.recipe.whyItFires,
        hrmsSteps: payload.recipe.hrmsSteps,
      },
    });

    return {
      after: [
        {
          SubjectKind: subject.subjectKind,
          EmployerId: String(subject.employerId),
          EmploymentNumber: subject.employmentNumber ?? '',
          EmployeeId: subject.employeeId != null ? String(subject.employeeId) : '',
          FullName: subject.fullName ?? '',
          WorkEmail: subject.workEmail ?? '',
          TargetEnv: subject.targetEnv,
          Features: subject.willApplyLabel,
        },
      ],
      note: `Applied ${applied.applied} ops; skipped ${applied.skipped}. Ready on ${payload.env}: ${payload.willApplyLabel}.`,
      subject,
    };
  });
}
