---
confidence: high
last-analyzed: 2026-12-16
menu: Reports & Analytics
submenu: Static Reports
---

# Static Reports

## Overview

An employee, manager, HR user, or administrator needs a **named, already-saved extract** — not a blank builder. They open **Reports & Analytics → Static Reports**, land on a role tab (Employee is always first; extra tabs follow their `UserRole`), pick a canned report under Recruitment, Employee Information, Time & Attendance, or Leave, set the dates / active-inactive / people / business units that report asks for, and click **Grid View**. Rows land in a grid they can page, filter, and export to Excel, PDF, or Word. If the saved definition has aggregates, **Graph View** appears; **Report View** opens the same extract in a Telerik HTML5 viewer.

Nothing on this page inserts or updates a report definition. The list is `TCustomReports` rows that someone already saved (from **Report Builder** / **Report Designer**). Delete and pause live on **Manage Reports** / **Report Center**. The React sibling **Traditional Reports** is a parallel rewrite of this same runner; the left-nav item **Static Reports** still opens the WebForms page.

**Who's involved:**

- **Report consumer** — the logged-in user. Tab set comes from `UserRoles.GetReportUserRole()` (`UserRole` on the session). The Employee tab truncates results to the logged-in `empid` when that column is present.
- **Report author** — whoever saved the `TCustomReports` row (title, `reportorigin`, `Query`, filters, `Section` = role name, `Categoryid` 1–4). Not this screen.
- **Global-access user** — can switch organisation via `ucGlobalAccessEmployer`; changing org redirects back to this page.

There is no `llm-wiki/domain` lifecycle page for Static Reports. Table catalog rows live in `llm-wiki/reference/tables/hrms.md` (Backstage mirror; the DB repo has no `llm-wiki` folder). SourceCode `docs/SystemModels/SystemModel-2` is not in this workspace, so the live entry point is taken from `HRMS.Web.csproj` and `migration.md` (`tMenuDetails`).

## Workflow

```mermaid
flowchart TD
  Nav["Reports and Analytics"] --> Page["StaticReports.aspx menu Static Reports 56"]
  Page --> Tabs["Role tabs from UserRole Employee always first"]
  Tabs --> List["loadStaticReportMenu"]
  List --> Catalog["ReportDAL.GetCustomReports"]
  Catalog --> CatalogSP["SP_RPT_GetCustomReports"]
  CatalogSP --> Boxes["Four category lists Recruitment EI T and A Leave"]
  Boxes --> Pick["Click a canned title"]
  Pick --> Criteria["Dates Active Inactive employees BU as origin needs"]
  Criteria --> Go["btnGo_Click Grid View"]
  Go --> GetData["getdata"]
  GetData --> Origin{"reportorigin"}
  Origin -->|date-filtered| DateRun["ExecuteDateFilterReport"]
  Origin -->|no date filter| NonDate["executeNonDateFilterReports"]
  DateRun --> Runner["ReportDAL origin method or ReportBLL.ExecuteQuery"]
  NonDate --> Runner
  Runner --> SP["Named USP_Report or SP_RPT or ad-hoc SQL from Query"]
  SP --> Filter["filterReportDataAsPerSection"]
  Filter --> Grid["RadGridStaticReports"]
  Grid --> Export["Excel PDF Word"]
  Pick --> Viewer["Report View or Graph View"]
  Viewer --> Cache["ReportParameterCaching"]
  Cache --> Telerik["AdminReportBuilder or ProgGraph"]
```

This page is WebForms postback. It does not call Node `/api/reports`. That family belongs to **Traditional Reports** / **Report Designer**.

## Request journey

Two requests live on this screen. Grid View ends as a SELECT result in `RadGridStaticReports`. Report View / Graph View ends as a Telerik render of the same `Transid`.

