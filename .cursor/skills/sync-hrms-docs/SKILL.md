---
name: sync-hrms-docs
description: >-
  Keep Backstage /docs/guides in sync with classic HRMS. Diff SourceCode (and
  optionally DB) since the last run, or inventory the left-nav for missing/stale
  guides, then regenerate via /document-feature. Formerly /update-hrms-guides.
  Use when the user runs /sync-hrms-docs or /update-hrms-guides, or asks to sync
  HRMS implementation with Backstage docs. Bare invocation regenerates all
  catalog leaves; a positional parent menu syncs all its submenus; a positional
  leaf name syncs that one feature.
disable-model-invocation: true
---

# sync-hrms-docs

## Context

Backstage feature guides live at `apps/backstage/content/guides/<menu-folder>/<slug>.md`
and are served under `/docs/guides/...`. Each guide is produced by
`/document-feature` (`.cursor/commands/document-feature.md`) from classic HRMS
SourceCode + TDG HRMS DB.

This skill is the **orchestrator** for “HRMS implementation changed → refresh
Backstage docs.” It replaces `/update-hrms-guides` (same inventory path; also
supports change-driven `--since`).

Two selection modes (combine carefully — see queue rules):

1. **Change-driven (`--since`)** — git-diff SourceCode (and optionally DB), map
   changed paths to existing guides/flows/proc pages, queue only impacted docs.
2. **Inventory** — build the expected left-nav feature list, diff against guides
   on disk, queue missing then stale (the former `/update-hrms-guides` behavior).

Then, for each selected leaf:

3. Run the **same procedure as `/document-feature`** (do not invent a second
   guide format).
4. Optionally refresh linked stored-procedure pages and/or flow pages.
5. Report coverage; do not commit.

Sibling workflows (do **not** fold them in unless the user asked):

| Slash / skill | Owns |
|---|---|
| `/document-feature <name>` | One guide body |
| `/explain-stored-procedure` | `content/database/...` pages |
| `/create-flows` | `content/flows/...` pages |
| `/track-db-updates` | SQL changelog + wiki claim patches |
| `/sync-llm-wiki` | Byte-copy of DB `llm-wiki/` |
| `/sync-hrms-features` | Customer Settings catalog mirrors — **not** guides |

## Arguments

Parse the text after `/sync-hrms-docs` (`$ARGUMENTS` when the host expands it).
Also accept the legacy name `/update-hrms-guides` with the same flags.

| Token | Meaning | Default |
|---|---|---|
| `<name>` (positional, optional) | Parent **menu** (category) or leaf **feature**. Parent menu → all its submenus. Leaf → that one guide. Case-insensitive match against the catalog (e.g. `Employee Management`, `Search Employee`) | all leaves |
| `--dry-run` | Inventory / map + queue only; write no docs | off |
| `--since <ref\|ISO>` | Change-driven baseline: git ref, ISO date, or `state` (last cursor SHA). Enables change-driven mode | off (inventory mode) |
| `--source <path>` | HRMS SourceCode root | `d:\TDG HRMS\SourceCode` or `HRMS_SOURCE_ROOT` |
| `--db <path>` | TDG HRMS DB root | `d:\TDG HRMS DB` or `HRMS_DB_ROOT` |
| `--include-db` | With `--since`, also map `HRMS-DATABASE` SQL delta → guides/procs | off |
| `--missing-only` | Inventory mode: only features with no current guide | off |
| `--stale-days <N>` | Inventory mode: treat `last-analyzed` older than N days as stale | `30` |
| `--menu <name>` | Same scope as a positional parent menu: all leaves under that top-level category (exact catalog heading, e.g. `Leave & Attendance`) | all menus |
| `--limit <N>` | Max guides to regenerate this run (`0` = no cap) | `0` |
| `--with-procs` | After each regenerated guide, refresh SP pages named in **Stored procedures & tables involved** via `/explain-stored-procedure` | off |
| `--with-flows` | After each regenerated guide, if a matching `content/flows/<slug>.md` exists (or the feature is clearly React+Node), refresh via `/create-flows` | off |
| `--full` | Inventory mode: ignore freshness; queue every leaf not blocked by a pending proposal (still respects `--limit` and `--menu`) | off |

