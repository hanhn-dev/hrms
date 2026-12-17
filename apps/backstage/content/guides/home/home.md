---
confidence: high
last-analyzed: 2026-12-16
menu: Home
---

# Home

## Overview

Home is the page an employee lands on after they sign in. The left nav item has no submenu. `DashBoard.aspx` only hosts an iframe. `DashboardFlip.aspx` then chooses which page that iframe shows.

When `employee.DashBoardType` is empty, the iframe loads the React page `HRM/DashBoard_React/DashBoard_old.aspx`. The route `DASHBOARD_HOMEPAGE` renders `DashboardCharts`. The employee sees preference cards, in the order they last saved. On load the page asks which cards are on, whether this person is an approver, and whether Celebrations Hub is enabled. Approvers get a team side on attendance, leave, and timesheet. Everyone else stays on their own numbers. The card names the page maps are Quick Links, Attendance, My Team, Allocated Vs Logged Hrs, New Joinee(s)/Refer a friend, Timesheet, News & Events, Holidays, Leave, Violation & Occurrence, Vacancies by location, Headcount by BU, and Upcoming Trainings. A policy sign-off reminder sits above the cards when documents are waiting. The header can switch the same page to a management dashboard (New Look is the one shown first) or, when the employer has turned the hub on, to Celebrations. News & Events can open that same Celebrations view on a broadcast or on news and announcements.

Saving preferences writes the selected card ids for that employee. Resetting sends preference ids `0`. The procedure stores that as NULL. The next load treats a missing or `0` list as every active master card whose module the root employer has turned on.

When `DashBoardType` is set, the iframe loads the older Angular page `DashBoard_old.aspx` instead. That page posts WebMethods on itself and calls the shared data layer with Enterprise Library. The React page calls the Core API, which executes procedures with `request().execute`. Those two shells are the two live Home paths.

`docs/SystemModels/SystemModel-2` no longer has a surfaces or celebrations context page. The only file left there is the 360 Feedback ADR, so the live pages above are the source for which shell runs. There is no llm-wiki domain page for the home layout. Preference and holiday rows are catalogued in `llm-wiki/reference/tables/hrms.md` (`TEmployeeHomePagePreferences`, `THomePagePreferences`, `THolidayMaster`, `TCustomerSettings`, `TChartPermissions`, `TNewsAndEvents`). Attendance and leave cards read the same day and leave records described in `llm-wiki/domain/attendance-lifecycle.md` and `llm-wiki/domain/leave-lifecycle.md`.

## Workflow

```mermaid
flowchart TD
  Nav["Left nav Home"] --> Host["DashBoard.aspx iframe"]
  Host --> Flip["DashboardFlip.aspx"]
  Flip --> React["React DashBoard_old.aspx DashboardCharts"]
  Flip --> Angular["Angular DashBoard_old.aspx WebMethods"]
  React --> Pref["GET GetEmployeePreferences"]
  React --> Appr["GET GetIsApproverStatus"]
  React --> Web["GET GetEmployerWebConfig"]
  Pref --> PrefSP["SP_GetEmployeePreferences"]
  Appr --> ApprSP["SP_CheckIsEmployeeApprover"]
  Web --> WebSP["SP_GetCustomerSettings"]
  PrefSP --> Cards["Visible preference cards"]
  Cards --> Links["Quick Links"]
  Cards --> Att["Attendance"]
  Cards --> Team["My Team"]
  Cards --> News["News and Events"]
  Cards --> Hol["Holidays"]
  Cards --> Leave["Leave"]
  Cards --> Ts["Timesheet cards"]
  Cards --> Jobs["New joinee and jobs"]
  Cards --> Viol["Violations"]
  Cards --> Vac["Vacancies and headcount"]
  Cards --> Trn["Upcoming trainings"]
  Links --> LinkSP["SP_DB_GetEmployeeProfile and SP_GetAllDashboardOptions"]
  Att --> AttSP["SP_DB_EmployeeAttendanceDetails"]
  Team --> TeamSP["SP_Get_MyTeamCard_DirectReportees and SP_GetHomePageEmpDirectoryNew"]
  News --> NewsSP["SP_GetHomeNewsAndEvents"]
  News --> Hub["Celebrations view"]
  Hol --> HolSP["SP_DB_GetCalendarList and SP_DB_GetCalenderHolidayList"]
  Leave --> LeaveSP["SP_LA_GetEmployeeLeaveDet and SP_GetTeamLeaveCard"]
  Ts --> TsSP["USP_TS_GetProjectDetails_Latest"]
  Jobs --> JobSP["Sp_RRS_GetJobPosting and SP_GET_GetNewJoineeListAndCount"]
  Viol --> ViolSP["OV_Rule_MasterSP"]
  Vac --> VacSP["SP_Others_VacancyByLocation and USP_HRMS_HeadCount_By_Function"]
  Trn --> TrnSP["USP_Upcoming_Trainings_Report"]
  React --> Policy["Policy sign-off reminder"]
  Policy --> PolSP["Sp_GetDocumentAttestation"]
  WebSP --> Header["Header wishes or celebrations"]
  Header --> Wish["Sp_GetEmpBirthDayAnniversaryDetails"]
  Header --> Tick["SP_Celebration_DashboardTicker"]
  React --> Mgmt["Management view"]
  Mgmt --> ChartSP["SP_Get_ChartPermissions"]
  Angular --> AngSP["SP_GetHomePageDetails and SP_GetHomePageEmpDirectoryNew"]
```

The employee can drag cards and hide them. Save calls `SP_InsertEmployeeHomePagePreferences`. Reset sends preference ids `0`, which that procedure stores as NULL. `SP_GetEmployeePreferences` then marks every matching master card selected.

The Angular branch is the page loaded only when `DashBoardType` has a value. Its main reads are `SP_GetHomePageDetails`, `SP_GetHomePageEmpDirectoryNew`, `SP_GetHomepageEmpAttendanceDetails`, `Sp_GetEmpBirthDayAnniversaryDetails`, and `USP_LeaveRequest_GetLeaveBalanceSummary`.