### Report consumer — run a canned report in the grid

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as StaticReports.aspx
  participant App as ReportDAL / ReportBLL
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Static Reports and clicks a canned title then Grid View
  User->>UI: pick role tab
  UI->>App: loadStaticReportMenu GetCustomReports
  App->>SP: SP_RPT_GetCustomReports
  SP->>DB: SELECT TCustomReports for Section Categoryid Employerid
  User->>UI: pick title set dates people BU
  User->>UI: btnGo_Click
  UI->>App: getdata then origin runner
  alt named stored procedure for that reportorigin
    App->>SP: USP_Report or SP_RPT family
    SP->>DB: scoped SELECT projected by ParamList
  else Query is view SQL
    App->>SP: ReportBLL.ExecuteQuery plus encryption-key wrap
    SP->>DB: ad-hoc SELECT from TCustomReports.Query
  end
  App->>UI: DataTable after Employee-tab empid filter
  Note over User,DB: End - grid shows the extract the user can export
```

### Report consumer — Report View or Graph View

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as StaticReports.aspx
  participant App as ReportParameterCaching
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user clicks Report View or Graph View on a selected canned report
  User->>UI: btnReportView_Click or btnGraphView_Click
  UI->>App: cache ReportFilterParameters keyed transid employeeId
  UI->>UI: Telerik ReportSource AdminReportBuilder or ProgGraph
  App->>SP: same origin runner as Grid View inside the Telerik class
  SP->>DB: same SELECT as the grid path
  Note over User,DB: End - HTML5 viewer or graph shows the extract
```

Graph View is shown only when `TCustomReports.IsAggreagateApplied` is `Y` (`StaticReports.aspx.cs:1975`). AdminReportBuilder is the Telerik Reporting class; it is not the Report Builder sidebar page. The cache entry lives 1800 seconds (`ReportParameterCaching.cs:34`).

## Entry points

`migration.md` records `dbo.tMenuDetails` MenuName **Static Reports** → `~/HRM/Reports/StaticReports.aspx`. DML still places that item under Reports & Analytics with Value **56**. `HRMS.Web.csproj` compiles `HRM\Reports\StaticReports.aspx`. Do not follow `Reports_React/TraditionalReports.aspx` for this sidebar item — that URL is the sibling **Traditional Reports** entry.

`StaticReports_Old.aspx` sits next to the live page and is not in `HRMS.Web.csproj`.

| UI page / API | Purpose |
|---|---|
| `HRMS.Web/HRMS.Web/HRM/Reports/StaticReports.aspx` | **This feature.** WebForms canned-report runner. Menu value 56. Role tabs, four category lists, `btnGo_Click` / `btnReportView_Click` / `btnGraphView_Click`. |
| `HRMS.Web/HRMS.Web/HRM/Reports/StaticReports.aspx.cs` | Code-behind: tab strip, catalog load, origin switch, export, Telerik hand-off. |
| `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs` | Catalog + origin stored-procedure calls (Enterprise Library / `DBHelper.m_returnDbObject`). |
| `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs` | Thin BLL. `ExecuteQuery` and employee-details wrappers. |
| `HRMS.Shared/HRMS.ReportBuilder/AdminReportBuilder.cs` | Telerik report class used by **Report View**. |
| `HRMS.Shared/HRMS.ReportBuilder/ProgGraph.cs` | Telerik graph class used by **Graph View**. |
| `HRMS.Shared/HRMS.Reporting.Cache/ReportParameterCaching.cs` | 1800-second `HttpContext` cache keyed `transid~employeeId`. |
| `HRMS.Web/HRMS.Web/HRM/Reports_React/TraditionalReports.aspx` | **Not this menu item.** Sibling Traditional Reports (React rewrite of this runner). |
| `HRMS.Web/HRMS.Web/HRM/Reports/StaticReports_Old.aspx` | On disk, **not compiled**. |
| `HRMS.Web/HRMS.Web/HRM/Reports/SSRSStaticReports.aspx` | SSRS viewer, not the Static Reports sidebar item. |
| `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/StaticReports.aspx` | T&E module, not Reports & Analytics. |

Activity log on `Page_Load` uses `ActivityDescription.StaticReports` (enum value **386**, `Enums.cs:329`). There is no `MenuPage` constant for 56.

## Code → database call chain

