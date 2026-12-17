---
confidence: high
last-analyzed: 2026-12-16
menu: Reports & Analytics
submenu: Report Designer
---

# Report Designer

## Overview

An HR user needs a tabular extract that is not one of the canned Static or Traditional reports: these business units, these columns, this date range. They open **Reports & Analytics → Report Designer**, pick a category tab, pick the child report, choose columns and filters, and run it. Rows land in a grid they can sort and export. If the selection is useful again, they save it as a named custom report, optionally with an auto-send schedule so the same extract is emailed on a recurrence.

Nothing on this page creates an employee or changes a leave balance. A run is a read. The writes are **Save Report** (`TCustomReports`) and, when Auto Send is checked, a disabled schedule row (`TReportBuilderRecurranceSchedule` with `IsEnable` false and `IsDeleted` true). A Windows scheduler later runs due schedules and queues email. That job is not this screen. Pause, resume, and delete of saved reports live on **Manage Reports** and **Report Center**.

**Who is involved:**

- **HR user / report consumer** — picks category, columns, and filters; runs, exports, saves, and schedules. Row visibility follows the logged-in employee, the organisation picker, and the filters on the criteria panel.
- **Role/user grant admin** — decides which category tabs appear. This page filters the session tab list for **MenuId 55**, even though the sidebar item is MenuId 1310.
- **Scheduler process** — `ReportBuilderEmailSender` runs saved queries and emails recipients. The user only sees that a schedule was saved.

On DEV (read 2026-12-16), **Reports & Analytics** is MenuId **9**. **Report Designer** is MenuId **1310**. All 224 employer rows (223 active) set `tMenuDetails.NavigateURL` to `~/HRM/Reports/AdminReports.aspx`. The page `Title` is "Report Builder". The same aspx is also the leftover URL for 23 employers on sibling **Report Builder** (MenuId 55). The other 224 Report Builder rows open the React host `~/HRM/Reports_React/ReportBuilder.aspx`, documented in the Report Builder guide.

There is no `llm-wiki/domain` lifecycle page for Report Designer. Catalog one-liners for the builder tables are in `llm-wiki/reference/tables/hrms.md` (Backstage mirror; `d:\TDG HRMS DB\llm-wiki` is not in the database repo). `docs/SystemModels/SystemModel-2` is not present in SourceCode.

## Workflow

```mermaid
flowchart TD
  Nav["Reports and Analytics menu 9"] --> Item["Report Designer menu 1310"]
  Item --> Page["Reports/AdminReports.aspx"]
  Page --> Grants["Session tabs filtered with GetTabsByMenu 55"]
  Grants --> Pick["Pick category and child report"]
  Pick --> Fields["ReportBLL.GetAvailableFieldsDetails"]
  Fields --> FieldsSP["SP_GetTemplateFields"]
  FieldsSP --> Search["Search postback"]
  Search --> Kind{"How the child runs"}
  Kind -->|named procedure| SP["ReportDAL stored procedure"]
  Kind -->|view extract| SQL["ReportDAL.ExecuteQuery against a view"]
  SP --> Grid["RadGridReports"]
  SQL --> Grid
  Grid --> Save["Save Report postback"]
  Save --> Dup["SP_RPT_GetReportTitles"]
  Dup --> Ins["SP_InsertCustomReports"]
  Ins --> TCustom["TCustomReports"]
  TCustom --> Auto{"Auto Send checked"}
  Auto -->|yes| Sch["USP_ReportBuilderScheduler_SaveUpdate"]
  Sch --> SchedTbl["TReportBuilderRecurranceSchedule IsEnable false"]
  Auto -->|no| Done["Definition only"]
  SchedTbl --> Job["ReportBuilderEmailSender later"]
```

Search, field load, save, and schedule are WebForms postbacks inside `RadAjaxPanel`. The code-behind calls `ReportBLL` / `ReportDAL` (Enterprise Library). It does not call Core API `/api/reports`.

## Request journey

Two requests share this screen. Running a report ends as rows in `RadGridReports`. Saving a report is the write. Leave is the named-procedure example. Several other children take the view-SQL branch in the workflow diagram instead of a `USP_Report_*` procedure.

