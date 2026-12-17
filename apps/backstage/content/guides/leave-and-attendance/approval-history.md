---
confidence: high
last-analyzed: 2026-12-16
menu: Leave & Attendance
submenu: Approval History
---

# Approval History

## Overview

A manager or HR user opens **Leave & Attendance → Approval History** to look up decisions that already happened. The page reuses the same For Me grid components as **Notifications**, and every accordion is mounted with `isFromApproved=true`, so the select column and approve / reject / reassign controls stay off the screen. The grids call `GetApprovedNotificationData` / `GetAllApprovedNotificationData` and show completed rows.

Two tabs, gated by role-tab access, split the view:

- **Request(s) Approved By Me** — rows this logged-in person previously completed (`TRequestWorkflows.ApproveStatus = 'C'` where they were the deciding manager, with status-history fallbacks inside the count procedure).
- **All Request(s)** — approved history for employees the user picks (organization, business unit, location, employee). The client resolves those filters into a comma-separated employee id list and posts it as `UDTT_EmployeeList`.

Both modes use a date range (Request Date or Approved Date, at most 365 days). Approved By Me loads the current calendar month on first open. Accordions appear only when the Summary count for that request type is greater than zero. Expanding a section loads the matching detail list. For All Requests the client appends `_All` to the `requestType`.

**Who is involved:**

- **Approver** — uses Approved By Me to audit their own past decisions.
- **HR / admin with the All Requests tab** — searches across employees in scope.
- **Initiator** — has no action on this page. Pending work stays on Notifications.

Creating or deciding a request still lives on Leave Management, Attendance, and Notifications. Shared pending-inbox behavior is in the [Notifications](/docs/guides/leave-and-attendance/notifications) guide. The approve/reject engine and the polymorphic `TRequestWorkflows` map are in `llm-wiki/domain/approval-workflow.md`. Request-row lifecycles are in `llm-wiki/domain/leave-lifecycle.md` and `llm-wiki/domain/attendance-lifecycle.md`.

## Workflow

```mermaid
flowchart TD
  Nav["Leave and Attendance then Approval History"] --> Shell["ApprovalHistory.aspx loads ApproverRequests"]
  Shell --> Tabs["GET notification/GetMenuAccess"]
  Tabs --> ACL["USP_AdminRoleM_GetAccessibleTabs"]
  ACL --> Mode{"Approved By Me or All Requests"}
  Mode -->|"By Me"| SummaryMe["GET GetApprovedNotificationData Summary"]
  SummaryMe --> ListMe["USP_LA_Approved_Notification_List"]
  ListMe --> ScopeMe["FN_LocationBU_GetEmployeeDetails into temp employee list"]
  ScopeMe --> CountMe["USP_LA_Approved_Notification_Count"]
  CountMe --> Accord["Accordions where Total is greater than 0"]
  Accord --> DetailMe["GET GetApprovedNotificationData with type requestType"]
  DetailMe --> ChildMe["List dispatcher then type child procedure"]
  ChildMe --> Grid["Read-only For Me grid"]
  Mode -->|"All Requests"| Filters["Org BU location employee filters"]
  Filters --> Masters["USP_Employer_Master_Data_Select and SP_GetGlobalAccessEmployerList"]
  Masters --> SummaryAll["POST GetAllApprovedNotificationData Summary"]
  SummaryAll --> ListAll["USP_LA_Approved_All_Notification_List"]
  ListAll --> ScopeAll["Employee id UDT into temp employee list"]
  ScopeAll --> CountAll["USP_LA_Approved_All_Notification_Count"]
  CountAll --> AccordAll["Accordions where Total is greater than 0"]
  AccordAll --> DetailAll["POST GetAllApprovedNotificationData with type_All"]
  DetailAll --> ChildAll["All List dispatcher then All type child"]
  ChildAll --> Grid
  Grid --> History["See all updates history GET"]
```

## Request journey