## Request journey

Opening Home on the React shell is one request chain from the menu to the cards. Saving the layout is a second request on the same page, started by the same employee.

### Open Home

```mermaid
sequenceDiagram
  autonumber
  actor Employee
  participant UI as DashBoard.aspx and DashboardCharts
  participant App as Core API DashBoardRoutes
  participant SP as Stored procedure
  participant DB as Database

  Note over Employee,DB: Start - employee opens Home
  Employee->>UI: Left nav Home
  UI->>UI: iframe loads DashboardFlip.aspx
  UI->>UI: RefreshParent sets iframe to DashBoard_old.aspx
  UI->>App: GET dashBoard/GetIsApproverStatus and GetEmployeePreferences and GetEmployerWebConfig
  App->>SP: SP_CheckIsEmployeeApprover and SP_GetEmployeePreferences and SP_GetCustomerSettings
  SP->>DB: Read role, reportees, TEmployeeHomePagePreferences, THomePagePreferences, TEmployerDetails, TEmployerModule, TCustomerSettings
  SP-->>App: IsApprover, card list, web config
  App-->>UI: Cards to render
  Note over Employee,DB: End - selected cards are on the page
```

Each visible card then loads its own procedure. Those hops are in the workflow and in the call chain below. They are not a second copy of this opening request.

When `DashBoardType` is set, `RefreshParent` points the iframe at the site-root `DashBoard_old.aspx`. That page posts WebMethods to itself. The call chain for that branch is in the table below.

### Save dashboard preferences

```mermaid
sequenceDiagram
  autonumber
  actor Employee
  participant UI as DashboardCharts
  participant App as Core API DashBoardRoutes
  participant SP as Stored procedure
  participant DB as Database

  Note over Employee,DB: Start - employee saves or resets card layout
  Employee->>UI: Save preferences or confirm reset
  UI->>App: GET dashBoard/SaveEmployeePreferences
  App->>SP: SP_InsertEmployeeHomePagePreferences
  SP->>DB: Insert or update TEmployeeHomePagePreferences
  SP-->>App: Result
  App-->>UI: Then the page reloads GetEmployeePreferences
  Note over Employee,DB: End - saved card list is what the next paint uses
```

Reset uses the same save route with preference ids `0`. The procedure writes NULL. The following read treats NULL the same as `0` and selects every active master card for the root employer's enabled modules.

## Entry points

`docs/SystemModels/SystemModel-2` does not name this shell. The pages below are the ones the flip script actually loads.

- Left nav **Home** opens `HRMS.Web/HRMS.Web/DashBoard.aspx`. The iframe `frmDashBoard` starts at `~/DashBoardFlip.aspx` (`DashBoard.aspx` line 4).
- `DashboardFlip.aspx.cs` lines 18-25 choose `HRM/DashBoard_React/DashBoard_old.aspx` when `employee.DashBoardType` is empty, and the site-root `Dashboard_old.aspx` when it is set. `DashboardFlip.aspx` lines 8-18 run `RefreshParent`, set the parent title to Home, and assign that path to `#MainContent_frmDashBoard`.
- React route `DASHBOARD_HOMEPAGE` is `/HRM/DashBoard_React/DashBoard_old.aspx` (`Common/routeConstants.js` line 3). `Areas/routes.js` line 113 renders `DashboardCharts` for that path.
- `DashboardCharts.js` lines 358-471 map preference names to cards. Lines 568-673 always mount the policy reminder and switch among home cards, Celebrations, and the management dashboard. New Look starts selected (`useNewManagementDashboard` line 111).
- Core API `Routes/routeIndex.js` line 22 mounts `./DashBoardRoutes` at `/dashBoard`. That file uses `Controllers/dashboardController.js` and `Core/DataAccessLayer/dashBoardDAL.js`. `DashBoardRoutes_V2.js` and `DashBoardRoutes_V3.js` are not mounted on `/dashBoard`. Line 23 mounts `LicenseReadRoutes_V2` at `/v2/dashBoard`.
- The Angular shell is `HRMS.Web/HRMS.Web/DashBoard_old.aspx` with `Scripts/CustomJs/home-Angular.js`. Its posts go to WebMethods on `DashBoard_old.aspx.cs`, which call `HRMS.Shared/HRMS.DataAccessLayer/DashboardDAL.cs` through Enterprise Library.

## Code → database call chain

File paths are under `HRMS.Web/HRMS.Web` unless noted. The React rows are the empty-`DashBoardType` path. The Angular rows are the other branch.