### HR user — run a report

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as AdminReports.aspx
  participant App as ReportBLL / ReportDAL
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Report Designer and clicks Search
  User->>UI: pick Leave, columns, orgs, filters
  UI->>App: loadAvailableFieldsListbox postback
  App->>SP: SP_GetTemplateFields
  SP->>DB: SELECT TFields for RequestType REPORTS
  User->>UI: Search
  UI->>App: bindReportGridData postback
  App->>SP: USP_Report_Leave_LeaveReport
  SP->>DB: scoped SELECT
  App->>UI: DataTable bound to RadGridReports
  Note over User,DB: End - grid shows the extract the user can export
```

### HR user — save a custom report (optional auto-send)

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as AdminReports.aspx
  participant App as ReportBLL / ReportDAL
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user names the report and clicks Save Report
  User->>UI: title, section, category, optional Auto Send
  UI->>App: validateSaveReportTitle
  App->>SP: SP_RPT_GetReportTitles
  SP->>DB: SELECT titles in that section
  alt title already exists
    UI-->>User: duplicate title blocked
  else unique title
    UI->>App: saveReportDetails
    App->>SP: SP_InsertCustomReports
    SP->>DB: INSERT TCustomReports returns TransId
    opt Auto Send checked
      UI->>App: InsertReportBuilderScheduler
      App->>SP: USP_ReportBuilderScheduler_SaveUpdate
      SP->>DB: INSERT schedule with IsEnable false and IsDeleted true
    end
  end
  Note over User,DB: End - custom report row exists, schedule row only if Auto Send was checked
```

## Entry points

DEV `tMenuDetails` (2026-12-16): sidebar **Report Designer** is MenuId **1310** under **Reports & Analytics** (MenuId 9). Every row navigates to `AdminReports.aspx` (223 of 224 active). The aspx `Page Title` is "Report Builder". `showHideAllTab` and `TabRegistryHelper.Bind` use `MenuPage.ADMIN_REPORT_MENU_ID` (**55**), the Report Builder menu. Category `RadTab` controls have no `Value`; the registry stamps Menu 55 tab ids (88–311, with a second Asset Management id 413) by tab name. The alias map sends display text "Performance Assessment" to `TTabDetails` name "Self-Assessment".

| UI page | Purpose |
|---|---|
| `HRMS.Web/HRMS.Web/HRM/Reports/AdminReports.aspx` | **This feature.** Compiled in `HRMS.Web.csproj`. Telerik tab strip, criteria user controls, `RadGridReports`, save dialog, scheduler control. |
| `HRMS.Web/HRMS.Web/HRM/Reports/AdminReports.aspx.cs` | Postback code-behind: tab visibility, field load, run, save, schedule. |
| `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs` | Thin pass-through to `ReportDAL`. |
| `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs` | Enterprise Library stored-procedure calls, plus `ExecuteQuery` for view SQL. |
| `HRMS.Web/HRMS.Web/Common/Web.Common.Tab.cs` | `GetTabsByMenu` filters the session role/user tab lists by menu id. |
| `HRMS.Web/HRMS.Web/Common/TabRegistryHelper.cs` | Binds `RadTab` text to `TTabDetails` for menu 55. |
| `HRMS.Web/HRMS.Web/HRM/Reports_React/ReportBuilder.aspx` | React host. Menu 55 for 224 DEV employers. Sibling **Report Builder**, not this sidebar item. |
| `HRM/Reports/ReportBuilder.aspx` | Older Telerik wizard on disk. Not included in `HRMS.Web.csproj`. |

## Code → database call chain

Postback only. `bindReportGridData` (`AdminReports.aspx.cs:1443`) switches on `hdnRequestPage`. Leave and most Time & Attendance children fall through to `bindOtherReportGridData` (`AdminReports.aspx.cs:1597`) and then `bindSPRelatedReports` (`AdminReports.aspx.cs:3967`).

### Builder lifecycle