Unknown flags: stop and report. `--menu` with a label not in
`apps/backstage/lib/feature-menu.ts` `MENU_ORDER`: stop and list valid menus.
`--since` together with `--full` or `--missing-only`: stop and ask which mode.

### Positional `<name>` / `--menu` resolution

Resolve case-insensitively against the **HRMS feature catalog** below. Prefer
exact catalog spelling in reports.

1. **Parent menu (category)** — `<name>` or `--menu` matches a catalog
   `###` heading:
   - Heading has submenu bullets → queue **every** leaf under that menu.
   - Heading is a single leaf (e.g. `My Details`, `Home`) → queue that one
     leaf.
2. **Leaf feature** — `<name>` matches a submenu bullet (or a menu-only leaf)
   and is **not** a parent-menu heading → queue that one leaf.
3. **Prefer menu over leaf** when the same string is both a catalog heading
   and a submenu elsewhere (rare): treat it as the parent menu and sync all
   of its leaves.
4. **Ambiguous leaf** titles that appear under multiple menus
   (`Notifications`, `Reports`, `Dashboard`, `Report`, `Employee Assessments`,
   …) and are **not** a parent-menu heading: if `--menu` / a positional parent
   is absent, stop and list matching `menu / submenu` pairs; if a menu scope
   is set, resolve uniquely under that menu.
5. **Positional + `--menu` together:**
   - Positional parent menu must equal `--menu` (same category); otherwise stop.
   - Positional leaf must belong under `--menu`; otherwise stop.
6. Unknown name: stop and point at the catalog (do not invent a leaf).
7. With `--since`: keep change-driven mode, but only queue the resolved
   leaf/leaves when `impacted` (report “not impacted” for the rest; write no
   guide for non-impacted).
8. No positional name and no `--menu`: process **all** expected leaves
   (subject to inventory freshness flags and `--limit`).

## Mode A — Change-driven (`--since` present)

1. Resolve baseline:
   - `state` or omitted value after `--since` with bare flag → read
     `apps/backstage/.hrms-docs-sync-state.json` `sourceCommit` (and `dbCommit`
     when `--include-db`). If missing, stop and ask for an explicit ref.
   - Otherwise use the git ref or parse as a date (`git log --until`).
2. From `--source`, run `git diff --name-only <baseline>..HEAD` (SourceCode).
   Focus on paths under `HRMS.Web`, `HRMS.Shared`, `HRMS.CoreAPI`,
   `HRMS.*.DAL`, `HRMS.*.BLL`, and `*_React/`.
3. If `--include-db`, same for `--db` under `HRMS-DATABASE/`.
4. **Map** changed files to Backstage docs:
   - Guides: `## Reference` path cites; path heuristics
     (`HRM/<Module>/`, API `Features/<Domain>/<Feature>/`, kebab menu/slug).
   - Flows: slug overlap with guide or React feature folder.
   - Procs: SP names in the SQL delta or in regenerated guide tables.
5. Classify mapped leaves:

| Status | Meaning |
|---|---|
| `impacted` | Code/SQL delta touches this guide (or flow/proc) |
| `unmapped` | Changed path with no matching guide — report only |
| `blocked` | Pending in-app proposal for that slug |
| `orphan-hint` | Guide cites a path deleted in the delta — report only |

6. Queue: all non-blocked `impacted` guides (MENU_ORDER then submenu order),
   apply positional `<name>` / `--menu` scope (parent menu → all its leaves;
   leaf → one), then `--limit`.

## Mode B — Inventory (no `--since`)

### Inventory (source of truth for “all features”)

1. Build expected leaves from the **HRMS feature catalog** in this skill
   (skip `Platform` unless the user passed `--menu Platform`; Platform is
   docs-only, not a live left-nav module).
2. Validate against `apps/backstage/lib/feature-menu.ts` (`MENU_ORDER` /
   `SUBMENU_ORDER`). If they disagree, **`feature-menu.ts` wins for this
   run**, and update the skill catalog in the same session before continuing.
