---
name: sync-hrms-features
description: >-
  Compare Backstage's hand-kept HRMS feature lists (Customer Settings today)
  with the HRMS UI, API, and stored procedures, patch the Backstage catalog,
  and record settings Backstage cannot safely write as "not mirrored". Use when
  the user runs /sync-hrms-features, asks to sync Backstage Customer Settings
  with HRMS, or reports settings missing in Backstage.
disable-model-invocation: true
---

# sync-hrms-features

## Context

Backstage keeps hand-written copies of some HRMS features. When HRMS adds a
setting later, the copy drifts and operators see a different feature set
than HRMS does. This skill finds that drift and closes it.

Target `customer-settings` (the default) compares:

- **Backstage:** `packages/hrms-db/src/employer/settings/catalog.ts`
  (`CUSTOMER_SETTING_FIELDS`, `CUSTOMER_SETTING_CATEGORIES`,
  `CUSTOMER_SETTING_CATEGORY_IDS`) and
  `packages/hrms-db/src/employer/settings/not-mirrored.ts`.
- **HRMS UI:** `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerSetting/Components/CustomerSettingCategories/_constants.js`
  (`SETTING_KEYS` for tabs, groups, and order; `SETTING_MAPPINGS` for label,
  description, type, options, `enabledWhen`, min/max).
- **HRMS API:** `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employer/Settings/Handlers/UpdateSetupCustomerSetting.js`
  (`PROCEDURE_BY_TAB` and the per-tab `object` mapping UI keys to procedure
  parameters, with transforms such as `encryptSecret`).
