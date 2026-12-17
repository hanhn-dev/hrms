---
confidence: high
last-analyzed: 2026-12-16
menu: Reports & Analytics
submenu: Report Builder
---

# Report Builder

## Overview

An HR user needs a tabular extract that is not one of the canned Static or Traditional reports: leave ledger for these business units, these columns, this date range. They open **Reports & Analytics → Report Builder** (parent MenuId **9**, child MenuId **55**), pick a category, pick the child report, choose organisations and columns, set filters, and run it. Rows land in a grid they can sort and export. If the selection is useful again, they save it as a named custom report, optionally with an auto-send schedule so the same extract is emailed on a recurrence.

Nothing on this page creates an employee or changes a leave balance. Run is a scoped SELECT. The writes are **Save Report** (`TCustomReports` via `SP_InsertCustomReports`) and **Enable Auto Send Report** (`TReportBuilderRecurranceSchedule` via `USP_ReportBuilderScheduler_SaveUpdate`). A Windows scheduler later runs due schedules and queues email. That job is not this screen. Pause, resume, and delete of saved reports live on **Manage Reports**.

**Who is involved:**

- **HR user / report consumer** — picks category, columns, and filters; runs, exports, saves, and schedules. Row visibility is scoped by the logged-in employee, global-access flag, and reporting type.
- **Role/user grant admin** — decides which of the 13 category tabs appear, via tab grants on MenuId 55.
- **Scheduler process** — `ReportBuilderEmailSender` runs saved queries and emails recipients. The user only sees that a schedule was saved.

On DEV (read 2026-12-16), MenuId 55 is not one URL:

| `tMenuDetails.NavigateURL` for MenuId 55 | Active employer rows |
|---|---|
| `~/HRM/Reports_React/ReportBuilder.aspx` | 224 |
| `~/HRM/Reports/AdminReports.aspx` | 23 |

The 224-employer URL is the React host. The same 224 employers point sibling **Report Designer** (MenuId 1310) at `~/HRM/Reports/AdminReports.aspx`. Both hosts still run the same stored procedures. The React page calls them through Core API `/api/reports`. The WebForms page calls them through `ReportBLL` / `ReportDAL` on postback.

There is no `llm-wiki/domain` lifecycle page for Report Builder. Catalog one-liners for the builder tables are in `llm-wiki/reference/tables/hrms.md` (read from the Backstage mirror; `d:\TDG HRMS DB\llm-wiki` is not in the database repo). `docs/SystemModels/SystemModel-2` is not present in SourceCode.

## Workflow

```mermaid
flowchart TD
  Nav["Reports and Analytics menu 9"] --> Item["Report Builder menu 55"]
  Item --> Which{"Employer NavigateURL"}
  Which -->|224 employers| React["Reports_React/ReportBuilder.aspx"]
  Which -->|23 employers| Web["Reports/AdminReports.aspx"]
  React --> Tabs["13 categories via menu name Report Builder"]
  Web --> TabsW["13 RadTabs on menu 55"]
  Tabs --> Fields["GET /api/reports/getReportFields"]
  TabsW --> FieldsW["ReportBLL.GetAvailableFieldsDetails"]
  Fields --> FieldsSP["SP_GetTemplateFields"]
  FieldsW --> FieldsSP
  FieldsSP --> Run["Search"]
  Run --> Runner["Category runner USP_Report_* or sibling SP"]
  Runner --> Grid["Grid of the extract"]
  Grid --> Save["Save Report"]
  Save --> Dup["SP_RPT_GetReportTitles"]
  Dup --> Ins["SP_InsertCustomReports"]
  Ins --> TCustom["TCustomReports"]
  TCustom --> Auto{"Auto Send checked"}
  Auto -->|yes| Sch["USP_ReportBuilderScheduler_SaveUpdate"]
  Sch --> SchedTbl["TReportBuilderRecurranceSchedule"]
  Auto -->|no| Done["Definition only"]
  SchedTbl --> Job["ReportBuilderEmailSender later"]
```

## Request journey

Two requests share this screen. Running a report ends as a SELECT in the grid. Saving a report is the write. The WebForms host performs the same two requests as postbacks into `ReportDAL` and the same procedures. The sequence below is the React host, which is the Menu 55 URL for 224 employers.

### HR user — run a report

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as ReportBuilder.aspx
  participant App as Core API /api/reports
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Report Builder and runs a child report
  User->>UI: pick category, columns, orgs, filters
  UI->>App: GET /reports/getReportFields
  App->>SP: SP_GetTemplateFields
  SP->>DB: SELECT TFields and employee-detail field metadata
  User->>UI: Search
  UI->>App: POST /reports/generateLeaveReport or the category runner
  App->>SP: USP_Report_Leave_LeaveReport or the category SP
  SP->>DB: scoped SELECT projected by ParamList
  App->>UI: JSON rows bound to the grid
  Note over User,DB: End - grid shows the extract the user can export