| What the page does | UI | API constant | Controller | DAL execute |
|---|---|---|---|---|
| Card list | `DashboardCharts.js` 127-129 | `apiURLConstants.js` 59 `GET_EMPLOYEE_PREFERENCES` | `dashboardController.js` 645 uses `req.EID` | `dashBoardDAL.js` 624 `SP_GetEmployeePreferences` |
| Approver flag | `DashboardCharts.js` 124-126 | `apiURLConstants.js` 56 `GET_ISAPPROVER_STATUS_FORCHARTS` | `dashboardController.js` 670 passes `req.EID` | `dashBoardDAL.js` 878 `SP_CheckIsEmployeeApprover` |
| Web config and celebration flag | `DashboardCharts.js` 215 and `TopHeader.js` 205 | `apiURLConstants.js` 110 | `dashboardController.js` 1127 | `dashBoardDAL.js` 1086 `SP_GetCustomerSettings` |
| Save or reset cards | `Areas/Dashboard/Shared/api.js` 45-63 | `apiURLConstants.js` 27 `SAVE_PREFERENCES` | `dashboardController.js` 657 uses the query employee id | `dashBoardDAL.js` 640 `SP_InsertEmployeeHomePagePreferences` |
| Quick Links profile | `EmployeeQuickLinks.js` 37 | `apiURLConstants.js` 40 | `dashboardController.js` 486 uses `req.EID` | `dashBoardDAL.js` 508 `SP_DB_GetEmployeeProfile` |
| Quick Links tiles | `EmployeeQuickLinks.js` 38 | `apiURLConstants.js` 41 module `Dashboard` | `dashboardController.js` 422 | `dashBoardDAL.js` 407 `SP_GetAllDashboardOptions` |
| Business-unit label | `EmployeeQuickLinks.js` 40 | `apiURLConstants.js` 582 | `dashboardController.js` 3644 | `dashBoardDAL.js` 4787 `SP_GetBusinessUnitByEmployerId` |
| My Team direct | `EmpDirectoryNewJoinee.js` 315 | `apiURLConstants.js` 32 | `dashboardController.js` 2634 passes `req.EID` and `SP_Get_MyTeamCard_DirectReportees` | `dashBoardDAL.js` 3952 |
| My Team indirect | `EmpDirectoryNewJoinee.js` 318 | `apiURLConstants.js` 33 | `dashboardController.js` 2651 passes `req.EID` and `SP_Get_MyTeamCard_InDirectReportees` | `dashBoardDAL.js` 3952 |
| My Team directory | `EmpDirectoryNewJoinee.js` 321 | `apiURLConstants.js` 31 | `dashboardController.js` 333 | `dashBoardDAL.js` 348 `SP_GetHomePageEmpDirectoryNew` |
| News | `NewsAndEvents.js` 306 | `apiURLConstants.js` 470 | `dashboardController.js` 2979 | `dashBoardDAL.js` 4422 `SP_GetHomeNewsAndEvents` |
| Holiday calendars | `HolidayList.js` 37 and 48 | `apiURLConstants.js` 45 and 47 | `dashboardController.js` 614 and 634 | `dashBoardDAL.js` 584 `SP_DB_GetCalendarList` and 610 `SP_GetEmployeeCalendar` |
| Holiday dates | `HolidayList.js` 70 | `apiURLConstants.js` 46 | `dashboardController.js` 623 | `dashBoardDAL.js` 597 `SP_DB_GetCalenderHolidayList` |
| My attendance | `MyAttendence.js` 141 | `apiURLConstants.js` 42 | `dashboardController.js` 497 | `dashBoardDAL.js` 523 `SP_DB_EmployeeAttendanceDetails` |
| Team attendance | `TeamAttendance.js` 85 | `apiURLConstants.js` 34 | `dashboardController.js` 465 passes `req.EID` | `dashBoardDAL.js` 495 `SP_GetTeamAttendanceDetailsNew` |
| Attendance mode sentence | `MyAttendence.js` 177 | `apiURLConstants.js` 308 | `AttendanceController.js` 3322 | `AttendanceDAL.js` 3719 `USP_GetAttendanceModeChangedMessage` |
| Attendance action tabs | `AttendanceDetails.js` 65 | `apiURLConstants.js` 614 menu 1173 | `terminationController.js` 367 | `terminationDAL.js` 363 and 378 |
| My leave | `MyOwnLeaveChart.js` 51 via `LeaveChart.js` 73 | `apiURLConstants.js` 36 | `dashboardController.js` 73 | `dashBoardDAL.js` 63 `SP_LA_GetEmployeeLeaveDet` |
| Team leave for the current ISO week | `TeamLeave.js` 50 via `LeaveChart.js` 78 | `apiURLConstants.js` 22 `GET_TEAM_WEEKLY_LEAVE_PLAN` | `dashboardController.js` 102 | `dashBoardDAL.js` 95 `SP_GetTeamLeaveCard` |
| Timesheet projects | `DashboardCharts.js` 268 and `TimesheetResourceTypeMain.js` 57 | `apiURLConstants.js` 58 via `APIHelper.getTimeport` | Timeport `timeportController.js` 290 | `timeportDAL.js` 825 `USP_TS_GetProjectDetails_Latest` |
| Allocated vs logged, me | `TimesheetChart.js` 79 | `apiURLConstants.js` 53 | `timeportController.js` 420 | `timeportDAL.js` 1446 `Sp_gettimesheetdetailsbydatewise` |
| Allocated vs logged, team | `TimesheetChart.js` 93 | `apiURLConstants.js` 54 | `timeportController.js` 430 | `timeportDAL.js` 1461 `SP_TS_GetTeamTimePortDetails` |
| Job postings | `JobOpening.js` 48 | `apiURLConstants.js` 55 | `recruitmentController.js` 750 | `recruitmentDAL.js` 2223 `Sp_RRS_GetJobPosting` |
| New joinees | `JobOpening.js` 60 | `apiURLConstants.js` 62 | `recruitmentController.js` 2021 | `recruitmentDAL.js` 5500 `SP_GET_GetNewJoineeListAndCount` |
| Violations | `ViolationAndOccurrence.js` 48 | `apiURLConstants.js` 174 | `ViolationsOccurrenceController.js` 58 | `ViolationsOccurrenceDAL.js` 210 `OV_Rule_MasterSP` |
| Vacancies | `VacanciesByLocation.js` 112 | `apiURLConstants.js` 365 | `dashboardController.js` 1954 | `dashBoardDAL.js` 3137 `SP_Others_VacancyByLocation` |
| Headcount | `HeadCountByFunction.js` 111 | `apiURLConstants.js` 366 | `dashboardController.js` 2165 | `dashBoardDAL.js` 3169 `USP_HRMS_HeadCount_By_Function` |
| Trainings | `UpcomingTrainings.js` 30, 53, 69 | `apiURLConstants.js` 392-394 | `dashboardController.js` 2533, 2453, 2776 | `dashBoardDAL.js` 3703, 3736, 3754 |
| Policy list and sign-off | `PolicySignOffReminder.js` 607 and 1006 | `apiURLConstants.js` 60 and 61 | `MobileAPIController.js` 92 and 101 | `MobileAPIDAL.js` 113 and 129 |
| Wishes when hub is off | `TopHeader.js` 234 and 251 | `apiURLConstants.js` 155 and 25 | `dashboardController.js` 1945 and 300. Birthday employee id is `req.EID` | `dashBoardDAL.js` 3120 and 291 |
| Send a wish | `TopHeader.js` 293 | `apiURLConstants.js` 26 | `dashboardController.js` 312 | `dashBoardDAL.js` 308 `Sp_InsertEventDetails` |
| Celebration ticker | `TopHeader.js` 188 | `celebrationsApi.js` 73 | `Features/CelebrationsHub/feed/handlers.js` 402 | `SP_Celebration_DashboardTicker` |
| Celebration feed | `CelebrationsFeed.js` 456 | `celebrationsApi.js` 115 | `feed/handlers.js` 181 | `SP_Celebration_FeedList` plus `SP_Celebration_SettingsGet` |
| Management permission | `TopHeader.js` 150 and `useNewManagementDashboardBootstrap.js` 82 | `apiURLConstants.js` 329 module 0 | `dashboardController.js` 2242 | `dashBoardDAL.js` 3300 `SP_Get_ChartPermissions` |
| Employer switcher | bootstrap line 48 | `apiURLConstants.js` 116 | `dashboardController.js` 807 uses `req.EID` | `dashBoardDAL.js` 833 `SP_GetGlobalAccessEmployerList` |
| Classic management cards | `ManagementDashboard.js` 193 | `apiURLConstants.js` 395 and 396 | `dashboardController.js` 2477 and 2489 | `dashBoardDAL.js` 3833 and 3849 |
| Angular home payload | `home-Angular.js` posts `LoadEmpInfoAttendenceAndNews` | WebMethod `DashBoard_old.aspx.cs` 222 | `DashboardDAL.GetHomepageDetails` line 192 | `SP_GetHomePageDetails` |
| Angular directory | `home-Angular.js` `LoadEmpDirectory` | WebMethod line 211 | `DashboardDAL.GetEmployeeDirectory` line 179 | `SP_GetHomePageEmpDirectoryNew` |
| Angular attendance month | `home-Angular.js` `LoadEmpAttendanceData` | WebMethod line 304 | `SetupMasterDAL.GetHomepageEmpAttendanceDetails` line 841 | `SP_GetHomepageEmpAttendanceDetails` |
| Angular wishes | `home-Angular.js` `LoadBDayWAnniversary` and `SendWishes` | WebMethods lines 327 and 353 | `DashboardDAL.cs` 202 and 214 | `Sp_GetEmpBirthDayAnniversaryDetails` and `Sp_InsertEventDetails` |
| Angular leave balance | `home-Angular.js` `LoadLeaveBalance` | WebMethod line 335 | `LeaveBLL.GetEmployeeLeaveDetails` / `LeaveDAL.cs` 23 | `USP_LeaveRequest_GetLeaveBalanceSummary` |
| Angular notification counts | `home-Angular.js` `LoadByMeNotifications` and `LoadForMeNotifications` | WebMethods lines 200 and 179 | `CommonDAL.GetNotificationCount` line 29 | `SP_CM_GetNotificationCnt` |