3. Derive expected paths with the same rules as `/document-feature`:
   - Folder: `menuToFolderSlug(menu)` (`Leave & Attendance` → `leave-and-attendance`).
   - Slug: kebab-case of the leaf title (`submenu` if present, else `menu`).
   - Current file: `apps/backstage/content/guides/<folder>/<slug>.md`.
4. Scan disk under `apps/backstage/content/guides/` (skip `_proposals/` and
   dated archive files under `<folder>/<slug>/<YYYY-MM-DD>.md`).
5. Read `apps/backstage/content/guides/_proposals/*.json` — any
   `"status": "pending"` whose `"slug"` equals `<folder>/<slug>` **blocks**
   regeneration for that leaf (same rule as `/document-feature`).
6. For each on-disk guide, read frontmatter `menu`, `submenu`, `last-analyzed`,
   `confidence`.

### Classify each expected leaf

| Status | Meaning |
|---|---|
| `missing` | No current `<folder>/<slug>.md` |
| `blocked` | Pending proposal for that slug |
| `fresh` | `last-analyzed` is valid `YYYY-MM-DD` and age ≤ `--stale-days` (ignored under `--full`) |
| `stale` | Missing/invalid `last-analyzed`, or age > `--stale-days` |
| `orphan` | On-disk guide whose `menu`/`submenu` is not in the expected inventory (report only; do not delete) |

Also note guides whose frontmatter `menu`/`submenu` disagree with the
path-derived leaf (taxonomy drift) — list under Known issues; still treat the
file as covering that path for missing/stale purposes.

### Build the inventory work queue

Order:

1. All `missing` (MENU_ORDER, then SUBMENU_ORDER within a menu).
2. Then `stale` (oldest `last-analyzed` first; missing date sorts first).
3. Under `--full`, queue every non-`blocked` leaf in menu order (missing and
   existing alike).
4. Under `--missing-only`, drop `stale` / fresh / full expansion.
5. Apply positional `<name>` / `--menu` scope:
   - Parent menu → keep every leaf under that category (drop other menus).
   - Leaf feature → keep only that resolved leaf.
   - Skip any `blocked` leaf in scope (report; do not abort the rest of a
     multi-leaf menu queue).
6. If neither positional name nor `--menu`: keep the full catalog queue.
7. Apply `--limit` (`0` = no cap).

Never regenerate `blocked` leaves. Never delete orphans.

## Regenerate (when not `--dry-run`)

For each queued leaf, in order:

1. Follow **`/document-feature`** (`.cursor/commands/document-feature.md`)
   end-to-end with the feature name = `submenu` if present, else `menu`
   (e.g. `Search Employee`, `My Details`). Keep its archive / proposal /
   section-order rules.
2. If the feature resolve step finds nothing plausible, record the leaf as
   `failed` with the reason; continue the queue (do not abort the whole run).
3. If `--with-procs`: after a successful write, extract procedure names from
   the new guide’s **Stored procedures & tables involved** table and, for each
   name, follow `/explain-stored-procedure`
   (`.cursor/commands/explain-stored-procedure.md`) (skip pages already current
   per that command’s rules). Cap at **15** proc pages per guide unless the
   user raised `--limit` and explicitly asked for more in the same message.
4. If `--with-flows`: when a `content/flows/<slug>.md` already exists for the
   leaf slug, or the guide’s entry points are clearly React + Node API, follow
   `/create-flows` (`.cursor/commands/create-flows.md`) for that feature name.
   Skip when the feature is WebForms-only with no Node API surface.
5. Do **not** commit or push.

State file (create/update if you touched any guide, or completed a `--since`
dry-run that resolved commits):
`apps/backstage/.hrms-docs-sync-state.json`

```json
{
  "lastRunAt": "<ISO-8601>",
  "args": "<normalized args>",
  "mode": "since|inventory",
  "sourceCommit": "<sha or null>",
  "dbCommit": "<sha or null>",
  "processed": ["<folder>/<slug>", "..."],
  "failed": [{ "slug": "<folder>/<slug>", "reason": "..." }],
  "remainingMissing": <number>,
  "remainingStale": <number>,
  "unmappedSample": ["<path>", "..."]
}
```

