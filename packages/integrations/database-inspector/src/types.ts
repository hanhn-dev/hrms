export type DatabaseEngine = 'sqlserver' | 'mysql' | 'postgres' | 'oracle' | 'sqlite';

export type ConnectionValue = string | number | boolean | null | undefined;
export type ConnectionValues = Record<string, ConnectionValue>;

export type DatabaseObjectKind = 'table' | 'view' | 'storedProcedure' | 'trigger' | 'function' | 'sequence';
export type DependencySupport = 'full' | 'partial' | 'none';

export interface DatabaseMcpConfig {
  readonly engine: DatabaseEngine;
  readonly connectionString: string | undefined;
  readonly host: string | undefined;
  readonly port: number | undefined;
  readonly database: string | undefined;
  readonly user: string | undefined;
  readonly password: string | undefined;
  readonly schema: string | undefined;
  readonly ssl: boolean;
  readonly trustServerCertificate: boolean;
  readonly sqlitePath: string | undefined;
  /** When false (default), db_execute_stored_procedure refuses to run. */
  readonly allowExecute: boolean;
}

export interface DatabaseRelationshipEndpoint {
  readonly objectId: string;
  readonly column: string;
}

export interface DatabaseRelationship {
  readonly id: string;
  readonly from: DatabaseRelationshipEndpoint;
  readonly to: DatabaseRelationshipEndpoint;
  readonly label: string;
}

export interface DatabaseObjectSummary {
  readonly id: string;
  readonly schema: string;
  readonly name: string;
  readonly kind: DatabaseObjectKind;
  readonly definitionAvailable: boolean;
  readonly dependencySupport: DependencySupport;
}

export interface DatabaseCatalog {
  readonly engine: DatabaseEngine;
  readonly schemas: readonly string[];
  readonly objects: readonly DatabaseObjectSummary[];
  readonly relationships: readonly DatabaseRelationship[];
  readonly warnings: readonly string[];
  /** True when nameContains/limit cut the object list. */
  readonly truncated: boolean;
  /** Pasteable script for the catalog SELECT. Set by SQL Server only. */
  readonly queryScript?: string;
}

export interface DatabaseObjectQueryScripts {
  readonly columns: string;
  readonly indexes: string;
  readonly triggers: string;
  readonly constraints: string;
}

export interface CatalogQuery {
  readonly schema?: string;
  readonly kinds?: readonly DatabaseObjectKind[];
  readonly includeRelationships?: boolean;
  /** Case-insensitive substring on object name. Ignored when shorter than 2 chars. */
  readonly nameContains?: string;
  /** Max objects to return. When omitted, no cap. Hard cap 500. MCP defaults to 100. */
  readonly limit?: number;
}

export interface RoutineParameter {
  readonly name: string;
  readonly dataType: string;
  readonly mode?: 'in' | 'out' | 'inout';
  readonly hasDefault?: boolean;
}

export interface DatabaseColumn {
  readonly name: string;
  readonly dataType: string;
  readonly nullable: boolean;
  readonly primaryKey?: boolean;
  readonly foreignKey?: boolean;
}

export interface DatabaseIndex {
  readonly name: string;
  readonly type: string;
  readonly unique: boolean;
  readonly primaryKey: boolean;
  readonly columns: readonly string[];
  readonly includedColumns: readonly string[];
}

export interface DatabaseTrigger {
  readonly name: string;
  readonly disabled: boolean;
  readonly insteadOf: boolean;
  readonly events: readonly string[];
}

export type DatabaseConstraintKind = 'primaryKey' | 'unique' | 'check' | 'foreignKey' | 'default';

export interface DatabaseConstraint {
  readonly name: string;
  readonly kind: DatabaseConstraintKind;
  readonly columns: readonly string[];
  readonly definition: string | null;
  readonly referencedObjectId: string | null;
}

export interface DependencySummary {
  readonly objectId: string;
  readonly operation: 'select' | 'insert' | 'update' | 'delete' | 'execute';
  readonly kind?: DatabaseObjectKind;
}

export interface DatabaseObjectDetails {
  readonly object: DatabaseObjectSummary;
  readonly columns: readonly DatabaseColumn[];
  readonly parameters: readonly RoutineParameter[];
  readonly definition: string | null;
  readonly definitionUnavailableReason: string | null;
  readonly dependencies: readonly DependencySummary[];
  readonly dependents: readonly DependencySummary[];
  readonly relationships: readonly DatabaseRelationship[];
  readonly indexes: readonly DatabaseIndex[];
  readonly triggers: readonly DatabaseTrigger[];
  readonly constraints: readonly DatabaseConstraint[];
  readonly warnings: readonly string[];
  /** Pasteable scripts for the structure SELECTs. Set by SQL Server only. */
  readonly queryScripts?: DatabaseObjectQueryScripts;
}

export interface ObjectDetailsRequest {
  readonly schema: string;
  readonly name: string;
  readonly kind: DatabaseObjectKind;
  /** Opt-in. Default false. */
  readonly includeDependents?: boolean;
  /** Default true when omitted. */
  readonly includeRelationships?: boolean;
  /** Default true when omitted. */
  readonly includeDefinition?: boolean;
  /** Default true when omitted. */
  readonly includeDependencies?: boolean;
  /** Opt-in. Default false. Tables and views only. */
  readonly includeStructure?: boolean;
}