| Entry | BLL / DAL | Stored procedure |
|---|---|---|
| Tab visibility `showHideAllTab` `AdminReports.aspx.cs:516` | `WebCommonTab.GetTabsByMenu(55)` `Web.Common.Tab.cs:59` | Session lists from `Sp_AdminRoleM_GetTabRoleDet` (`RoleManagementDAL.GetPermissionRoleTabDetails` `RoleManagementDAL.cs:413`, constant `Sp_GetTabRoleDetails`) and `Sp_GetTabUserDetails` (`DBHelper.GetPermissionUserTabDetailsByuserId` `DBHelper.cs:2679`) |
| Save-button edit flag `showHideTabValue` `AdminReports.aspx.cs:559` | `WebCommonTab.ShowHideTabControls(..., ADMIN_REPORT_MENU_ID)` | Same session grants, MenuId 55 |
| Columns `loadAvailableFieldsListbox` `AdminReports.aspx.cs:2111` | `ReportBLL.GetAvailableFieldsDetails` `ReportBLL.cs:74` → `ReportDAL.GetAvailableFieldsDetails` | `SP_GetTemplateFields` (`RequestType=REPORTS`, `FieldCategory=R`). Asset Mapping calls the same procedure once per selected employer. |
| Save categories `bindReportCategory` `AdminReports.aspx.cs:2059` | `ReportBLL.GetReportCategoryName` → `ReportDAL` | `SP_GetReportCategories` (`ReportDAL.cs:76`) |
| Save sections `bindReportSection` `AdminReports.aspx.cs:2066` | `RoleManagementDAL.GetDefinedRoles` `RoleManagementDAL.cs:31` | `SP_AdminRoleM_GetRoles` |
| Duplicate title `validateSaveReportTitle` `AdminReports.aspx.cs:1740` | `ReportBLL.GetReportTitles` `ReportBLL.cs:61` → `ReportDAL.GetReportTitles` `ReportDAL.cs:36` | `SP_RPT_GetReportTitles` |
| Save `saveReportDetails` `AdminReports.aspx.cs:1771` | `ReportBLL.InsertCustomReports` `ReportBLL.cs:65` → `ReportDAL.InsertCustomReports` `ReportDAL.cs:50` (call at `AdminReports.aspx.cs:1816`) | `SP_InsertCustomReports` |
| Auto Send `saveReportDetails` `AdminReports.aspx.cs:1825` | `ReportBLL.InsertReportBuilderScheduler` `ReportBLL.cs:98` → `ReportDAL.InsertReportBuilderScheduler` `ReportDAL.cs:1596` | `USP_ReportBuilderScheduler_SaveUpdate` (`DBConstant.SP_InsertReportBuilderScheduler`). Code sets `IsEnable=false` and `IsDeleted=true` before the call. |

### Named procedures (representative)

