# Universal Incident Trace

PROD incidents are often **data-state** problems across many HRMS modules (leave, workflows, access, uploads, settings, My Details, and others). Troubleshooting is universal at the framework layer and feature-specific at the pack layer.

## Three layers

### 1. Universal shell

One Incident Trace screen for every feature. It is not tied to My Details.

Operators:

1. Switch to **REPLICA** when investigating production.
2. Open Incident Trace for an employer.
3. Optionally enter an employee (employment number) and a feature filter.
4. Review findings, then follow deep links into existing Backstage screens.
5. Remediate by hand. Incident Trace never writes, never auto-fixes, and never executes stored procedures on production.

The UI renders `Finding` rows only. It does not hardcode pack logic.

### 2. Universal primitives (always on)

These run for every trace, including features that have no pack yet:

| Primitive | What it does |
|---|---|
| Subject resolve | Identity, employment, and employer context |
| Recent technical corroboration | Exceptions, SQL errors, and activity for the person and window |
| Value-search handoff | Opens Inspector Find-a-value with the employment number or known ids |
| Env-compare handoff | Supplies a guarded SELECT and links to Inspector / Data Builder Studio compare (DEV/QA vs REPLICA) |
| Guarded SELECT starter | Copyable `/dbs` query scoped by `EmployerId` and the person key |

If a brand-new feature has no pack, operators still get primitives instead of a dead end.

### 3. Feature packs

Each pack is a plugin in `@hrms/db` diagnostics:

```ts
type DiagnosticPack = {
  id: string;
  feature: string;
  scopes: Array<"employer" | "employee">;
  checks: DiagnosticCheck[];
};
```

The runner selects packs by scope and optional feature filter. Packs only **read**. They emit `Finding[]` with severity, feature tag, evidence, and links into existing screens.

Adding a new HRMS area means adding a pack, not a second troubleshooting app.

#### v1 packs

| Feature tag | Checks |
|---|---|
| `access` | Role/tab grant summary, missing user mapping, empty visible menus |
| `login` | Locked account, failed attempts, inactive user |
| `workflows` | Open or aged change requests, missing approvers |
| `uploads` | Stuck or expired jobs, invalid/unprocessed counts, staging orphans |
| `leave` | Negative balances, missing leave-type names |
| `fields` | Empty catalog, malformed validation-rule JSON |
| `settings` | Break-glass allowlist of customer settings |
| `menu` | Menu XML health and hierarchy mismatches |
| `my-details` | Pending vs live on record-registry sections; lookup orphans |

My Details is one pack among the others.

## Extensibility

- New feature support = new `DiagnosticPack` plus deep links to existing or new ops screens.
- Prefer packs that wrap existing typed `@hrms/db` helpers over raw SQL.
- Do not fork a second tracer per module.
- Pack changes should cite a real incident class they catch.

## Safety

- Read-only checks only.
- Evidence row and time caps.
- Employer-scoped queries.
- Feature filter never widens auth (`Backstage.Employers`).
- No auto-generated packs from FK graphs, no estate-wide scans, no LLM root-cause essays in v1.

## Placement

- Engine: `packages/hrms-db/src/diagnostics/`
- UI: `apps/backstage/features/employer/incident-trace/`
- Route: `/employers/[employerId]/incident-trace`