Postbacks only. Named procedures go through `DBHelper.m_returnDbObject` or `GetStoredProcCommand`. `ExecuteQuery` takes a DB handle then runs **ad-hoc SQL** (`GetSqlStringCommand`) wrapped in `Sp_OpenEncryptionKeys` / `SP_CloseEncryptionKey` unless the text already contains `dbo.USp_GetEmployeeReports` (`ReportDAL.cs:17`, `:103`).

DAL constant `SP_GetCustomReports` in `DBConstant.cs:428` is the **string** `"SP_RPT_GetCustomReports"`. That is the live catalog procedure. Sibling file `SP_GetCustomReports.sql` is an older body without `IsAllowGlobalAccess` / `ReportEmployerIds`.

### Catalog, tabs, criteria

| Entry | BLL / DAL | Stored procedure |
|---|---|---|
| `Page_Load` → `bindStaticTabStrip` `StaticReports.aspx.cs:6180` | `UserRoles.GetReportUserRole` `Common.cs:827` (session `UserRole`, no DB). Administrator extra tabs: `RoleManagementDAL.GetDefinedRoles` `RoleManagementDAL.cs:31` | `SP_AdminRoleM_GetRoles` |
| `loadStaticReportMenu` `StaticReports.aspx.cs:6265` (categories 1–4, loop `:6292`) | `ReportDAL.GetCustomReports` `ReportDAL.cs:1549` | `SP_RPT_GetCustomReports` |
| `bindSearchEmployee` / `ChangeEmployeeStatus` `StaticReports.aspx.cs:250` | `EmployeeDal.GetAllEmployeeForStaticReport` `EmployeeDAL.cs:296` | `SP_RPT_GetAllEmployeeRoleWiseDet` |
| `bindBU` `StaticReports.aspx.cs:199` | `WebCommon.GetOrgStructureReport` → `DBHelper.GetOrgStructureXmlForReports` `DBHelper.cs:3212`. Fallback `CommonBLL.GetOrgStructureXml` → `CommonDAL.cs:504` | `sp_GetOrganisationHierarchyForReports` / `sp_GetOrganisationHierarchy` |
| `btnGo_Click` `StaticReports.aspx.cs:320` → `getdata` `:1924` | Reads `Query`, `reportorigin`, `Transid`, `IsAggreagateApplied`, `ReportFilters` from the catalog row | (no extra SP; uses the catalog DataTable) |
| `RadGridStaticReports_NeedDataSource` `StaticReports.aspx.cs:1109` | Same `getdata` path as Go, for paging | same as run |
| `StaticReportMenu_TabClick` `StaticReports.aspx.cs:1296` | Reloads catalog for that section; no run | `SP_RPT_GetCustomReports` |
| `ucGlobalAccessEmployer` change `StaticReports.aspx.cs:316` | `Response.Redirect` to `~/HRM/Reports/StaticReports.aspx` | — |

`getdata` then either `ExecuteDateFilterReport` (`StaticReports.aspx.cs:4913`) or `executeNonDateFilterReports` (`:2184`) from `getReportOrigin()` (`:2127`).

### Date-filtered origins (`ExecuteDateFilterReport`)