| Child | DAL | Stored procedure |
|---|---|---|
| Employee Details `AdminReports.aspx.cs:5625` | `ReportDAL.GetEmployeeDetailsData` `ReportDAL.cs:1447` | `USp_GetEmployeeReports` |
| Employee Full Information | `ReportDAL.GetEmployeeFullDetailsData` `ReportDAL.cs:1457` | `USp_GetEmployeeFullInfoReports` |
| Employee Competency (no aggregate) | `GetEmployeeCompetency` `ReportDAL.cs:728` | `SP_RPT_EmpCompetency` |
| Skill Summary (no aggregate) | `GetEmployeeSkillSummary` `ReportDAL.cs:374` | `SP_RPT_EmpSkillSummary` |
| Work Location | `GetWorkLocationData` `ReportDAL.cs:574` | `SP_RPT_vw_WorkLocationReport` |
| Assigned Employees | `ExecuteAssignedEmployeeReport` `ReportDAL.cs:347` | `USP_vw_AssignedEmployeeReport` |
| Employee Skills and Allocations | `GetEmployeeSkillAndAllocations` `ReportDAL.cs:397` | `Sp_GetEmpSummaryRpt` |
| FPF discipline / awards / courses / exposure / ACCF / medical / vaccination | `GetFPFReportData` `ReportDAL.cs:1122` | `SP_RPT_FPF_GetDisciplineRecords` (`FormName` distinguishes the child) |
| Leave / Ledger / Summary / Range / Pending Approvals / Encashment / Claim Event Based Leaves | `GetEmployeeLeave` and siblings `ReportDAL.cs:425`–`1052`, Pending Approvals `ReportDAL.cs:1805` | `USP_Report_Leave_LeaveReport`, `_LeaveLedger`, `_LeaveSummary`, `_LeaveRange`, `_PendingApprovals`, `_LeaveEncashmment`, `_ClaimEventLeave` |
| Attendance (punch in/out) | `ExecuteDailyAttnReport` `ReportDAL.cs:221` | `Hrms_Sp_DailyAttendanceReport` |
| Day Wise Attendance | `ExecuteDayWiseAttendanceReport` `ReportDAL.cs:782`, then `ExecuteQuery` on `vw_DayWiseAttendance` | `SP_DayWiseAttendance` plus view SQL |
| Payroll attendance | `ExecuteGetAttendanceForPayroll` `ReportDAL.cs:800` | `USP_GetAttendanceForPayroll` |
| Work From Home | `GetWorkFromHomeSummaryReportDetails` `ReportDAL.cs:1776` | `USP_Report_TimeAttendance_WorkFromHomeSummary` |
| Attendance Regularization | `bindARDetailsUsingSP` `ReportDAL.cs:252` | `sp_vw_AttendanceRegularizationSummaryReports` |
| On Duty | `ReportDAL.cs:281` | `sp_vw_OnDutySummaryReports` |
| Claim OT detail / summary / planned / locum / PH / comp-off / day-wise OT | matching `Get*ReportDetails` methods | `USP_Report_TimeAttendance_Overtime_Detail`, `_Overtime_Summary`, `_Overtime_Planned`, `USP_ClaimLocum_Report`, `USP_ClaimPH_Report`, `USP_ClaimCompOff_Report`, `USP_Report_TimeAttendance_Overtime_DayWise` |
| Late In / Early Out | `GetLateInEarlyOutReportDetails` `ReportDAL.cs:1836` | `SP_Report_TimeAndAttendance_LateInEarlyOutReport` |
| Check-in/out, daily absent, full/half day, card swipe, employee attendance | matching methods | `SP_GetCheckinCheckoutTimeForAllEmployee`, `Sp_GetEmpDailyAbsentRpt`, `Sp_GetEmpAttendanceDetails`, `SP_RPT_EmpCheckInCheckOut` (`SP_RPT_CardSwipeHistory`), `SP_RPT_AttendanceReport_ByDate` |
| Optional Holiday | `GetOptionalHolidayData` `ReportDAL.cs:545` | `USP_Report_TimeAttendance_OptionalHoliday` |
| Appraisal Rating | `GetRatingReportDetails` `ReportDAL.cs:204` | Built SQL string (`GetSqlStringCommand`). No named procedure. |
| Competency & Category | `GetCompetencyCategoryDetails` `ReportDAL.cs:160` | Built SQL string (`GetSqlStringCommand`). No named procedure. |
| Employee Appraisal | `ExecuteEmployeeAppraisalReport` `ReportDAL.cs:175` | `SP_PMS_GetEmployeeAppraisalReport` |
| Separation Clearance | `GetSeperationClearanceData` `ReportDAL.cs:1151` | `Usp_SeparationClearanceReport` |
| Candidate Fields | `ExecuteRRSCandidateFieldsReport` `ReportDAL.cs:309` | `USP_Vw_RRSCandidateFieldsReport` |
| User Access Rights | `GetUserAccessRightsReportDetails` `ReportDAL.cs:1076` | `Sp_UserAccessRights_Rpt` |
| Data Privacy Acknowledgment | `GetDataPrivacyAcknowledgmentReportDetails` `ReportDAL.cs:1099` | `USP_DataPrivacyAcknowledgement_Report` |
| Asset Mapping | `GetAssetMappingDetails` `ReportDAL.cs:656` | `SP_RPT_GetAssetMappingDetails` |
| Employee / Candidate Compensation | `GetEmployeeCompensationDetails` / `GetCandidateCompensationDetails` | `SP_RPT_GetEmployeeCompensation`, `SP_RPT_GetCandidateCompensation` |

