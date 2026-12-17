---
confidence: high
last-analyzed: 2026-12-16
menu: Reports & Analytics
submenu: Manage Reports
---

# Manage Reports

## Overview

Someone already saved a custom extract from **Report Builder** or **Report Designer** — a leave ledger, a recruitment dump, a Time & Attendance grid. An HR user (or an administrator reporting across organisations) now needs to retire it, rename it, move it to another role section or category, or pause the auto-email schedule that fires from that save. They open **Reports & Analytics → Manage Reports**. Role tabs appear first: an administrator sees Employee, Manager, Administrator, HR, plus any extra defined roles; everyone else sees only their own role type. Tab labels keep Access Rights casing (`HR`, `RecruitmentAdmin`); the lookup keys stay uppercase. They pick a report type (Recruitment, Employee Information, Time & Attendance, Leave — only types that already have at least one saved row), and the grid lists those definitions. From there they tick rows and delete (after a confirm), flip Pause/Resume Auto Send, or open edit to change the title, sections, and category. A title whose `ReportEmployerIds` lists more than one organisation is shown with a `(Global)` suffix. The Auto Send block on edit is a **read-only display** of a schedule that was created on the builder, not a place to rewrite recurrence.

Nothing on this page runs the extract. Running lives on **Static Reports** / **Traditional Reports**. Creating the definition and turning Auto Send on lives on **Report Builder** / **Report Designer**. This page owns the saved-row lifecycle after that.

**Who's involved:**

- **HR user / administrator** — lists, deletes, edits name/section/category, pauses or resumes auto-send. Row visibility is scoped by `UserRoles.GetUserRole()` (the session **role type**, not the tenant role name), `employerid`, and, for non-administrators, `CreatedBy` through `TUsers` / `TUserEmployee`.
- **Report author** — whoever inserted the `TCustomReports` row on the builder. Not this screen.
- **Global-access user** — can switch organisation via `ucGlobalAccessEmployer`; changing org redirects back to this page.
- **Scheduler process** — `ReportNotificationsHelper.ProcessReportNotifications` calls `ReportDAL.CreateReportForExecution` (`USP_ReportBuilderScheduler`, which keeps only `IsEnable = 1` and `IsDeleted = 0`) and then emails due rows. Pause here sets `TReportBuilderRecurranceSchedule.IsEnable = 0`, so that job skips the row.

The left-nav item **Manage Reports** is MenuId **57**. On DEV (queried 2026-12-16) `TMenuDetails.NavigateURL` is `~/HRM/Reports/DeleteReports.aspx` and `PageName` is `DeleteReports.aspx` — that is the page this guide documents. A sibling item **Report Center** (MenuId **1410**) opens `~/HRM/Reports_React/ReportCenter.aspx`, a parity rewrite of the same operations (list, delete, pause/resume, edit) over `/api/reports/*`. That React host is **not** this menu item.

There is **no** `llm-wiki/domain` lifecycle page for Manage Reports. Table catalog rows live in `llm-wiki/reference/tables/hrms.md`. SourceCode `migration.md` is the canonical note that both menu entries stay live, and that the React host names itself **Report Center**, not Manage Reports. `docs/SystemModels/SystemModel-2/` does not cover this feature.

## Workflow

```mermaid
flowchart TD
  Nav["Reports and Analytics"] --> Page["DeleteReports.aspx\nmenu Manage Reports 57"]
  Page --> Tabs["Role tabs\nadmin gets 4 plus extra RoleNames"]
  Tabs --> Count["ReportDAL.GetReportCountForDelete"]
  Count --> CountSP["SP_RPT_ReportCountForDelete"]
  CountSP --> Types["Visible report types 1 to 4"]
  Types --> Pick["Pick type then BindReports"]
  Pick --> List["ReportBLL.GetCustomReportsForDelete"]
  List --> ListSP["USP_ReportBuilderScheduler_List"]
  ListSP --> Grid["grdEditReports"]
  Grid --> Del["btnDeleteReport_Click"]
  Del --> DelBLL["ReportBLL.DeleteCustomReports"]
  DelBLL --> DelSP["SP_RPT_DelCustomReports"]
  DelSP --> SoftDel["TCustomReports.IsDeleted = 1\nand matching schedule"]
  Grid --> Pause["chkPauseResume_CheckedChanged"]
  Pause --> PauseBLL["ReportBLL.UpdateResumePauseReportScheduler"]
  PauseBLL --> PauseSP["SP_UpdateReportBuilderScheduler"]
  PauseSP --> Enable["TReportBuilderRecurranceSchedule.IsEnable"]
  Grid --> Edit["grdEditReports_EditClick"]
  Edit --> Load["ReportDAL.GetCustomReportsSchedulerConfigByTransId"]
  Load --> LoadSP["USP_ReportBuilderScheduler_List single Transid"]
  LoadSP --> Form["Title section category\nread-only Auto Send block"]
  Form --> Save["btnEditReport_Click"]
  Save --> Upd["ReportBLL.UpdateCustomReport"]
  Upd --> UpdSP["SP_RPT_UpdCustomReportsByid"]
  UpdSP --> Replace["Soft-delete old rows\ninsert per section"]
```

