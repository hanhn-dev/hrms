# Database updates

Living ledger of `HRMS-DATABASE` changes captured by `/track-db-updates`.
SQL in **TDG HRMS DB** is source of truth; this page is the delta since
each run so a knowledge refresh has a bounded input.

> Last run: 2026-12-09 04:54 UTC (`9af43fd22` on `QA`)

## Latest run — 2026-12-09

**Range:** `9d3e2a6a5` → `9af43fd22` (`QA`)
**SQL files:** 1896 added, 4 removed, 1042 modified (incl. 2 renames)
**Out of scope:** 187 non-object paths (changelog XML, pipelines, non-SQL)

1670 commits on `QA` since the previous track. `origin/QA` matches HEAD after fetch. No `--pull`. No uncommitted SQL under `HRMS-DATABASE/`. DB repo has no `llm-wiki/` source tree — patches are on the Backstage copy only.

In-scope set is far above the 80-file rule: new tables/UDTs/views and major new proc families are itemized; modified procedures are collapsed to counts plus wiki/feature-mapped reviews.

### HRMS

| Object | Type | Change | Knowledge |
|---|---|---|---|
| Alumni (`TAlumni*`, 17) | TABLE | added — portal account/profile/invitation/OTP/document/settings | patched `reference/tables/hrms.md`; subsystem in `architecture/module-catalog.md` |
| Feedback360 (`TPMS_Feedback360*`, 20) | TABLE | added — campaign/nomination/reviewer/submission/visibility | patched `reference/tables/hrms.md`; feature regen — `/document-feature 360° Feedback` if guide lags new tables |
| Profile completion (`TProfileCompletion*`, 8) | TABLE | added — settings/asks/pending/suppression/ledger | patched `reference/tables/hrms.md` |
| Workforce (`TWorkforce*`, 15) | TABLE | added — joiner tasks, library, templates, reminders | patched `reference/tables/hrms.md` |
| Communications (`TCommunication*`, 11) | TABLE | added — templates/recipients/attachments/placeholders | patched `reference/tables/hrms.md` |
| Data-catalog dims (`DPerson*`, `DUser*`, `DCandidate*`, `DRel*`, 14) | TABLE | added — identity/relation dimension + stage tables | patched `reference/tables/hrms.md` |
| `TPolicy`, `TPolicyEnforcement`, `TRule`, `TRuleChangeLog`, `TRestrictionType`, `TSchemaVersion`, `TRefreshLog` | TABLE | added — policy/rule/refresh scaffolding | patched `reference/tables/hrms.md` |
| Hive sync (`THrmstoHive*`, 3) | TABLE | added — staging / push history / job log | patched `reference/tables/hrms.md` |
| `TEmployeeGeoFence`, `TEmployeeReactivationHistory`, `TEmployeeDetail_SectionMinimum` (+ history), `TMobileCustIdOtp`, `TNotificationDescOverride`, `TRecruitmentCompanySetting`, `tDocSequenceNumberGenerator`, `TCOB_TemplateSectionMaster_History` | TABLE | added | patched `reference/tables/hrms.md` |
| `TBiometricDevice`, `TAttendanceSyncLog` | TABLE | modified (constraints/sync) — also backfilled into catalog (were missing) | patched `reference/tables/hrms.md`; attendance subsystem note in `module-catalog.md` |
| `POBCandidateBankDetails` (+ history) | TABLE | column `IsDefault` | reviewed — no claim change (column not in wiki prose) |
| `POBCandidateEducationDetails` (+ history) | TABLE | column `Grade` | reviewed — no claim change |
| `TEmployeeAttachment` | TABLE | `Comments` widened | reviewed — no claim change |
| `TMobileCustomer` | TABLE | `TaskManagementURL` added | reviewed — no claim change (catalog already says service URLs) |
| non-table scripts in `TABLES/` (`001_DDL_*`, `trg_rule_*`, 6) | TABLE path | DDL/trigger scripts misfiled under `TABLES/` | unmapped — not catalogued as tables |
| UDTs (13 added, 4 modified, 1 removed `UDT_AllowedGroupList`) | UDT | Feedback360 / workforce / geo / payroll / CMS TVPs | unmapped |
| HRMS DDL (224) | DDL | COB (~23), Celebration (~11), leave/attendance/policy/alumni/geo/hive/blacklist + other | unmapped (no new `TABLES/` for most DDL-only creates) |
| Functions (88 added, 34 modified) | FUNCTION | large leave/attendance/report/helper set | unmapped except wiki-mapped leave/attendance helpers reviewed — no domain claim change |
| `SP_PMS_*Feedback360*` (~62) | STOREPROCEDURE | added — 360 campaign/nomination/tasks/reports | reviewed — no wiki claim change vs existing 360 guide tables; feature regen if guide incomplete |
| `USP_COB_*` (~62) | STOREPROCEDURE | added — COB plan/baseline/section suite | unmapped |
| `USP_OT_*` / `USP_OTD_*` (~96) | STOREPROCEDURE | added — OT claim + org-clone/default-master helpers | unmapped |
| `USP_WM_*` (~57) | STOREPROCEDURE | added — workforce / chat workspace helpers | unmapped |
| `USP_LeaveRequest_*` (~35), `USP_LA_*` (~23), `USP_ClaimEventLeave_*` (~21) | STOREPROCEDURE | added — apply-leave new-look / WhatsApp / claim-event leave | feature regen — `/document-feature Leave Management`; `leave-lifecycle.md` still documents classic apply/approve path only |
| `SP_ProfileCompletion_*` (18), `USP_Alumni_*` / `USP_GET_Alumni*` / `USP_UPD_Alumni*` | STOREPROCEDURE | added | unmapped beyond table catalog / module-catalog |
| `USP_ASSET_*` (16), `SP_Celebration_*` (12), `SP_Geo_*` (12), `SP_AdminETB_*` (11), `SP_SEP_*` (8), `USP_BlacklistRegistry_*` (7), My Details / reports / mobile OTP batches | STOREPROCEDURE | added | feature regen Asset / Separation where cited; else unmapped |
| other new HRMS procs (~163 singles + misc groups) | STOREPROCEDURE | added | unmapped |
| `USP_OT_AR_Link_ReverseOT` | STOREPROCEDURE | removed | unmapped |
| `SP_InsertAttendanceDataWithMachineID` | STOREPROCEDURE | modified (QA punch fixes) | reviewed — no claim change (`attendance-lifecycle.md` already documents it); feature regen — `/document-feature Attendance` (guide still says file missing) |
| `SP_CM_ApproveWorkFlowRequest` | STOREPROCEDURE | modified (incl. leave-push outbox removal PRs) | reviewed — no claim change (wiki never documented RabbitMQ outbox; live dispatcher still unverified in `leave-lifecycle.md`) |
| 838 HRMS procedures modified | STOREPROCEDURE | bugfixes / tenant work across leave, attendance, workflow, PMS, My Details, reports | collapsed |
| Views (31 added, 7 modified) | VIEW | secure leave/attendance analytics + recruitment funnel + alumni eligible | unmapped |
| Indexes (20), Synonyms (20), Triggers (2 blacklist), SQL Agent jobs (13) | other | jobs include alumni invitation, leave draft cleanup, catalog watch, retirement reminder | unmapped |
| DML (328) | DML | menus, TFields, seeds for new subsystems | count-only (no documented lookup rename targeted) |