### View SQL (`ReportBLL.ExecuteQuery` → `ReportDAL.ExecuteQuery`)

`ExecuteQuery` (`ReportDAL.cs:103`) runs the built `SELECT` as a SQL string (`GetSqlStringCommand`), wrapped with open/close encryption-key calls. These children do not call a `USP_Report_*` procedure:

| Child | View |
|---|---|
| Family Details | `vw_FamilyDetailsReport` |
| Education & Certification | `vw_certificationreports` |
| Policy Documents | `vw_PolicyDocumentreport` |
| Passport & Visa Info | `vw_PassportVisa_Report` |
| Employee Statutory Info | `vw_EmployeeStatutory_Report` |
| Separations | `vw_EmployeeSeperationReports` |
| Exit Interview | `vw_ExitInterviewReports` |
| RRS Fields | `Vw_RRSFieldsReports` (`bindRecruitmentReportDetails` `AdminReports.aspx.cs:3204`) |
| Confirmation Status | `vw_ConfirmationStatusReport` |
| Workflow Group | `vw_WorkFlowGroupReport` |
| Role-wise menu / role-wise report access | `vw_RoleWiseMenuReport` / `vw_RoleWiseStaticReport` via `GetCustomReportAccessData` |
| Audit Log History | `vw_AuditLogHistory` |
| Employee Search Purpose | `vw_EmployeeSearchPurposeReport` |
| Deleted Personal Info Audit | `vw_DeletedPersonalInfoAuditLogReport` |
| Employee Benefit Vouchers | `vw_EmployeeBenefitVouchersReport` |
| Help Desk | `vw_HelpDeskReport` |
| Pre Employment / Post Employment | `vw_BGV_PreEmploymentReport` / `vw_BGV_PostEmploymentReport` |

`HRMS.Shared/HRMS.ReportBuilder/AdminReportBuilder.cs` is the Telerik Reporting class used by Static Reports.

## API endpoints

This page has no Web API and no `[WebMethod]`. Search, field load, save, and schedule are postbacks (Telerik `RadAjaxPanel` included). Core API `/api/reports` belongs to the React **Report Builder** host.

## Stored procedures & tables involved

No domain wiki page covers this feature. Catalog one-liners cite `llm-wiki/reference/tables/hrms.md` where a row exists. Scheduler tables are absent from that catalog. `llm-wiki/architecture/module-catalog.md` documents a different reporting engine (`OV_Rule_*` dashboard cards).

| Object | File path | Purpose | Wiki |
|---|---|---|---|
| `TCustomReports` | `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql` | Saved report definition (query, filters, section, category). No FK declared. | `llm-wiki/reference/tables/hrms.md` |
| `TReportCategories` | `…/TABLES/TReportCategories.sql` | Category lookup for the save dialog. No FK declared. | same |
| `TFields` | `…/TABLES/TFields.sql` | Form field registry. No FK declared. | same |
| `TEmployeeDetail_Fields` | `…/TABLES/TEmployeeDetail_Fields.sql` | Employee-detail fields joined by `SP_GetTemplateFields` for some forms. FKs to `TEmployeeDetail_Section`, `TFieldType_LookUp`, `TAttachmentCategory`. | same |
| `TReportBuilderRecurranceSchedule` | `…/DDL/TReportBuilderRecurranceSchedule.sql` | Recurrence and recipients. No FK declared. | — |
| `TReportBuilderRecurranceScheduleHistory` | `…/DDL/64176/DDL - TReportBuilderRecurranceScheduleHistory.sql` | Schedule snapshot. No FK declared. | — |
| `TReportBuilderSchedulerLog` | `…/DDL/64176/DDL - TReportBuilderSchedulerLog.sql` | Scheduler run log. No FK declared. | — |
| `TReportRecurranceHistory` | `…/DDL/64176/DDL - TReportRecurranceHistory.sql` | Per-run history. No FK declared. | — |
| `tMenuDetails` / `TTabDetails` / `TRoleTabDetails` / `TUserTabDetails` | `…/TABLES/` | Menu 1310 and its tab rows; this page filters grants for menu 55. `TRoleTabDetails` and `TUserTabDetails` declare FK `TabId` → `TTabDetails`. `TTabDetails` declares no FK to `tMenuDetails`. | `hrms.md` |
| `SP_GetTemplateFields` | `…/STOREPROCEDURE/SP_GetTemplateFields.sql` | Column list for `RequestType=REPORTS` | — |
| `SP_GetReportCategories` | `…/STOREPROCEDURE/SP_GetReportCategories.sql` | Enabled categories | — |
| `SP_InsertCustomReports` | `…/STOREPROCEDURE/SP_InsertCustomReports.sql` | INSERT `TCustomReports`, return `TransId` | — |
| `SP_RPT_GetReportTitles` | `…/STOREPROCEDURE/` | Duplicate-title check | — |
| `USP_ReportBuilderScheduler_SaveUpdate` | `…/STOREPROCEDURE/USP_ReportBuilderScheduler_SaveUpdate.sql` | INSERT/UPDATE schedule | — |
| `SP_AdminRoleM_GetRoles` | `…/STOREPROCEDURE/` | Section dropdown | — |
| `Sp_AdminRoleM_GetTabRoleDet` / `Sp_GetTabUserDetails` | `…/STOREPROCEDURE/` | Tab grants loaded into session | — |