Approval History starts as a filtered lookup. It ends when approved rows are on screen. The workflow above is every branch; this journey is one lookup walking through them.

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as Approval History SPA
  participant App as Node CoreAPI
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Approval History
  User->>UI: Leave and Attendance then Approval History
  UI->>App: GET notification/GetMenuAccess
  App->>SP: USP_AdminRoleM_GetAccessibleTabs
  SP->>DB: Read role and user tab rows
  SP-->>App: Tab recordsets
  App-->>UI: Tabs named Requests Approved by Me and All Requests
  User->>UI: Pick date type and range then Apply
  alt Approved By Me
    UI->>App: GET notification/GetApprovedNotificationData requestType Summary
    App->>SP: USP_LA_Approved_Notification_List
    SP->>SP: USP_LA_Approved_Notification_Count
    SP->>DB: Count completed TRequestWorkflows rows by type
    SP-->>App: Accordion totals
    App-->>UI: Counts
    User->>UI: Expand an accordion
    UI->>App: GET GetApprovedNotificationData with type requestType
    App->>SP: USP_LA_Approved_Notification_List then type child
    SP->>DB: Read approved request rows
    SP-->>App: Detail rows
    App-->>UI: Read-only grid
  else All Requests
    UI->>App: POST notification/GetAllApprovedNotificationData Summary plus employeeIds
    App->>SP: USP_LA_Approved_All_Notification_List
    SP->>SP: USP_LA_Approved_All_Notification_Count
    SP->>DB: Count approved rows in the employee UDT scope
    SP-->>App: Accordion totals
    App-->>UI: Counts
    User->>UI: Expand an accordion
    UI->>App: POST GetAllApprovedNotificationData with type_All requestType
    App->>SP: All List dispatcher then All type child
    SP->>DB: Read approved rows for scoped employees
    SP-->>App: Detail rows
    App-->>UI: Read-only grid with Approved By
  end
  opt See all updates
    User->>UI: Open the history drawer
    UI->>App: History GET for that request type
    App->>SP: Status history procedure
    SP->>DB: Read status history rows
    SP-->>App: History rows
    App-->>UI: Drawer timeline
  end
  Note over User,DB: End - history rows displayed and no status change