| `reportorigin` | Page method | DAL | Stored procedure |
|---|---|---|---|
| Working hours | `executeWorkingHoursReport` `:2858` | `GetActualHoursData` `ReportDAL.cs:1373` | `SP_RPT_GetActOffWorkingTimeForAllEmp` |
| Actual working hours | `executeActualWorkingHours` `:2981` | `GetActualWorkHoursDetails_New` `:1390` | `Sp_RPT_GetEmpActualWorkingHrs_New` |
| Employee daily absent | `executeEmployeeDailyAbsentReport` | `GetEmpDailyAbsentDetails` `:822` | `Sp_GetEmpDailyAbsentRpt` |
| Claim overtime | `executeOvertimeReport` `:3140` | `GetOvertimeReportDetails` `:845` | `USP_Report_TimeAttendance_Overtime_Detail` |
| Pre-approval OT | `executePreApprovalOTReport` `:3081` | `GetPreApprovalOTReportDetails` `:871` | `USP_Report_TimeAttendance_Overtime_Planned` |
| Claim locum | `executeClaimLocumReport` `:3220` | `GetClaimLocumReportDetails` `:976` | `USP_ClaimLocum_Report` |
| Claim PH duration | `executeClaimPHDuration` `:3279` | `GetClaimPHDurationReportDetails` `:925` | `USP_ClaimPH_Report` |
| Claim OT summary | `executeClaimOTSummaryReport` `:3337` | `GetClaimOTSummaryReportDetails` `:950` | `USP_Report_TimeAttendance_Overtime_Summary` |
| Claim compensatory off | `executeClaimCompOffReport` `:5486` | `GetClaimCompOffReportDetails` `:1001` | `USP_ClaimCompOff_Report` |
| Leave encashment | inline `:4957` | `GetLeaveEncashmentReportDetails` `:1024` | `USP_Report_Leave_LeaveEncashmment` |
| Claim event leave | inline `:4972` | `GetClaimEventLeaveReportDetails` `:1049` | `USP_Report_Leave_ClaimEventLeave` |
| Assigned employees | inline `:5016` | `ExecuteAssignedEmployeeReport` `:344` | `USP_vw_AssignedEmployeeReport` |
| Role-wise menu / report access | `executeRolewiseMenuAndReportAccessReport` `:3396` | `GetCustomReportAccessData` `:1198` | `ReportBLL.ExecuteQuery` on the three SQL fragments in `Query` (no dedicated SP) |
| Employee compensation | inline `:5080` | `GetEmployeeCompensationDetails` `:673` | `SP_RPT_GetEmployeeCompensation` |
| Candidate compensation | inline `:5108` | `GetCandidateCompensationDetails` `:701` | `SP_RPT_GetCandidateCompensation` |
| Employee appraisal | inline `:5133` | `ExecuteEmployeeAppraisalReport` `:175` | `SP_PMS_GetEmployeeAppraisalReport` |
| Policy documents | inline `:5146` | `executeQueryAndDecryptValuesInResult` `:5756` | ad-hoc `ExecuteQuery` |
| Attendance regularization | inline `:5183` | `bindARDetailsUsingSP` `:249` | `sp_vw_AttendanceRegularizationSummaryReports` |
| On duty | same arm `:5229` | `bindODDetailsUsingSP` `:278` | `sp_vw_OnDutySummaryReports` |
| Leave range | inline `:5241` | `GetLeaveRangeData` `:511` | `USP_Report_Leave_LeaveRange` |
| Optional holiday | inline `:5255` | `GetOptionalHolidayData` `:542` | `USP_Report_TimeAttendance_OptionalHoliday` |
| Work from home | inline `:5267` | `GetWorkFromHomeSummaryReportDetails` `:1773` | `USP_Report_TimeAttendance_WorkFromHomeSummary` |
| Pending approvals | inline `:5278` | `GetPendingApprovalsReport` `:1802` | `USP_Report_Leave_PendingApprovals` |
| Data privacy acknowledgement | inline `:5296` | `GetDataPrivacyAcknowledgmentReportDetails` `:1096` | `USP_DataPrivacyAcknowledgement_Report` |
| Candidate fields | `executeCandidateFieldsReport` `:5391` | `ExecuteRRSCandidateFieldsReport` `:306` | `USP_Vw_RRSCandidateFieldsReport` |
| Employee details | `executeEmployeeDetailsReport` `:6442` | `GetEmployeeDetailsData` / `GetOldEmployeeDetailsData` `:1444` / `:1472` | `USp_GetEmployeeReports` when `Query` splits on `~` into more than one part; otherwise `SP_OLD_GetEmployeeReports` |
| Employee full information | `executeEmployeeFullDetailsReport` `:6622` | `GetEmployeeFullDetailsData` `:1457` | `USp_GetEmployeeFullInfoReports` (same `~` split); otherwise `SP_OLD_GetEmployeeReports` |
| Day-wise attendance | final else `:5311` → `buildReportQueryWithWhereClause` `:5635` → `executeDayWiseAttendanceReport` `:4387` | `ExecuteDayWiseAttendanceReport` `:779` then `ExecuteQuery` | `SP_DayWiseAttendance` (result discarded), then ad-hoc `SELECT` from `vw_DayWiseAttendance` |
| Unmatched date-filtered origin | else `:5311` | `executeQueryAndDecryptValuesInResult` | ad-hoc `ExecuteQuery` |