```

### HR user — save a custom report (optional auto-send)

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as ReportBuilder.aspx
  participant App as Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user names the report and clicks Save Report
  User->>UI: title, section, category, optional Auto Send
  UI->>App: GET /reports/getReportTitles
  App->>SP: SP_RPT_GetReportTitles
  SP->>DB: SELECT existing titles in that section
  alt title already exists
    UI-->>User: duplicate title blocked
  else unique title
    UI->>App: POST /reports/saveCustomReport
    App->>SP: SP_InsertCustomReports
    SP->>DB: INSERT TCustomReports returns TransId
    opt Auto Send enabled
      UI->>App: POST /reports/saveReportSchedule
      App->>SP: USP_ReportBuilderScheduler_SaveUpdate
      SP->>DB: INSERT or UPDATE TReportBuilderRecurranceSchedule
    end
  end
  Note over User,DB: End - custom report row exists, schedule row only if Auto Send was on
```

## Entry points

DEV `tMenuDetails` (2026-12-16): **Report Builder** is MenuId **55** under **Reports & Analytics** (MenuId 9). 224 active employer rows navigate to the React host. 23 active employer rows, including EmployerId 1, still navigate to `AdminReports.aspx`. Those 23 names include the InstaReM organisations (EmployerId 1–8), Teamroll Inc, JFE Engineering India, Mosaic Wellness, SynergyWorks, Kryptos, Fabritek, Webtiga, Teckraft, and Cimmra. **Report Designer** (MenuId 1310) navigates to `AdminReports.aspx` on 224 employer rows (223 active). The React in-page header says "Report Builder". The `.aspx` `Page Title` attribute says "Report Designer".

| UI page / API | Purpose |
|---|---|
| `HRMS.Web/HRMS.Web/HRM/Reports_React/ReportBuilder.aspx` | React host. Menu 55 for 224 DEV employers. Mounts `src/App.tsx`. Compiled in `HRMS.Web.csproj`. |
| `HRMS.Web/HRMS.Web/HRM/Reports/AdminReports.aspx` | WebForms builder. Menu 55 for 23 DEV employers, and Menu 1310 Report Designer for 224 employers. Page title "Report Builder". `MenuPage.ADMIN_REPORT_MENU_ID` is 55. |
| `HRMS.Web/HRMS.Web/HRM/Reports/AdminReports.aspx.cs` | WebForms code-behind: tab grants, field load, run, save, schedule. |
| `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs` | Thin BLL over `ReportDAL` for the WebForms host. |
| `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs` | WebForms stored-procedure calls (Enterprise Library). |
| `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/Reports.js` | `/api/reports` routes the React host calls. |
| `HRM/Reports/ReportBuilder.aspx` | Older Telerik wizard on disk. Not included in `HRMS.Web.csproj`. |

`useTabPermissions` looks up tabs by the menu **name** `Report Builder` (`REPORT_DESIGNER_MENU_NAME` in `tab-permissions.ts`), which resolves to MenuId 55 because that name has one distinct `MenuId`. Comments in `tab-permissions.ts` and `report-categories.ts` still describe the React file as Report Designer on MenuId 1310. DEV menu rows no longer match those comments.

## Code → database call chain

### React host (Menu 55 for 224 employers)

`App.tsx` renders `ReportCategories`. Each category panel loads fields, runs a category endpoint, and saves through `useSaveReport`.