`dashBoardDAL.js` declares `GetIsApproverStatus` twice (lines 700 and 871). Both execute `SP_CheckIsEmployeeApprover`. The later declaration is the one that runs.

`GetTrainingsDetails` and `UnAssignTraining` are also assigned twice on `dashboardController.js`. The later assignments (lines 2533 and 2776) are the ones the module exports, and both still call the same DAL methods. `AssignTraining` is assigned once, at line 2453.

Timeport calls use `process.env.API_URL_Timeport` (`apiHelper.js` lines 10-11 and 368). That service mounts `TimeportRoutes.js` at `/timeport` (`HRMS.TimePort` `Routes/routeIndex.js` line 10). The DAL string `Sp_gettimesheetdetailsbydatewise` is the procedure created as `SP_GetTimeSheetDetailsByDateWise` in HRM-TIMEPORT.

Training procedures are executed by the Core dashboard DAL on the HRMS connection. HRMS exposes `USP_Upcoming_Trainings_Report` as a synonym (`HRMS/SYNONYMS/Syn_USP_Upcoming_Trainings_Report.sql`). The procedure body lives in HRMS-TRAINING. Assign from the card sets `pIsFromDashboard` to 1 (`dashBoardDAL.js` 3732).

`GET_ISAPPROVER_STATUS_FORCHARTS` is called with a third `userRole` argument (`DashboardCharts.js` line 125). The constant only interpolates employer id and employee id (`apiURLConstants.js` line 56), so the role is not sent. `GET_PROJECTS_FOR_CHARTS` is called with a fifth `roleName` argument (`DashboardCharts.js` 268-274). The constant takes four parameters (`apiURLConstants.js` line 58), so that role is not sent either.

Team leave on the React card asks for the current ISO week (`LeaveChart.js` line 78). `TeamLeave.js` calls `GET_TEAM_WEEKLY_LEAVE_PLAN` (`apiURLConstants.js` line 22), whose URL is `/dashBoard/getTeamMonthlyLeavePlan`. The procedure is `SP_GetTeamLeaveCard`. `GetTeamMonthlyLeavePlan` writes `req.query.employeeId = req.EID` and then passes `req.query.employeeId` (`dashboardController.js` 102-108). Comments on `GetAttendanceDetailsForTeam` and `GetGlobalAccessEmployerList` say Express 5 re-parses `req.query` on every read, so that write does not replace the id. The procedure receives the employee id from the query string.

## API endpoints

Routes below are the ones the React page calls for the opening load and the primary card read or save. Query names match the client constant. Where the controller replaces the employee id with `req.EID`, the token employee is what the procedure receives. The Angular page has no Core API route. Its calls are the WebMethods in the call-chain table.