### HRMS-RewardNRecognition

| Object | Type | Change | Knowledge |
|---|---|---|---|
| 41 `TRnR*` / certificate / fulfillment / workflow tables | TABLE | added | unmapped — no `reference/tables/` mapping for this module folder |
| 2 UDTs, 4 DDL, 4 DML, 1 synonym | mixed | added | unmapped |

### HRMS_TRAVELNEXPENSE

| Object | Type | Change | Knowledge |
|---|---|---|---|
| DDL (43) | DDL | petty cash (~13), expense/travel/advance alters | unmapped — mostly no new `TABLES/` exports |
| Functions (2 added, 8 modified) | FUNCTION | T&E helpers | unmapped |
| New procs (73) | STOREPROCEDURE | petty cash / draft delete / travel reschedule / replenishment | unmapped |
| 103 procedures modified | STOREPROCEDURE | advances, expenses, notifications | collapsed — none cited in llm-wiki domain / data-schema / service-apis |
| Views (2 modified), synonyms (2), DML (10) | mixed | | unmapped / count-only |

### HRMS-CRBBOOKING

| Object | Type | Change | Knowledge |
|---|---|---|---|
| `TCONFBOOKING_REMINDERS` | TABLE | added | patched `reference/tables/crbbooking.md` |
| DDL (5), DML (1), synonyms (8) | mixed | | unmapped |
| 9 `Usp_CRB_*` added; 12 modified | STOREPROCEDURE | workflow/pending/series | unmapped |