| Entry | Caller | API → DAL | Stored procedure |
|---|---|---|---|
| Category tabs `useTabPermissions.ts:39` | `getMenuTabsByMenuName('Report Builder')` `tab-permissions.ts:43` | `reportsDAL.getMenuTabsByMenuName` `reportsDAL.js:2535` | Inline `SELECT` on `tMenuDetails` and `TTabDetails` (no procedure) |
| Tab grants | `getRoleTabPermissions` / `getUserTabPermissions` `tab-permissions.ts:58` | `dashBoardDAL.GetPermissionRoleTabDetails` / user-tab method | `Sp_AdminRoleM_GetTabRoleDet` / `Sp_GetTabUserDetails` |
| Child report list | `getReportNamesForModule` `lookups.ts:36` | `reportsDAL.getReportNames` `reportsDAL.js:2559` | `SP_RPT_GetReportNames` |
| Available columns `useReportFields.ts:25` | `getReportFields` `get-report-fields.ts:9` | `reportsController.getReportFields` `reportsController.js:309` → `reportsDAL.getReportFields` `reportsDAL.js:2822` | `SP_GetTemplateFields` |
| Save sections `save-report.ts:30` | `GET /api/entity/getRoles` | `EntityDAL.getRoles` `EntityDAL.js:47` | `SP_AdminRoleM_GetRoles` |
| Save categories `save-report.ts:56` | `GET /api/reports/getReportCategories` | `reportsDAL.getReportCategories` `reportsDAL.js:3048` | `SP_GetReportCategories` |
| Duplicate title `useSaveReport.ts:78` | `getReportTitles` `save-report.ts:71` | `reportsDAL.getReportTitles` `reportsDAL.js:2574` | `SP_RPT_GetReportTitles` |
| Save `useSaveReport.ts:92` | `saveCustomReport` `save-report.ts:6` | `reportsController.saveCustomReport` `reportsController.js:453` → `reportsDAL.saveCustomReport` `reportsDAL.js:3062` | `SP_InsertCustomReports` |
| Auto Send `useSaveReport.ts:96` | `saveReportSchedule` `save-report.ts:16` | `reportsController.saveReportSchedule` `reportsController.js:467` → `reportsDAL.saveReportSchedule` `reportsDAL.js:3092` | `USP_ReportBuilderScheduler_SaveUpdate` |
| Leave run | `LEAVE_REPORTS` `leave-reports.ts:43` | `reportsDAL.generateLeaveReport` and siblings `reportsDAL.js:2842` | `USP_Report_Leave_*` (see procedures) |
| Claim Event Based Leaves | `leave-reports.ts:99` | `POST /api/leave/GetClaimEventLeaveReportData` → `leaveDAL.GetClaimEventLeaveReportData` `leaveDAL.js:2787` | `USP_Report_Leave_ClaimEventLeave` |

Other categories follow the same shape: a panel in `Reports_React/src/components/<Category>/` POSTs `/api/reports/<action>`, and `reportsDAL.js` executes the procedure named in the procedures table.

### WebForms host (Menu 55 for 23 employers, and Menu 1310 for 224)

Postback only. `bindReportGridData` (`AdminReports.aspx.cs:1443`) switches on `hdnRequestPage` and calls a `ReportDAL` method. Leave and several other children fall through to `bindOtherReportGridData` (`AdminReports.aspx.cs:1597`) and then `bindSPRelatedReports`.

| Entry | BLL / DAL | Stored procedure |
|---|---|---|
| `loadAvailableFieldsListbox` `AdminReports.aspx.cs:2111` | `ReportBLL.GetAvailableFieldsDetails` `ReportBLL.cs:74` → `ReportDAL.getAvailableFields` `ReportDAL.cs:87` | `SP_GetTemplateFields` (`RequestType=REPORTS`, `FieldCategory=R`) |
| `bindReportCategory` `AdminReports.aspx.cs:2059` | `ReportBLL.GetReportCategoryName` `ReportBLL.cs:70` → `ReportDAL.GetReportCategoryName` `ReportDAL.cs:73` | `SP_GetReportCategories` |
| `bindReportSection` `AdminReports.aspx.cs:2066` | `RoleManagementDAL.GetDefinedRoles` `RoleManagementDAL.cs:31` | `SP_AdminRoleM_GetRoles` |
| `showSubMenuList` `AdminReports.aspx.cs:1395` | `ReportBLL.GetReportNames` | `SP_RPT_GetReportNames` |
| `validateSaveReportTitle` `AdminReports.aspx.cs:1740` | `ReportBLL.GetReportTitles` → `ReportDAL.GetReportTitles` `ReportDAL.cs:36` | `SP_RPT_GetReportTitles` |
| `saveReportDetails` `AdminReports.aspx.cs:1771` | `ReportBLL.InsertCustomReports` `ReportBLL.cs:65` → `ReportDAL.InsertCustomReports` `ReportDAL.cs:50` | `SP_InsertCustomReports` |
| Auto Send in `saveReportDetails` `AdminReports.aspx.cs:1817` | `ReportBLL.InsertReportBuilderScheduler` `ReportBLL.cs:98` → `ReportDAL.InsertReportBuilderScheduler` `ReportDAL.cs:1596` | `USP_ReportBuilderScheduler_SaveUpdate` (`DBConstant.SP_InsertReportBuilderScheduler`) |
| Tab grants `AdminReports.aspx.cs:562` | `WebCommonTab.ShowHideTabControls(..., MenuPage.ADMIN_REPORT_MENU_ID)` | `Sp_AdminRoleM_GetTabRoleDet` / `Sp_GetTabUserDetails` |
| Leave `AdminReports.aspx.cs:4093` | `ReportDAL.GetEmployeeLeave` `ReportDAL.cs:422` | `USP_Report_Leave_LeaveReport` |
| Leave Ledger `AdminReports.aspx.cs:4100` | `GetLeaveLedgerData` `ReportDAL.cs:452` | `USP_Report_Leave_LeaveLedger` |
| Leave Summary `AdminReports.aspx.cs:4107` | `GetLeaveSummaryData` `ReportDAL.cs:481` | `USP_Report_Leave_LeaveSummary` |
| Leave Range `AdminReports.aspx.cs:4114` | `GetLeaveRangeData` `ReportDAL.cs:511` | `USP_Report_Leave_LeaveRange` |
| Pending Approvals `AdminReports.aspx.cs:4133` | `GetPendingApprovalsReport` `ReportDAL.cs:1805` | `USP_Report_Leave_PendingApprovals` |
| Leave Encashment | `GetLeaveEncashmentReportDetails` `ReportDAL.cs:1024` | `USP_Report_Leave_LeaveEncashmment` |
| Claim Event Based Leaves | `GetClaimEventLeaveReportDetails` `ReportDAL.cs:1049` | `USP_Report_Leave_ClaimEventLeave` |