| Verb | Route | Params | Required | Where |
|---|---|---|---|---|
| GET | `/dashBoard/GetEmployeePreferences` | `employeeId`, `employerId` | Both sent. Procedure employee id is `req.EID` | `DashBoardRoutes.js` 49, `apiURLConstants.js` 59 |
| GET | `/dashBoard/GetIsApproverStatus` | `pEmployerId`, `pEmployeeID` | Both sent. Procedure employee id is `req.EID`. `assertEmployerAccess` checks `pEmployerId` | `DashBoardRoutes.js` 51, `apiURLConstants.js` 56 |
| GET | `/dashBoard/GetEmployerWebConfig` | `CustomerId` | Sent from `UserInfo.customerId` | `DashBoardRoutes.js` 70, `apiURLConstants.js` 110 |
| GET | `/dashBoard/SaveEmployeePreferences` | `EmployeeId`, `EmployerId`, `PreferenceIds` | All three. Reset sends `PreferenceIds=0`. The route has no `Authorize` | `DashBoardRoutes.js` 50, `Shared/api.js` 45-63 |
| GET | `/dashBoard/GetEmployeeProfileDetails` | `employeeId` | Query is sent. The controller passes `req.EID` | `DashBoardRoutes.js` 39, `dashboardController.js` 486 |
| GET | `/dashBoard/GetDynamicLinksDetail` | `employerId`, `module` | Both. Quick Links sends `module=Dashboard` | `DashBoardRoutes.js` 34 |
| GET | `/dashBoard/GetEmployerBusinessUnitLabel` | `employerId` | Sent | `DashBoardRoutes.js` 309 |
| GET | `/dashBoard/GetMyTeamDirectReportees` | `employeeName`, `pageNumber`, `pageSize` | Optional filters. Employee id is `req.EID` | `DashBoardRoutes.js` 234 |
| GET | `/dashBoard/GetMyTeamIndirectReportees` | same | same | `DashBoardRoutes.js` 235 |
| GET | `/dashBoard/GetEmployeeDirectoryTeamData` | `employerId`, `employeeId`, `employeeName`, `pageNumber`, `pageSize` | Employer and employee sent. Name and paging optional | `DashBoardRoutes.js` 32 |
| GET | `/dashBoard/GetHomeNewsAndEvents` | `Employeeid`, `Employerid`, `PageNumber`, `PageSize`, optional `UnreadMustReadOnly` | First four sent | `DashBoardRoutes.js` 268 |
| GET | `/dashBoard/GetCalendarList` | `employerId` | Sent | `DashBoardRoutes.js` 45 |
| GET | `/dashBoard/GetEmployeeCalendar` | `employeeId` | Sent | `DashBoardRoutes.js` 48 |
| GET | `/dashBoard/GetCalendarHolidayList` | `calendarId` | Sent after a calendar is chosen | `DashBoardRoutes.js` 47 |
| GET | `/dashBoard/GetEmployeeAttendanceDetails` | `employeeId`, `startDate`, `endDate` | All sent. DAL binds start and end as month and year | `DashBoardRoutes.js` 40, `dashBoardDAL.js` 521-522 |
| GET | `/dashBoard/GetAttendanceDetailsForTeam` | `employerId`, `employeeName`, `startDate`, `endDate`, `EmployeeIds`, `PageNumber`, `PageSize` | Employer and dates sent. Name, ids, and paging optional. Procedure employee id is `req.EID` | `DashBoardRoutes.js` 38, `dashboardController.js` 465 |
| GET | `/attendance/GetAttendanceModeChangedMessage` | `EmployeeId` | Sent | `AttendanceRoutes.js` 123 |
| GET | `/termination/GetMenuOrTabAccess` | `employerId`, `userId`, `userRoleId`, `menuId`, `returnAllTabsFromMenu` | All sent. Menu id is `1173`, return-all is `1` | `TerminationRoutes.js` 34 |
| GET | `/dashBoard/getEmployeeLeavePlan` | `employeeId`, `startDate`, `endDate` | All sent. Dates are reformatted to `YYYY-MM-DD` | `DashBoardRoutes.js` 16 |
| GET | `/dashBoard/getTeamMonthlyLeavePlan` | `employeeId`, `startDate`, `endDate` | Dates and employee id sent. The handler writes `req.EID` onto the query and then reads the query again. Express 5 does not keep that write, so the procedure gets the query employee id. The weekly team card uses this route | `DashBoardRoutes.js` 15, `apiURLConstants.js` 22, `dashboardController.js` 102 |
| GET | Timeport `/timeport/GetProjectsforCharts` | `pEmployerId`, `pEmployeeID`, `individual`, `EffectiveDate` | All sent | `TimeportRoutes.js` 54 |
| GET | Timeport `/timeport/GetEmpTimeSheetMonthWiseProjectDetails` | `EmployeeId`, `Month`, `Year` | All sent | `TimeportRoutes.js` 62 |
| GET | Timeport `/timeport/GetEmpTimeSheetMonthWiseProjectTeamDetails` | `EmployeeId`, `Month`, `Year` | All sent | `TimeportRoutes.js` 63 |
| GET | `/recruitment/getJobPostings` | `employerId`, `postingType` | `postingType` optional. The card passes the employee id in `employerId`. DAL binds it to `@EmployeeId` | `RecruitmentRoutes.js` 66, `recruitmentDAL.js` 2216 |
| GET | `/recruitment/getNewJoineeList` | `employerid`, `monthDate`, `pageNumber`, `pageSize`, `employeeId` | All sent by the card. `multiOrg` is not sent, so the DAL passes null | `RecruitmentRoutes.js` 170 |
| GET | `/violationsOccurrence/GetAllMasterRules` | `employerId`, `employeeId`, `RunFor` | See Known gaps. The card intends `RunFor` for self | `ViolationsOccurrenceRoutes.js` 12 |
| GET | `/dashBoard/GetVacanciesByLocation` | `employerId`, `buId`, `fromDate`, `toDate` | Employer sent. Business unit and dates optional | `DashBoardRoutes.js` 164 |
| GET | `/dashBoard/GetHeadcountByFunction` | same shape | same | `DashBoardRoutes.js` 165 |
| GET | `/dashBoard/GetTrainingsDetails` | `employeeId`, `employerId` | Both sent | `DashBoardRoutes.js` 219 |
| POST | `/dashBoard/AssignTraining` | JSON body of assignment fields | Sent on assign. DAL sets `pIsFromDashboard` to 1 | `DashBoardRoutes.js` 220, `dashBoardDAL.js` 3732 |
| POST | `/dashBoard/UnAssignTraining` | `TrainingID`, `EmployeeId`, `EmployerId` | Sent on unassign | `DashBoardRoutes.js` 221 |
| GET | `/mobileAPI/GetEmployeePolicyDocuments` | `Employeeid` | Sent | `MobileAPIRoutes.js` 17 |
| POST | `/mobileAPI/SignOffAttestedDocs` | `Employeeid`, `Documentids`, `Employerid`, optional `WorkflowId` and source | Ids sent. Source defaults to `BANNER` in the DAL | `MobileAPIRoutes.js` 19, `MobileAPIDAL.js` 128 |
| GET | `/dashBoard/GetEmployerWishesMessage` | `employerId` | Sent when the header composes a wish. The client constant spells the mount `dashboard` | `DashBoardRoutes.js` 163, `apiURLConstants.js` 155 |
| GET | `/dashBoard/GetBirthdayAnniversaryDetails` | `employerId`, `employeeId` | Employer is sent when Celebrations Hub is off. Procedure employee id is `req.EID` | `DashBoardRoutes.js` 29, `dashboardController.js` 300 |
| POST | `/dashBoard/SendWishes` | body `EventType`, `employerId`, `toEmployeeId`, `fromEmployeeId`, `wishMessage` | Sent when the employee sends a wish | `DashBoardRoutes.js` 30 |
| GET | `/api/celebrations-hub/dashboard-ticker` | `employerId` | Sent when hub is on. Actor is `req.EID` | `Features/CelebrationsHub/router.js` 97. Client path is `/celebrations-hub/dashboard-ticker` |
| GET | `/api/celebrations-hub/feed` | `employerId`, optional `category`, `sort`, `search`, `aboutMe`, `page`, `pageSize` | Employer sent | `router.js` 96 |
| GET | `/dashBoard/GetChartPermissionsGridData` | `employerId`, `moduleId`, `employerIDs` | Employer sent. Header and bootstrap pass `moduleId=0` and `employerIDs=null` | `DashBoardRoutes.js` 174 |
| GET | `/dashBoard/getGlobalAccessEmployerList` | `employeeId` | Query is sent by the management bootstrap through `GET_ALL_EMPLOYER_LIST`. The controller passes `req.EID` | `DashBoardRoutes.js` 60, `dashboardController.js` 807 |
| GET | `/dashBoard/GetEmployeeManagementPreferences` | `employeeId`, `employerId` | Sent by the classic management view | `DashBoardRoutes.js` 224 |
| GET | `/dashBoard/SaveEmployeeManagementPreferences` | `EmployeeId`, `EmployerId`, `PreferenceIds` | Sent when classic management preferences are saved | `DashBoardRoutes.js` 225 |