Category procedures listed in the call-chain table live under `HRMS-DATABASE/HRMS/STOREPROCEDURE/` (and `Stored Procedures/` where that folder holds the object). View-SQL children read the views named above; those views are the database object, not a `USP_Report_*` wrapper.

`DML/152229/TTabDetails.sql` inserts TabIds 571–583 for menu name `Report Designer`. DEV also has TabId **584** Conference Room Booking and TabId **636** Profile Completion on MenuId 1310. Neither name is a `RadTab` on `AdminReports.aspx`.

## Table relationships

No domain `erDiagram` exists. Edges are declared FKs, or logical keys with **no FK declared**. Category source tables (leave request, attendance, RRS, and so on) are omitted.

```mermaid
erDiagram
  tMenuDetails ||--o{ TTabDetails : "MenuId (no FK declared)"
  TTabDetails ||--o{ TRoleTabDetails : "TabId FK_TRoleTabDetails_Tabid"
  TTabDetails ||--o{ TUserTabDetails : "TabId FK_UserTabid"
  TReportCategories ||--o{ TCustomReports : "Categoryid (no FK declared)"
  TCustomReports ||--o{ TReportBuilderRecurranceSchedule : "Transid to ReportBuilderRecurranceId (no FK declared)"
  TReportBuilderRecurranceSchedule ||--o{ TReportBuilderRecurranceScheduleHistory : "ReportBuilderRecurranceScheduleId (no FK declared)"
  TReportBuilderRecurranceSchedule ||--o{ TReportRecurranceHistory : "logical schedule run (no FK declared)"
  TFields ||--o{ TCustomReports : "FormName and Query column keys (no FK declared)"
  TEmployeeDetail_Section ||--o{ TEmployeeDetail_Fields : "SectionID FK_TEDS_SectionID"
  TFieldType_LookUp ||--o{ TEmployeeDetail_Fields : "FieldTypeID FK_TFLL_FieldTypeID"
  TAttachmentCategory ||--o{ TEmployeeDetail_Fields : "AttachmentCategoryID FK_TAC_ID"
```

`TFields` and `TEmployeeDetail_Fields` are SELECT sources for `SP_GetTemplateFields`. `TReportBuilderSchedulerLog` has no declared FK to the schedule table.

## Known gaps

