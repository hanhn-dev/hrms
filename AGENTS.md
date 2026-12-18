# Part of the HRMS workspace

This folder is the **new HRMS Turborepo** (Backstage, az-mcp, db-mcp, `autofill`, `@hrms/db`). It is **not** classic My Details, Core API, or the Liquibase database.

Canonical repo map (read before choosing where to edit):
`AGENTS.md` at the `SourceCode` root.

Only change this repo for Backstage / MCP / `autofill` / `@hrms/db` work. Classic employee profile, search, Core Node API, `@hrms/sdk`, and `HRMS-DATABASE` live in the other workspace folders.

Form Autofill (Chrome MV3 extension) conventions: `apps/autofill/AGENTS.md`.
Operator console (former Troubleshooter) lives under Backstage `/employers` — see `apps/backstage/AGENTS.md`. Components for ops screens are `antd`, icons are `@ant-design/icons`.

If the owning repo is not in the workspace, add that folder before editing.

## Commands

```bash
# All apps
npm run build          # Turborepo build (respects dependency order)
npm run dev            # Start all apps in watch mode
npm run lint           # Lint all packages
npm run format         # Prettier across all TS/TSX/MD files

# Workspace-scoped (substitute any app or package name)
npm run test --workspace=apps/autofill          # Vitest, run once
npm run test:watch --workspace=apps/autofill     # Vitest, watch mode

# MCP servers (must build first; require .env in the app directory)
npm run inspect:az     # Build az-mcp then open MCP Inspector
npm run inspect:db     # Build db-mcp then open MCP Inspector
npm run start --workspace=apps/az-mcp   # Run az-mcp directly after build
npm run start --workspace=apps/db-mcp   # Run db-mcp directly after build
npm run webhook                         # az-webhook: env + build + server + Dev Tunnel
```

## Architecture

**Turborepo monorepo** — npm workspaces at `apps/*`, `packages/*`, `packages/integrations/*`. Node ≥ 22.18.

### Apps

| App | Framework | Port | Purpose |
|-----|-----------|------|---------|
| `apps/backstage` | Next.js 16 + React 19 | 5001 | Docs (`/docs`, `/wiki`, `/docs/guides`) + operator console (`/employers`) |
| `apps/az-mcp` | Node MCP server | stdio | Azure DevOps integration for AI tooling |
| `apps/db-mcp` | Node MCP server | stdio | Database schema inspection/mutation for AI tooling |
| `apps/az-webhook` | Node HTTP | 8787 (`127.0.0.1`) | Personal local ADO Service Hook receiver (PR created → toast + JSONL); expose via Microsoft Dev Tunnels |
| `apps/autofill` | Vite 8 + React 19 (MV3) | 9100 | Chrome extension — form scan / random fill / auto-type |

### Packages

| Package | Purpose |
|---------|---------|
| `packages/hrms-db` (`@hrms/db`) | Shared SQL Server data access for Backstage `/employers` |
| `packages/error-trace` (`@hrms/error-trace`) | Error catalog search, condition heuristics, reproduce plan/recipes |
| `packages/integrations/azure-devops` (`@hrms/azure-devops`) | ADO client, work items, PRs, WIQL |
| `packages/integrations/database-inspector` (`@hrms/database-inspector`) | Multi-engine DB catalog and DDL mutations |
| `packages/eslint-config` | Shared ESLint configs (`library`, `next`, `react-internal`) |
| `packages/typescript-config` | Shared `tsconfig` base files |

### MCP apps (az-mcp, db-mcp)

Both follow the same pattern: environment config → `StdioServerTransport` → `McpServer` → Zod-validated tool callbacks → integration library → external API/DB.

**Bundling contract**: MCP apps bundle via `tsdown` with an app-local `tsdown.config.ts`. The runtime artifact is always `dist/index.js`. The `build`, `start`, and `inspect` scripts must all agree on this path. When modifying MCP app build tooling, update: app package manifest, app-local bundler config, root `inspect:*` scripts, and any build-contract tests. See `.github/skills/mcp-app-bundling/SKILL.md` for the full checklist.

**az-mcp tools**: `az_create_work_item`, `az_update_work_item`, `az_add_work_item_comment`, `az_update_work_item_comment`, `az_delete_work_item_comment`, `az_get_work_item`, `az_get_work_item_hierarchy_context`, `az_get_work_items`, `az_get_work_item_comments`, `az_get_work_item_image`, `az_get_work_item_attachment`, `az_get_work_item_spec_context`, `az_get_work_item_revisions`, `az_get_pull_request`, `az_list_pull_request_threads`, `az_list_pull_requests`, `az_create_pull_request_thread`, `az_reply_pull_request_thread`, `az_update_pull_request_thread`, `az_create_pull_request`, `az_update_pull_request_reviewers`, `az_get_work_item_pull_requests`, `az_list_work_items`, `az_search_work_items`, `az_query_work_items`, `az_list_iterations`, `az_search_pull_requests`. Prompt: `az_draft_spec_from_work_item`.

**db-mcp tools**: `db_get_catalog`, `db_get_object_details`, `db_create_table`, `db_alter_table`, `db_add_relationship`, `db_get_stored_procedure_script`, `db_get_stored_procedure_dependencies`, `db_execute_select`, `db_execute_stored_procedure`, `db_trace_error`, `db_preview_error_setup`, `db_apply_error_setup`. SQLite is fully validated; PostgreSQL, MySQL, SQL Server, Oracle support read-only catalog and object inspection. `db_execute_stored_procedure` is SQL Server only. Error Trace setup (`db_preview_error_setup` / `db_apply_error_setup`) is DEV-only (`DB_MCP_ALLOW_ERROR_SETUP`) and copies repro packs from Replica.

### backstage

Internal documentation site and operator console. Full conventions live in `apps/backstage/AGENTS.md`. Client components use the React Compiler, so new Backstage code does not add `useMemo`, `useCallback`, or `memo`.

```bash
npm run backstage                          # from repo root
npm run troubleshooter                     # alias → backstage
npm run dev --workspace=apps/backstage     # same
```

Import app modules with `@/` (`@/lib/guides`, `@/features/employer/picker`). Do not use parent-relative `../` paths.

- **Docs / wiki / guides**: Tailwind 4 + `@tailwindcss/typography`
- **Operator `/employers`**: `antd` + `@ant-design/icons` (former Troubleshooter app)

### autofill

Chrome MV3 extension (form scan, random fill, keystroke type). Port **9100**. Full layout is in `apps/autofill/AGENTS.md`.

```bash
npm run dev --workspace=autofill
npm run build --workspace=autofill
npm run test --workspace=autofill
```

Popup and content script talk to the service worker through `src/shared/messaging.ts`. Do not call `chrome.storage` outside `src/shared/storage.ts`. Components are `antd` only; icons are `@ant-design/icons` only. Tailwind utilities use the `autofill:` prefix.

## Key conventions

- **UI libraries**: Form Autofill and Backstage `/employers` use `antd` + `@ant-design/icons`. Backstage docs/wiki/guides use Tailwind 4 + `@tailwindcss/typography`.
- **Caret dependency ranges**: All `dependencies` use `^` ranges, matching `devDependencies`.
- **Zod at boundaries**: All external inputs — API responses, IndexedDB reads, file uploads, MCP tool arguments — are Zod-validated.
- **postinstall**: `npm install` runs `patch-package`, `fix-next-postcss.mjs`, and `npm dedupe` automatically. Do not skip `postinstall` when troubleshooting Next.js PostCSS issues.
