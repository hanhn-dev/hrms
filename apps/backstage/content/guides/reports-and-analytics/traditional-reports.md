---
confidence: high
last-analyzed: 2026-12-16
menu: Reports & Analytics
submenu: Traditional Reports
---

# Traditional Reports

## Overview

A report consumer needs a **named extract that already exists**, not a blank builder. They open **Reports & Analytics → Traditional Reports**, land on a role tab (Employee is always first; extra tabs follow their tenant role name), and pick a canned title under Recruitment, Employee Information, Time & Attendance, or Leave. The screen then asks only for the dates, people, business units, or recruitment filters that origin needs. **Grid View** returns rows they can sort, search, and export. Recruitment titles such as Hiring Funnel, Time to Fill, Time to Hire, Recruiter Performance, Stage Progress by Source, Source Effectiveness, Offer Status, Offer Ageing, Open Positions, and Vacancy Ageing also draw the same analysis charts Report Designer uses.

The list is `TCustomReports` rows someone already saved from **Report Builder** or **Report Designer**. Delete, rename, and pause live on **Manage Reports** / **Report Center**. This page does not insert, update, or delete a report definition. Opening the page does write one activity-log row (`ActivityTypeId` 501).

**Who is involved:**

- **Report consumer** — the logged-in user. Tabs come from `LoggedInEmployee.UserRole` through `buildSectionTabs`. On the shared Grid View path, the Employee tab replaces the employee filter with the logged-in id and, after the run, keeps only that employee's rows when an `empid` column is present. The Manager tab is a ceiling: an empty picker becomes the org hierarchy from `fn_getorghierarchybyemployeeid`; a picker selection is intersected with that hierarchy.
- **Report author** — whoever saved the `TCustomReports` row (title, `reportorigin`, `Query`, filters, `Section` = role name, `Categoryid` 1–4). Not this screen.
- **Global-access user** — can switch organisation (single-select). Changing org clears the selection and the grid.

There is no `llm-wiki/domain` lifecycle page for this runner. Table catalog rows live in `llm-wiki/reference/tables/hrms.md`. SourceCode `migration.md` is the note that this React host is a separate nav entry from Static Reports and that both stay live. `docs/SystemModels/SystemModel-2` no longer contains `domain/contexts/reporting.md` or `behavior/workflows/report-generation.md`.

## Workflow

```mermaid
flowchart TD
  Nav["Reports and Analytics"] --> Page["Reports_React/TraditionalReports.aspx"]
  Page --> Log["Sp_InsertActivityLog ActivityTypeId 501"]
  Page --> Token["Host mints JWT into localStorage"]
  Token --> App["TraditionalReportsApp"]
  App --> Tabs["Role tabs from UserRole name Employee always first"]
  Tabs --> Catalog["GET getCustomReports per category 1 to 4"]
  Catalog --> CatalogSP["SP_RPT_GetCustomReports"]
  CatalogSP --> Lists["Four category lists"]
  Lists --> Pick["Click a saved title"]
  Pick --> Kind{"reportorigin"}
  Kind -->|Funnel Time to Fill Hire Recruiter Performance| Analytics["RecruitmentAnalyticsReport own filters and Grid View"]
  Kind -->|Source funnel conversion Offer Status Offer Ageing| SavedUI["Dedicated saved-report screen"]
  Kind -->|Other origins| Criteria["Shared criteria"]
  Analytics --> OwnRun["That screen Grid View"]
  SavedUI --> OwnRun
  Criteria --> Go["Shared Grid View"]
  Go --> Scope["applySectionScope"]
  Scope --> Runner{"runner"}
  Runner -->|Named origin| Named["POST the matching reports endpoint"]
  Runner -->|Raw SQL Query| Custom["POST executeCustomReport"]
  Runner -->|Tilde origin with no runner| Fail["UnsupportedReportError"]
  OwnRun --> SP["Named USP_Report or SP_RPT"]
  Named --> SP
  Custom --> Load["SP_RPT_GetCustomReportsByid then ad-hoc SELECT"]
  SP --> Grid["Grid and where the origin has one an analysis chart"]
  Load --> Trunc["truncateRowsBySection on the shared path"]
  Trunc --> Grid
```

This page is a React SPA hosted in WebForms. Catalog load and Grid View are Axios calls to Node with `Authorization` from `localStorage`. The code-behind seeds session identity, writes the activity log, and sets the JWT. It does not bind the grid. There is no Telerik Report View on this host. Chart plus grid is the recruitment analysis screens and Open Positions / Recruitment Status on the shared path.

## Request journey

One request lives on this screen. Grid View ends as a SELECT result the user can export. Saving or deleting a definition is a different screen.

