import type { ErrorCatalogEntry, ErrorLayer } from "./types.ts";

export type ErrorOrigin = {
  layer: ErrorLayer;
  /** Human label: Stored procedure, API handler, UI component, … */
  kind: string;
  /** Best short name: SP_Foo, UpdateSetupCustomerSetting.js, Form.tsx */
  name: string;
  path: string;
  line: number;
};

function baseName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  const parts = normalized.split("/");
  return parts[parts.length - 1] || normalized;
}

function stripExtension(name: string): string {
  return name.replace(/\.(js|ts|tsx|cs|sql|aspx)$/i, "");
}

/**
 * Present a catalog hit as a clear origin: DB SP/function, API handler/service, or UI module/component.
 */
export function describeErrorOrigin(hit: ErrorCatalogEntry): ErrorOrigin {
  const path = hit.path.replace(/\\/g, "/");
  const file = baseName(path);

  if (hit.layer === "database") {
    return {
      layer: "database",
      kind: "Database stored procedure / function",
      name: hit.functionName ?? hit.procedureName ?? stripExtension(file),
      path,
      line: hit.line,
    };
  }

  if (hit.layer === "api") {
    const handler =
      /\/(?:Handlers|handlers)\/([^/]+)/.exec(path)?.[1] ??
      /\/(?:Controllers|controllers)\/([^/]+)/.exec(path)?.[1] ??
      /\/(?:Services|services)\/([^/]+)/.exec(path)?.[1] ??
      /\/(?:DAL|DataAccessLayer|dal)\/([^/]+)/.exec(path)?.[1] ??
      file;
    return {
      layer: "api",
      kind: "API handler / service",
      name: stripExtension(handler),
      path,
      line: hit.line,
    };
  }

  if (hit.layer === "ui") {
    const component =
      /\/(?:components|Components|screens|Screens|pages|Pages)\/([^/]+)/.exec(path)?.[1] ??
      /\/([A-Za-z0-9_-]+_React)\//.exec(path)?.[1] ??
      file;
    return {
      layer: "ui",
      kind: "UI module / component",
      name: stripExtension(component),
      path,
      line: hit.line,
    };
  }

  return {
    layer: "unknown",
    kind: "Source file",
    name: stripExtension(file),
    path,
    line: hit.line,
  };
}