`routeIndex.js` lines 48, 63, 121, 127, and 142 mount recruitment, mobile API, attendance, violations, and termination. `Utils/FeatureRegister.js` line 39 mounts the Celebrations router, which attaches `/api/celebrations-hub` in `Features/CelebrationsHub/router.js` lines 112-115. `routeIndex.js` line 269 mounts `/managementDashboard` for the New Look charts. Those chart routes are not listed here.

The Angular shell is a WebForms postback plus `[WebMethod]` endpoints on `DashBoard_old.aspx`. It does not call the `/dashBoard` routes above.

## Stored procedures & tables involved

`SP_GetEmployeePreferences` reads `TEmployeeHomePagePreferences.PreferenceIds` for the employee, the root employer from `TEmployerDetails`, enabled modules from `TEmployerModule`, and the card catalog from `THomePagePreferences` where `EmployerId = 0` and `IsActive = 1`. `SP_InsertEmployeeHomePagePreferences` inserts or updates `TEmployeeHomePagePreferences`. A preference-id value of `0` is stored as NULL.

The database repo has no `llm-wiki` tree. The table catalog cited here is the Backstage copy of that wiki.

| Procedure | File | What Home uses it for | Wiki |
|---|---|---|---|
| `SP_GetEmployeePreferences` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployeePreferences.sql` | Card list | `llm-wiki/reference/tables/hrms.md` |
| `SP_InsertEmployeeHomePagePreferences` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertEmployeeHomePagePreferences.sql` | Save and reset | `llm-wiki/reference/tables/hrms.md` |
| `SP_CheckIsEmployeeApprover` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CheckIsEmployeeApprover.sql` | Team tabs | |
| `SP_GetCustomerSettings` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomerSettings.sql` | Web config and hub flag | `llm-wiki/reference/tables/hrms.md` |
| `SP_DB_GetEmployeeProfile` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DB_GetEmployeeProfile.sql` | Quick Links profile | |
| `SP_GetAllDashboardOptions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAllDashboardOptions.sql` | Quick Links tiles | |
| `SP_GetBusinessUnitByEmployerId` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/103658/SP_GetBusinessUnitByEmployerId.sql` | Business-unit caption | |
| `SP_Get_MyTeamCard_DirectReportees` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_MyTeamCard_DirectReportees.sql` | Direct reportees | |
| `SP_Get_MyTeamCard_InDirectReportees` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_MyTeamCard_InDirectReportees.sql` | Indirect reportees | |
| `SP_GetHomePageEmpDirectoryNew` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetHomePageEmpDirectoryNew.sql` | Directory search, React and Angular | |
| `SP_GetHomePageDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetHomePageDetails.sql` | Angular home payload | |
| `SP_GetHomepageEmpAttendanceDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetHomepageEmpAttendanceDetails.sql` | Angular attendance month | `llm-wiki/domain/attendance-lifecycle.md` |
| `SP_GetHomeNewsAndEvents` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/179082/SP_GetHomeNewsAndEvents.sql` | News card | `llm-wiki/reference/tables/hrms.md` |
| `SP_DB_GetCalendarList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DB_GetCalendarList.sql` | Holiday calendars | |
| `SP_GetEmployeeCalendar` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployeeCalendar.sql` | Employee calendar | |
| `SP_DB_GetCalenderHolidayList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DB_GetCalenderHolidayList.sql` | Holiday dates | `llm-wiki/reference/tables/hrms.md` |
| `SP_DB_EmployeeAttendanceDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DB_EmployeeAttendanceDetails.sql` | My attendance month | `llm-wiki/domain/attendance-lifecycle.md` |
| `SP_GetTeamAttendanceDetailsNew` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetTeamAttendanceDetailsNew.sql` | Team attendance | `llm-wiki/domain/attendance-lifecycle.md` |
| `USP_GetAttendanceModeChangedMessage` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetAttendanceModeChangedMessage.sql` | Mode-changed sentence | |
| `Sp_AdminRoleM_GetTabRoleDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminRoleM_GetTabRoleDet.sql` | Role tabs for menu 1173 | |
| `Sp_GetTabUserDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetTabUserDetails.sql` | User tabs for menu 1173 | |
| `SP_LA_GetEmployeeLeaveDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_LA_GetEmployeeLeaveDet.sql` | React my leave | `llm-wiki/domain/leave-lifecycle.md` |
| `SP_GetTeamLeaveCard` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetTeamLeaveCard.sql` | React team leave | `llm-wiki/domain/leave-lifecycle.md` |
| `USP_LeaveRequest_GetLeaveBalanceSummary` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LeaveRequest_GetLeaveBalanceSummary.sql` | Angular leave balance | `llm-wiki/domain/leave-lifecycle.md` |
| `SP_CM_GetNotificationCnt` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetNotificationCnt.sql` | Angular notification counts | |
| `USP_TS_GetProjectDetails_Latest` | `HRMS-DATABASE/HRM-TIMEPORT/STOREPROCEDURE/USP_TS_GetProjectDetails_Latest.sql` | Timesheet projects | |
| `SP_GetTimeSheetDetailsByDateWise` | `HRMS-DATABASE/HRM-TIMEPORT/STOREPROCEDURE/SP_GetTimeSheetDetailsByDateWise.sql` | My allocated vs logged | |
| `SP_TS_GetTeamTimePortDetails` | `HRMS-DATABASE/HRM-TIMEPORT/STOREPROCEDURE/SP_TS_GetTeamTimePortDetails.sql` | Team allocated vs logged | |
| `Sp_RRS_GetJobPosting` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_GetJobPosting.sql` | Job postings | |
| `SP_GET_GetNewJoineeListAndCount` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GET_GetNewJoineeListAndCount.sql` | New joinees | |
| `OV_Rule_MasterSP` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/OV_Rule_MasterSP.sql` | Violation card | |
| `SP_Others_VacancyByLocation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Others_VacancyByLocation.sql` | Vacancies card | |
| `USP_HRMS_HeadCount_By_Function` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_HRMS_HeadCount_By_Function.sql` | Headcount card | |
| `USP_Upcoming_Trainings_Report` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/USP_Upcoming_Trainings_Report.sql` | Upcoming trainings | |
| `Sp_TR_InsertTrainingAssignment` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_InsertTrainingAssignment.sql` | Assign from the card | |
| `Sp_TR_UnenrollTraining` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_UnenrollTraining.sql` | Unassign from the card | |
| `Sp_GetDocumentAttestation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetDocumentAttestation.sql` | Policies to sign | |
| `SP_InsertDocumentAttestation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertDocumentAttestation.sql` | Sign-off | |
| `USP_GetEmployerWishesMaster` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetEmployerWishesMaster.sql` | Default wish text | |
| `Sp_GetEmpBirthDayAnniversaryDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetEmpBirthDayAnniversaryDetails.sql` | Header and Angular wishes | |
| `Sp_InsertEventDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertEventDetails.sql` | Send a wish | |
| `SP_SendEmail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SendEmail.sql` | Called from wish send | |
| `SP_Celebration_SettingsGet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsGet.sql` | Hub settings for ticker and feed | |
| `SP_Celebration_DashboardTicker` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/179082/SP_Celebration_DashboardTicker.sql` | Header ticker | |
| `SP_Celebration_FeedList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_FeedList.sql` | Celebrations view | |
| `SP_Get_ChartPermissions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_ChartPermissions.sql` | Who may open management charts | `llm-wiki/reference/tables/hrms.md` |
| `SP_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Employer list on the management view | |
| `SP_GetEmployeeChartPreferences` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployeeChartPreferences.sql` | Classic management cards | |
| `SP_InsertEmployeeChartPreferences` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertEmployeeChartPreferences.sql` | Save classic management cards | |

