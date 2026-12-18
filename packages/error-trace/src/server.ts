/**
 * Node-only APIs (fs / path / crypto). Import from `@hrms/error-trace/server`.
 * Re-exports the browser-safe surface so Node callers can use one entry.
 */
export * from "./index.ts";

export {
  extractMessageCandidates,
  catalogEntryId,
  buildCatalogEntry,
  type MessageCandidate,
} from "./extract-messages.ts";

export {
  errorCatalogPath,
  resetErrorCatalogCache,
  loadErrorCatalog,
} from "./load-catalog.ts";

export {
  resolveErrorTraceRoots,
  rootExists,
  DEFAULT_HRMS_SOURCE_ROOT,
  DEFAULT_HRMS_DB_ROOT,
  type ErrorTraceRoots,
} from "./roots.ts";

export {
  scanLocalRoot,
  searchLocalErrorSources,
  type ScanLocalOptions,
  type ScanLocalResult,
} from "./scan-local.ts";

export {
  liveMatchToCatalogEntry,
  liveMatchToHit,
  type LiveProcedureMatch,
} from "./live-hit.ts";

export {
  traceError,
  type TraceErrorOptions,
  type TraceErrorResult,
} from "./trace.ts";