Overtime constants in `DBConstant.cs:402-411` and the day-wise call at `ReportDAL.cs:901` are the renamed bodies. Comments in those files still name the old `USP_ClaimOT_*` / `USP_OT_PreApproved_DayWise_Report` strings; the live command text is the `USP_Report_TimeAttendance_Overtime_*` name.

### Attendance-related switch (`executeEmployeeAttendanceRelatedReports` `:3420`)

Reached when `Query` splits on `~` into more than one part (PBI 18236) and the origin is one of the arms at `StaticReports.aspx.cs:4984`. `reportorigin` is compared **case-sensitively** to `ReportConstants` (`switch` at `:3477`).

| `reportorigin` | DAL | Stored procedure |
|---|---|---|
| Punch in/out | `GetActualHoursHorizontalData_New` `ReportDAL.cs:1409` | `SP_RPT_GetEmpActualOffTime` |
| Attendance | `ExecuteDailyAttnReport` `:218` | `Hrms_Sp_DailyAttendanceReport` |
| Day-wise OT | `GetDayWiseOTReportDetails` `:898` | `USP_Report_TimeAttendance_Overtime_DayWise` |
| Full-day / half-day absent | `GetEmpFullDayHalfDayAbsentDetails` `:752` | `Sp_GetEmpAttendanceDetails` |
| User access rights | `GetUserAccessRightsReportDetails` `:1073` | `Sp_UserAccessRights_Rpt` |
| Skill summary | `GetEmployeeSkillSummary` `:371` | `SP_RPT_EmpSkillSummary` |
| FPF family (discipline, awards, exposure, courses, medical, vaccination, ACCF) | `GetFPFReportData` `:1119` | `SP_RPT_FPF_GetDisciplineRecords` (`FormName` distinguishes the form) |
| Employee competency | `GetEmployeeCompetency` `:725` | `SP_RPT_EmpCompetency` |
| Leave | `GetEmployeeLeave` `:422` | `USP_Report_Leave_LeaveReport` |
| Leave ledger | `GetLeaveLedgerData` `:452` | `USP_Report_Leave_LeaveLedger` |
| Employee attendance | `GetEmployeeAttendance` `:625` | `SP_RPT_AttendanceReport_ByDate` |
| Card swipe / clock in-out | `GetEmployeeCardSwipeHistory` `:597` | `SP_RPT_EmpCheckInCheckOut` |
| Skills and allocations | `GetEmployeeSkillAndAllocations` `:397` | `Sp_GetEmpSummaryRpt` |
| Separation clearance | `GetSeperationClearanceData` `:1148` | `Usp_SeparationClearanceReport` |
| Payroll | `ExecuteGetAttendanceForPayroll` `:797` | `USP_GetAttendanceForPayroll` |
| Asset mapping | `GetAssetMappingDetails` `:653` | `SP_RPT_GetAssetMappingDetails` |
| Late in / early out | `GetLateInEarlyOutReportDetails` `:1833` | `SP_Report_TimeAndAttendance_LateInEarlyOutReport` |
| default | `GetEmployeeCheckInCheckOutData` `:1176` | `SP_GetCheckinCheckoutTimeForAllEmployee` |

### Non-date origins (`executeNonDateFilterReports`)

| `reportorigin` | DAL | Stored procedure |
|---|---|---|
| Employee search purpose / deleted personal-info audit / family details / appraisal rating | `ReportBLL.ExecuteQuery` `:78` | ad-hoc SQL from `Query` |
| Work location | `GetWorkLocationData` `ReportDAL.cs:571` | `SP_RPT_vw_WorkLocationReport` |
| Leave summary | `GetLeaveSummaryData` `:481` | `USP_Report_Leave_LeaveSummary` |
| Certifications / passport and visa / statutory info (and pending approvals when this branch is hit) | `ReportBLL.ExecuteQuery` | ad-hoc SQL from `Query` |