Admin Configuration **Home Page Setup** uses `USP_THomePagePreferences_Select` and `USP_THomePagePreferences_Update` through `DashBoardRoutes.js` lines 81-83. Those routes sit on the same router and are a different menu item.

## Table relationships

`THolidayMaster.CalendarId` has a declared foreign key to `TCalendarMaster.CalendarId` (`HRMS/TABLES/THolidayMaster.sql`, constraint `FK_THolidayMaster_TCalendarMaster`). `TOptionalHolidayRequest.HolidayId` has `FK_TOptionalHolidayRequest` to `THolidayMaster.HolidayId`. The attendance card reads optional-holiday requests. That edge is the leave request, not the holiday list.

```mermaid
erDiagram
  TCalendarMaster ||--o{ THolidayMaster : FK_THolidayMaster_TCalendarMaster
  THolidayMaster ||--o{ TOptionalHolidayRequest : FK_TOptionalHolidayRequest
```

No foreign key is declared in `HRMS/TABLES` between `TEmployeeHomePagePreferences` and `THomePagePreferences`, or between `TEmployeeChartPreferences` and `TChartPreferences`. The procedures join them by parsing `PreferenceIds`. No foreign key is declared there for `TChartPermissions`, `TNewsAndEvents`, or `TNewsAndEvents_EmployeeDetails`. `llm-wiki/reference/tables/hrms.md` lists `THolidayMaster` against `TCalendarMaster` and `TOptionalHolidayRequest` against `THolidayMaster`, and leaves the preference tables with no related table. That matches the DDL. There is no domain `erDiagram` for Home, so this diagram is taken from those two constraints.

## Known gaps