This page is WebForms postback (no Node `/api/reports` call). The React bundle in `Reports_React` is the **Report Center** sibling, not this URL.

## Request journey

Three writes live on this screen. Listing is a SELECT. Delete, pause/resume, and edit are the terminal writes.

### HR user — delete a saved report

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as DeleteReports.aspx
  participant App as ReportBLL / ReportDAL
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user ticks saved rows and clicks Delete
  User->>UI: select rows then Delete
  UI->>UI: IsRecordSelected then alertify confirm
  UI->>App: btnDeleteReport_Click then ReportBLL.DeleteCustomReports
  App->>SP: SP_RPT_DelCustomReports
  SP->>DB: UPDATE TCustomReports IsDeleted 1 by title and category
  SP->>DB: UPDATE TReportBuilderRecurranceSchedule IsDeleted 1
  App->>UI: success toast and rebind grid
  Note over User,DB: End - definition and its schedule are soft-deleted
```

### HR user — pause or resume auto-send

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as DeleteReports.aspx
  participant App as ReportBLL / ReportDAL
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user flips Pause Resume Auto Send on a grid row
  User->>UI: chkPauseResume_CheckedChanged
  UI->>App: ReportBLL.UpdateResumePauseReportScheduler
  App->>SP: SP_UpdateReportBuilderScheduler
  SP->>DB: UPDATE TReportBuilderRecurranceSchedule IsEnable and UpdateBy
  App->>UI: Scheduler Paused or Resumed Successfully
  Note over User,DB: End - schedule enable flag flipped, list join still hides paused rows
```

### HR user — edit name, section, or category

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as DeleteReports.aspx
  participant App as ReportBLL / ReportDAL
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens the pencil and clicks Update
  User->>UI: grdEditReports_EditClick
  UI->>App: ReportDAL.GetCustomReportsSchedulerConfigByTransId
  App->>SP: USP_ReportBuilderScheduler_List with Transid
  SP->>DB: SELECT report row plus distinct sections
  User->>UI: title, sections, category then btnEditReport_Click
  UI->>App: ReportBLL.UpdateCustomReport
  App->>SP: SP_RPT_UpdCustomReportsByid
  alt duplicate title in that category
    SP-->>App: ErrorCode 1
    App->>UI: warning toast Report Name Already Exists
  else unique title
    SP->>DB: soft-delete old TCustomReports rows
    SP->>DB: INSERT one TCustomReports row per Split section
    SP->>DB: copy schedule onto the new Transid values
    App->>UI: success toast and rebind
  end
  Note over User,DB: End - new definition rows exist, Auto Send fields were not written from this form