After a named-SP run, `filterReportDataAsPerSection` (`StaticReports.aspx.cs:2939`) keeps only rows where `empid` equals the logged-in employee when the **Employee** tab is selected and that column exists. Other sections pass the table through. Manager-style `ReportsToEmployeeID` filtering in that method is commented out.

## API endpoints

**Static Reports (`StaticReports.aspx`) has no API layer.** Catalog load, criteria, Grid View, Report View, Graph View, and export are WebForms postbacks (`btnGo_Click`, `btnReportView_Click`, `btnGraphView_Click`, `btnReportList_Click`, `StaticReportMenu_TabClick`). No `WebMethod` / `PageMethod` on this code-behind. There is no C# Web API controller for this page.

The Node routes under `/api/reports` belong to **Traditional Reports** and **Report Designer**, not this menu item.

## Stored procedures & tables involved

No domain wiki page covers this feature. Catalog one-liners cite `llm-wiki/reference/tables/hrms.md` where a row exists. The DB repo has no `llm-wiki` tree; those rows were read from the Backstage mirror `apps/backstage/content/llm-wiki/reference/tables/hrms.md`.

Live catalog procedure is `SP_RPT_GetCustomReports`, not `SP_GetCustomReports`.

| Object | File path | Purpose | Wiki |
|---|---|---|---|
| `TCustomReports` | `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql` | Canned definition: title, `Section` (role name), `Categoryid`, `Query`, `reportorigin`, filters, grouping. No FK declared. | `llm-wiki/reference/tables/hrms.md` |
| `TReportCategories` | `HRMS-DATABASE/HRMS/TABLES/TReportCategories.sql` | Category lookup. This page hardcodes ids **1–4** (Recruitment, Employee Information, Time & Attendance, Leave). No FK declared. | same |
| `tMenuDetails` / `TDynamicMenuHierarchy` | `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` | Sidebar: Static Reports Value **56**. Navigate URL from SourceCode `migration.md`. | `hrms.md` (`TDynamicMenuHierarchy`) |
| `SP_RPT_GetCustomReports` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RPT_GetCustomReports.sql` | SELECT non-deleted rows for Section + Categoryid + Employerid, including `IsAllowGlobalAccess` and `ReportEmployerIds` | — |
| `SP_GetCustomReports` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomReports.sql` | Older catalog body (no global-access columns). **Not** what `ReportDAL.GetCustomReports` calls. | — |
| `SP_RPT_GetAllEmployeeRoleWiseDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Employee multi-select on this page | — |
| `SP_AdminRoleM_GetRoles` | same | Extra Administrator tabs | — |
| `sp_GetOrganisationHierarchyForReports` / `sp_GetOrganisationHierarchy` | same | Business-unit tree | — |
| `Sp_OpenEncryptionKeys` / `SP_CloseEncryptionKey` | same | Wrap around ad-hoc `ExecuteQuery` | — |
| `vw_DayWiseAttendance` | view used by the rewritten day-wise query | Read after `SP_DayWiseAttendance` | — |

Category runners (read-only extracts; sources are the owning domain tables). Under `HRMS-DATABASE/HRMS/STOREPROCEDURE/` unless noted. Overtime file names use mixed `OverTime` / `Overtime` casing; SQL Server resolves the constant strings below.

| Object | Purpose on this page |
|---|---|
| `USP_Report_Leave_LeaveReport` / `_LeaveSummary` / `_LeaveLedger` / `_LeaveRange` / `_PendingApprovals` / `_LeaveEncashmment` / `_ClaimEventLeave` | Leave origins, including claim event leave |
| `USp_GetEmployeeReports` / `USp_GetEmployeeFullInfoReports` / `SP_OLD_GetEmployeeReports` | Employee details / full info |
| `Hrms_Sp_DailyAttendanceReport`, `USP_Report_TimeAttendance_OptionalHoliday`, `USP_Report_TimeAttendance_WorkFromHomeSummary`, `USP_GetAttendanceForPayroll`, `sp_vw_AttendanceRegularizationSummaryReports`, `sp_vw_OnDutySummaryReports`, `USP_Report_TimeAttendance_Overtime_Detail`, `USP_Report_TimeAttendance_Overtime_Summary`, `USP_Report_TimeAttendance_Overtime_Planned`, `USP_Report_TimeAttendance_Overtime_DayWise`, `USP_ClaimCompOff_Report`, `USP_ClaimLocum_Report`, `USP_ClaimPH_Report`, `SP_GetCheckinCheckoutTimeForAllEmployee`, `Sp_GetEmpDailyAbsentRpt`, `SP_RPT_EmpCheckInCheckOut`, `Sp_GetEmpAttendanceDetails`, `SP_Report_TimeAndAttendance_LateInEarlyOutReport`, `SP_RPT_AttendanceReport_ByDate`, `SP_RPT_GetActOffWorkingTimeForAllEmp`, `Sp_RPT_GetEmpActualWorkingHrs_New`, `SP_RPT_GetEmpActualOffTime`, `SP_DayWiseAttendance` | Time & Attendance, including on duty and the renamed overtime family |
| `SP_PMS_GetEmployeeAppraisalReport` | Employee appraisal |
| `Usp_SeparationClearanceReport` | Separation clearance |
| `Sp_UserAccessRights_Rpt`, `USP_DataPrivacyAcknowledgement_Report` | Admin-style extracts |
| `SP_RPT_GetAssetMappingDetails` | Asset mapping |
| `SP_RPT_GetEmployeeCompensation` / `SP_RPT_GetCandidateCompensation` | Compensation |
| `USP_Vw_RRSCandidateFieldsReport` | Recruitment candidate fields |
| `USP_vw_AssignedEmployeeReport` | Assigned employees |
| `SP_RPT_EmpSkillSummary`, `Sp_GetEmpSummaryRpt`, `SP_RPT_EmpCompetency` | Skills / competency |
| `SP_RPT_FPF_GetDisciplineRecords` | FPF forms (`FormName` parameter) |
| `SP_RPT_vw_WorkLocationReport` | Work location |

`llm-wiki/architecture/module-catalog.md` documents a **different** reporting engine (`OV_Rule_*` dashboard cards), not this runner.

## Table relationships

No domain `erDiagram` exists. Edges below are logical keys with **no FK declared** on `TCustomReports` or `TReportCategories` (confirmed in the CREATE TABLE scripts). Category-runner source tables (leave request, attendance, RRS, …) are omitted — they belong to those domains.

```mermaid
erDiagram
  TReportCategories ||--o{ TCustomReports : "Categoryid (no FK declared)"
  TCustomReports }o--|| TEmployerDetails : "employerid (no FK declared)"
  TCustomReports }o--o| TEmployee : "CreatedBy LastModifyby (no FK declared)"