(Prefer this path over the legacy `.guides-update-state.json`. If only the
legacy file exists, migrate its useful fields on first write.)

## Output report (required)

Print, in order:

1. **Mode** — `since` (baseline SHA/date) or `inventory`.
2. **Coverage / delta summary**
   - Inventory: expected leaves, missing, stale, fresh, blocked, orphans; %
     with a current guide.
   - Since: changed file counts, impacted / unmapped / blocked counts.
3. **Queue** — leaves selected this run (status + path).
4. **Actions** — for each processed leaf: written path, archive path (if any),
   confidence, or `failed` reason. Under `--dry-run`, say what *would* run.
5. **Proc / flow follow-ups** — pages written/skipped when those flags are on;
   otherwise suggest pasteable `/explain-stored-procedure` / `/create-flows`
   for new/changed names from this run only.
6. **Unmapped** (since mode) — up to ~20 changed paths with no doc mapping
   (hint: may need a new `/document-feature` or taxonomy entry).
7. **Next invocation** — exact pasteable text. After a full catalog run,
   prefer menu-scoped, feature-scoped, or change-driven follow-ups, e.g.
   `/sync-hrms-docs "Employee Management"` or
   `/sync-hrms-docs "Search Employee"` or
   `/sync-hrms-docs --since state` or
   `/sync-hrms-docs --menu "Leave & Attendance" --missing-only`.
8. Reminder: nothing was committed; review diffs under
   `apps/backstage/content/guides/` (and `content/database/` / `content/flows/`
   when those flags ran).

## Hard constraints

- Docs only under `apps/backstage/content/guides/` (and `content/database/` /
  `content/flows/` when those flags are on). Never edit classic HRMS
  SourceCode or TDG HRMS DB from this skill.
- Do not invent guide structure — `/document-feature` is the sole guide format.
- Do not silently skip Known gaps; if a leaf cannot be mapped to code, mark
   `failed` and continue.
- Full inventory is allowed (default `--limit 0`). Still skip `blocked`
   leaves, continue on per-leaf `failed`, and do not commit.
- Do not call `/track-db-updates`, `/sync-llm-wiki`, or `/sync-hrms-features`
  unless the user asked for those in the same message.

## Examples

```text
/sync-hrms-docs
/sync-hrms-docs --dry-run
/sync-hrms-docs "Employee Management"
/sync-hrms-docs --menu "Leave & Attendance"
/sync-hrms-docs "Search Employee"
/sync-hrms-docs Notifications --menu "Leave & Attendance"
/sync-hrms-docs "My Details"
/sync-hrms-docs --since state --limit 5
/sync-hrms-docs --since HEAD~20 --limit 5
/sync-hrms-docs --since state --include-db --with-procs
/sync-hrms-docs --missing-only
/sync-hrms-docs --menu "Leave & Attendance" --stale-days 14 --with-procs
/sync-hrms-docs --full --limit 3
```

## HRMS feature catalog

Embedded copy of the left-nav leaves from
`apps/backstage/lib/feature-menu.ts`. Each `###` heading is a parent menu
(category). Bullets under it are submenu leaves (or the menu itself when
there are no children).

Use this list when no `<name>` / `--menu` is passed (all leaves), when a
parent menu scopes the run to every bullet under that heading, or when a
leaf name scopes to one guide.

**Drift:** if this catalog and `feature-menu.ts` disagree, `feature-menu.ts`
wins for the run — update this section in the same session.

`Platform` is omitted from the default “all” queue; include it only with
`--menu Platform`.

### Home

- Home

### Admin Configuration

