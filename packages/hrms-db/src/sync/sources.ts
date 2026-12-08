import { Buffer } from "node:buffer";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export const DEFAULT_HRMS_SOURCE_ROOT = "d:\\TDG HRMS\\SourceCode";
export const DEFAULT_HRMS_DB_ROOT = "d:\\TDG HRMS DB";

export type HrmsSourceRoots = {
  sourceRoot: string;
  dbRoot: string;
};

export function resolveSourceRoots(
  flags: { source?: string; db?: string },
  env: Record<string, string | undefined> = process.env,
): HrmsSourceRoots {
  return {
    sourceRoot:
      flags.source ?? env.HRMS_SOURCE_ROOT ?? DEFAULT_HRMS_SOURCE_ROOT,
    dbRoot: flags.db ?? env.HRMS_DB_ROOT ?? DEFAULT_HRMS_DB_ROOT,
  };
}

/** Decodes UTF-8 or UTF-16 (many HRMS-DATABASE scripts are saved as UTF-16 LE with a BOM). */
export function decodeText(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return bytes.subarray(2).toString("utf16le");
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const swapped = Buffer.from(bytes.subarray(2));
    swapped.swap16();
    return swapped.toString("utf16le");
  }
  const text = bytes.toString("utf8");
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function readTextFile(full: string): string {
  return decodeText(readFileSync(full));
}

export function readSourceFile(
  root: string,
  relative: string,
): {
  path: string;
  text: string;
} {
  const full = path.join(root, relative);
  if (!existsSync(full)) {
    throw new Error(
      `HRMS source file not found: ${full}. Pass --source / --db or set HRMS_SOURCE_ROOT / HRMS_DB_ROOT.`,
    );
  }
  return { path: full, text: readTextFile(full) };
}

/**
 * Finds `<name>.sql` under `dir`. The top-level file wins over copies in
 * work-item subfolders, because the top-level script is the inventoried one.
 */
export function findSqlFile(dir: string, name: string): string | null {
  if (!existsSync(dir)) {
    return null;
  }
  const target = `${name}.sql`.toLowerCase();
  const direct = readdirSync(dir).find(
    (entry) => entry.toLowerCase() === target,
  );
  if (direct) {
    return path.join(dir, direct);
  }
  for (const entry of readdirSync(dir)) {
    const child = path.join(dir, entry);
    if (statSync(child).isDirectory()) {
      const nested = findSqlFile(child, name);
      if (nested) {
        return nested;
      }
    }
  }
  return null;
}