### Report consumer — run a canned report

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as TraditionalReports.aspx React
  participant App as Node API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Traditional Reports and clicks Grid View
  User->>UI: open the page
  UI->>App: WebForms Page_Load
  App->>SP: Sp_InsertActivityLog
  SP->>DB: INSERT TActivityLog ActivityTypeId 501
  User->>UI: pick a role tab
  UI->>App: GET getCustomReports Section Categoryid Employerid
  App->>SP: SP_RPT_GetCustomReports
  SP->>DB: SELECT TCustomReports for that section category and employer
  User->>UI: pick a title and set the filters that origin shows
  User->>UI: Grid View
  alt recruitment analysis or source or offer screen
    UI->>App: POST that report endpoint
    App->>SP: USP_Report_Recruitment family
    SP->>DB: scoped SELECT
  else named origin on the shared Grid View
    UI->>UI: applySectionScope
    UI->>App: POST the origin runner
    App->>SP: USP_Report or SP_RPT family
    SP->>DB: scoped SELECT
    UI->>UI: truncateRowsBySection on the Employee tab
  else Query is raw SQL
    UI->>App: POST executeCustomReport Transid
    App->>SP: SP_RPT_GetCustomReportsByid
    SP->>DB: load Query then ad-hoc SELECT
  else tilde origin has no runner
    UI-->>User: not supported yet use Static Reports
  end
  Note over User,DB: End - grid shows the extract the user can export
```

Pause, rename, and delete of saved reports are **Manage Reports** / **Report Center**. Creating a definition is **Report Builder** / **Report Designer**.

## Entry points

`migration.md` records `tMenuDetails` MenuName **Traditional Reports** → `~/HRM/Reports_React/TraditionalReports.aspx`. Do not follow `HRM/Reports/StaticReports.aspx` for this sidebar item. That URL is the sibling **Static Reports** entry.

The host moved from `HRM/Reports/TraditionalReports.aspx` on 2026-07-17. The page comment says no stub remains at the old path. The page title and React header both say **Traditional Reports**.

| UI page / API | Purpose |
|---|---|
| `HRMS.Web/HRMS.Web/HRM/Reports_React/TraditionalReports.aspx` | WebForms host. Hidden identity fields and `traditional_reports.js`. |
| `HRMS.Web/HRMS.Web/HRM/Reports_React/TraditionalReports.aspx.cs` | `Page_Load` (`:34`): activity log, session → hidden fields, `localStorage.Authorization`. |
| `HRMS.Web/HRMS.Web/HRM/Reports_React/src/main-traditional.tsx` | React mount into `#root`. |
| `HRMS.Web/HRMS.Web/HRM/Reports_React/src/components/TraditionalReports/TraditionalReportsApp.tsx` | Role tabs, four category lists, shared criteria, Grid View. |
| `…/TraditionalReports/RecruitmentAnalyticsReport.tsx` | Hiring Funnel, Recruiter Performance, Time to Fill, Time to Hire. |
| `…/SourceFunnel/SourceFunnelSavedReport.tsx` | Stage Progress by Source. |
| `…/SourceConversion/SourceConversionSavedReport.tsx` | Source Effectiveness. |
| `…/OfferStatus/OfferStatusSavedReport.tsx` | Offer Status. |
| `…/OfferAgeing/OfferAgeingSavedReport.tsx` | Offer Ageing. |
| `HRMS.Web/HRMS.Web/HRM/Reports_React/src/apis/traditional-reports.ts` | Catalog plus `runSavedReport` origin switch. |
| `HRMS.Web/HRMS.Web/HRM/Reports_React/src/logic/traditional-reports.ts` | Tab rules, criteria visibility, origin maps. |
| `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/Reports.js` | `/api/reports` router. |
| `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/reportsController.js` | JWT stamp (`req.EID`) then DAL. |
| `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/reportsDAL.js` | Named SPs and `executeCustomReport` ad-hoc SQL. |
| `HRMS.Web/HRMS.Web/HRM/Reports/StaticReports.aspx` | Sibling Static Reports (WebForms). Not this menu item. |

`ActivityDescription.TraditionalReports` is **501** (`HRMS.DataContract/Common/Enums.cs:434`). `CommonUtil.LogActivity` calls `Sp_InsertActivityLog`.

## Code → database call chain

Axios `baseURL` is `{API_BASE_URL}/api`. Node `Authorize` middleware. `LoginEmployeeId` on `executeCustomReport` and on runners that use `taEndpointWithLogin` is overwritten from the token (`req.EID`).

### Catalog, tabs, criteria

