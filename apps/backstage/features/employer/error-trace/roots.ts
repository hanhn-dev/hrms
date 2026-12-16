import { existsSync } from "node:fs";

export const DEFAULT_HRMS_SOURCE_ROOT = "d:\\TDG HRMS\\SourceCode";
export const DEFAULT_HRMS_DB_ROOT = "d:\\TDG HRMS DB";

export type ErrorTraceRoots = {
  sourceRoot: string;
  dbRoot: string;
};

export function resolveErrorTraceRoots(
  flags: { source?: string; db?: string } = {},
  env: Record<string, string | undefined> = process.env,
): ErrorTraceRoots {
  return {
    sourceRoot: flags.source ?? env.HRMS_SOURCE_ROOT ?? DEFAULT_HRMS_SOURCE_ROOT,
    dbRoot: flags.db ?? env.HRMS_DB_ROOT ?? DEFAULT_HRMS_DB_ROOT,
  };
}

export function rootExists(root: string): boolean {
  return existsSync(root);
}