```

## Entry points

SystemModel-2 has no workflow or context page for this submenu. The live shell is the WebForms page below; it stamps session into hidden fields and loads `leave_attendance_module*.js` from `HRM/Leave_Dashboard/BuildJS/`. React Router maps `ApprovalHistory.aspx` to `ApproverRequests`.

| Entry point | Purpose | Live? |
|---|---|---|
| `HRM/Leaves/ApprovalHistory.aspx` (+ `.cs`) | WebForms shell; session into hidden fields; React bundle | Yes |
| React `ApproverRequests` (`Leave_Dashboard/Areas/ApproverRequests/Container/index.js`) | Router host; reads `?NotificationId=` | Yes — `Areas/routes.js` path `LA_APPROVER_REQUEST` |
| `ApproverRequestHomePage.js` | Tabs, filters, Summary counts, mounts shared For Me grids with `isFromApproved={true}` | Yes |
| Shared For Me `*Grid.js` under `LeaveNotification/components/ForMe/ForMeGrids/` | Same components as Notifications; approved path when `isFromApproved` | Yes |
| `?NotificationId=<requestType>` | Deep link expands the accordion whose `requestType` matches (after the `_All` suffix when that mode is active) | Yes — query read in Container |
| Node CoreAPI `notification/GetApprovedNotificationData`, `notification/GetAllApprovedNotificationData`, `notification/GetMenuAccess` | History reads and tab ACL | Yes |
| `LeaveAttendanceRoutes.js` when `page === "ApprovedRequests"` | Alternate host inside the combined L&A dashboard | Yes (secondary) |

## Code → database call chain

`loggedInEmployeeId` on both approved calls is overwritten from the JWT (`req.EID`). Employee scope for All Requests comes from body `employeeIds`, split into `UDTT_EmployeeList`. `getUserCredentials().roleId` is the hidden field `hdnUserId` (the user id). The menu-access call passes that value as `userId` and `userRoleId` (`hdnUserRoleId`) as `roleId`.

| Step | Entry point | App code | Stored procedure |
|---|---|---|---|
| Page load | `ApprovalHistory.aspx` | `Page_Load` (`ApprovalHistory.aspx.cs:30-70`) — session into hidden fields, pick React bundle | none |
| Mount SPA | `Areas/routes.js:33-36` | `ApproverRequests` → `ApproverRequestHomePage` | none |
| Tab ACL | `ApproverRequestHomePage.js:280` | `NotificationController.GetMenuAccess` (`NotificationController.js:617`) → `NotificationDAL.GetMenuAccess` (`NotificationDAL.js:863`) | `USP_AdminRoleM_GetAccessibleTabs` |
| Org list (All filters) | `ApproverRequestHomePage.js:183` | `ApprovalHistoryAPI.getOrganizationList` (`ApprovalHistoryAPI.js:70`) → `dashboardController.GetGlobalAccessEmployerList` (`dashboardController.js:807`) → `dashBoardDAL.GetGlobalAccessEmployerList` (`dashBoardDAL.js:827`) | `SP_GetGlobalAccessEmployerList` |
| BU / base / work location | `ApproverRequestHomePage.js:176-178` | `ApprovalHistoryAPI.getMasterData` → `overTimeController.OTManagementFetchMasterData` (`overTimeController.js:1575`) → `OverTimeDAL.OTManagementFetchMasterData` (`OverTimeDAL.js:1193`) | `USP_Employer_Master_Data_Select` |
| Employee search (All) | `ApproverRequestHomePage.js:192` | same OT master endpoint with `requestType=EmployeeSearchWithEmployerName` and `feature=approverHistory` | `USP_Employer_Master_Data_Select` |
| Employee context | `ApproverRequestHomePage.js:312` | `GET recruitment/GetInterviewPanels` | recruitment panel search (shared helper, not the history dispatcher) |
| Summary counts (By Me) | `ApproverRequestHomePage.js:643` | `NotificationController.GetApprovedNotificationData` (`NotificationController.js:590`) → `NotificationDAL.GetApprovedNotificationData` (`NotificationDAL.js:880`) with `requestType=Summary` | `USP_LA_Approved_Notification_List` → `USP_LA_Approved_Notification_Count` |
| Detail list (By Me) | e.g. `PendingLeaveRequestGrid.js:153-156` | same GET with the type `requestType` (example `Leave_Request_Approved`) | `USP_LA_Approved_Notification_List` → type child in the table below |
| Summary counts (All) | `ApproverRequestHomePage.js:665` | `NotificationController.GetAllApprovedNotificationData` (`NotificationController.js:603`) → `NotificationDAL.GetAllApprovedNotificationData` (`NotificationDAL.js:938`) and `prepareUdtForEmployeeIds` (`NotificationDAL.js:918`) | `USP_LA_Approved_All_Notification_List` → `USP_LA_Approved_All_Notification_Count` |
| Detail list (All) | same grids when `isFromAllRequest` | same POST with `Leave_Request_Approved_All` (and the other `*_All` names) | `USP_LA_Approved_All_Notification_List` → All type child |
| Action history | `ApproverRequestHomePage.js:327` | history endpoints in the API section | status-history procedures listed there |
| Grid column layout | grids `GET_GRID_CONFIG` / `SET_GRID_CONFIG` | `NotificationController.GetGridConfig` (`NotificationController.js:546`) / `SetGridConfig` (`NotificationController.js:532`) → `NotificationDAL.GetGridConfig` (`NotificationDAL.js:771`) / `SetGridConfig` (`NotificationDAL.js:754`) | `Sp_TS_GetGridConfig` / `Sp_TS_SetGridConfig` |

`requestType` values on the page (`ApproverRequestHomePage.js:391-613`) match the `ELSE IF` branches in both List dispatchers. All Requests appends `_All` before the call.

## API endpoints

This submenu is a React SPA over Node CoreAPI. `ApprovalHistory.aspx` has no `[WebMethod]` or PageMethods. Approved-history routes are `NotificationRoutes.js:53-55`.

### History reads

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `notification/GetApprovedNotificationData` | `requestType` (query, required — `Summary` or a `*_Approved` name); `fromDate`, `toDate` (`DD-MMM-YYYY`); `dateFilterType` (`RequestDate` or `ApprovedDate`); `loggedInEmployeeId` (sent by the client, overwritten from JWT `req.EID`) | Approved By Me summary or type detail | `NotificationController.js:590` |
| `POST` | `notification/GetAllApprovedNotificationData` | Body: `requestType` (`Summary` or `*_Approved_All`); `fromDate`, `toDate`; `dateFilterType`; `loggedInEmployeeId` (overwritten from JWT); `employeeIds` (comma-separated, required for a useful scope, becomes `UDTT_EmployeeList`); `organizationIds`, `baseLocationIds`, `workLocationIds`, `buIds` (posted, used only on the client to build `employeeIds`) | All Requests summary or type detail | `NotificationController.js:603` |
| `GET` | `notification/GetMenuAccess` | `employerId`, `userId`, `roleId` (query). `assertEmployerAccess('employerId')` runs first. Controller merges the two recordsets on `TabId` | Role-tab and user-tab rows. UI keeps tabs whose `MenuName` is `Approval History` and `TabName` is `Requests Approved by Me` or `All Requests`, and only when `IsDisabled` is `N` | `NotificationRoutes.js:55`, `NotificationController.js:617` |

### Filter / master data helpers

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `dashBoard/GetGlobalAccessEmployerList` | `employeeId` (query). Controller passes JWT `req.EID` into the DAL | Organization multi-select | `ApprovalHistoryAPI.js:70`, `dashboardController.js:807` |
| `GET` | `overTime/OTManagementFetchMasterData` | `employerIds`; `requestType` (`BusinessUnit`, `BaseLocation`, `WorkLocation`, or `EmployeeSearchWithEmployerName`); optional `SearchText`, `activeStatus`, `organizationunitid`, `workLocationid`, `baseLocationid`; `feature=approverHistory` so an empty search still binds `SearchText` | Filter dropdowns and employee picker | `OverTimeDAL.js:1193` → `USP_Employer_Master_Data_Select` |
| `GET` | `recruitment/GetInterviewPanels` | `employeeId`, `employerId` | Employee list stored in page context | `ApproverRequestHomePage.js:313` |

### History drawer

| Verb | Route | Parameters | Procedure | Source |
|---|---|---|---|---|
| `GET` | `notification/GetLeaveNAttendanceRequestActionHistory` | `RequestType`, `TransId` (validated) | `Leave` → `USP_LA_Status_History_Leave`; `OptionalHoliday` → `USP_LA_Status_History_OptionalHoliday`; `WorkFromHome` → `USP_LA_Status_History_WorkFromHome`; `CompOff` → `USP_LA_Status_History_CompOff`; `CompOffCredit` → `USP_LA_Status_History_CompOffRequest`; `LocumRequest` → `USP_LA_Status_History_ClaimLocum`; `PHRequest` → `USP_LA_Status_History_ClaimPH`; `LeaveEncashment` → `USP_LE_Status_History` | `NotificationController.js:352` |
| `GET` | `notification/GetOtRequestActionHistory` | `RequestType`, `TransId` (validated) | `USP_OT_Claim_Status_History` | `NotificationController.js:785`, `NotificationDAL.js:1245` |
| `GET` | `attendance/GetARRequestActionHistory` | `TransId`, `EmployerId` | `USP_LA_Status_History_AttendanceRegularize` | `AttendanceController.js:1462`, `AttendanceDAL.js:1319` |
| `GET` | `overTime/GetPreApprovalOTRequestActionHistory` | `transId` (validated) | `USP_OT_Planned_Status_History` | `overTimeController.js:1000`, `OverTimeDAL.js:719` |
| `GET` | `leave/GetClaimEventLeaveStatusHistory` | `transId` | `USP_ClaimEventLeave_Status_History` | `leaveController.js:1716`, `leaveDAL.js:2728` |
| `GET` | `notification/getGridConfig` | `employeeId`, `gridId` | `Sp_TS_GetGridConfig` | `NotificationController.js:546` |
| `POST` | `notification/setGridConfig` | body grid config (`EmployeeId`, `GridId`, `ConfigType`, `Config`) | `Sp_TS_SetGridConfig` | `NotificationController.js:532` |

The page chooses the history route in `getActionHistory` (`ApproverRequestHomePage.js:336-358`). Leave, optional holiday, WFH, comp off, locum, public holiday, and encashment use the leave/attendance history route. `Overtime` uses the OT claim history route (the Deviation OT grid passes `"Overtime"`). `PreApprovalOT` uses planned-OT history. `ClaimEventLeave` uses the claim-event route. Any other type, including attendance regularization, uses the AR history route.

There is no approve, reject, or reassign POST from this page when `isFromApproved=true` (`hideSelectColumn` and the button block are omitted; see `PendingLeaveRequestGrid.js:465` and `:472`).

## Stored procedures & tables involved

Live detail procedures are the `EXEC` targets inside `USP_LA_Approved_Notification_List.sql` and `USP_LA_Approved_All_Notification_List.sql`. Older files that share a similar name and are not those targets are listed under Known gaps.

| Object | Path | Role | llm-wiki |
|---|---|---|---|
| `USP_LA_Approved_Notification_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_Approved_Notification_List.sql` | By Me dispatcher. Builds `#AccessedEmployeeList` from `FN_LocationBU_GetEmployeeDetails`, then Summary → Count or a type → detail procedure | — |
| `USP_LA_Approved_Notification_Count` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_Approved_Notification_Count.sql` | Accordion totals for Approved By Me. Reads completed `TRequestWorkflows` (`ApproveStatus='C'`) and joins the request artifact | `domain/approval-workflow.md` |
| `USP_LA_Approved_All_Notification_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_Approved_All_Notification_List.sql` | All Requests dispatcher. Loads `#AccessedEmployeeList` from `@EmployeeIDs` (`UDTT_EmployeeList`) | — |
| `USP_LA_Approved_All_Notification_Count` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_Approved_All_Notification_Count.sql` | Accordion totals whose metric names end in `_All` | — |
| `FN_LocationBU_GetEmployeeDetails` | `HRMS-DATABASE/HRMS/FUNCTIONS/` | Active employees in the logged-in user's location / business-unit scope (By Me temp list) | — |
| `USP_AdminRoleM_GetAccessibleTabs` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminRoleM_GetAccessibleTabs.sql` | Role-tab and user-tab ACL. Joins `TRoleTabDetails` / `TUserTabDetails` to `tMenuDetails` and `TTabDetails` | — |
| `USP_Employer_Master_Data_Select` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Filter master data and employee search | — |
| `SP_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Organizations the user can pick | — |
| Status-history procedures in the API table | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | See-all-updates drawer | — |
| `Sp_TS_GetGridConfig` / `Sp_TS_SetGridConfig` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Saved column layout. Approved grids use ids such as `approvedLeaveRequest_Grid` | — |
| `TRequestWorkflows` | `HRMS-DATABASE/HRMS/TABLES/` | Completed routing rows that drive approved history | `domain/approval-workflow.md` |
| Request artifacts joined by Count (`TLeaveRequest`, `TAttendanceRegularization`, `TWorkFromHomeRequest`, `TOptionalHolidayRequest`, `TCompOffRequest`, `TComp_OffRequestByEmployee`, `TAttendanceOverTimeRequest`, `TPlannedOTRequest`, `TClaimLocumRequest`, `TClaimPHRequest`, `TLeaveEncashmentRequest`, `TEventLeaveClaimRequest`, plus day/status-history children) | `HRMS-DATABASE/HRMS/TABLES/` | Rows behind the detail grids | `domain/leave-lifecycle.md`, `domain/attendance-lifecycle.md` |
| `TRoleTabDetails`, `TUserTabDetails`, `TTabDetails`, `tMenuDetails` | `HRMS-DATABASE/HRMS/TABLES/` | Approval History tab visibility | — |
| `UDTT_EmployeeList` | `HRMS-DATABASE/HRMS/UDT/` | All Requests employee-id TVP | — |

### By Me `requestType` → child procedure

| `requestType` | Child procedure |
|---|---|
| `Summary` | `USP_LA_Approved_Notification_Count` |
| `Leave_Request_Approved` | `USP_LeaveRequest_Notification_Request_Approved_List` |
| `Leave_Cancellation_Approved` | `USP_LeaveRequest_Notification_Cancellation_Approved_List` |
| `AR_Request_Approved` | `USP_LA_Approved_AR_Request` |
| `AR_Cancellation_Approved` | `USP_LA_Approved_AR_Cancellation` |
| `OptionalHoliday_Request_Approved` | `USP_LA_Approved_OptionalHoliday_Request` |
| `OptionalHoliday_Cancellation_Approved` | `USP_LA_Approved_OptionalHoliday_Cancellation` |
| `WFH_Request_Approved` | `USP_LA_Approved_WFH_Request` |
| `WFH_Cancellation_Approved` | `USP_LA_Approved_WFH_Cancellation` |
| `CompOffCreditRequest_Approved` | `USP_LA_Approved_CompOffCreditRequest` |
| `CompOff_Request_ByEmployee_Approved` | `USP_CompOff_Notification_Request_Approved_List` |
| `ClaimOT_Request_Approved` | `USP_OT_Notification_Claim_Approved_List` |
| `DeviationOT_Request_Approved` | `USP_OT_Notification_Deviation_Approved_List` |
| `PreApprovalOT_Request_Approved` | `USP_OT_Notification_Planned_Approved_List` |
| `ClaimLocum_Request_Approved` | `USP_LA_Approved_ClaimLocum_Request` |
| `ClaimLocum_Cancellation_Approved` | `USP_LA_Approved_ClaimLocum_Cancellation` |
| `ClaimPH_Request_Approved` | `USP_LA_Approved_ClaimPH_Request` |
| `ClaimPH_Cancellation_Approved` | `USP_LA_Approved_ClaimPH_Cancellation` |
| `Leave_Encashment_Approved` | `USP_LA_Approved_Leave_Encashment` |
| `ClaimEventLeave_Request_Approved` | `USP_ClaimEventLeave_Notification_Request_Approved_List` |
| `ClaimEventLeave_Cancellation_Approved` | `USP_ClaimEventLeave_Notification_Pullback_Approved_List` |

All Requests uses the same keys with `_All` (`Leave_Request_Approved_All`, and so on) and the matching `ApprovedAll` / `USP_LA_Approved_All_*` procedure in `USP_LA_Approved_All_Notification_List.sql`.

## Table relationships

`TRequestWorkflows` is the hub and has no declared primary key and no foreign key. Artifact edges below are the Leave & Attendance subset of the diagram in `llm-wiki/domain/approval-workflow.md`, plus the extra artifacts `USP_LA_Approved_Notification_Count` joins that the domain diagram does not draw. Tab ACL adds the only declared foreign keys in this feature's table set: `TabId` → `TTabDetails`.

```mermaid
erDiagram
  TRoleTabDetails }o--|| TTabDetails : "TabId (FK FK_TRoleTabDetails_Tabid)"
  TUserTabDetails }o--|| TTabDetails : "TabId (FK FK_UserTabid)"
  TRoleTabDetails }o--|| tMenuDetails : "MenuId and Employerid (no FK declared)"
  TUserTabDetails }o--|| tMenuDetails : "MenuId and Employerid (no FK declared)"
  TTabDetails }o--|| tMenuDetails : "MenuId (no FK declared)"
  TRequestWorkflows }o--|| TLeaveRequest : "RequestTransid — LeaveRequest / LeaveCancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TAttendanceRegularization : "RequestTransid — AttendanceRegularize / ARCancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TWorkFromHomeRequest : "RequestTransid — WorkFromHome / WFHCancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TOptionalHolidayRequest : "RequestTransid — OptionalHolidayRequest / Cancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TCompOffRequest : "RequestTransid — CompOffCreditRequest (polymorphic, no FK)"
  TRequestWorkflows }o--|| TComp_OffRequestByEmployee : "RequestTransid — CompOffRequest (polymorphic, no FK)"
  TRequestWorkflows }o--|| TAttendanceOverTimeRequest : "RequestTransid — AttendanceOverTime / ClaimOverTime (polymorphic, no FK)"
  TRequestWorkflows }o--|| TPlannedOTRequest : "RequestTransid — Pre-ApprovalOTRequest (polymorphic, no FK)"
  TRequestWorkflows }o--|| TClaimLocumRequest : "RequestTransid — ClaimLocum (polymorphic, no FK)"
  TRequestWorkflows }o--|| TClaimPHRequest : "RequestTransid — ClaimPH (polymorphic, no FK)"
  TRequestWorkflows }o--|| TLeaveEncashmentRequest : "RequestTransid — LeaveEncashment (polymorphic, no FK)"
  TRequestWorkflows }o--|| TEventLeaveClaimRequest : "RequestTransid — ClaimEventLeave (polymorphic, no FK)"
  TEmployee ||--o{ TRequestWorkflows : "ManagerId / UpdatedBy for Approved By Me (no FK declared)"
  UDTT_EmployeeList ||--o{ TEmployee : "All Requests scope TVP (no FK)"
```

By Me Count joins `#AccessedEmployeeList`, filled by the parent List procedure from `FN_LocationBU_GetEmployeeDetails` and active `TEmployee` rows. All Requests List fills that temp table from `@EmployeeIDs` only. Count scripts still contain a commented create/insert of `#AccessedEmployeeList`; calling Count on its own fails because the temp table is missing.

## Known gaps

- **Shared grids with Notifications.** For Me grid files take `isFromApproved` / `isFromAllRequest` and then call `GetApprovedNotificationData`. Notifications leaves that flag off. Pending-queue endpoints are outside this page.
- **Apply is required after a tab change.** Approved By Me Summary runs once on mount for the current calendar month (`ApproverRequestHomePage.js:618`). Switching mode (`handleRequestChange`, `:746`) clears counts and dates and does not fetch again. All Requests stays empty until Apply. If the user only has All Requests, the mount effect still requests By Me Summary before ACL returns, then the mode flips to `allRequest` without Apply, so accordion keys (`*_All`) do not match that first payload.
- **L1 approved accordion is commented out** in `ApproverRequestHomePage.js` (`PendingL1ApprovalsLWFHAR`, around `:453-463`).
- **Tab labels vs toggle copy.** ACL matches `TabName` `Requests Approved by Me` and `All Requests`. The toggle labels are `Request(s) Approved By Me` and `All Request(s)`.
- **`#AccessedEmployeeList` contract.** Count procedures expect the temp table from the parent List dispatcher. Their own create/insert blocks are commented.
- **Uncalled sibling scripts.** These files exist under `STOREPROCEDURE/` and are not the `EXEC` targets of the live List dispatchers: `USP_LA_Approved_Leave_Request`, `USP_LA_Approved_Leave_Cancellation`, `USP_LA_Approved_CompOff_Request_ByEmployee`, `USP_LA_Approved_ClaimOT_Request`, `USP_LA_Approved_PreApprovalOT_Request_Details`, and the `USP_LA_Approved_All_*` twins of those names. Live leave / comp-off / OT names are in the mapping table above.
- **History-route drift.** The Deviation OT grid calls `handleHistory(..., "Overtime")`, so the drawer uses `USP_OT_Claim_Status_History`. `USP_OT_OTRequest_PreApprovalOTDeviation_Updates` is not on this page's path. `GetOvertimeRequestActionHistory` still executes `USP_LA_Status_History_AttendanceOverTime` (a commented line names `USP_OT_Claim_Status_History`); this page's Overtime clicks use `GetOtRequestActionHistory` instead. Comp-off credit history executes `USP_LA_Status_History_CompOffRequest`; `USP_LA_Status_History_CompOffCreditRequest` is commented out in that method.
- **Deep link `NotificationId`** is matched to `gridBaseData.requestType` (for example `Leave_Request_Approved` or `Leave_Request_Approved_All`), not the Notifications `RPI_*` codes.
- **Credential name.** `getUserCredentials().roleId` reads `hdnUserId`. Menu access sends it as `userId`.
- **Read-only.** This page does not write `ApproveStatus` or reopen a workflow.
- **No SystemModel-2 page** names this submenu, so the live entry point comes from the aspx plus the React route, not from that knowledge base.
- **`llm-wiki` is not checked out under `d:\TDG HRMS DB` in this workspace.** Domain pages were read from the Backstage mirror `apps/backstage/content/llm-wiki/domain/`.

## Reference

Confidence is **high** for the React shell, the Node routes, and both List dispatchers (file:line on Summary, detail, tab ACL, and the `requestType` → `EXEC` map). Per-type child procedure bodies were not each re-read; artifact tables for the ER come from `USP_LA_Approved_Notification_Count` joins plus the polymorphic map in the approval-workflow domain page.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Leaves/ApprovalHistory.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/Leave_Dashboard/Areas/ApproverRequests/` (`Container/index.js`, `Components/ApproverRequestHomePage.js`, `ApprovalHistoryAPI.js`)
- `HRMS.Web/HRMS.Web/HRM/Leave_Dashboard/Areas/LeaveNotification/components/ForMe/ForMeGrids/` (shared grids, including `PendingLeaveRequestGrid.js` and `PendingDeviationOTGrid.js`)
- `HRMS.Web/HRMS.Web/HRM/Leave_Dashboard/Areas/routes.js`, `Areas/LeaveAttendance/LeaveAttendanceRoutes.js`, `Common/routeConstants.js`, `Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Leave_Dashboard/Areas/MasterPages/Components/Shared/utilities.js` (`getUserCredentials`)
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/NotificationRoutes.js`, `AttendanceRoutes.js`, `OverTimeRoutes.js`, `LeaveRoutes.js`, `DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/NotificationController.js`, `AttendanceController.js`, `overTimeController.js`, `leaveController.js`, `dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/NotificationDAL.js`, `AttendanceDAL.js`, `OverTimeDAL.js`, `leaveDAL.js`, `dashBoardDAL.js`
- Sibling guide: `apps/backstage/content/guides/leave-and-attendance/notifications.md`

### TDG HRMS DB

- `llm-wiki/domain/approval-workflow.md` (polymorphic `TRequestWorkflows` diagram reused for the shared artifact edges)
- `llm-wiki/domain/leave-lifecycle.md`
- `llm-wiki/domain/attendance-lifecycle.md`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_Approved_Notification_List.sql`, `USP_LA_Approved_All_Notification_List.sql`, and the Count scripts
- `HRMS-DATABASE/HRMS/FUNCTIONS/FN_LocationBU_GetEmployeeDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminRoleM_GetAccessibleTabs.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRoleTabDetails.sql`, `TUserTabDetails.sql`, `TTabDetails.sql`
- `HRMS-DATABASE/HRMS/UDT/` `UDTT_EmployeeList`