- **Menu id vs grants.** Sidebar Report Designer is MenuId 1310 and opens `AdminReports.aspx`. `showHideAllTab` calls `GetTabsByMenu(55)`. Grants stored only on TabIds 571–583 do not match the RadTab values this page stamps from menu 55.
- **Extra tabs on menu 1310.** DEV `TTabDetails` also has Conference Room Booking (584) and Profile Completion (636). The aspx has no matching parent tab.
- **Page title.** `AdminReports.aspx` `Page Title` is "Report Builder". The React file `Reports_React/ReportBuilder.aspx` has `Page Title` "Report Designer" and is the Menu 55 URL for 224 employers.
- **`getCategoryId` (`AdminReports.aspx.cs:1838`)** maps only Recruitment, Employee Information, Time & Attendance, and Leave. Any other save-dialog category text leaves `Categoryid` at 0.
- **`SP_GetPMSEmployeeAppraisalReport`** is called from `ReportDAL.ExecuteEmployeeAppraisalReportBySessionID` (`ReportDAL.cs:191`). `AdminReports.aspx.cs` does not call that method. Employee Appraisal on this page uses `SP_PMS_GetEmployeeAppraisalReport`.
- **View SQL.** Family, certification, policy, passport, statutory, separation, exit interview, RRS Fields, confirmation, workflow group, role-wise access, several admin reports, ESS, and BGV run through `ExecuteQuery`, not a named `USP_Report_*`. The React Report Builder host has moved several of those to procedures.
- **Recruitment analytics** (open positions, vacancy ageing, funnel, time to fill, time to hire, offer status, offer ageing, source reports) are on the React Report Builder page. This WebForms page runs RRS Fields and Candidate Fields only.
- **FPF children** all call `SP_RPT_FPF_GetDisciplineRecords` and pass a different `FormName`.
- **Day Wise Attendance** calls `SP_DayWiseAttendance` and then selects from `vw_DayWiseAttendance`.
- **Auto Send** inserts the schedule disabled (`IsEnable=false`, `IsDeleted=true`) until Manage Reports or Report Center enables it.
- **Scheduler job** `ReportBuilderEmailSender` is not invoked from this page.
- **Dead file.** `HRM/Reports/ReportBuilder.aspx` is not in `HRMS.Web.csproj`.
- **Stale comments.** `migration.md` and the comments in `tab-permissions.ts` / `report-categories.ts` still describe the React file as Report Designer on MenuId 1310. The constant `REPORT_DESIGNER_MENU_NAME` is the string `Report Builder` (PR 37375, merged 2026-12-16). DEV menu rows match that string: MenuId 55 is the React URL for 224 employers, and MenuId 1310 is `AdminReports.aspx`.
- **No SystemModel-2 and no DB `llm-wiki` folder.** `module-catalog.md` "Reporting rule engine" is the dashboard `OV_Rule_*` family.

## Reference

Confidence is **high** for the DEV menu URL (queried 2026-12-16), the WebForms postback chain, and the procedure or view each child bind method calls. Every `USP_Report_*` body was not re-read line by line. Wiki catalog rows were reused.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Reports/AdminReports.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/Common/Web.Common.Tab.cs`
- `HRMS.Web/HRMS.Web/Common/TabRegistryHelper.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/RoleManagement/RoleManagementDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`ADMIN_REPORT_MENU_ID = 55`)
- `HRMS.Web/HRMS.Web/HRMS.Web.csproj` (`AdminReports.aspx` compiled; `HRM/Reports/ReportBuilder.aspx` absent)
- `HRMS.Scheduler/HRMS.BusinessLayer.Scheduler/ReportBuilderEmailSender.cs`

### TDG HRMS DB

- DEV `tMenuDetails` / `TTabDetails` / `TDynamicMenuHierarchy` (read 2026-12-16): MenuId 9 Reports & Analytics, MenuId 1310 Report Designer → `AdminReports.aspx`, TabIds 571–583 plus 584 and 636
- `llm-wiki/reference/tables/hrms.md` (Backstage mirror) for `TCustomReports`, `TReportCategories`, `TFields`, `TEmployeeDetail_Fields`, `TTabDetails`, `TRoleTabDetails`, `TUserTabDetails`
- `llm-wiki/architecture/module-catalog.md` (does not cover this builder)
- `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeDetail_Fields.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRoleTabDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TUserTabDetails.sql`
- `HRMS-DATABASE/HRMS/DDL/TReportBuilderRecurranceSchedule.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetTemplateFields.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertCustomReports.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ReportBuilderScheduler_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/DML/152229/TTabDetails.sql`