| Entry | React / Node | Stored procedure |
|---|---|---|
| Host `Page_Load` `TraditionalReports.aspx.cs:35` | `CommonUtil.LogActivity(501)` → `ActivityHelper.LogActivity` `ActivityHelper.cs:32` | `Sp_InsertActivityLog` (INSERT `TActivityLog`; reads `TRoles`, `TUsers`, `TUserEmployee`) |
| Admin extra tabs `TraditionalReportsApp.tsx:155` | `getReportSections` `save-report.ts:30` → `GET /api/entity/getRoles` → `EntityDAL.getRoles` `EntityDAL.js:47` | `SP_AdminRoleM_GetRoles` (`GetRolesParamters.js:11`) |
| Catalog `TraditionalReportsApp.tsx:167` | `sectionQueryNames` then `getSavedReports` `traditional-reports.ts:39` → `GET /api/reports/getCustomReports` → `reportsDAL.getCustomReports` `reportsDAL.js:2294` | `SP_RPT_GetCustomReports` |
| Visibility after catalog | `isReportVisible` `traditional-reports.ts:276` | — |
| Org picker `TraditionalReportsApp.tsx:145` | `getOrganizations` `lookups.ts:68` | `SP_GetGlobalAccessEmployerList` |
| BU label | `useBusinessUnitLabel` → `GET /api/dashBoard/GetEmployerBusinessUnitLabel` | `SP_GetBusinessUnitByEmployerId` |
| Employee picker `TraditionalReportsApp.tsx:379` | `getEmployees` `lookups.ts:334` → `GET /api/reports/getEmployeeListForReports` (no `IsActive`) | `SP_RPT_GetEmployeeDetails` (`reportsDAL.js:1707`), page employer |
| Exit Interview picker `TraditionalReportsApp.tsx:377` | `getExitInterviewEmployees` `lookups.ts:360` with `IsActive=N` | `SP_RPT_GetAllEmployeeRoleWiseDet` (`reportsDAL.js:1693`) |
| BU tree `TraditionalReportsApp.tsx:396` | `getBusinessUnitsRaw` `lookups.ts` → `GET /api/overTime/OTManagementFetchMasterData` `requestType=BusinessUnit` | `USP_Employer_Master_Data_Select` |
| Manager scope `TraditionalReportsApp.tsx:196` | `getOrgHierarchyEmployeeIds` `tab-permissions.ts:84` → `GET /api/reports/getOrgHierarchyEmployeeIds` → `reportsDAL.js:2521` | `fn_getorghierarchybyemployeeid(@EmployeeId, -2)` (TVF) |
| Grid headers | `getReportFields` `get-report-fields.ts:9` → `GET /api/reports/getReportFields` → `reportsDAL.js:2823` | `SP_GetTemplateFields` |
| Shared `run` `TraditionalReportsApp.tsx:562` | `applySectionScope` `traditional-reports.ts:210` then origin runner then `truncateRowsBySection` `traditional-reports.ts:167` | (see origin tables) |

`@Section` is `VARCHAR(20)`. `sectionQueryNames` (`traditional-reports.ts:77`) queries the raw role name, the `&`-decoded name, and the `&amp;`-encoded name so a stored entity still matches after truncation.

### Origin routing (`runSavedReport`, `apis/traditional-reports.ts:62`)

Order is fixed: Employee Information → Time & Attendance → view-to-SP std map → Performance Assessment → Employee Appraisal → RRS Fields → Leave map → `runCategoryReport` → tilde `UnsupportedReportError` → raw SQL `executeCustomReport`.

Dedicated recruitment screens (`TraditionalReportsApp.tsx:791`) never enter `runSavedReport`. They post their own endpoints and do not call `applySectionScope` or `truncateRowsBySection`.