- Add Organization
- Create Organization Structure
- View Organization Chart
- Sync Customer Credentials
- Access Right Management
- Confirmation Management
- Performance Management
- Workflow Group Setup
- Add Workflow
- Define Workflow
- Workflow Dashboard
- Attendance Management
- Add Questionnaire
- Set Interview Template
- Assign Question Template
- Email Template Builder
- Setup Masters
- Home Page Setup
- Policy Documents Setup
- Recruitment Management
- Setup & Config Change Tracker
- Separation Management
- Manage Scheduler
- Setup Employee Self Service
- Windows Login Setup
- Create New User
- Disable User
- Permission Setup
- Options Setup
- Policy Setup
- Advance Setup
- Reference Master Setup
- RA Permission Setup
- Conference Room Booking Options Setup
- Conference Room Booking Permission Setup
- Pre-Onboarding Configure Setup
- Training Options Setup
- Training Permission Setup
- Master Question Bank
- Customer Config
- Payroll Details
- Payroll Integration
- Setup Compensation
- Auto Compa-Ratio Configuration
- Setup Violations & Occurrence
- Charts Setup
- My Details Field Config
- Employee Information Configuration
- Doc Builder
- Menu Manager
- Visitor Management Configuration
- Messaging & Notifications
- GeoTracking
- Celebration Hub Settings
- HRMSLicense
- Email Notification Monitor
- Leave Management

### Customer License

- Customer License Dashboard
- Dashboard Insights Configuration

### Employee Management

- Employee Dashboard
- Bulk Profile Update
- Pre-Onboarding Candidate
- Employee Creation
- Search Employee
- Employee Bulk Update
- Bulk Document Import
- Background Verification
- Remote Location
- Compensation
- Removed Welcome Emails
- Offer Rolled Out
- Celebration Hub

### My Details

- My Details

### Leave & Attendance

- Notifications
- L&A Dashboard
- L&A Tasks
- Approval History

### Performance Assessment

- PMS Dashboard
- Notifications
- My Competency/KRA/Goal
- Employee Assessments
- Goal Setting
- Assessment Status
- Create Assessment Cycle
- Create Goal Period
- Assessment Report
- Normalization
- Appraisal Due
- 9-Box Grid
- Salary Recommendations
- 360° Feedback

### Confirmation Assessment

- Notifications
- Employee Assessments
- Confirmation Status
- Initiate Confirmation
- Confirmation Due

### Policy Documents

- Self Attestation

### Employee Self Service

- Employee Self Service

### Separation

- Notifications
- Separation Dashboard
- Separation Tasks

### Reports & Analytics

- Report Builder
- Static Reports
- Manage Reports
- Report Designer
- Traditional Reports
- Report Center

### Recruitment

- Notifications
- Recruitment Dashboard
- RRS Dashboard
- Sourcing Dashboard
- Shortlisting Dashboard
- Interview Dashboard
- Candidate Dashboard
- Candidate Referral
- Resume Bank
- Candidate Login Link
- Donor Information Setup

### Travel

- Travel Requests

### Expense & Reimbursement

- Expense Requests
- Expense Dashboard
- Petty Cash Management
- Report

### Advances

- Report
- Advance Requests

### Resource Allocation

- Manage Allocation
- Manage Access
- Shared Allocation
- Reports
- Lock Policy

### LMS

- Dashboard
- Trainings
- Manage TNI
- Manage Goal Setting
- Reports
- Calendar

### Conference Room Booking

- My Bookings
- Master Data
- Notifications

### TimePort

- Setup Master
- TimeSheet
- Report
- TimeSheet Approval
- TimeSheet Status
- TimeSheet Export

### Task Management

- Tasks
- Dashboard
- Projects Summary
- Resource Summary
- Configuration
- My Work
- Reports
- Stage Audit
- Stage Approvals
- Project Templates
- My Planner
- Notifications

### PayRoll

- Setup Masters
- Income Tax Declaration
- Report

### Survey

- Survey List
- Analytics
- My Participation

### AccessPoint

- Visitor

### ESS

- My Payslip

### Reward & Recognition

- Recognition Dashboard
- Give Recognition
- My Recognitions
- Social Feed
- Leaderboard
- Marketplace
- My Rewards
- Notifications
- Admin Console

### Asset Management

- Asset Management

### Client Onboarding

- Upload Files
- Import Management
- Config Manager
- Setup Data Management
- Plan Templates
- Client Plan Config
- Audit Trail
- Cross Client Dashboard
- Default Access Right Management
- Data Catalog

### Violations & Occurrence

- Violations & Occurrence

### Visitor Management

- Visitor Pass
- Check-In / Check-Out
- Visitor Dashboard
- Visitors Analytics & Reports
