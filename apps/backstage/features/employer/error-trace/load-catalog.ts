import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { errorCatalogSchema, type ErrorCatalog } from "./types.ts";

let cached: ErrorCatalog | null = null;
let cachedError: string | null = null;
let cachedMtimeMs = 0;

export function errorCatalogPath(cwd = process.cwd()): string {
  return path.join(cwd, "content", "error-trace", "error-catalog.json");
}

export function resetErrorCatalogCache(): void {
  cached = null;
  cachedError = null;
  cachedMtimeMs = 0;
}

export function loadErrorCatalog(cwd = process.cwd()): {
  catalog: ErrorCatalog | null;
  error: string | null;
  path: string;
} {
  const file = errorCatalogPath(cwd);
  if (!existsSync(file)) {
    cached = null;
    cachedMtimeMs = 0;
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

  if (cached && cachedMtimeMs === mtimeMs) {
    return { catalog: cached, error: null, path: file };
  }

  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
    const parsed = errorCatalogSchema.safeParse(raw);
    if (!parsed.success) {
      cached = null;
      cachedMtimeMs = 0;
      cachedError = "Error catalog failed schema validation. Rebuild it with index:error-catalog.";
      return { catalog: null, error: cachedError, path: file };
    }
    cached = parsed.data;
    cachedError = null;
    cachedMtimeMs = mtimeMs;
    return { catalog: cached, error: null, path: file };
  } catch (error) {
    cached = null;
    cachedMtimeMs = 0;
    cachedError =
      error instanceof Error
        ? `Unable to read error catalog: ${error.message}`
        : "Unable to read error catalog.";
    return { catalog: null, error: cachedError, path: file };
  }
}
