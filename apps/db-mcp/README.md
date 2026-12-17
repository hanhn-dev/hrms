# db-mcp

`db-mcp` is a stdio MCP server for database inspection and schema changes.

## Current status

- SQLite is the validated engine for catalog inspection, object details, create-table, alter-table, add-relationship, and read-only SELECT flows.
- Stored procedure tools are registered and return explicit unsupported responses for SQLite.
- SQL Server, PostgreSQL, MySQL, and Oracle are wired for read-only catalog, object detail, and stored procedure inspection paths.
- `db_execute_select` is implemented for SQL Server and SQLite (single SELECT / WITH…SELECT only).
- `db_execute_stored_procedure` is implemented for SQL Server only and is **opt-in** via `DB_MCP_ALLOW_EXECUTE=true`. Other engines return an explicit unsupported result.
- Network-engine read-only adapters currently build and are connected through the shared services, but SQLite remains the only engine validated end to end in this repo.

## Cursor MCP

Cursor loads project MCP from [`.cursor/mcp.json`](../../.cursor/mcp.json) (`mcpServers`). One server is registered per environment:

| MCP server | Env file |
|------------|----------|
| `db-mcp-dev` | `apps/db-mcp/.env.dev` |
| `db-mcp-qa` | `apps/db-mcp/.env.qa` |
| `db-mcp-staging` | `apps/db-mcp/.env.staging` |
| `db-mcp-replica` | `apps/db-mcp/.env.replica` |

[`.vscode/mcp.json`](../../.vscode/mcp.json) mirrors the same servers for VS Code Copilot compatibility.

Setup:

```bash
cp apps/db-mcp/.env.dev.example apps/db-mcp/.env.dev
cp apps/db-mcp/.env.qa.example apps/db-mcp/.env.qa
cp apps/db-mcp/.env.staging.example apps/db-mcp/.env.staging
cp apps/db-mcp/.env.replica.example apps/db-mcp/.env.replica
# fill credentials in each file
npm run build --workspace=apps/db-mcp
```

Enable the server you need in Cursor (or leave several on and pick tools from the matching server). Restart that MCP server after editing its env file.

## Commands

From the repo root:

```bash
npm run build --workspace=apps/db-mcp
npm run test --workspace=packages/integrations/database-inspector
npm run test:integration:postgres --workspace=packages/integrations/database-inspector
npm run test --workspace=apps/db-mcp
```

`npm run build --workspace=apps/db-mcp` bundles the app entrypoint to `apps/db-mcp/dist/index.js` and resolves the shared `@hrms/database-inspector` workspace code without requiring a separate package prebuild for app runtime.

To run the live Postgres adapter check, set `DB_MCP_POSTGRES_TEST_CONNECTION_STRING` to a writable test database before invoking `test:integration:postgres`. The test creates and drops an isolated schema automatically.

From `apps/db-mcp`:

```bash
npm run start
npm run inspect
```

## Environment

For Cursor, use the per-environment files above (`.env.dev` / `.env.qa` / `.env.staging` / `.env.replica`). For a one-off local `npm run start` / `inspect`, copy `.env.example` to `.env`.

Use Node.js 22.18+ for local build workflows that run `tsdown`. The bundled runtime artifact remains `dist/index.js`.

For SQL Server (HRMS), each env file looks like:

```env
DB_MCP_ENGINE=sqlserver
DB_MCP_HOST=SERVER\INSTANCE
# Leave DB_MCP_PORT empty for named instances
DB_MCP_DATABASE=HRM_DEV
DB_MCP_USER=...
DB_MCP_PASSWORD=...
DB_MCP_SCHEMA=dbo
DB_MCP_SSL=false
DB_MCP_TRUST_SERVER_CERTIFICATE=true
DB_MCP_ALLOW_EXECUTE=false
```

For SQLite on Node 22.12+:

```env
DB_MCP_ENGINE=sqlite
DB_MCP_SQLITE_PATH=./fixtures/sample.sqlite
```

## Agent recipe (HRMS)

1. `db_get_catalog` with `nameContains` and `kinds` (for example `["storedProcedure"]` or `["table"]`) — do not pull an unfiltered catalog on a large database.
2. Columns / indexes: `db_get_object_details` with `kind: "table"` and `includeStructure: true` when needed.
3. SP text: `db_get_stored_procedure_script` (or object details with `kind: "storedProcedure"`).
4. Sample rows: `db_execute_select` with a single `SELECT` / `WITH…SELECT`.
5. Leave `DB_MCP_ALLOW_EXECUTE=false` unless you intentionally need `db_execute_stored_procedure`.
6. Error Trace: `db_trace_error` with the client message → review origin/condition/plan → on **db-mcp-dev** only, `db_preview_error_setup` then `db_apply_error_setup` (Replica→DEV).

## Tool surface

- `db_get_catalog` — optional `nameContains`, `limit` (default 100, max 500), `schema`, `kinds`, `includeRelationships`
- `db_get_object_details` — optional `includeStructure`, `includeRelationships`, `includeDefinition`, `includeDependencies`, `includeDependents`
- `db_create_table`
- `db_alter_table`
- `db_add_relationship`
- `db_get_stored_procedure_script`
- `db_get_stored_procedure_dependencies`
- `db_execute_select`
- `db_execute_stored_procedure` — requires `DB_MCP_ALLOW_EXECUTE=true`
- `db_trace_error` — catalog → local scan → live SP text; returns condition, plan, recipe, feature routing
- `db_preview_error_setup` — Replica→DEV repro preview + confirm token (`DB_MCP_ALLOW_ERROR_SETUP=true` on DEV only)
- `db_apply_error_setup` — apply the preview token on DEV

Tool responses are JSON payloads in `content[0].text`. Successful mutation tools return `OperationResult`; unsupported and rejected requests are also normalized into the same JSON envelope. `db_execute_stored_procedure` returns a `StoredProcedureExecutionResult` that includes the bound parameters, unmatched payload keys, and (when executed) recordsets. `db_execute_select` returns `{ rows, rowCount, truncated, maxRows, queryScript }`.
