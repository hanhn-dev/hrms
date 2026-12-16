import type { DiagnosticFeatureId } from "../diagnostics/types";
import type { HrmsDb } from "../shared/client";

export type ReproFeatureId =
  | "identity"
  | Exclude<DiagnosticFeatureId, "all">;

export type ReproScalar = string | number | boolean | null;

export type ReproRowOpKind = "upsert" | "update" | "ensureLookup";

export type ReproRowOp = {
  op: ReproRowOpKind;
  table: string;
  naturalKey: Record<string, ReproScalar>;
  values: Record<string, ReproScalar>;
  /** Master-data catalog key when op is ensureLookup. */
  catalogId?: string;
  note?: string;
};

export type ReproPackage = {
  feature: ReproFeatureId;
  label: string;
  ops: ReproRowOp[];
  notes: string[];
};

export type ReproPreviewStatus =
  | "insert"
  | "update"
  | "skip"
  | "missing-target"
  | "blocked";

export type ReproPreviewOp = ReproRowOp & {
  feature: ReproFeatureId;
  status: ReproPreviewStatus;
  before: Record<string, ReproScalar> | null;
  after: Record<string, ReproScalar>;
  reason?: string;
};

export type ReproPreviewResult = {
  employerId: number;
  employmentNumber: string | null;
  sourceEnv: string;
  targetEnv: string;
  packages: ReproPackage[];
  ops: ReproPreviewOp[];
  counts: {
    insert: number;
    update: number;
    skip: number;
    missingTarget: number;
    blocked: number;
  };
};

export type ReproExtractContext = {
  sourceDb: HrmsDb;
  employerId: number;
  employmentNumber: string | null;
  employeeId: number | null;
  auditUserId: number;
};

export type ReproPack = {
  feature: ReproFeatureId;
  label: string;
  extract: (ctx: ReproExtractContext) => Promise<ReproPackage>;
};

export const REPRO_ROW_CAP = 50;