- New Look management charts call `/managementDashboard/*` through `managementDashboardDAL.js`. Each chart has its own procedure. This page documents the permission check, the employer list, and the classic preference save. It does not document every chart procedure.
- Headcount, vacancies, and several attendance charts post `GET_CHART_EMPLOYEE_DATA` for a drill-down. That second call is not traced here.
- The violation card's first call is `OV_Rule_MasterSP`. Category drill-downs in `violationsOccurrenceDAL.js` are not traced.
- `ViolationAndOccurrence.js` calls `getAllMasterRules(employeeId, employerId, RunFor)` (line 42) and that function calls `GET_ALL_MASTER_RULE_SP(employerId, employeeId, RunFor)` (line 48). The constant writes its first argument to the `employeeId` query field (`apiURLConstants.js` line 174), so the URL carries the employer id in `employeeId` and the employee id in `employerId`. `GetAllMasterRules` then calls the DAL as `(req.query.employeeId, req.query.employerId, RunFor)` while the DAL parameters are `(employerId, employeeId, RunFor)` (`ViolationsOccurrenceController.js` 60, `ViolationsOccurrenceDAL.js` 202-209). Those two inversions cancel before `OV_Rule_MasterSP`.
- `GET_EMPLOYER_WISHES_MESSAGE` builds `/dashboard/GetEmployerWishesMessage` (`apiURLConstants.js` line 155). The router is mounted at `/dashBoard` (`routeIndex.js` line 22) and the route is `GetEmployerWishesMessage` (`DashBoardRoutes.js` line 163).
- `GET_BUSINESSUNIT_LABEL` builds `dashboard/GetEmployerBusinessUnitLabel` with no leading slash (`apiURLConstants.js` line 582). The mounted route is `/dashBoard/GetEmployerBusinessUnitLabel` (`DashBoardRoutes.js` line 309).
- `GET_ALL_EMPLOYER_LIST` spells the path `GetGlobalAccessEmployerList` (`apiURLConstants.js` line 116). The mounted route is `getGlobalAccessEmployerList` (`DashBoardRoutes.js` line 60). A second constant, `GET_GLOBAL_ACCESS_EMPLOYER_LIST` (line 510), points at `/separation/GetGlobalAccessEmployerList` and is not the Home bootstrap call.
- `SaveEmployeePreferences` is registered without `Authorize` and the controller passes `req.query.EmployeeId` through (`dashboardController.js` 657-662). The preference read passes `req.EID` (`dashboardController.js` 645-649).
- `GetTeamMonthlyLeavePlan` still assigns `req.query.employeeId = req.EID` and then reads `req.query.employeeId` (`dashboardController.js` 102-108). `GetAttendanceDetailsForTeam` and `GetGlobalAccessEmployerList` were changed to pass `req.EID` directly because Express 5 re-parses `req.query` on every read. Team leave was not.
- `dashBoardDAL.js` `GetMyTeamData` (line 3959) calls `.execute(storedProcedureToCall)` without taking that name from its input. The Home team cards use `GetMyTeamReportees` (declared at 3934, execute at 3952), which does pass the procedure name.
- The Angular `DashBoard_old.aspx` WebMethod list is longer than the rows in the call chain. Methods that are not part of the first paint (theme, check-in, pending leave notification) are not expanded here.
- `DashBoardRoutes_V2.js`, `DashBoardRoutes_V3.js`, and the matching DAL and controller files are present and are not mounted from `routeIndex.js`.

## Reference

Confidence is high for the React shell and the Angular branch that `DashboardFlip.aspx.cs` actually selects. Management-chart procedures and the rest of the Angular WebMethod list are called out above and were not expanded.

### SourceCode

- `HRMS.Web/HRMS.Web/DashBoard.aspx`
- `HRMS.Web/HRMS.Web/DashboardFlip.aspx`
- `HRMS.Web/HRMS.Web/DashboardFlip.aspx.cs`
- `HRMS.Web/HRMS.Web/DashBoard_old.aspx`
- `HRMS.Web/HRMS.Web/DashBoard_old.aspx.cs`
- `HRMS.Web/HRMS.Web/Scripts/CustomJs/home-Angular.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiHelper.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Containers/DashboardCharts.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Containers/ManagementDashboard.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Containers/NewManagementDashboard.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Containers/CelebrationsFeed.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Shared/api.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Hooks/useNewManagementDashboardBootstrap.js`
- `HRMS.Shared/HRMS.DataAccessLayer/DashboardDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/CommonDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/LeaveAttendanceARWFH/LeaveDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Masters/SetupMasterDAL.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/router.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/feed/handlers.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Utils/FeatureRegister.js`
- `HRMS.TimePort/HRMS.TimePort.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.TimePort/HRMS.TimePort.WebAPI.Node/Routes/TimeportRoutes.js`
- `HRMS.TimePort/HRMS.TimePort.WebAPI.Node/Core/DataAccessLayer/timeportDAL.js`

### TDG HRMS DB

- `apps/backstage/content/llm-wiki/reference/tables/hrms.md` (no `llm-wiki` folder in the database repo)
- `apps/backstage/content/llm-wiki/domain/attendance-lifecycle.md`
- `apps/backstage/content/llm-wiki/domain/leave-lifecycle.md`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployeePreferences.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertEmployeeHomePagePreferences.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SendEmail.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_FeedList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsGet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/179082/SP_Celebration_DashboardTicker.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeHomePagePreferences.sql`
- `HRMS-DATABASE/HRMS/TABLES/THomePagePreferences.sql`
- `HRMS-DATABASE/HRMS/TABLES/THolidayMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TOptionalHolidayRequest.sql`
- `HRMS-DATABASE/HRMS/SYNONYMS/Syn_USP_Upcoming_Trainings_Report.sql`
- `HRMS-DATABASE/HRM-TIMEPORT/STOREPROCEDURE/USP_TS_GetProjectDetails_Latest.sql`
- `HRMS-DATABASE/HRM-TIMEPORT/STOREPROCEDURE/SP_GetTimeSheetDetailsByDateWise.sql`
- `HRMS-DATABASE/HRM-TIMEPORT/STOREPROCEDURE/SP_TS_GetTeamTimePortDetails.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/USP_Upcoming_Trainings_Report.sql`