export interface CreateTableColumn {
  readonly name: string;
  readonly dataType: string;
  readonly nullable: boolean;
  readonly primaryKey?: boolean;
  readonly unique?: boolean;
  readonly defaultValue?: string;
}

export interface CreateTableRequest {
  readonly schema: string | undefined;
  readonly name: string;
  readonly columns: readonly CreateTableColumn[];
  readonly primaryKey: readonly string[] | undefined;
  readonly ifNotExists: boolean;
}

export interface AlterColumnPatch {
  readonly name: string;
  readonly nextName?: string;
  readonly dataType?: string;
  readonly nullable?: boolean;
  readonly defaultValue?: string | null;
}

export interface TableConstraintRequest {
  readonly name: string;
  readonly kind: 'primaryKey' | 'unique' | 'check' | 'foreignKey';
  readonly columns?: readonly string[];
  readonly expression?: string;
}

export interface AlterTableRequest {
  readonly schema: string | undefined;
  readonly name: string;
  readonly renameTo: string | undefined;
  readonly addColumns: readonly CreateTableColumn[];
  readonly alterColumns: readonly AlterColumnPatch[];
  readonly dropColumns: readonly string[];
  readonly addConstraints: readonly TableConstraintRequest[];
  readonly dropConstraints: readonly string[];
}

export interface RelationshipMutationRequest {
  readonly fromSchema: string | undefined;
  readonly fromTable: string;
  readonly fromColumn: string;
  readonly toSchema: string | undefined;
  readonly toTable: string;
  readonly toColumn: string;
  readonly constraintName?: string;
  readonly onDelete?: 'cascade' | 'setNull' | 'restrict' | 'noAction';
  readonly onUpdate?: 'cascade' | 'setNull' | 'restrict' | 'noAction';
}

export interface StoredProcedureInsight {
  readonly schema: string;
  readonly name: string;
  readonly script: string | null;
  readonly scriptUnavailableReason: string | null;
  readonly dependencies: readonly DependencySummary[];
  readonly dependents: readonly DependencySummary[];
  readonly warnings: readonly string[];
}

export interface StoredProcedureRequest {
  readonly schema: string;
  readonly name: string;
  readonly includeDependents?: boolean;
  /** Default true when omitted. */
  readonly includeDefinition?: boolean;
  /** Default true when omitted. */
  readonly includeDependencies?: boolean;
}

export interface ProcedureParameterDescriptor {
  readonly name: string;
  readonly dataType: string;
  readonly systemType: string;
  readonly mode: 'in' | 'out' | 'inout';
  readonly isTableType: boolean;
}

export interface BoundProcedureParameter {
  readonly name: string;
  readonly dataType: string;
  readonly sourceKey: string;
  readonly value: unknown;
  readonly mode: 'in' | 'out' | 'inout';
}

export interface ExecuteStoredProcedureRequest {
  readonly schema: string;
  readonly name: string;
  readonly payload: unknown;
  readonly dryRun?: boolean;
  /** When true, SQL Server also returns the actual plan for this execution. */
  readonly includePlan?: boolean;
}

export interface OperationResult {
  readonly ok: boolean;
  readonly operation: string;
  readonly engine: DatabaseEngine;
  readonly affectedObjects: readonly string[];
  readonly sql: readonly string[];
  readonly message: string;
  readonly warnings: readonly string[];
  readonly error: string | null;
}

export interface StoredProcedureExecutionResult extends OperationResult {
  readonly boundParameters: readonly BoundProcedureParameter[];
  readonly unmatchedPayloadKeys: readonly string[];
  readonly omittedParameters: readonly string[];
  readonly dryRun: boolean;
  readonly recordsets: readonly (readonly Record<string, unknown>[])[] | null;
  readonly output: Record<string, unknown> | null;
  readonly returnValue: number | null;
  readonly rowsAffected: readonly number[] | null;
  /** Actual showplan XML documents. Null when a plan was not requested. */
  readonly executionPlans: readonly string[] | null;
}

export interface ExecuteSelectRequest {
  readonly sql: string;
  readonly maxRows?: number;
}

export interface ExecuteSelectResult {
  readonly rows: readonly Record<string, unknown>[];
  readonly rowCount: number;
  readonly truncated: boolean;
  readonly maxRows: number;
  readonly queryScript: string;
}

export interface SearchStoredProcedureTextRequest {
  readonly query: string;
  /** Max matching procedures (default 25, hard cap 50). */
  readonly limit?: number;
  /** Schema filter; defaults to config.schema when set. */
  readonly schema?: string;
}

export interface StoredProcedureTextMatch {
  readonly schema: string;
  readonly name: string;
  /** Full or truncated OBJECT_DEFINITION / sql_modules text. */
  readonly definition: string;
}

export interface SearchStoredProcedureTextResult {
  readonly matches: readonly StoredProcedureTextMatch[];
  readonly truncated: boolean;
  readonly queryScript: string;
  readonly warnings: readonly string[];
}
