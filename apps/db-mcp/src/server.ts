import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { DatabaseMcpConfig } from '@hrms/database-inspector';

import { createAddRelationshipHandler } from './tools/add-relationship.js';
import { createAlterTableHandler } from './tools/alter-table.js';
import { createCreateTableHandler } from './tools/create-table.js';
import { createExecuteSelectHandler } from './tools/execute-select.js';
import { createGetCatalogHandler } from './tools/get-catalog.js';
import { createGetObjectDetailsHandler } from './tools/get-object-details.js';
import { createExecuteStoredProcedureHandler } from './tools/execute-stored-procedure.js';
import { createGetStoredProcedureDependenciesHandler } from './tools/get-stored-procedure-dependencies.js';
import { createGetStoredProcedureScriptHandler } from './tools/get-stored-procedure-script.js';
import { createTraceErrorHandler } from './tools/trace-error.js';
import { createPreviewErrorSetupHandler } from './tools/preview-error-setup.js';
import { createApplyErrorSetupHandler } from './tools/apply-error-setup.js';
import type { ToolCallback, ToolResult } from './tool-types.js';

export function createServer(config: DatabaseMcpConfig): McpServer {
  const server = new McpServer(
    {
      name: 'db-mcp',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  registerTool(
    server,
    'db_get_catalog',
    'Return the current database catalog for the configured database connection. Use nameContains and kinds to narrow large databases; results default to 100 objects (max 500).',
    {
      schema: z.string().min(1).optional(),
      kinds: z.array(z.enum(['table', 'view', 'storedProcedure', 'trigger', 'function', 'sequence'])).optional(),
      includeRelationships: z.boolean().optional(),
      nameContains: z.string().min(1).optional(),
      limit: z.number().int().min(1).max(500).optional(),
    },
    createGetCatalogHandler(config),
  );

  registerTool(
    server,
    'db_get_object_details',
    'Return detailed metadata for one schema-qualified database object. Set includeStructure=true for indexes, table triggers, and constraints.',
    {
      schema: z.string().min(1),
      name: z.string().min(1),
      kind: z.enum(['table', 'view', 'storedProcedure', 'trigger', 'function', 'sequence']),
      includeDependents: z.boolean().optional(),
      includeRelationships: z.boolean().optional(),
      includeDefinition: z.boolean().optional(),
      includeDependencies: z.boolean().optional(),
      includeStructure: z.boolean().optional(),
    },
    createGetObjectDetailsHandler(config),
  );

  registerTool(
    server,
    'db_create_table',
    'Create a new table using a structured DDL request.',
    {
      schema: z.string().min(1).optional(),
      name: z.string().min(1),
      columns: z.array(
        z.object({
          name: z.string().min(1),
          dataType: z.string().min(1),
          nullable: z.boolean(),
          primaryKey: z.boolean().optional(),
          unique: z.boolean().optional(),
          defaultValue: z.string().optional(),
        }),
      ).min(1),
      primaryKey: z.array(z.string().min(1)).optional(),
      ifNotExists: z.boolean().optional(),
    },
    createCreateTableHandler(config),
  );

  registerTool(
    server,
    'db_alter_table',
    'Alter an existing table using a structured change request.',
    {
      schema: z.string().min(1).optional(),
      name: z.string().min(1),
      renameTo: z.string().min(1).optional(),
      addColumns: z.array(
        z.object({
          name: z.string().min(1),
          dataType: z.string().min(1),
          nullable: z.boolean(),
          primaryKey: z.boolean().optional(),
          unique: z.boolean().optional(),
          defaultValue: z.string().optional(),
        }),
      ).optional(),
      alterColumns: z.array(z.object({
        name: z.string().min(1),
        nextName: z.string().min(1).optional(),
        dataType: z.string().min(1).optional(),
        nullable: z.boolean().optional(),
        defaultValue: z.string().nullable().optional(),
      })).optional(),
      dropColumns: z.array(z.string().min(1)).optional(),
      addConstraints: z.array(z.object({
        name: z.string().min(1),
        kind: z.enum(['primaryKey', 'unique', 'check', 'foreignKey']),
        columns: z.array(z.string().min(1)).optional(),
        expression: z.string().optional(),
      })).optional(),
      dropConstraints: z.array(z.string().min(1)).optional(),
    },
    createAlterTableHandler(config),
  );

  registerTool(
    server,
    'db_add_relationship',
    'Add a relationship between two existing tables.',
    {
      fromSchema: z.string().min(1).optional(),
      fromTable: z.string().min(1),
      fromColumn: z.string().min(1),
      toSchema: z.string().min(1).optional(),
      toTable: z.string().min(1),
      toColumn: z.string().min(1),
      constraintName: z.string().min(1).optional(),
      onDelete: z.enum(['cascade', 'setNull', 'restrict', 'noAction']).optional(),
      onUpdate: z.enum(['cascade', 'setNull', 'restrict', 'noAction']).optional(),
    },
    createAddRelationshipHandler(config),
  );

  registerTool(
    server,
    'db_get_stored_procedure_script',
    'Return the current stored procedure definition when the configured engine exposes it.',
    {
      schema: z.string().min(1),
      name: z.string().min(1),
    },
    createGetStoredProcedureScriptHandler(config),
  );

  registerTool(
    server,
    'db_get_stored_procedure_dependencies',
    'Return direct dependencies and dependents for a stored procedure when supported by the configured engine.',
    {
      schema: z.string().min(1),
      name: z.string().min(1),
      includeDependents: z.boolean().optional(),
    },
    createGetStoredProcedureDependenciesHandler(config),
  );

  registerTool(
    server,
    'db_execute_select',
    'Run a single read-only SELECT or WITH…SELECT against the configured database. Rejects DML/DDL/EXEC and multi-statement batches. Default maxRows 200 (hard cap 500). Supported for SQL Server and SQLite.',
    {
      sql: z.string().min(1),
      maxRows: z.number().int().min(1).max(500).optional(),
    },
    createExecuteSelectHandler(config),
  );

  registerTool(
    server,
    'db_execute_stored_procedure',
    'Bind a JSON payload onto a named stored procedure by parameter name (case-insensitive, @-stripped) and execute it. Nested objects/arrays are JSON-stringified for string parameters. SQL Server only. Disabled unless DB_MCP_ALLOW_EXECUTE=true. Use db_get_object_details to inspect parameter names first. Pass dryRun=true to preview binds without executing.',
    {
      schema: z.string().min(1),
      name: z.string().min(1),
      payload: z.union([z.record(z.string(), z.unknown()), z.string().min(1)]),
      dryRun: z.boolean().optional(),
    },
    createExecuteStoredProcedureHandler(config),
  );

  registerTool(
    server,
    'db_trace_error',
    'Trace a client error message to its origin (catalog → local scan → live SP text). Returns condition excerpt, preconditions, reproduce plan, recipe, and feature routing for Setup data.',
    {
      query: z.string().min(2),
      exactMatch: z.boolean().optional(),
      limit: z.number().int().min(1).max(50).optional(),
      includeLocalScan: z.boolean().optional(),
      includeLiveDb: z.boolean().optional(),
      forceLiveDb: z.boolean().optional(),
      enrichPlan: z.boolean().optional(),
      enrichLimit: z.number().int().min(1).max(50).optional(),
      employerId: z.number().int().positive().optional(),
      employmentNumber: z.string().min(1).optional(),
      catalogPath: z.string().min(1).optional(),
    },
    createTraceErrorHandler(config),
  );

  registerTool(
    server,
    'db_preview_error_setup',
    'Preview Replica→DEV repro pack setup for an error-trace hit. Requires DB_MCP_ALLOW_ERROR_SETUP=true on db-mcp-dev. Returns a confirm token for db_apply_error_setup.',
    {
      employerId: z.number().int().positive(),
      employmentNumber: z.string().min(1).nullable().optional(),
      hit: z.object({
        message: z.string().min(1),
        path: z.string().min(1),
        featureHint: z.string().nullable().optional(),
        procedureName: z.string().nullable().optional(),
        functionName: z.string().nullable().optional(),
        conditionSummary: z.string(),
        conditionExcerpt: z.string().nullable().optional(),
        tables: z.array(z.string()).optional(),
        layer: z.string().nullable().optional(),
      }),
    },
    createPreviewErrorSetupHandler(config),
  );

  registerTool(
    server,
    'db_apply_error_setup',
    'Apply a previously previewed error-trace repro pack on DEV. Pass the token from db_preview_error_setup. Refuses unless DB_MCP_ALLOW_ERROR_SETUP=true.',
    {
      token: z.string().min(1),
    },
    createApplyErrorSetupHandler(config),
  );

  return server;
}

export function registerTool(
  server: McpServer,
  name: string,
  description: string,
  schema: Record<string, z.ZodTypeAny>,
  cb: ToolCallback,
): void {
  const register = server.tool.bind(server) as unknown as (
    name: string,
    description: string,
    schema: Record<string, z.ZodTypeAny>,
    cb: (args: Record<string, unknown>) => Promise<ToolResult>,
  ) => void;

  register(name, description, schema, cb);
}
