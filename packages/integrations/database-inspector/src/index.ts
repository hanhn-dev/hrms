/// <reference path="./external-modules.d.ts" />

export type {
  AlterColumnPatch,
  AlterTableRequest,
  CatalogQuery,
  ConnectionValue,
  ConnectionValues,
  CreateTableColumn,
  CreateTableRequest,
  DatabaseCatalog,
  DatabaseColumn,
  DatabaseConstraint,
  DatabaseConstraintKind,
  DatabaseEngine,
  DatabaseIndex,
  DatabaseMcpConfig,
  DatabaseObjectDetails,
  DatabaseObjectKind,
  DatabaseObjectQueryScripts,
  DatabaseObjectSummary,
  DatabaseRelationship,
  DependencySummary,
  DependencySupport,
  BoundProcedureParameter,
  ExecuteSelectRequest,
  ExecuteSelectResult,
  ExecuteStoredProcedureRequest,
  ObjectDetailsRequest,
  OperationResult,
  ProcedureParameterDescriptor,
  RelationshipMutationRequest,
  RoutineParameter,
  SearchStoredProcedureTextRequest,
  SearchStoredProcedureTextResult,
  StoredProcedureExecutionResult,
  StoredProcedureRequest,
  StoredProcedureInsight,
  StoredProcedureTextMatch,
  TableConstraintRequest,
  DatabaseTrigger,
} from './types.js';
export { loadConfig } from './config.js';
export {
  applyCatalogNameAndLimit,
  clampCatalogLimit,
  DEFAULT_CATALOG_LIMIT,
  MAX_CATALOG_LIMIT,
  normalizeNameContains,
} from './catalog-query.js';
export {
  assertSelectOnly,
  wrapSelectForSqliteLimit,
  wrapSelectForSqlServerLimit,
} from './select-guard.js';
export { asBoolean, asNumber, asString, createOperationErrorResult, normalizeErrorMessage } from './engines/shared.js';
export {
  buildSqlServerConnectionConfig,
  parseSqlServerHost,
} from './engines/sqlserver-connect.js';
export type { EngineConnectionValues } from './engines/types.js';
export { getCatalog } from './catalog.js';
export { getObjectDetails } from './object-details.js';
export { executeSelect } from './execute-select.js';
export { executeStoredProcedure, getStoredProcedureDependencies, getStoredProcedureScript } from './procedures.js';
export { searchStoredProcedureText } from './search-procedure-text.js';
export { createTable } from './mutations/create-table.js';
export { alterTable } from './mutations/alter-table.js';
export { addRelationship } from './mutations/add-relationship.js';