```

`Section` is a role-name string (Employee, Manager, Administrator, HR, …), not an FK to `TRoles`. `Query` is either view SQL or a `~`-delimited ParamList plus saved filters; it is not a child table. `TFields` is not read on this page (Report Builder / Designer load fields; this page runs the saved row).

## Known gaps

- **Filename vs sibling menu.** Sidebar **Static Reports** opens `StaticReports.aspx`. **Traditional Reports** opens `Reports_React/TraditionalReports.aspx`. Both stay in the nav (`migration.md` `tMenuDetails` table).
- **Dead file.** `StaticReports_Old.aspx` is on disk and **not** in `HRMS.Web.csproj`.
- **Two catalog procedures.** DAL calls `SP_RPT_GetCustomReports`. `SP_GetCustomReports.sql` is a narrower older twin. Do not document the older name as live.
- **Renamed overtime procedures.** `DBConstant` comments still mention `USP_ClaimOT_Detail_Report`, `USP_OT_OTRequest_PreApproval_Report`, `USP_ClaimOT_Summary_Report`, and `USP_OT_PreApproved_DayWise_Report`. The strings actually sent are `USP_Report_TimeAttendance_Overtime_Detail`, `_Planned`, `_Summary`, and `_DayWise`.
- **Day-wise attendance is two steps.** `SP_DayWiseAttendance` is executed and its result set is discarded. The grid then runs ad-hoc SQL against `vw_DayWiseAttendance`.
- **Ad-hoc SQL.** Origins that miss the named-SP switch run `TCustomReports.Query` through `ReportBLL.ExecuteQuery` (encryption-key wrap). That includes policy documents and the unmatched date-filter else.
- **Case-sensitive origin switch.** `executeEmployeeAttendanceRelatedReports` switches on `strReportOrigin` without `.ToUpper()`, unlike `getReportOrigin` and `ExecuteDateFilterReport`.
- **Employee-tab truncation only.** `filterReportDataAsPerSection` filters `empid` for the Employee section. The Manager `ReportsToEmployeeID` / `FunctionalManagerEmployeeID` block is commented out. Remaining row scope is whatever the SP applies via `LoginEmployeeId`.
- **Four categories only.** This page only lists Categoryid 1–4. Saved reports in other categories do not appear here.
- **No save / delete on this page.** Persistence is Report Builder (insert) and Manage Reports (delete).
- **No llm-wiki domain page.** `module-catalog.md` “Reporting rule engine” is the dashboard `OV_Rule_*` family. `d:\TDG HRMS DB` has no `llm-wiki` folder; catalog rows were read from the Backstage mirror.
- **SystemModel-2 not in this workspace.** `docs/SystemModels/SystemModel-2` returned no files, so `reporting.md` / `report-generation.md` were not re-read.
- **T&E / SSRS namesakes.** `TravelAndExpense/StaticReports.aspx` and `SSRSStaticReports.aspx` are other products (both are compiled).
- **Menu URL** was not re-queried from a live database. Navigate URL is taken from SourceCode `migration.md`; Value **56** is in `Tmenudetails DML.sql`.

## Reference

Confidence is **high** for the menu URL, catalog load, Grid View origin switch, and the named-SP map in `ReportDAL` (re-read 2026-12-16, including the overtime rename and the On Duty / Claim Event Leave arms). Category-runner source tables were not re-derived line-by-line from every `USP_Report_*` body. Wiki catalog rows were reused, not rewritten.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Reports/StaticReports.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRMS.Web.csproj` (compiles `HRM\Reports\StaticReports.aspx`; does not compile `StaticReports_Old.aspx`)
- `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs` (`SP_GetCustomReports` → `SP_RPT_GetCustomReports`; overtime constants at lines 402–411)
- `HRMS.Shared/HRMS.DataAccessLayer/Employee/EmployeeDAL.cs` (`GetAllEmployeeForStaticReport`)
- `HRMS.Shared/HRMS.DataAccessLayer/RoleManagement/RoleManagementDAL.cs` (`GetDefinedRoles`)
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs` (`GetOrgStructureXmlForReports`)
- `HRMS.Shared/HRMS.DataAccessLayer/CommonDAL.cs` (`GetOrgStructureXml`)
- `HRMS.Shared/HRMS.Common/Common.cs` (`GetReportUserRole`)
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`StaticReports = 386`)
- `HRMS.Shared/HRMS.ReportBuilder/AdminReportBuilder.cs`
- `HRMS.Shared/HRMS.ReportBuilder/ProgGraph.cs`
- `HRMS.Shared/HRMS.Reporting.Cache/ReportParameterCaching.cs`
- `migration.md` (`tMenuDetails` Static Reports → `~/HRM/Reports/StaticReports.aspx`; Traditional Reports → `Reports_React`)

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (`TCustomReports`, `TReportCategories`) — read from the Backstage mirror; no `llm-wiki` folder in the DB repo
- `llm-wiki/architecture/module-catalog.md` (does **not** cover this runner; `OV_Rule_*` only)
- `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql`
- `HRMS-DATABASE/HRMS/TABLES/TReportCategories.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RPT_GetCustomReports.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomReports.sql` (older twin, not the DAL target)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Report_Leave_LeaveReport.sql` and sibling `USP_Report_*` (including `USP_Report_Leave_ClaimEventLeave.sql`, `USP_Report_TimeAttendance_Overtime_Detail.sql`, `_Planned`, `_Summary`, `_DayWise`, `sp_vw_OnDutySummaryReports.sql`, `SP_DayWiseAttendance.sql`)
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (Reports & Analytics → Static Reports Value 56)