```

## Entry points

DEV `TMenuDetails` (2026-12-16): MenuId **57** `Manage Reports` → `~/HRM/Reports/DeleteReports.aspx`. MenuId **1410** `Report Center` → `~/HRM/Reports_React/ReportCenter.aspx`. The filename `DeleteReports.aspx` is the live Manage Reports URL; the page title is `"Manage Reports"`. Do not follow `Reports_React/ReportCenter.aspx` for this sidebar item.

| UI page / API | Purpose |
|---|---|
| `HRMS.Web/HRMS.Web/HRM/Reports/DeleteReports.aspx` | **This feature.** WebForms manager. MenuId 57. Role tabs, type dropdown, grid delete / pause / edit. |
| `HRMS.Web/HRMS.Web/HRM/Reports/DeleteReports.aspx.cs` | Code-behind: tab set, count, list, delete, pause, edit. Compiled in `HRMS.Web.csproj`. |
| `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs` | Thin BLL over `ReportDAL` for delete, list, count, update, pause. |
| `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs` | Stored-procedure calls (Enterprise Library). |
| `HRMS.Web/HRMS.Web/HRM/Reports/ucReportSchedulerRecurrences.ascx` | Read-only Auto Send block on edit when `IsEnable` is present. Not saved from this page. |
| `HRMS.Web/HRMS.Web/HRM/Reports_React/ReportCenter.aspx` | **Not this menu item.** Sibling **Report Center**. Hosts `reportcenter.js` / `main-reportcenter.tsx`. Same SPs via Node `/api/reports/*`. |

This page has **no** tab-permission logic (`ShowHideTabControls`). Role tabs come from `populateReportsList` / `UserRoles.IsUserInAdminRole()`, not from `TTabDetails`. `BindManageTabStrip` (`DeleteReports.aspx.cs:438`) sets each tab's display text through `GetRoleTabDisplayName` (`:453`) so labels stay `HR` / `RecruitmentAdmin` instead of CSS-capitalized lowercase.

## Code → database call chain

This page is Enterprise Library `GetStoredProcCommand` from `ReportDAL` — no `HttpClient` to Node. Pause writes `objScheduler.EmployerId = intModifiedBy` (`DeleteReports.aspx.cs:146`, the logged-in **employee** id) into `SP_UpdateReportBuilderScheduler.@P_EmployerId`, which the procedure stores in `UpdateBy`.

### Shared manager (`DeleteReports.aspx`)

| Entry | BLL / DAL | Stored procedure |
|---|---|---|
| `Page_Load` `DeleteReports.aspx.cs:92` | `CommonBLL.AuditTrail` + `populateReportsList` `:518` | no SP for the tab skeleton; `UserRoles.GetUserRole()` is `LoggedInEmployee.UserRoleType` (`Common.cs:791`) |
| `populateEditSection` `:492` | `ReportBLL.GetReportCategoryName` `ReportBLL.cs:70` → `ReportDAL.GetReportCategoryName` `ReportDAL.cs:73` | `SP_GetReportCategories` |
| `populateEditSection` `:496` | `CommonBLL.GetDefinedRoles` `CommonBLL.cs:643` → `RoleManagementDAL.GetDefinedRoles` `RoleManagementDAL.cs:31` | `SP_AdminRoleM_GetRoles` (`DBConstant.SP_GetRoles`) |
| `showReportCategories` `:560` | `ReportDAL.GetReportCountForDelete` `ReportDAL.cs:1529` | `SP_RPT_ReportCountForDelete` |
| `BindReports` `:578` | `ReportBLL.GetCustomReportsForDelete` `ReportBLL.cs:184` → `ReportDAL.GetCustomReportsForDelete` `ReportDAL.cs:1517` | `USP_ReportBuilderScheduler_List` (list mode: `Section`, `Categoryid`, `EmployerId`, `UserRole`) |
| `btnDeleteReport_Click` `:189` | `ReportBLL.DeleteCustomReports` `ReportBLL.cs:180` → `ReportDAL.DeleteCustomReports` `ReportDAL.cs:1484` | `SP_RPT_DelCustomReports` |
| `chkPauseResume_CheckedChanged` `:133` | `ReportBLL.UpdateResumePauseReportScheduler` `ReportBLL.cs:102` → `ReportDAL.UpdateResumePauseReportScheduler` `ReportDAL.cs:1648` | `SP_UpdateReportBuilderScheduler` |
| `grdEditReports_EditClick` `:257` | `ReportDAL.GetCustomReportsSchedulerConfigByTransId` `ReportDAL.cs:1727` (DAL, not BLL) | `USP_ReportBuilderScheduler_List` (single-record mode: `EmployerId`, `TransId`, `UserRole`) |
| `btnEditReport_Click` `:218` | `ReportBLL.UpdateCustomReport` `ReportBLL.cs:196` → `ReportDAL.UpdateCustomReport` `ReportDAL.cs:1493` | `SP_RPT_UpdCustomReportsByid` |

`DBConstant.SP_GetCustomReportsForDelete` (`"SP_RPT_GetCustomReportsForDelete"`) is **not** the live list call. `BindReports` comments out `GetCustomReportsForDeleteOld`; the live method executes `USP_ReportBuilderScheduler_List`. `ReportBLL.GetCustomReportsByTransId` / `SP_RPT_GetCustomReportsByid` is also unused by this page — edit-load goes through the scheduler-list proc so it can return the Auto Send columns.

Grid export (Excel / PDF / Word) is client-side Telerik export of the already-bound table. No extra SP. `grdEditReports_ItemDataBound` (`DeleteReports.aspx.cs:374`) appends ` (Global)` when `ReportEmployerIds` splits to more than one id. Activity log ids are `ActivityDescription.ManageReports = 387` on load, plus `DeleteReport` / `EditReports` on those writes.

### Sibling page only — Report Center (`Reports_React/ReportCenter.aspx`)

Not reached from **Manage Reports** in the sidebar. `useReportCenter` POSTs the same stored procedures through Node. Keep that mapping if you are on Report Center; it does not run when the URL is `/HRM/Reports/DeleteReports.aspx`.

| React caller | Node | Stored procedure |
|---|---|---|
| `getReportCountForDelete` `report-center.ts:31` | `GET /api/reports/getReportCountForDel` | `SP_RPT_ReportCountForDelete` |
| `getScheduledReportsList` `report-center.ts:13` | `GET /api/reports/getScheduledReportsList` | `USP_ReportBuilderScheduler_List` |
| `getScheduledReportConfig` `report-center.ts:42` | `GET /api/reports/getScheduledReportByTransId` | `USP_ReportBuilderScheduler_List` |
| `deleteScheduledReport` `report-center.ts:80` | `DELETE /api/reports/getDelCustomReports` | `SP_RPT_DelCustomReports` |
| `toggleReportScheduleEnable` `report-center.ts:61` | `PUT /api/reports/updateReportScheduleEnable` | `SP_UpdateReportBuilderScheduler` |
| `updateScheduledReport` `report-center.ts:103` | `PUT /api/reports/updateCustomReportsById` | `SP_RPT_UpdCustomReportsByid` |
| `getReportSections` `save-report.ts:30` | `GET /api/entity/getRoles` | `SP_AdminRoleM_GetRoles` |
| `getReportCategories` `save-report.ts:56` | `GET /api/reports/getReportCategories` | `SP_GetReportCategories` |
| `getOrganizations` `lookups.ts:68` | `GET /api/dashBoard/GetGlobalAccessEmployerList` | global-access employer list (not this feature's tables) |

## API endpoints

**Manage Reports (`DeleteReports.aspx`) has no API layer.** List, delete, pause, and edit are WebForms postbacks (`btnDeleteReport_Click`, `chkPauseResume_CheckedChanged`, `btnEditReport_Click`). No `WebMethod` / `PageMethod` on this code-behind. There is no C# Web API controller for this page.

The Node routes below belong to **Report Center** (and other React report hosts), not this menu item. They hit the same procedures the WebForms page calls.

Mounted at `router.use("/api", …)` → `router.use('/reports', …)` (`app.js:31`, `routeIndex.js:103`). All require `Authorize`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/reports/getReportCountForDel` | `Employerid` int required, `UserRole` string required (query) | Category visibility per section | `Reports.js:140`, `validateRequestData.js:376`, `reportsDAL.js:2685` |
| GET | `/api/reports/getScheduledReportsList` | `Section`, `Categoryid`, `EmployerId`, `UserRole` (query; no express-validator case) | Grid rows + schedule columns | `Reports.js:152`, `reportsController.js:426`, `reportsDAL.js:2348` |
| GET | `/api/reports/getScheduledReportByTransId` | `EmployerId`, `Transid`, `UserRole` (query) | Edit-load report + sections | `Reports.js:153`, `reportsController.js:435`, `reportsDAL.js:2370` |
| DELETE | `/api/reports/getDelCustomReports` | `Transid` required, `LastModifyby` required, `EmployerId` required (body) | Soft-delete one `Transid` | `Reports.js:148`, `validateRequestData.js:124`, `reportsDAL.js:2182` |
| PUT | `/api/reports/updateReportScheduleEnable` | `ReportBuilderRecurranceId` numeric required, `EmployerId` required, `IsEnable` (body) | Pause/resume | `Reports.js:154`, `reportsController.js:444`, `reportsDAL.js:2393` |
| PUT | `/api/reports/updateCustomReportsById` | `Reportorigin`, `ReportTitle`, `Section`, `Categoryid`, `Query`, `Employerid`, `CreatedBy`, `Transid` all required (body) | Replace definition | `Reports.js:149`, `validateRequestData.js:388`, `reportsDAL.js:2701` |
| GET | `/api/reports/getReportCategories` | none | Category dropdown | `Reports.js:160`, `reportsController.js:416`, `reportsDAL.js:3049` |
| GET | `/api/entity/getRoles` | `employerId` (query) | Section dropdown = defined roles | `EntityRoutes.js:8`, `EntityController.js:24`, `GetRolesParamters.js:11` |

`GET /api/reports/getCustomReportsForDelete` (`Reports.js:125`) still executes the predecessor `SP_RPT_GetCustomReportsForDelete`. Neither `DeleteReports.aspx` nor `useReportCenter` calls it.

## Stored procedures & tables involved

No domain wiki page covers this feature. Catalog one-liners below cite `llm-wiki/reference/tables/hrms.md` where a row exists. `TReportBuilderRecurranceSchedule` is **absent** from that catalog.

The live list/edit-load procedure is `USP_ReportBuilderScheduler_List`. DEV's deployed definition (2026-12-16) matches the file: the schedule join still requires `IsEnable = 1`, and the result has `CategoryName`, not `CategoryDescription`. `SP_RPT_GetCustomReportsForDelete.sql` still exists on disk and is named in `DBConstant.cs`, but `DeleteReports.aspx` does not execute it.

| Object | File path | Purpose | Wiki |
|---|---|---|---|
| `TCustomReports` | `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql` | Saved report definition. Soft-deleted (`IsDeleted=1`). No FK declared. Baseline `Section` is `VARCHAR(20)`; DEV length is 100. | `llm-wiki/reference/tables/hrms.md` |
| `TReportCategories` | `…/TABLES/TReportCategories.sql` | Category lookup (1 Recruitment, 2 Employee Information, 3 Time & Attendance, 4 Leave). No FK declared. | same |
| `TReportBuilderRecurranceSchedule` | `…/DDL/TReportBuilderRecurranceSchedule.sql` | Auto-send recurrence keyed on `ReportBuilderRecurranceId` = report `Transid`. No FK declared. | — |
| `TRoles` | `…/TABLES/TRoles.sql` plus `DDL/70985_RoleType Add.sql` | Role master. Baseline CREATE has no `RoleType`; DEV has `RoleType VARCHAR(100)`. PK `RoleID`. | `hrms.md` |
| `TUsers` | `…/TABLES/TUsers.sql` | User accounts. Declared FK `RoleID` → `TRoles`. | `hrms.md` |
| `TUserEmployee` | `…/TABLES/TUserEmployee.sql` | Maps `UserID` to `EmployeeID` for the `CreatedBy` filter. No FK declared. | `hrms.md` |
| `TMenuDetails` / `TDynamicMenuHierarchy` | `…/TABLES/` + DML | Sidebar: Manage Reports 57 vs Report Center 1410. | `hrms.md` |
| `SP_RPT_ReportCountForDelete` | `…/STOREPROCEDURE/SP_RPT_ReportCountForDelete.sql` | `GROUP BY Section, Categoryid` of live `TCustomReports` | — |
| `USP_ReportBuilderScheduler_List` | `…/STOREPROCEDURE/USP_ReportBuilderScheduler_List.sql` | List and single-record SELECT joining report + enabled schedule + categories | — |
| `SP_RPT_DelCustomReports` | `…/STOREPROCEDURE/SP_RPT_DelCustomReports.sql` | Soft-delete matching title/category/employer reports and the schedule for that `Transid` | — |
| `SP_RPT_UpdCustomReportsByid` | `…/STOREPROCEDURE/SP_RPT_UpdCustomReportsByid.sql` | Duplicate-title check, then replace rows via `Split(Section)` and copy schedule | — |
| `SP_UpdateReportBuilderScheduler` | `…/STOREPROCEDURE/SP_UpdateReportBuilderScheduler.sql` | Pause path writes `IsEnable` + `UpdateBy` only | — |
| `SP_GetReportCategories` | `…/STOREPROCEDURE/SP_GetReportCategories.sql` | Enabled categories | — |
| `SP_AdminRoleM_GetRoles` | `…/STOREPROCEDURE/SP_AdminRoleM_GetRoles.sql` | Defined roles for section dropdown / admin extra tabs | — |
| `SP_RPT_GetCustomReportsForDelete` | `…/STOREPROCEDURE/SP_RPT_GetCustomReportsForDelete.sql` | **Not live** from this page. Predecessor of the list USP. Aliases `CategoryName` as `CategoryDescription`. | — |
| `SP_RPT_GetCustomReportsByid` | `…/STOREPROCEDURE/SP_RPT_GetCustomReportsByid.sql` | **Not live** from this page. Predecessor of single-record list USP. | — |

`llm-wiki/architecture/module-catalog.md` documents a **different** reporting engine (`OV_Rule_*` dashboard cards), not this manager.

## Table relationships

No domain `erDiagram` exists. Edges below are either declared FKs on `CREATE TABLE` or logical keys with **no FK declared**.

```mermaid
erDiagram
  TReportCategories ||--o{ TCustomReports : "Categoryid (no FK declared)"
  TCustomReports ||--o{ TReportBuilderRecurranceSchedule : "Transid to ReportBuilderRecurranceId (no FK declared)"
  TRoles ||--o{ TUsers : "RoleID FK"
  TUsers ||--o{ TUserEmployee : "UserID (no FK declared)"
  TRoles ||--o{ TCustomReports : "Section vs RoleName or RoleType filter (no FK declared)"
```

`TUserEmployee.EmployeeID` is the `TCustomReports.CreatedBy` used by `SP_RPT_ReportCountForDelete` (via `RoleName`) and by `USP_ReportBuilderScheduler_List` (via `RoleType`). Those two procedures do **not** resolve role the same way. `TReportBuilderRecurranceSchedule` has no declared FK to `TCustomReports`. Columns `CustomReportFromDate` / `CustomReportToDate` were added later (`HRMS-DATABASE/HRMS/DML/64176/DML - TReportBuilderRecurranceSchedule.sql`) and are selected by the list USP. `TRoles.RoleType` is added by `HRMS-DATABASE/HRMS/DDL/70985_RoleType Add.sql`, not by the baseline `CREATE TABLE`.

## Known gaps

- **Filename vs menu name.** Sidebar **Manage Reports** opens `DeleteReports.aspx`, not a page named ManageReports. Confirmed on DEV: MenuId 57 stays on that URL; MenuId 1410 is Report Center. `ReportCenter.aspx.cs` still comments that Manage Reports "should be repointed" to that URL; the live nav was **not** repointed.
- **Paused schedules disappear from the list.** `USP_ReportBuilderScheduler_List` LEFT JOINs the schedule with `AND RS.IsEnable = 1` (file and DEV definition). A paused row comes back with every schedule column NULL — same as "never scheduled". Next Run Date vanishes; the Auto Send block on edit vanishes because `IsEnable` is `DBNull`. The pause UPDATE itself still matches `ReportBuilderRecurranceId`, so Resume can flip the flag, but the rebound grid does not show the schedule until `IsEnable` is 1 again.
- **Category column name drift.** `grdEditReports` binds `DataField="CategoryDescription"` (`DeleteReports.aspx:259`). The predecessor `SP_RPT_GetCustomReportsForDelete` aliases `CategoryName` as `CategoryDescription`. The live list USP returns `CategoryName` only. DEV's procedure text has no `CategoryDescription`.
- **Role filter mismatch between count and list.** `SP_RPT_ReportCountForDelete` matches `TRoles.RoleName` for non-admins. `USP_ReportBuilderScheduler_List` matches `TRoles.RoleType`. A tenant whose role **name** differs from its **type** can see a type tab with an empty grid, or the reverse. Saved `TCustomReports.Section` is the RoleName chosen on the section dropdown.
- **Edit does not save the scheduler.** `btnEditReport_Click` writes only `TCustomReports` (via `SP_RPT_UpdCustomReportsByid`). Recurrence fields shown in `ucReportSchedulerRecurrences` are display-only (`DisabledDefaultTextBoxOnEdit` at `ucReportSchedulerRecurrences.ascx.cs:546`).
- **Delete fans out by title.** `SP_RPT_DelCustomReports` soft-deletes every live `TCustomReports` row with the same title + category + employer, not only the ticked `Transid`. The schedule update is keyed on that one `Transid`.
- **Pause stores the employee id in `UpdateBy`.** The page assigns the logged-in employee id to `ReportSchedular.EmployerId`. The procedure writes `@P_EmployerId` into `UpdateBy`, not into `EmployerId`.
- **No llm-wiki domain page.** `TReportBuilderRecurranceSchedule` is missing from `llm-wiki/reference/tables/hrms.md`. `module-catalog.md` "Reporting rule engine" is the dashboard `OV_Rule_*` family, not this manager.
- **SystemModel-2 does not name this page.** The checkout has no reporting workflow under `docs/SystemModels/SystemModel-2/`. `migration.md` still describes the old `ToLower()` tab labels; current `GetRoleTabDisplayName` no longer lowercases them.
- **Leftover Node list route.** `GET /api/reports/getCustomReportsForDelete` still runs `SP_RPT_GetCustomReportsForDelete`. Neither this page nor Report Center calls it.
- **Training `MANAGE_REPORTS` routes** (`HRM/Training/Reports.aspx`, Resource Allocation `RAReports.aspx`) are unrelated LMS/RA pages that reuse the constant name.

## Reference

Confidence is **high** for the menu URL and the WebForms delete/pause/edit call chain (`DeleteReports.aspx` → `ReportBLL` / `ReportDAL` → SPs). DEV `TMenuDetails` was re-read for MenuId 57 and 1410. Wiki catalog rows were reused, not rewritten. Report Center Node mappings were read from `reportsDAL.js` / `Reports.js` as the sibling rewrite of the same SPs.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Reports/DeleteReports.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/Reports/ucReportSchedulerRecurrences.ascx` (+ `.cs`)
- `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/CommonBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/RoleManagement/RoleManagementDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.Common/Common.cs` (`UserRoles.GetUserRole`)
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`ActivityDescription.ManageReports = 387`)
- `HRMS.Scheduler/HRMS.BusinessLayer.Scheduler/ReportNotificationsHelper.cs`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/ReportCenter.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/hooks/useReportCenter.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/apis/report-center.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/apis/save-report.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/apis/lookups.ts`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/Reports.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/reportsController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/reportsDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/EntityRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/EntityController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/Parameters/GetRolesParamters.js`
- `migration.md` (`tMenuDetails` Manage Reports → DeleteReports, Report Center → Reports_React/ReportCenter)

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (`TCustomReports`, `TReportCategories`, `TRoles`, `TUsers`, `TUserEmployee`, `TMenuDetails`, `TDynamicMenuHierarchy`)
- `llm-wiki/architecture/module-catalog.md` (does **not** cover this manager)
- DEV `TMenuDetails` MenuId 57 and 1410 (read-only, 2026-12-16)
- `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql`
- `HRMS-DATABASE/HRMS/TABLES/TReportCategories.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRoles.sql`
- `HRMS-DATABASE/HRMS/DDL/70985_RoleType Add.sql`
- `HRMS-DATABASE/HRMS/TABLES/TUsers.sql`
- `HRMS-DATABASE/HRMS/TABLES/TUserEmployee.sql`
- `HRMS-DATABASE/HRMS/DDL/TReportBuilderRecurranceSchedule.sql`
- `HRMS-DATABASE/HRMS/DML/64176/DML - TReportBuilderRecurranceSchedule.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RPT_ReportCountForDelete.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ReportBuilderScheduler_List.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RPT_DelCustomReports.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RPT_UpdCustomReportsByid.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateReportBuilderScheduler.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetReportCategories.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminRoleM_GetRoles.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RPT_GetCustomReportsForDelete.sql` (not live from this page)
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (Reports & Analytics → Manage Reports Value 57)
