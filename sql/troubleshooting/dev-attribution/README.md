# DEV attribution (shared SQL login)

After-the-fact forensics when someone changes DEV data and you need to reach the right person. **Not** live monitoring.

This folder and the Backstage operator write log live in the **Backstage / `hrms` helper** tree only. They do **not** change classic HRMS SourceCode, Core API, Web, or Liquibase deployables. Backstage remains a troubleshoot helper — it labels its own SQL sessions and logs its own Entra operators.

Everyone often shares one SQL login, so `login_name` is useless. Use:

1. **Extended Events** (SQL Server instance scripts here) — which **PC hostname** / **application name** ran DML
2. **Hostname roster** — map that PC name to a teammate (SSMS / ADS)
3. **Backstage operator log** — Entra email/oid for operator-console writes (app/file log, not a new HRMS table)

## Setup (once per DEV instance)

1. Pick a folder on the SQL Server host for EE files (default in the script: `D:\XE\HRMS-DEV-DML\`). Create it or change `@XeDirectory`.
2. Run [`create-dev-dml-extended-events.sql`](create-dev-dml-extended-events.sql) as a login that can `ALTER ANY EVENT SESSION`.
3. Confirm the session is running (`sys.dm_xe_sessions`).
4. Fill in [`hostname-roster.md`](hostname-roster.md) (or keep a team wiki copy).
5. Backstage already sets SQL `Application Name` = `HRMS.Backstage` via `@hrms/db` so EE can tell Backstage writes from SSMS. No HRMS product code changes are required.

Nothing here alters HRMS business table schemas.

## When you find bad data

1. Note approximate time and table name (and employer/row id if you have them).
2. Run [`query-dev-dml-extended-events.sql`](query-dev-dml-extended-events.sql) — set `@FromUtc`, `@ToUtc`, `@TableName`.
3. Read `client_hostname` + `client_app_name` + `sql_text`.
4. If app is Management Studio / Azure Data Studio → look up hostname in the roster and contact that person.
5. If app is `HRMS.Backstage` → check Backstage operator write log (JSON lines; see “Backstage log” below).
6. If app is something else (e.g. Node/`node-mssql`, IIS/.NET, SQL Agent) → treat as non-SSMS / non-Backstage traffic; EE still shows hostname of the **server process**, not a developer name.

Optional: if the writer might still be connected, see the live DMV block at the bottom of the query script.

## Backstage log

Gated Backstage commits append JSON lines (prefix `backstage.operator-write`) to:

- process stdout/stderr (console), and
- `apps/backstage/.operator-writes/operator-writes.jsonl` (gitignored)

Each line includes Entra `email` / `oid` / `name`, environment, action, and optional employer id.

## Files

| File | Purpose |
|------|---------|
| `create-dev-dml-extended-events.sql` | Create/start DEV EE session (file target) |
| `query-dev-dml-extended-events.sql` | After-the-fact query by time + table |
| `hostname-roster.md` | PC hostname → person |
| `drop-dev-dml-extended-events.sql` | Stop/drop the session when leaving DEV |

Requires `VIEW SERVER STATE` (and rights to read the EE file path) to query events.