### HRMS-SURVEY / HRMS-TRAINING / HRMS-RESOURCEALLOCATION / HRM-VMS

| Object | Type | Change | Knowledge |
|---|---|---|---|
| Survey: 1 SP added, 11 modified; 2 DDL; 1 synonym | mixed | | unmapped |
| Training: 1 SP modified; 2 DDL; 1 synonym | mixed | | unmapped |
| Resource allocation: 1 SP added, 2 modified; 1 DDL; 3 synonyms | mixed | | unmapped |
| VMS: 1 DML | DML | | count-only |

### Knowledge pages patched

- `content/llm-wiki/reference/tables/hrms.md` — +104 new table rows (Alumni, Feedback360, ProfileCompletion, Workforce, Communication, data-catalog dims, policy/rule, Hive, geo, etc.) plus backfill `TBiometricDevice` / `TAttendanceSyncLog`; count 1110 → 1216; `last-analyzed` 2026-12-09
- `content/llm-wiki/reference/tables/crbbooking.md` — added `TCONFBOOKING_REMINDERS`; count 10 → 11
- `content/llm-wiki/architecture/module-catalog.md` — object counts; note on `HRMS-RewardNRecognition`; subsystems for Feedback360, Alumni, Profile completion, Workforce, Communications, biometric attendance

Domain / `data-schema.md` / `service-apis.md`: no sentence-level contradictions requiring edits (leave apply still documents classic SPs; attendance already knows `SP_InsertAttendanceDataWithMachineID`).

### Needs a knowledge pass

- Unmapped module: entire `HRMS-RewardNRecognition/` (41 tables + UDTs) — needs catalog file + module-catalog row
- Unmapped: COB / Celebration / document-storage / policy-engine DDL-only tables still without `TABLES/` exports
- Unmapped: `USP_WM_*` chat vs workforce naming overlap; OT claim / org-clone suites; blacklist registry; Hive sync; internal communications procs
- Unmapped: secure analytics views (`vLeave*Secure`, `vAttendance*`, recruitment funnel)
- Feature regen: `/document-feature Attendance` — guide still claims `SP_InsertAttendanceDataWithMachineID` has no matching file
- Feature regen: `/document-feature Leave Management` — `USP_LeaveRequest_*`, `USP_LA_*`, `USP_ClaimEventLeave_*`, draft-delete job
- Feature regen: `/document-feature 360° Feedback` — confirm guide covers newly exported `TPMS_Feedback360*` / `SP_PMS_*Feedback360*` set
- Feature regen: `/document-feature Asset Management`, `/document-feature Separation Tasks`, `/document-feature My Details` (carry-forward from prior run where still open)

## Previous runs

### 2026-09-03

**Range:** `a804178e5` → `9d3e2a6a5` (`QA`) — 275 added, 0 removed, 293 modified; 101 out of scope. First run (baseline from `.llm-wiki-sync-state.json`). Patched license-insight tables, module-catalog counts, `attendance-lifecycle.md` for `SP_InsertAttendanceDataWithMachineID`. See git history of this file for the full itemized table from that run.