| `reportorigin` family | React | Node | Stored procedure |
|---|---|---|---|
| Employee Details / Full Information | `runEmployeeInfoReport` `employee-info-report.ts:34` / `:45` | `POST getEmployeeDetails`, `getEmployeeFullInfoDetails` | `USp_GetEmployeeReports` (`reportsDAL.js:64`), `USp_GetEmployeeFullInfoReports` |
| Family / Education / Policy / Passport / Statutory / Benefit Vouchers | `path === 'infoSp'` `employee-info-report.ts:72` | `POST getFamilyDetailsReport`, `getEducationCertificationReport`, `getPolicyDocumentsReport`, `getPassportVisaReport`, `getStatutoryInfoReport`, `getBenefitVouchersReport` | `USP_Report_EmployeeInfo_FamilyDetails`, `_EducationCertification`, `_PolicyDocuments`, `_PassportVisaInfo`, `_StatutoryInfo`, `_BenefitVouchers` |
| Employee Competency / Work Location / Assigned Employees | `employee-info-report.ts:57` / `:91` / assigned path | `GET getEmployeeCompetency`, `GET getWorkLocationReport`, `POST getAssignedEmployeesReport` | `SP_RPT_EmpCompetency`, `SP_RPT_vw_WorkLocationReport`, `USP_vw_AssignedEmployeeReport` |
| Attendance, Payroll, WFH, AR, On Duty, Claim/OT, Punch, Daily Absent, Late In/Early Out, Day Wise, Optional Holiday | `runTimeAttendanceReport` `time-attendance-report.ts` | T&A POSTs in `Reports.js:31-45`; leftover GETs for punch / absent / half-day | `Hrms_Sp_DailyAttendanceReport`, `USP_Report_TimeAttendance_DayWiseAttendance`, `USP_GetAttendanceForPayroll`, `USP_Report_TimeAttendance_WorkFromHomeSummary`, `sp_vw_AttendanceRegularizationSummaryReports`, `sp_vw_OnDutySummaryReports`, `USP_Report_TimeAttendance_Overtime_Detail` / `_Summary` / `_Planned` / `_DayWise`, `USP_ClaimCompOff_Report`, `USP_ClaimLocum_Report`, `USP_ClaimPH_Report`, `USP_Report_TimeAttendance_OptionalHoliday`, `SP_Report_TimeAndAttendance_LateInEarlyOutReport`, `SP_GetCheckinCheckoutTimeForAllEmployee`, `Sp_GetEmpDailyAbsentRpt`, `SP_RPT_EmpCheckInCheckOut`, `Sp_GetEmpAttendanceDetails` |
| Confirmation, WorkFlow Group, Audit Log, Employee Search Purpose, Deleted Personal Info, Help Desk, Pre Employment, OnBoarded Employee, Exit Interview | `SP_VIEW_STD_ENDPOINTS` `traditional-reports.ts:878` | matching `POST /api/reports/get*Report` | `USP_Report_Confirmation_ConfirmationStatus`, `USP_Report_Custom_WorkFlowGroup`, `USP_Report_Admin_AuditLogHistory`, `USP_Report_Admin_EmployeeSearchPurpose`, `USP_Report_Admin_DeletedPersonalInfoAuditLog`, `USP_Report_ESS_HelpDesk`, `USP_Report_BGV_PreEmployment`, `USP_Report_BGV_PostEmployment`, `USP_Report_Separation_ExitInterview` |
| Appraisal Rating / Competency & Category | `SP_VIEW_PA_ENDPOINTS` `traditional-reports.ts:897` | `POST getAppraisalRatingReport`, `getCompetencyCategoryReport` | `USP_Report_PerfAssessment_AppraisalRating`, `USP_Report_PerfAssessment_CompetencyCategory` |
| Employee Appraisal | `SP_EMPLOYEE_APPRAISAL_ENDPOINT` `traditional-reports.ts:918` | `POST getEmployeeAppraisalReport` | `SP_PMS_GetEmployeeAppraisalReport` |
| RRS Fields | `SP_VIEW_RRS_ENDPOINT` `traditional-reports.ts:903` | `POST getRRSFieldsReport` | `USP_Report_Recruitment_RRSFields` |
| Leave / Summary / Ledger / Range / Pending Approvals / Encashment | `TYPED_LEAVE_ENDPOINTS` `traditional-reports.ts:567` | `POST /api/reports/generateLeave*Report` | `USP_Report_Leave_LeaveReport`, `_LeaveSummary`, `_LeaveLedger`, `_LeaveRange`, `_PendingApprovals`, `_LeaveEncashmment` |
| Claim Event Based Leaves | same map, route `/leave/GetClaimEventLeaveReportData` | `LeaveRoutes.js:87` → `leaveDAL.GetClaimEventLeaveReportData` `leaveDAL.js:2754` | `USP_Report_Leave_ClaimEventLeave` |
| Hiring Funnel, Recruiter Performance, Time to Fill, Time to Hire | `RecruitmentAnalyticsReport.tsx` | `POST getHiringFunnelReport`, `getRecruiterPerformanceReport` (+ `getRecruiterPerformanceDetail`), `getTimeToFillReport`, `getTimeToHireReport` | `USP_Report_Recruitment_HiringFunnel`, `USP_Report_Recruitment_RecruiterPerformance`, `USP_Report_Recruitment_TimeToFill`, `USP_Report_Recruitment_TimeToHire` |
| Stage Progress by Source / Source Effectiveness | `SourceFunnelSavedReport` / `SourceConversionSavedReport` via `source-report.ts` | `POST getStageProgressBySourceReport` and `getSourceEffectivenessReport` (alias of the same DAL method, `reportsController.js:167`) | `USP_Report_Recruitment_StageProgressBySource` |
| Offer Status / Offer Ageing | `offer-report.ts` | `POST getOfferStatusReport` and `getOfferAgeingReport` (alias, `reportsController.js:169`) | `USP_Report_Recruitment_OfferStatus` |
| Open Positions | `runOpenPositionsSaved` `traditional-category-runner.ts:152` | `POST getOpenPositionsReport` | `USP_Report_Recruitment_OpenPositions` |
| Vacancy Ageing | `getVacancyAgeingRows` from `TraditionalReportsApp.tsx:627` | `POST getVacancyAgeingReport` | `USP_Report_Recruitment_VacancyAgeing` |
| Recruitment Status / Candidate Fields | `runCategoryReport` `traditional-category-runner.ts:227` | `POST getRecruitmentStatusReport`, `getCandidateFieldsReport` | `USP_Report_Recruitment_Status`, `USP_Vw_RRSCandidateFieldsReport` |
| Separations / Separation Clearance | `runSeparationReport` | `POST getSeparationsReport`, `getSeparationClearanceReport` | `USP_Report_Separation_Separations`, `Usp_SeparationClearanceReport` |
| Compensation / Asset | category runners | `POST getEmployeeCompensationReport`, `getCandidateCompensationReport`, `getAssetMappingReport` | `SP_RPT_GetEmployeeCompensation`, `SP_RPT_GetCandidateCompensation`, `SP_RPT_GetAssetMappingDetails` |
| Role Wise Menu Access / Role Wise Report Access | `runRoleWisePivot` `traditional-category-runner.ts:284` | `POST getRoleWiseAccessReport` `reportsDAL.js:696` | Ad-hoc SELECT on `vw_RoleWiseMenuReport` / `vw_RoleWiseStaticReport`, wrapped in `Sp_OpenEncryptionKeys` / `SP_CloseEncryptionKey` |
| Raw-SQL `Query` | `POST /api/reports/executeCustomReport` `traditional-reports.ts:245` | `reportsDAL.executeCustomReport` `reportsDAL.js:249` | `SP_RPT_GetCustomReportsByid` (`:2311`), then `request.query` of the saved text. Encryption wrap unless the text already contains `dbo.USp_GetEmployeeReports` |