`HRMS.Shared/HRMS.ReportBuilder/AdminReportBuilder.cs` is the Telerik Reporting class used by Static Reports.

## API endpoints

The React host calls Core API. Routes mount at `/api` (`app.js`) plus `/reports` (`routeIndex.js`), so a client path `/reports/saveCustomReport` is `POST /api/reports/saveCustomReport`. Handlers live in `reportsController.js` unless noted. `LoginEmployeeId` on run calls is set from `req.EID` in the controller, not from the browser body.

The WebForms host (`AdminReports.aspx`) has no API layer. Search, field load, save, and schedule are postbacks. No `WebMethod` on that code-behind.

### Builder lifecycle

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/reports/getMenuTabsByMenuName` | `MenuName` query (sent; no express-validator) | Resolve MenuId and active `TTabDetails` for that menu name | `Reports.js:130`, `reportsDAL.js:2535` |
| GET | `/api/dashBoard/GetPermissionRoleTabDetails` | `EmployerId` query required by `assertEmployerAccess`, `RoleId` query | Role tab grants | `DashBoardRoutes.js:62` |
| GET | `/api/dashBoard/GetPermissionUserTabDetailsByuserId` | `EmployerId` query required, `UserId` query (React sends the employee id) | User tab grants | `DashBoardRoutes.js:61` |
| GET | `/api/reports/getReportNames` | `ReportName` query required | Child reports enabled for the category | `Reports.js:132` |
| GET | `/api/reports/getReportFields` | `EmployerId` query required. `FormName` query is sent by `get-report-fields.ts` and is not in the validator | Column list for the child report | `Reports.js:157`, `validateRequestData.js:6` |
| GET | `/api/reports/getLeaveReportFields` | Same as `getReportFields` | Deprecated alias | `Reports.js:159` |
| GET | `/api/reports/getReportCategories` | none | Save-dialog categories | `Reports.js:160` |
| GET | `/api/entity/getRoles` | `employerId` query, read by `EntityController.getRoles` | Save-dialog sections (defined roles) | `EntityRoutes.js:8` |
| GET | `/api/reports/getReportTitles` | `EmployerId` query required, `ReportCategory` query required numeric, `ReportSection` query required | Duplicate-title check | `Reports.js:133`, `validateRequestData.js:308` |
| POST | `/api/reports/saveCustomReport` | Body `ReportOrigin`, `ReportTitle`, `Section`, `Query`, `EmployerId` required strings; `Categoryid`, `CreatedBy` required numeric | Insert `TCustomReports`, return `TransId` | `Reports.js:168`, `validateRequestData.js:89` |
| POST | `/api/reports/saveReportSchedule` | Body `ReportBuilderRecurranceId` required numeric, `EmployerId` required. Remaining recurrence fields are passed through to the procedure | Insert or update the schedule | `Reports.js:169`, `validateRequestData.js:114` |
| POST | `/api/leave/GetClaimEventLeaveReportData` | Body includes `Employerids` (access-checked), `LoginEmployeeId`, `FromDate`, `ToDate`, `IsActive`, `EmpIds`, `Organizationunitid`, `Employmentstatusid`, `Locationid`, `Fromdateofjoining`, `Todateofjoining`, `ParamList` | Claim Event Based Leaves extract | `LeaveRoutes.js:84`, `leaveDAL.js:2787` |

### Category runners the React page posts

Shared body on the leave family, unless the row says otherwise: `EmployerId`, `ParamList`, and a date pair. The controller adds `LoginEmployeeId`.

| Verb | Route | Required body (validator) | Stored procedure |
|---|---|---|---|
| POST | `/api/reports/generateLeaveReport` | `EmployerId`, `ParamList`; `FromDate` and `ToDate` must exist; one of leave dates or leave-initiated dates must be non-empty | `USP_Report_Leave_LeaveReport` |
| POST | `/api/reports/generateLeaveLedgerReport` | `EmployerId`, `FromDate`, `ToDate`, `ParamList` all non-empty | `USP_Report_Leave_LeaveLedger` |
| POST | `/api/reports/generateLeaveSummaryReport` | `EmployerId`, `ParamList` | `USP_Report_Leave_LeaveSummary` |
| POST | `/api/reports/generateLeaveRangeReport` | Same pair rule as Leave | `USP_Report_Leave_LeaveRange` |
| POST | `/api/reports/generatePendingApprovalsReport` | `EmployerId`, `ParamList`; `FromDate` and `ToDate` must exist and may be empty | `USP_Report_Leave_PendingApprovals` |
| POST | `/api/reports/generateLeaveEncashmentReport` | `EmployerId`, `FromDate`, `ToDate`, `ParamList` all non-empty | `USP_Report_Leave_LeaveEncashmment` |
| POST | `/api/reports/getEmployeeDetails` | category criteria plus `ParamList` | `USp_GetEmployeeReports` |
| POST | `/api/reports/getEmployeeFullInfoDetails` | same | `USp_GetEmployeeFullInfoReports` |
| POST | `/api/reports/getFamilyDetailsReport` | employee-info criteria | `USP_Report_EmployeeInfo_FamilyDetails` |
| POST | `/api/reports/getEducationCertificationReport` | employee-info criteria | `USP_Report_EmployeeInfo_EducationCertification` |
| POST | `/api/reports/getPolicyDocumentsReport` | employee-info criteria | `USP_Report_EmployeeInfo_PolicyDocuments` |
| POST | `/api/reports/getPassportVisaReport` | employee-info criteria | `USP_Report_EmployeeInfo_PassportVisaInfo` |
| POST | `/api/reports/getStatutoryInfoReport` | employee-info criteria | `USP_Report_EmployeeInfo_StatutoryInfo` |
| POST | `/api/reports/getBenefitVouchersReport` | employee-info criteria | `USP_Report_EmployeeInfo_BenefitVouchers` |
| GET | `/api/reports/getWorkLocationReport` | query criteria | `SP_RPT_vw_WorkLocationReport` |
| POST | `/api/reports/getDailyAttendanceReport` | attendance criteria | `Hrms_Sp_DailyAttendanceReport` |
| POST | `/api/reports/generateDayWiseAttendanceReport` | attendance criteria | `USP_Report_TimeAttendance_DayWiseAttendance` |
| POST | `/api/reports/getAttendanceForPayrollReport` | attendance criteria | `USP_GetAttendanceForPayroll` |
| POST | `/api/reports/getWorkFromHomeSummaryReport` | attendance criteria | `USP_Report_TimeAttendance_WorkFromHomeSummary` |
| POST | `/api/reports/getAttendanceRegularizationReport` | attendance criteria | `sp_vw_AttendanceRegularizationSummaryReports` |
| POST | `/api/reports/getOnDutyReport` | attendance criteria | `sp_vw_OnDutySummaryReports` |
| POST | `/api/reports/getOptionalHolidayReport` | attendance criteria | `USP_Report_TimeAttendance_OptionalHoliday` |
| POST | `/api/reports/getDayWiseOTReport` | attendance criteria | `USP_Report_TimeAttendance_Overtime_DayWise` |
| POST | `/api/reports/getLateInEarlyOutReport` | attendance criteria | `SP_Report_TimeAndAttendance_LateInEarlyOutReport` |
| POST | `/api/reports/getClaimOTDetailReport` | OT/claim criteria | `USP_Report_TimeAttendance_Overtime_Detail` |
| POST | `/api/reports/getClaimOTSummaryReport` | OT/claim criteria | `USP_Report_TimeAttendance_Overtime_Summary` |
| POST | `/api/reports/getPreApprovalOTReport` | OT/claim criteria | `USP_Report_TimeAttendance_Overtime_Planned` |
| POST | `/api/reports/getClaimCompOffReport` | OT/claim criteria | `USP_ClaimCompOff_Report` |
| POST | `/api/reports/getClaimLocumReport` | OT/claim criteria | `USP_ClaimLocum_Report` |
| POST | `/api/reports/getClaimPHReport` | OT/claim criteria | `USP_ClaimPH_Report` |
| POST | `/api/reports/getAppraisalRatingReport` | appraisal criteria | `USP_Report_PerfAssessment_AppraisalRating` |
| POST | `/api/reports/getCompetencyCategoryReport` | appraisal criteria | `USP_Report_PerfAssessment_CompetencyCategory` |
| POST | `/api/reports/getEmployeeAppraisalReport` | appraisal criteria | `SP_PMS_GetEmployeeAppraisalReport` |
| GET | `/api/reports/getAppraisalCycleList` | query criteria | `sp_GetPMSAppraisalCycles` |
| POST | `/api/reports/getSeparationsReport` | separation criteria | `USP_Report_Separation_Separations` |
| POST | `/api/reports/getExitInterviewReport` | separation criteria | `USP_Report_Separation_ExitInterview` |
| POST | `/api/reports/getSeparationClearanceReport` | separation criteria | `Usp_SeparationClearanceReport` |
| POST | `/api/reports/getRRSFieldsReport` | recruitment criteria | `USP_Report_Recruitment_RRSFields` |
| POST | `/api/reports/getCandidateFieldsReport` | recruitment criteria | `USP_Vw_RRSCandidateFieldsReport` |
| POST | `/api/reports/getVacancyAgeingReport` | recruitment criteria | `USP_Report_Recruitment_VacancyAgeing` |
| POST | `/api/reports/getRecruitmentStatusReport` | recruitment criteria | `USP_Report_Recruitment_Status` |
| POST | `/api/reports/getOpenPositionsReport` | recruitment criteria | `USP_Report_Recruitment_OpenPositions` |
| POST | `/api/reports/getTimeToFillReport` | recruitment criteria | `USP_Report_Recruitment_TimeToFill` |
| POST | `/api/reports/getTimeToHireReport` | recruitment criteria | `USP_Report_Recruitment_TimeToHire` |
| POST | `/api/reports/getHiringFunnelReport` | recruitment criteria | `USP_Report_Recruitment_HiringFunnel` |
| POST | `/api/reports/getRecruiterPerformanceReport` | recruitment criteria | `USP_Report_Recruitment_RecruiterPerformance` |
| POST | `/api/reports/getStageProgressBySourceReport` | recruitment criteria | `USP_Report_Recruitment_StageProgressBySource` |
| POST | `/api/reports/getSourceEffectivenessReport` | same handler as stage progress | `USP_Report_Recruitment_StageProgressBySource` |
| POST | `/api/reports/getOfferStatusReport` | recruitment criteria | `USP_Report_Recruitment_OfferStatus` |
| POST | `/api/reports/getOfferAgeingReport` | same handler as offer status | `USP_Report_Recruitment_OfferStatus` |
| POST | `/api/reports/getConfirmationStatusReport` | standard criteria | `USP_Report_Confirmation_ConfirmationStatus` |
| POST | `/api/reports/getWorkFlowGroupReport` | standard criteria | `USP_Report_Custom_WorkFlowGroup` |
| POST | `/api/reports/getAuditLogHistoryReport` | standard criteria | `USP_Report_Admin_AuditLogHistory` |
| POST | `/api/reports/getEmployeeSearchPurposeReport` | standard criteria | `USP_Report_Admin_EmployeeSearchPurpose` |
| POST | `/api/reports/getDeletedPersonalInfoAuditLogReport` | standard criteria | `USP_Report_Admin_DeletedPersonalInfoAuditLog` |
| POST | `/api/reports/getDataPrivacyAcknowledgmentReport` | standard criteria | `USP_DataPrivacyAcknowledgement_Report` |
| POST | `/api/reports/getUserAccessRightsReport` | standard criteria | `Sp_UserAccessRights_Rpt` |
| POST | `/api/reports/getBenefitVouchersEssReport` | standard criteria | `USP_Report_EmployeeInfo_BenefitVouchers` |
| POST | `/api/reports/getHelpDeskReport` | standard criteria | `USP_Report_ESS_HelpDesk` |
| POST | `/api/reports/getPreEmploymentReport` | BGV criteria | `USP_Report_BGV_PreEmployment` |
| POST | `/api/reports/getPostEmploymentReport` | BGV criteria | `USP_Report_BGV_PostEmployment` |
| POST | `/api/reports/getAssetMappingReport` | asset criteria | `SP_RPT_GetAssetMappingDetails` |
| POST | `/api/reports/getEmployeeCompensationReport` | compensation criteria | `SP_RPT_GetEmployeeCompensation` |
| POST | `/api/reports/getCandidateCompensationReport` | compensation criteria | `SP_RPT_GetCandidateCompensation` |
| GET | `/api/reports/getEmployeeCompetency` | query criteria | `SP_RPT_EmpCompetency` |
| GET | `/api/reports/getEmployeeSkillSummery` | `EmployerId`, `IsActive`, `EmpIds`, `ParamList` required | `SP_RPT_EmpSkillSummary` |
| POST | `/api/reports/getAssignedEmployeesReport` | criteria | `USP_vw_AssignedEmployeeReport` |

`/api/reports` also exposes Manage Reports reads (`getScheduledReportsList`, `getCustomReports`, `updateReportScheduleEnable`) and older GET report endpoints. Those belong to Manage Reports and other callers. `getRoleWiseAccessReport` builds a dynamic query (`reportsDAL.js:696`) instead of a named procedure.

## Stored procedures & tables involved

No domain wiki page covers this feature. Catalog one-liners cite `llm-wiki/reference/tables/hrms.md` where a row exists. Scheduler tables are absent from that catalog. Procedure files are under `HRMS-DATABASE/HRMS/STOREPROCEDURE/` unless noted.

`USP_ReportBuilderScheduler_SaveUpdate` inserts or updates `TReportBuilderRecurranceSchedule`, then calls `USP_ReportBuilderScheduler_RecurranceScheduleHistory_Save`.

| Object | File path | Purpose | Wiki |
|---|---|---|---|
| `TCustomReports` | `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql` | Saved report definition. No FK declared. | `llm-wiki/reference/tables/hrms.md` |
| `TReportCategories` | `HRMS-DATABASE/HRMS/TABLES/TReportCategories.sql` | Enabled category lookup. No FK declared. | same |
| `TFields` | `HRMS-DATABASE/HRMS/TABLES/TFields.sql` | Form field registry. No FK declared. | same |
| `TEmployeeDetail_Fields` | `HRMS-DATABASE/HRMS/TABLES/TEmployeeDetail_Fields.sql` | Employee-detail fields joined by `SP_GetTemplateFields`. FKs to `TEmployeeDetail_Section`, `TFieldType_LookUp`, `TAttachmentCategory`. | same |
| `TReportBuilderRecurranceSchedule` | `HRMS-DATABASE/HRMS/DDL/TReportBuilderRecurranceSchedule.sql` | Recurrence and recipients. `ReportBuilderRecurranceId` holds the custom-report `Transid`. No FK declared. | — |
| `TReportBuilderRecurranceScheduleHistory` | `HRMS-DATABASE/HRMS/DDL/64176/DDL - TReportBuilderRecurranceScheduleHistory.sql` | Snapshot written by the nested history procedure. No FK declared. | — |
| `TReportBuilderSchedulerLog` | `HRMS-DATABASE/HRMS/DDL/64176/DDL - TReportBuilderSchedulerLog.sql` | Scheduler run log. No FK declared. | — |
| `tMenuDetails` / `TTabDetails` / `TMenuHierarchy` | `HRMS-DATABASE/HRMS/TABLES/` | Sidebar URL and category-tab grants. | `llm-wiki/reference/tables/hrms.md` (`TDynamicMenuHierarchy` is the hierarchy catalog row) |
| `SP_GetTemplateFields` | `STOREPROCEDURE/SP_GetTemplateFields.sql` | SELECT field templates for `RequestType=REPORTS` | — |
| `SP_GetReportCategories` | `STOREPROCEDURE/SP_GetReportCategories.sql` | SELECT enabled categories | — |
| `SP_InsertCustomReports` | `STOREPROCEDURE/SP_InsertCustomReports.sql` | INSERT `TCustomReports`, return `TransId` | — |
| `SP_RPT_GetReportTitles` | `STOREPROCEDURE/` | Titles for the duplicate check | — |
| `SP_RPT_GetReportNames` | `STOREPROCEDURE/` | Child reports for a category | — |
| `SP_AdminRoleM_GetRoles` | `STOREPROCEDURE/` | Section dropdown | — |
| `USP_ReportBuilderScheduler_SaveUpdate` | `STOREPROCEDURE/USP_ReportBuilderScheduler_SaveUpdate.sql` | INSERT/UPDATE schedule, then history | — |
| `Sp_AdminRoleM_GetTabRoleDet` / `Sp_GetTabUserDetails` | `STOREPROCEDURE/` | Tab grants | — |

Category runners are read-only extracts. Their source tables belong to the owning domain (leave, attendance, recruitment, and so on) and are not redrawn here. The procedure names are the ones `reportsDAL.js` and `ReportDAL.cs` execute, listed in the API table above. Recruitment analytics that share a procedure: Source Effectiveness uses `USP_Report_Recruitment_StageProgressBySource`; Offer Ageing uses `USP_Report_Recruitment_OfferStatus`.

`llm-wiki/architecture/module-catalog.md` documents a different reporting engine (`OV_Rule_*` dashboard cards).

## Table relationships

No domain `erDiagram` exists. Edges are declared FKs on `CREATE TABLE`, or logical keys with no FK declared.

```mermaid
erDiagram
  TReportCategories ||--o{ TCustomReports : "Categoryid (no FK declared)"
  TCustomReports ||--o{ TReportBuilderRecurranceSchedule : "Transid to ReportBuilderRecurranceId (no FK declared)"
  TReportBuilderRecurranceSchedule ||--o{ TReportBuilderRecurranceScheduleHistory : "ReportBuilderRecurranceScheduleId (no FK declared)"
  TFields ||--o{ TCustomReports : "FormName and Query column keys (no FK declared)"
  TEmployeeDetail_Section ||--o{ TEmployeeDetail_Fields : "SectionID (FK_TEDS_SectionID)"
  TFieldType_LookUp ||--o{ TEmployeeDetail_Fields : "FieldTypeID (FK_TFLL_FieldTypeID)"
  TAttachmentCategory ||--o{ TEmployeeDetail_Fields : "AttachmentCategoryID (FK_TAC_ID)"
```

`TFields` and `TEmployeeDetail_Fields` are SELECT sources for `SP_GetTemplateFields`. `TReportBuilderSchedulerLog` has no declared FK to the schedule table.

## Known gaps

- **Menu URL is per employer.** Menu 55 is the React host for 224 DEV employers and `AdminReports.aspx` for 23. Menu 1310 Report Designer is `AdminReports.aspx` for 224 employers. Comments in `tab-permissions.ts` and `report-categories.ts` still say the React file is Report Designer on MenuId 1310.
- **Two titles on the React host.** `ReportBuilder.aspx` `Page Title` is "Report Designer". `App.tsx` renders the header "Report Builder".
- **`getMenuTabsByMenuName` is inline SQL.** It returns tabs only when `MenuName` maps to exactly one distinct `MenuId`. It does not filter `Employerid`, so the tab registry is shared across employers that share MenuId 55.
- **Dead file.** `HRM/Reports/ReportBuilder.aspx` is on disk and is not compiled in `HRMS.Web.csproj`.
- **No SystemModel-2 page.** `docs/SystemModels/SystemModel-2` is not in SourceCode. The August guide cited `domain/contexts/reporting.md`.
- **No llm-wiki domain page.** The database repo has no `llm-wiki` tree. Scheduler tables are missing from the mirrored `llm-wiki/reference/tables/hrms.md`. `module-catalog.md` "Reporting rule engine" is the dashboard `OV_Rule_*` family.
- **Role-wise access on the API** (`getRoleWiseAccessReport`) runs a dynamic query rather than a named procedure.
- **Some WebForms tabs still call `ReportBLL.ExecuteQuery`** over a view instead of `USP_Report_*`.
- **Manage Reports** owns list, edit, pause, and delete (`DeleteReports.aspx`, `/api/reports/getScheduledReportsList`).
- **`ReportBuilderEmailSender.cs`** emails due schedules and is not called from either page.
- **`TReportRecurranceHistory`** has a DDL alter under `DDL/117820/` and was not written by `USP_ReportBuilderScheduler_SaveUpdate` in the body read here.
- Category-runner source tables were not re-derived line by line from every procedure body.

## Reference

Confidence is **high** for the DEV menu-URL split (queried from `tMenuDetails`) and for the save/run chain on both hosts. Category-runner source tables were identified from the DAL `execute` calls, not from each procedure body.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Reports_React/ReportBuilder.aspx` and `src/App.tsx`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/hooks/useSaveReport.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/hooks/useTabPermissions.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/apis/save-report.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/logic/leave-reports.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/logic/report-categories.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/logic/tab-permissions.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports/AdminReports.aspx` and `AdminReports.aspx.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`ADMIN_REPORT_MENU_ID = 55`)
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/Reports.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/reportsController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/reportsDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/leaveDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Middlewares/validateRequestData.js`
- `HRMS.Scheduler/HRMS.BusinessLayer.Scheduler/ReportBuilderEmailSender.cs`

### TDG HRMS DB

- DEV `dbo.tMenuDetails` and `dbo.TMenuHierarchy` (MenuId 55, 1310, parent 9)
- `llm-wiki/reference/tables/hrms.md` (Backstage mirror: `apps/backstage/content/llm-wiki/reference/tables/hrms.md`)
- `llm-wiki/architecture/module-catalog.md` (does not cover this builder)
- `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql`
- `HRMS-DATABASE/HRMS/TABLES/TReportCategories.sql`
- `HRMS-DATABASE/HRMS/TABLES/TFields.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeDetail_Fields.sql`
- `HRMS-DATABASE/HRMS/DDL/TReportBuilderRecurranceSchedule.sql`
- `HRMS-DATABASE/HRMS/DDL/64176/DDL - TReportBuilderRecurranceScheduleHistory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetTemplateFields.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertCustomReports.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ReportBuilderScheduler_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (Reports & Analytics tree still lists Report Builder as Value 55)
