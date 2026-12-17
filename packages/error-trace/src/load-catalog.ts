import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { errorCatalogSchema, type ErrorCatalog } from "./types.ts";

let cached: ErrorCatalog | null = null;
let cachedError: string | null = null;
let cachedMtimeMs = 0;
let cachedPath = "";

/**
 * Resolve the catalog file path.
 * Prefer `ERROR_TRACE_CATALOG_PATH`, then an explicit override, then
 * `{cwd}/content/error-trace/error-catalog.json` (Backstage default).
 */
export function errorCatalogPath(
  cwd = process.cwd(),
  env: Record<string, string | undefined> = process.env,
  overridePath?: string | null,
): string {
  const fromEnv = env.ERROR_TRACE_CATALOG_PATH?.trim();
  if (overridePath?.trim()) {
    return path.resolve(overridePath.trim());
  }
  if (fromEnv) {
    return path.resolve(fromEnv);
  }
  return path.join(cwd, "content", "error-trace", "error-catalog.json");
}

export function resetErrorCatalogCache(): void {
  cached = null;
  cachedError = null;
  cachedMtimeMs = 0;
  cachedPath = "";
}

export function loadErrorCatalog(
  cwd = process.cwd(),
  options: {
    env?: Record<string, string | undefined>;
    catalogPath?: string | null;
  } = {},
): {
  catalog: ErrorCatalog | null;
  error: string | null;
  path: string;
} {
  const file = errorCatalogPath(cwd, options.env ?? process.env, options.catalogPath);
  if (!existsSync(file)) {
    cached = null;
    cachedMtimeMs = 0;
    cachedPath = file;
    cachedError =
      "Error catalog is missing. Run `npm run index:error-catalog --workspace=apps/backstage` to build it.";
    return { catalog: null, error: cachedError, path: file };
  }

  let mtimeMs = 0;
  try {
    mtimeMs = statSync(file).mtimeMs;
  } catch {
    mtimeMs = 0;
  }

  if (cached && cachedMtimeMs === mtimeMs && cachedPath === file) {
    return { catalog: cached, error: null, path: file };
  }

  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
    const parsed = errorCatalogSchema.safeParse(raw);
    if (!parsed.success) {
      cached = null;
      cachedMtimeMs = 0;
      cachedPath = file;
      cachedError = "Error catalog failed schema validation. Rebuild it with index:error-catalog.";
      return { catalog: null, error: cachedError, path: file };
    }
    cached = parsed.data;
    cachedError = null;
    cachedMtimeMs = mtimeMs;
    cachedPath = file;
    return { catalog: cached, error: null, path: file };
  } catch (error) {
    cached = null;
    cachedMtimeMs = 0;
    cachedPath = file;
    cachedError =
      error instanceof Error
        ? `Unable to read error catalog: ${error.message}`
        : "Unable to read error catalog.";
    return { catalog: null, error: cachedError, path: file };
  }
}