Leave Summary drops zero-balance rows in the browser (`dropZeroLeaveBalanceRows`) after the SP returns (`traditional-reports.ts:267`).

`HRMS.Shared/HRMS.ReportBuilder/AdminReportBuilder.cs` is the Telerik class Static Reports uses for Report View. This page does not call it.

## API endpoints

All of the following require `Authorize` (JWT). Success is typically HTTP 200 with a raw recordset array. Validation failures on `getCustomReports` return HTTP 400 from `validateRequestData`.

### Shared (this page always uses these)

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/reports/getCustomReports` | Query required: `Section` string, `Employerid` numeric, `Categoryid` numeric | Non-deleted saved reports for one role tab and category | `Reports.js:123`, `validateRequestData.js:246`, `traditional-reports.ts:39` |
| GET | `/api/entity/getRoles` | `employerId` | Administrator extra section tabs | `EntityRoutes.js:8`, `save-report.ts:30` |
| GET | `/api/dashBoard/GetGlobalAccessEmployerList` | `employeeId` required | Organization picker (global-access users, single-select). Route file registers `getGlobalAccessEmployerList` | `DashBoardRoutes.js:61`, `lookups.ts:76` |
| GET | `/api/dashBoard/GetEmployerBusinessUnitLabel` | `employerId` required | Tenant BU label | `DashBoardRoutes.js:309` |
| GET | `/api/reports/getEmployeeListForReports` | `EmployerId` required, `LoginEmployeeId` from JWT. Optional `IsActive` (`Y` / `N` / empty) | Criteria employee picker. No `IsActive` → `SP_RPT_GetEmployeeDetails`. `IsActive` present → `SP_RPT_GetAllEmployeeRoleWiseDet` | `Reports.js:12`, `reportsDAL.js:1668`, `lookups.ts:334` and `:360` |
| GET | `/api/overTime/OTManagementFetchMasterData` | `employerIds` required, `requestType` = `BusinessUnit` | Business-unit tree | `OverTimeRoutes.js:43` |
| GET | `/api/reports/getOrgHierarchyEmployeeIds` | `EmployeeId` string required | Manager section employee ids | `Reports.js:131`, `reportsController.js:812` |
| GET | `/api/reports/getReportFields` | `EmployerId` required. `FormName` optional (DAL default `LEAVEREPORTS`) | Header DisplayName and selected columns | `Reports.js:157`, `get-report-fields.ts:9` |
| POST | `/api/reports/executeCustomReport` | Body required: `Transid` numeric, `EmployerId` numeric. Optional: `Section`, `EmpIds`, `OrgUnitIds`, `EmployeeStatus`, `ReportingType`. `LoginEmployeeId` from JWT | Load `Query` by Transid and run it | `Reports.js:20`, `reportsController.js:227`, `traditional-reports.ts:245` |
| POST | `/api/leave/GetClaimEventLeaveReportData` | Body includes `LoginEmployeeId`, `FromDate`, `ToDate`, `Employerids`, `IsActive`, `EmpIds`, `Organizationunitid`, `ParamList` | Claim Event Based Leaves origin | `LeaveRoutes.js:87`, `traditional-reports.ts:573` |

### Category runners used from Grid View

Same `/api/reports/*` family as Report Designer. Traditional Reports rebuilds the payload from the saved `~` query plus on-screen filters. Representative routes this host POSTs:

| Verb | Route | Purpose | Source |
|---|---|---|---|
| POST | `/api/reports/generateLeaveReport` and Ledger / Summary / Range / Pending Approvals / Encashment | Leave origins | `traditional-reports.ts:567` |
| POST | `/api/reports/getEmployeeDetails`, `getEmployeeFullInfoDetails`, `getFamilyDetailsReport`, and the other EI posts; GET `getEmployeeCompetency`, `getWorkLocationReport` | Employee Information | `employee-info-report.ts` |
| POST | `/api/reports/getDailyAttendanceReport` and sibling T&A posts | Time & Attendance | `time-attendance-reports.ts`, `Reports.js:31` |
| POST | `/api/reports/getConfirmationStatusReport`, `getWorkFlowGroupReport`, `getAuditLogHistoryReport`, `getHelpDeskReport`, `getPreEmploymentReport`, `getPostEmploymentReport`, `getExitInterviewReport` | `SP_VIEW_STD_ENDPOINTS` | `traditional-reports.ts:878` |
| POST | `/api/reports/getAppraisalRatingReport`, `getCompetencyCategoryReport`, `getEmployeeAppraisalReport` | Performance Assessment | `traditional-reports.ts:897` / `:918` |
| POST | `/api/reports/getHiringFunnelReport`, `getRecruiterPerformanceReport`, `getRecruiterPerformanceDetail`, `getTimeToFillReport`, `getTimeToHireReport` | Recruitment analysis screens | `RecruitmentAnalyticsReport.tsx` |
| POST | `/api/reports/getStageProgressBySourceReport`, `getSourceEffectivenessReport` | Source funnel and source conversion | `source-report.ts` |
| POST | `/api/reports/getOfferStatusReport`, `getOfferAgeingReport` | Offer screens | `offer-report.ts` |
| POST | `/api/reports/getOpenPositionsReport`, `getVacancyAgeingReport`, `getRecruitmentStatusReport`, `getCandidateFieldsReport`, `getRRSFieldsReport` | Other Recruitment origins | `traditional-category-runner.ts`, `Reports.js:79` |
| GET | `/api/reports/getRRSNumbers`, `getRecruitmentPositionTitles`, `getRRSStatuses`, `getRRSJobLocations`, `getRRSRecruiterNames` | Recruitment filter lists (`SP_GetRRSNumbersForReport` and sibling lookups) | `Reports.js:88` |

Not used by this host: `POST saveCustomReport`, `saveReportSchedule`; `GET getScheduledReportsList`, `getCustomReportsForDelete`; `PUT updateCustomReportsById`, `updateReportScheduleEnable`; `DELETE getDelCustomReports`. Those belong to Report Designer and Report Center / Manage Reports.

This page has no C# Web API controller and no `WebMethod` / `PageMethod` on the ASPX code-behind.

## Stored procedures & tables involved

No domain wiki page covers this feature. Catalog one-liners cite `llm-wiki/reference/tables/hrms.md`. The DB repo has no `llm-wiki` folder in this workspace; the rows below were read from the Backstage mirror `apps/backstage/content/llm-wiki/reference/tables/hrms.md`.

The live catalog procedure is `SP_RPT_GetCustomReports`. `SP_GetCustomReports.sql` is an older twin and is not what Node `getCustomReports` executes. Raw-SQL runs load the definition with `SP_RPT_GetCustomReportsByid`. The client sends `Transid`, not `Query`.

| Object | File path | Purpose | Wiki |
|---|---|---|---|
| `TCustomReports` | `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql` | Canned definition: title, `Section` (role name, `VARCHAR(20)`), `Categoryid`, `Query`, `reportorigin`, filters, `IsAllowGlobalAccess`, `ReportEmployerIds`. No FK in the CREATE script. | `llm-wiki/reference/tables/hrms.md` |
| `TReportCategories` | `…/TABLES/TReportCategories.sql` | Category lookup. This page hardcodes ids **1–4**. No FK in the CREATE script. | same |
| `TFields` | `…/TABLES/TFields.sql` | Form field registry for grid headers (`DisplayName`). | same |
| `TActivityLog` | `…/TABLES/` (insert from `Sp_InsertActivityLog.sql`) | One row on page open, `ActivityTypeId` 501. | same |
| `tMenuDetails` | menu DML / `migration.md` | Sidebar URL `~/HRM/Reports_React/TraditionalReports.aspx`. | `hrms.md` (`TDynamicMenuHierarchy`) |
| `SP_RPT_GetCustomReports` | `…/STOREPROCEDURE/SP_RPT_GetCustomReports.sql` | SELECT non-deleted rows for Section + Categoryid + Employerid | — |
| `SP_GetCustomReports` | `…/STOREPROCEDURE/SP_GetCustomReports.sql` | Older catalog body. Node does not call it. | — |
| `SP_RPT_GetCustomReportsByid` | `…/STOREPROCEDURE/SP_RPT_GetCustomReportsByid.sql` | Load one definition for `executeCustomReport` | — |
| `Sp_InsertActivityLog` | `…/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-open audit | — |
| `SP_RPT_GetEmployeeDetails` | `…/STOREPROCEDURE/` | Employee multi-select (no `IsActive`) | — |
| `SP_RPT_GetAllEmployeeRoleWiseDet` | same | Exit Interview picker (`IsActive=N`) | — |
| `SP_AdminRoleM_GetRoles` | same | Extra Administrator tabs | — |
| `SP_GetGlobalAccessEmployerList` | same | Organization picker | — |
| `SP_GetBusinessUnitByEmployerId` | same | BU label | — |
| `USP_Employer_Master_Data_Select` | same | Business-unit tree | — |
| `SP_GetTemplateFields` | same | Header field metadata | — |
| `fn_getorghierarchybyemployeeid` | `…/FUNCTIONS/fn_GetOrgHierarchyByEmployeeid.sql` | Manager employee-id scope (`RankLevel = -2`) | — |
| `Sp_OpenEncryptionKeys` / `SP_CloseEncryptionKey` | `…/STOREPROCEDURE/` | Wrap around ad-hoc `executeCustomReport` and the role-wise pivot | — |

Category runners are read-only extracts. Bodies live under `HRMS-DATABASE/HRMS/STOREPROCEDURE/` unless noted. The names above were taken from `reportsDAL.js` / `leaveDAL.js` `.execute(...)` calls, not re-derived from every procedure body.

`llm-wiki/architecture/module-catalog.md` documents a different reporting engine (`OV_Rule_*` dashboard cards).

## Table relationships

No domain `erDiagram` exists. Edges below are logical keys. `TCustomReports.sql` and `TReportCategories.sql` declare no foreign keys. Category-runner source tables (leave request, attendance, RRS) belong to those domains and are omitted.

```mermaid
erDiagram
  TReportCategories ||--o{ TCustomReports : "Categoryid (no FK declared)"
  TCustomReports }o--|| TEmployerDetails : "employerid (no FK declared)"
  TCustomReports }o--o| TEmployee : "CreatedBy LastModifyby (no FK declared)"
  TFields ||--o{ TCustomReports : "FormName and Query column keys (no FK declared)"
  TActivityLog }o--|| TEmployee : "EmployeeId (no FK declared)"
  TRoles ||--o{ TActivityLog : "UserRole looked up at insert (no FK declared)"
```

`Section` is a role-name string (Employee, Manager, Administrator, HR, and tenant role names), not an FK to `TRoles`. `Query` is either view SQL or a `~`-delimited ParamList plus saved filters. `TFields` is a SELECT source for grid headers (`SP_GetTemplateFields`). Scheduler tables (`TReportBuilderRecurranceSchedule`) are not read on this page. `Sp_InsertActivityLog` also reads `TUsers` and `TUserEmployee` to resolve `UserRole` before the insert.

## Known gaps

- **Filename vs sibling menu.** Sidebar **Traditional Reports** opens `Reports_React/TraditionalReports.aspx`. **Static Reports** opens `StaticReports.aspx`. Both stay in the nav (`migration.md`).
- **No Telerik Report View.** Static Reports hands off to `AdminReportBuilder`. This React page has Grid View, plus analysis charts on the recruitment origins listed above.
- **No save / delete on this page.** Persistence is Report Builder / Report Designer (insert) and Manage Reports / Report Center (edit / delete / pause). The only write here is `TActivityLog` on page open.
- **Four categories only.** Report Designer has more category tabs. This page lists Categoryid 1–4 (`TR_CATEGORIES`, `traditional-reports.ts:24`). `runSavedReport` can still execute other origins if a row were listed under those four ids.
- **Two catalog procedures.** Node calls `SP_RPT_GetCustomReports`. `SP_GetCustomReports.sql` is the older twin.
- **Ad-hoc SQL.** Origins that miss every named-SP map run `TCustomReports.Query` through `executeCustomReport` (`reportsDAL.js:249`), which splices `EmpId` / business-unit / section predicates into the saved text and executes it with `request.query`. Role-wise pivot does the same against `vw_RoleWiseMenuReport` and `vw_RoleWiseStaticReport`.
- **Unsupported origins.** A `~` saved report whose origin matches no category throws `UnsupportedReportError` and tells the user to use Static Reports (`traditional-reports.ts:238`).
- **Section scope is not universal.** `applySectionScope` and `truncateRowsBySection` run on the shared `run()` path. Open Positions uses the scoped filters. Vacancy Ageing computes `scoped` and then posts the unscoped `filters` (`TraditionalReportsApp.tsx:612`). The dedicated recruitment analysis, source, and offer screens do not call either function.
- **Manager scope is a ceiling.** A Manager selection is intersected with the hierarchy. An empty selection becomes the hierarchy. A failed hierarchy fetch falls closed to the logged-in id (`traditional-reports.ts:218`).
- **Employee picker.** Most origins use `SP_RPT_GetEmployeeDetails` on the page employer. Exit Interview uses `SP_RPT_GetAllEmployeeRoleWiseDet` with `IsActive=N`. Other inactive-only dropdowns are not on this page.
- **Super-user org list.** The picker renders only when `isGlobalAccess === 'Y'` (`TraditionalReportsApp.tsx:144`).
- **SystemModel-2 pages cited by the 2026-08-20 guide are gone** from `docs/SystemModels/SystemModel-2` (`reporting.md`, `report-generation.md`).
- **No llm-wiki domain page.** `module-catalog.md` “Reporting rule engine” is the dashboard `OV_Rule_*` family. `d:\TDG HRMS DB\llm-wiki` is not in this workspace.
- **Menu row was not re-queried** against DEV in this pass. The URL is taken from SourceCode `migration.md` (NavigateURL table). Numeric MenuId was not confirmed here.
- **Category-runner table bodies** were identified from DAL `.execute` names. Column lists and filters inside each `USP_Report_*` were not re-read line by line.

## Reference

Confidence is **high** for the menu URL recorded in `migration.md`, the React host, catalog load, the Grid View origin switch, the dedicated recruitment screens, the activity-log write, and the Node `executeCustomReport` path. Category-runner source tables were not re-derived from every procedure body.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Reports_React/TraditionalReports.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/main-traditional.tsx`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/components/TraditionalReports/TraditionalReportsApp.tsx`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/components/TraditionalReports/RecruitmentAnalyticsReport.tsx`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/components/TraditionalReports/SourceFunnel/SourceFunnelSavedReport.tsx`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/components/TraditionalReports/SourceConversion/SourceConversionSavedReport.tsx`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/components/TraditionalReports/OfferStatus/OfferStatusSavedReport.tsx`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/components/TraditionalReports/OfferAgeing/OfferAgeingSavedReport.tsx`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/apis/traditional-reports.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/apis/traditional-category-runner.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/logic/traditional-reports.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/logic/employee-info-reports.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/logic/time-attendance-reports.ts`
- `HRMS.Web/HRMS.Web/HRM/Reports_React/src/logic/recruitment-reports.ts`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/Reports.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/reportsController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/reportsDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/leaveDAL.js` (`GetClaimEventLeaveReportData`)
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Middlewares/validateRequestData.js` (`getCustomReports`)
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`TraditionalReports = 501`)
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `migration.md` (Traditional Reports → `Reports_React/TraditionalReports.aspx`)

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (`TCustomReports`, `TReportCategories`, `TFields`, `TActivityLog`) — read from `apps/backstage/content/llm-wiki/`
- `llm-wiki/architecture/module-catalog.md` (does not cover this runner)
- `HRMS-DATABASE/HRMS/TABLES/TCustomReports.sql`
- `HRMS-DATABASE/HRMS/TABLES/TReportCategories.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RPT_GetCustomReports.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomReports.sql` (older twin)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RPT_GetCustomReportsByid.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/fn_GetOrgHierarchyByEmployeeid.sql`