- **HRMS DB:** `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_UPD_TCustomerSettings_*.sql`
  (each parameter's table and column, plus writes to other tables).

Backstage writes columns directly and never calls the HRMS procedures, so a
setting is only safe to mirror when the whole chain resolves (UI key, then
procedure parameter, then table and column) and the save has no side effects.

The drift script is deterministic and read-only. The agent makes the
judgment calls and edits the catalog.

This skill does **not** regenerate `/docs/guides` — use `/sync-hrms-docs` for
that.

## Arguments

Parse the text after `/sync-hrms-features` (`$ARGUMENTS` when the host
expands it):

| Token | Meaning |
|---|---|
| a target name | Drift target. Default `customer-settings`. Only `customer-settings` exists today |
| `--source <path>` | HRMS SourceCode root (default `d:\TDG HRMS\SourceCode`, or `HRMS_SOURCE_ROOT`) |
| `--db <path>` | TDG HRMS DB root (default `d:\TDG HRMS DB`, or `HRMS_DB_ROOT`) |

Unknown flags or targets: stop and report.

## Steps

1. **Run the drift script** from the hrms repo root, passing through any
   `--source` / `--db`:

   ```bash
   npm run sync:drift --workspace=@hrms/db -- customer-settings --json "$TEMP/cs-drift.json"
   ```

   Read the markdown summary, then the JSON for details. Each `missing`
   entry carries `tab`, `group`, `after` (the key it follows in HRMS order),
   `procedure`, `param`, `column`, `proposed`, a ready-to-paste `snippet`,
   and `flags`.

2. **Missing, no blocking flags:** add the field to `catalog.ts`
   (`CUSTOMER_SETTING_FIELDS`, using the `snippet` and the existing helpers
   `boolField` / `selectField` / `numberField` / `textField` / `jsonField` /
   `tneBool`) and the key to the matching category `keys` and `group.keys`
   right after `after`. `noApiParam` plus `columnFromProcedureParam:*` means
   HRMS's API never sends the key even though the procedure has the
   parameter. Mirror it, and report it as a likely HRMS bug.

3. **Missing with a blocking flag:** add an entry to
   `CUSTOMER_SETTINGS_NOT_MIRRORED` in `not-mirrored.ts` with
   `{ key, label, category, reason }`. Do **not** add it to the catalog.
   Blocking flags:
   - `sideEffect:*`: the save writes another table, runs an `EXEC`, or
     updates rows beyond the employer row.
   - `apiTransform:encryptSecret`, or any transform Backstage cannot
     reproduce exactly.
   - `apiOverride` / `apiLogic:<tab>`: the API rewrites or validates the
     value before saving.
   - `complexType:*`, `component:*`: a custom editor or multi-select
     Backstage has no control for.
   - `column:unmapped` / `column:ambiguous`: never guess a column.
   The reason must be concrete and operator-readable. Name the table or
   behavior (for example "Saving also writes an audit row to
   TCustomerSettingsEmployeeTagAudit."). The reason shows in the Backstage
   tooltip.

4. **Changed:** update `label`, `description`, `options`, `trueLabel` /
   `falseLabel`, `enabledWhen`, `min` / `max`, category, and group to match
   HRMS. Re-point `column` or `table` only when the procedure proves it.

5. **Stale:**
   - Remove a catalog key only when it is gone from both the HRMS UI and
     the API. Check git history or the DB repo to understand why.
   - If the column still exists in `TCustomerSettings`, and procedures or
     HRMS code still read it with no Customer Settings screen, keep it. Add
     it to `CUSTOMER_SETTINGS_BACKSTAGE_ONLY` with a reason instead.
   - Remove stale `not-mirrored.ts` or Backstage-only entries.

6. **New tabs:** add the id to `CUSTOMER_SETTING_CATEGORY_IDS` and a
   category entry in HRMS order. `z.enum` in `mutations.ts` follows
   automatically. If no field on the tab can be mirrored, add the tab to
   `CUSTOMER_SETTING_TABS_NOT_MIRRORED` instead, with a reason.

7. **Validate:**

   ```bash
   npm run test --workspace=@hrms/db
   npm run test --workspace=apps/backstage
   npm run lint --workspace=@hrms/db
   npm run lint --workspace=apps/backstage
   ```

8. **Re-run with `--check`:**

   ```bash
   npm run sync:drift --workspace=@hrms/db -- customer-settings --check
   ```

   The run is done when it exits 0 (no unexplained missing, changed, stale,
   or new-tab drift). `unresolved` and `sideEffects` are informational once
   every key they mention is mirrored or listed as not mirrored.

9. **Do not commit.**

## Output

Report in this order:

1. Drift before and after (counts from the first run and the `--check` run).
2. Settings added to Backstage, by category.
3. Settings and tabs marked not mirrored, each with its reason.
4. Changed attributes that were aligned.
5. Stale keys removed or kept as Backstage-only, with reasons.
6. Suspected HRMS bugs. For example, a key the HRMS UI shows that the API
   never sends to the procedure.
7. Test and lint results, and a reminder that nothing was committed.

## Hard rules

- Read-only against the HRMS repos (`TDG HRMS\SourceCode`, `TDG HRMS DB`) and
  every database. Never edit HRMS code from this skill.
- Never invent a column. If the procedure does not map the parameter, the
  setting is not mirrored.
- Never mirror a setting whose save has side effects Backstage would skip.
- Do not edit generated files or the drift script's output format to make
  `--check` pass.

## Adding a target

A target is another hand-kept Backstage list that copies an HRMS feature
(for example, licensed modules).

1. Add `packages/hrms-db/src/sync/<target>/` with extractors for each HRMS
   source and a `diff.ts` that returns a report with a
   `hasUnexplainedDrift`-style predicate. Reuse `sync/sources.ts` (it
   decodes UTF-16 SQL) and `sync/js-ast.ts`. Add colocated fixture tests.
2. Add a run and render function, and an entry in `TARGETS` in
   `packages/hrms-db/scripts/sync-drift.ts`.
3. If the target needs one, add an explicit "not mirrored" list next to
   the Backstage catalog, and show it in the Backstage screen.
4. Add a `## Target: <name>` section to **this skill** that covers how to
   apply each report section.
