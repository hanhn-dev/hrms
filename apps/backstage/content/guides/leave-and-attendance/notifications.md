---
confidence: high
last-analyzed: 2026-12-16
menu: Leave & Attendance
submenu: Notifications
---

# Notifications

## Overview

A manager opens **Leave & Attendance → Notifications** to work a queue of other people's requests. The page is split **For Me** (items waiting on this person to approve, reject, or reassign) and **By Me** (items this person submitted that are still sitting with someone else). Each accordion is a request type — leave, attendance regularization, work-from-home, optional holiday, comp-off, overtime (claim / pre-approval / deviation), locum, public-holiday duration, on-duty, leave encashment, claim event leave — and only sections with a non-zero count are shown. The manager ticks rows, types a comment, and approves or rejects in bulk after a stale-request validation pass; they can also reassign eligible pending rows to another employee under the tenant reassignment policy. Frozen attendance periods disable the decision buttons, with a link to the freeze dates.

An employee uses the same page from the other side: **By Me** is how they see what they already applied for that has not yet been decided. Home-page and chatbot deep links land here with `?NotificationId=RPI_…_ForMe` (or `_ByMe`) and expand the matching accordion.

**Who's involved:**

- **Approver (For Me)** — usually the reporting manager at the current workflow level; they approve, reject, or reassign.
- **Initiator (By Me)** — the employee who submitted the request; they watch status, they do not decide here.
- **HR** — configures freeze dates that block decisions, comment/reason rules per module, and approval-reassignment policy.

This page is the **inbox**, not the apply form. Apply/cancel/pullback live on Leave Management and Attendance. The queue itself is pending `TRequestWorkflows` rows; approve/reject is the shared engine in `llm-wiki/domain/approval-workflow.md`. Reassignment now runs through `USP_Reassign_*` (see SystemModel-2 `behavior/workflows/approval-reassignment.md`). Per-type request tables are in `llm-wiki/domain/leave-lifecycle.md` and `llm-wiki/domain/attendance-lifecycle.md`. SourceCode's `docs/SystemModels/SystemModel-2/domain/contexts/attendance-leave.md` names the live manager queue as the React `Leave_Dashboard` SPA calling Node CoreAPI.

## Workflow

```mermaid
flowchart TD
  Nav["Leave and Attendance then Notifications<br/>AttendanceLeaveNotifications.aspx"] --> Shell["LeaveAndAttendanceNotifications.js<br/>For Me / By Me toggle"]
  Shell --> Freeze["GET attendance/GetFreezeAttendanceListingOrgWise"]
  Freeze --> FreezeSP["USP_FreezeAttendance_GetDetails"]
  Shell -->|"For Me"| CountsForMe["GET notification/GetDataCountForMeSection"]
  CountsForMe --> CountSP["USP_GetHomePagePEndingDetailsForMe_Count"]
  CountSP --> Accordions["Accordions with Total greater than 0"]
  Accordions --> TypeGET["Type-specific GET<br/>notification / overTime / attendance / leave"]
  TypeGET --> TypeSP["Per-type list procedures"]
  TypeSP --> Grid["For Me grid + ApproveRejectButtons"]
  Grid -->|"Approve / Reject"| Validate["POST attendance/ValidateApprovalRequests"]
  Validate --> ValidateSP["USP_ValidateApprovalRequests"]
  ValidateSP -->|"valid rows only"| ARPost["POST attendance/ApproveRejectRequest"]
  ARPost --> CM["SP_CM_ApproveWorkFlowRequest /<br/>SP_CM_RejectWorkFlowRequest"]
  CM --> Artifact[("Request table status flips")]
  Grid -->|"Reassign"| Policy["GET leave/GetReassignPolicy<br/>POST leave/GetReassignEligibleCandidates"]
  Policy --> Reassign["POST notification/ReassignRequest<br/>or ReassignRequestNew for OT"]
  Reassign --> Reroute["USP_Reassign_Execute"]
  Shell -->|"By Me"| CountsByMe["GET notification/GetDataCountByMeSection"]
  CountsByMe --> ByMeCountSP["USP_LA_Notification_Request_Pending_ByMe_Count"]
  ByMeCountSP --> ByMeList["GET notification/GetHomePagePEndingDetailsByMe"]
  ByMeList --> ByMeListSP["USP_LA_Notification_Request_Pending_ByMe_List"]
  DeepLink["?NotificationId=RPI_…_ForMe"] --> Shell
```

## Request journey

This page does not create leave/AR/WFH rows — it is the inbox. The request that **starts** here is the manager's decision (or a reassign). Loading the queue is shown first so you can see where that decision is read from.

```mermaid
sequenceDiagram
  autonumber
  actor Manager
  participant UI as Notifications SPA
  participant App as Node CoreAPI
  participant SP as Stored procedure
  participant DB as Database

  Note over Manager,DB: Start - manager opens Notifications
  Manager->>UI: Leave and Attendance then Notifications
  UI->>App: GET attendance/GetFreezeAttendanceListingOrgWise
  App->>SP: USP_FreezeAttendance_GetDetails
  SP-->>UI: Freeze dates (buttons may disable)
  UI->>App: GET notification/GetDataCountForMeSection
  App->>SP: USP_GetHomePagePEndingDetailsForMe_Count
  SP->>DB: Count pending TRequestWorkflows by type
  SP-->>UI: Accordion totals
  UI->>App: Type-specific GET (e.g. getPendingLeaveRequest)
  App->>SP: Per-type list (e.g. SP_LA_GetLeaveRequestDetails)
  SP-->>UI: For Me grid rows

  Note over Manager,DB: Start of the decision - manager ticks rows
  Manager->>UI: Approve, Reject, or Reassign
  alt Approve or Reject
    UI->>App: POST attendance/ValidateApprovalRequests
    App->>SP: USP_ValidateApprovalRequests
    SP-->>UI: Per-row IsValid / ValidationMessage
    UI->>App: POST attendance/ApproveRejectRequest
    App->>SP: SP_CM_ApproveWorkFlowRequest or SP_CM_RejectWorkFlowRequest
    SP->>DB: Advance TRequestWorkflows, flip LeaveStatus / requeststatus
    Note over Manager,DB: End - request leaves this inbox
  else Reassign
    UI->>App: GET leave/GetReassignPolicy
    App->>SP: USP_Reassign_GetPolicy
    UI->>App: POST leave/GetReassignEligibleCandidates
    App->>SP: USP_Reassign_GetEligibleCandidates
    UI->>App: POST notification/ReassignRequest
    App->>SP: USP_Reassign_Execute
    SP->>DB: Pending routing row moves to new ManagerId
    Note over Manager,DB: End - still pending, now in someone else's For Me
  end
```

**By Me** is the initiator watching the same pending rows (`USP_LA_Notification_Request_Pending_ByMe_*`). It does not decide; those requests still end when an approver acts on For Me.

## Entry points

> Live entry point, per `docs/SystemModels/SystemModel-2/domain/contexts/attendance-leave.md`: the manager queue is the React `Leave_Dashboard` SPA hosted by `AttendanceLeaveNotifications.aspx`, not the classic Telerik user controls under `HRM/Leaves/`. `AttendanceLeaveNotifications.aspx.cs` only stamps session identity into hidden fields and loads `leave_attendance_module*.js` from `HRM/Leave_Dashboard/BuildJS/`. SystemModel-2 also documents approval reassignment (`behavior/workflows/approval-reassignment.md`) and the November 2026 stale-request check (`USP_ValidateApprovalRequests`) on all For Me grids.

| Entry point | Purpose | Live? |
|---|---|---|
| `HRM/Leaves/AttendanceLeaveNotifications.aspx` | WebForms shell; page title "L & A Notifications" | Yes |
| React `LeaveAndAttendanceNotifications` (`Leave_Dashboard/Areas/LeaveNotification/container/LeaveAndAttendanceNotifications.js`) | For Me / By Me inbox UI | Yes |
| `?NotificationId=RPI_…_ForMe` / `_ByMe` | Deep link from home-page / chatbot bell; expands the matching accordion | Yes — `HRM/ChatBot/…/NotificationList.js` and `Login.aspx.cs` (deep-link return URL) |
| Node CoreAPI `/notification/*`, `/attendance/*`, `/overTime/*`, `/leave/*` (reassign policy + CEL history) | Queue reads, counts, validate, approve/reject, reassign | Yes |
| `HRM/Leaves/LeaveRequestDetails.aspx?IsPopup=1` and `ApproveRejectPage.aspx?IsPopup=1` | Single-record detail / history popups opened from a grid row | Yes (secondary) |
| `HRM/Leaves/ucAttendenceNotificationForMe.ascx` | Legacy Telerik "pending attendance" grid | No for this submenu — still registered on `AttendanceLeave.aspx`; its code-behind callers there are commented out |

## Code → database call chain

Most For Me `employeeId` / `EmployeeId` query values are overwritten server-side from the JWT (`req.EID`). The client still sends them.

| Step | Entry point | App code | Stored procedure |
|---|---|---|---|
| Page load | `AttendanceLeaveNotifications.aspx` | `Page_Load` (`AttendanceLeaveNotifications.aspx.cs:27-68`) — session → hidden fields, pick React bundle | none |
| Freeze banner | `LeaveAndAttendanceNotifications.js:40` | `AttendanceController.GetFreezeAttendanceListingOrgWise` (`AttendanceController.js:3987`) → `AttendanceDAL.GetFreezeAttendanceListingOrgWise` (`AttendanceDAL.js:4473`) | `USP_FreezeAttendance_GetDetails` |
| Reassign policy (For Me context) | `ForMe.js:92` | `leaveController.GetReassignPolicy` (`leaveController.js:1213`) → `leaveDAL.GetReassignPolicy` (`leaveDAL.js:1989`) | `USP_Reassign_GetPolicy` |
| For Me counts | `ForMe.js:489` | `NotificationController.GetDataCountForMeSection` (`NotificationController.js:330`) → `NotificationDAL.GetDataCountForMeSection` (`NotificationDAL.js:532`) | `USP_GetHomePagePEndingDetailsForMe_Count` (itself calls `USP_LeaveNotifications_Count` for the attendance-alert tile) |
| Pending attendance alerts | `AttendanceNotificationGrid.js:101` | `NotificationController.GetAllLeaveNotifications` (`NotificationController.js:243`) → `NotificationDAL.GetAllLeaveNotifications` (`NotificationDAL.js:382`) | `SP_LA_GetAllLeaveNotifications` → `Sp_GetEmpAttendanceDetails_DashBoard` |
| Pending leave | `PendingLeaveRequestGrid.js:174` (`DisplayRequest=MANAGER`) | `NotificationController.GetPendingLeaveRequest` (`NotificationController.js:21`) → `NotificationDAL.GetPendingLeaveRequest` (`NotificationDAL.js:37`) | `SP_LA_GetLeaveRequestDetails` |
| Leave pullback | `PendingLeaveRequestPullbackGrid.js:180` | `NotificationController.GetLeaveCancellationForApproval` (`NotificationController.js:78`) → `NotificationDAL.GetLeaveCancellationForApproval` (`NotificationDAL.js:52`) | `SP_LA_GetLeaveCancellationForApproval` |
| AR | `PendingARRequestGrid.js:161` | `NotificationController.GetAttendanceRegularisationForApproval` (`NotificationController.js:56`) → `NotificationDAL.GetAttendanceRegularisationForApproval` (`NotificationDAL.js:138`) | `SP_LA_GetAttendanceForApproval` |
| AR pullback | `PendingARPullbackGrid.js:148` | `NotificationController.GetARCancellationForApproval` (`NotificationController.js:89`) → `NotificationDAL.GetARCancellationForApproval` (`NotificationDAL.js:66`) | `SP_LA_GetARCancellationForApproval` |
| WFH | `PendingWorkFromHomeGrid.js:186` | `NotificationController.GetWFHRequestForApproval` (`NotificationController.js:67`) → `NotificationDAL.GetWFHRequestForApproval` (`NotificationDAL.js:153`) | `SP_LA_GetWorkFromHomeRequestListForApproval` |
| WFH pullback | `WorkFromHomePullbackGrid.js:178` | `NotificationController.GetWFHPullbackListForApproval` (`NotificationController.js:230`) → `NotificationDAL.GetWFHPullbackListForApproval` (`NotificationDAL.js:411`) | `SP_LA_GetWFHCancellationForApproval` |
| L1 leave / WFH / AR | `PendingL1ApprovalsLWFHAR.js:116` | `NotificationController.GetLeaveWFHARLevel1RequestList` (`NotificationController.js:521`) → `NotificationDAL.GetLeaveWFHARLevel1RequestList` (`NotificationDAL.js:739`) | `Sp_LA_GetPendingApprovalsNotification` |
| Optional holiday | `OptionalHolidayGrid.js:183` (`DisplayRequest=MANAGER`) | `NotificationController.GetOptionalHolidayRequestDetails` (`NotificationController.js:254`) → `NotificationDAL.GetOptionalHolidayRequestDetails` (`NotificationDAL.js:426`) | `SP_LA_GetOptionalHolidayRequestDetails` |
| Optional-holiday pullback | `OptionalHolidayPullbackGrid.js:162` | `NotificationController.GetOptionalHolidayPullbackRequestDetails` (`NotificationController.js:286`) → `NotificationDAL.GetOptionalHolidayPullbackRequestDetails` (`NotificationDAL.js:483`) | `SP_LA_GetOptionalHolidayCancellationForApproval` |
| Comp-off (employee) | `PendingCompOffGrid.js:187` | `NotificationController.GetPendingCompOffRequests` (`NotificationController.js:308`) → `NotificationDAL.GetPendingCompOffRequests` (`NotificationDAL.js:507`) | `SP_PendingCompOffRequestByEmployee` |
| Credit comp-off | `CreditCompOffGrid.js:155` | `NotificationController.GetPendingCreditCompOffRequests` (`NotificationController.js:297`) → `NotificationDAL.GetPendingCreditCompOffRequests` (`NotificationDAL.js:495`) | `SP_LA_GetCompOffRequestDetails` |
| Claim OT | `PendingOTGrid.js:221` | `overTimeController.GetPendingOtNotifications` (`overTimeController.js:2262`) → `OverTimeDAL.GetPendingOtNotifications` (`OverTimeDAL.js:1443`) | `USP_OT_Notification_Claim_Pending_List` |
| Pre-approval OT | `PendingPreApprovalOTGrid.js:193` | `overTimeController.GetPreApprovalOTApprovalList` (`overTimeController.js:690`) → `OverTimeDAL.GetPreApprovalOTApprovalList` (`OverTimeDAL.js:518`) | `USP_OT_Notification_Planned_Pending_List` |
| Claim deviation OT | `PendingDeviationOTGrid.js:146` | `overTimeController.GetOTDeviationPendingList` (`overTimeController.js:910`) → `OverTimeDAL.GetOTDeviationPendingList` (`OverTimeDAL.js:632`) | `USP_OT_Notification_Deviation_Pending_List` |
| Claim locum | `PendingClaimLocumGrid.js:165` (`displayRequest=MANAGER`) | `overTimeController.FetchLocumListForApproval` (`overTimeController.js:1371`) → `OverTimeDAL.FetchLocumListForApproval` (`OverTimeDAL.js:1000`) | `USP_ClaimLocum_Notification_Request_Details` |
| Locum pullback | `PendingPullbackLocumReqGrid.js:185` | `overTimeController.FetchLocumCancellationListForApproval` (`overTimeController.js:1388`) → `OverTimeDAL.FetchLocumCancellationListForApproval` (`OverTimeDAL.js:1016`) | `USP_ClaimLocum_Notification_Cancellation_Details` |
| Claim PH | `PendingPHRequestGrid.js:173` | `overTimeController.FetchPHListForApproval` (`overTimeController.js:1485`) → `OverTimeDAL.FetchPHListForApproval` (`OverTimeDAL.js:1098`) | `USP_ClaimPH_Notification_RequestDetails` |
| PH pullback | `PendingPullbackPublicHolidayGrid.js:178` | `overTimeController.FetchPHCancellationListForApproval` (`overTimeController.js:1502`) → `OverTimeDAL.FetchPHCancellationListForApproval` (`OverTimeDAL.js:1114`) | `USP_ClaimPH_Notification_Cancellation_Details` |
| Leave encashment | `LeaveEncashmentRequest.js:178` | `NotificationController.GetPendingLeaveEncashmentApprovalList` (`NotificationController.js:579`) → `NotificationDAL.GetPendingLeaveEncashmentApprovalList` (`NotificationDAL.js:833`) | `USP_LE_Encashment_Notification_List` |
| On duty | `PendingODRequestGrid.js:128` | `AttendanceController.GetOnDutyForApproval` (`AttendanceController.js:3821`) → `AttendanceDAL.GetOnDutyForApproval` (`AttendanceDAL.js:4324`) | `SP_OD_GetOnDutyForApproval` |
| On-duty pullback | `PendingODPullRequestGrid.js:133` | `AttendanceController.GetODCancellationForApproval` (`AttendanceController.js:3892`) → `AttendanceDAL.GetODCancellationForApproval` (`AttendanceDAL.js:4373`) | `SP_LA_GetODCancellationForApproval` |
| Claim event leave | `PendingClaimEventLeaveGrid.js:140` | `NotificationController.GetClaimEventLeaveRequestForApproval` (`NotificationController.js:656`) → `NotificationDAL.GetClaimEventLeaveRequestForApproval` (`NotificationDAL.js:978`) | `USP_ClaimEventLeave_Notification_Request_Pending_List` |
| Claim event leave pullback | `PendingClaimEventLeavePullbackGrid.js:140` | `NotificationController.GetClaimEventLeavePullbackForApproval` (`NotificationController.js:667`) → `NotificationDAL.GetClaimEventLeavePullbackForApproval` (`NotificationDAL.js:992`) | `USP_ClaimEventLeave_Notification_Pullback_Pending_List` |
| Validate before Approve / Reject | `ApproveRejectButtons.js:279-281` | `AttendanceController.ValidateApprovalRequests` (`AttendanceController.js:4033`) → `AttendanceDAL.ValidateApprovalRequests` (`AttendanceDAL.js:4525`) | `USP_ValidateApprovalRequests` |
| Approve / Reject (all types on this page) | `ApproveRejectButtons.js:294-296` | `AttendanceController.ApproveRejectRequest` (`AttendanceController.js:1035`) → `attendanceBLL.ApproveRejectRequest` → `attendanceDAL.ApproveRequest` / `RejectRequest` (`AttendanceDAL.js:1278` / `:1302`) | `SP_CM_ApproveWorkFlowRequest` / `SP_CM_RejectWorkFlowRequest` |
| Reassign eligible candidates | `ApproveRejectButtons.js:97` | `leaveController.GetReassignEligibleCandidates` (`leaveController.js:1236`) → `leaveDAL.GetReassignEligibleCandidates` (`leaveDAL.js:2028`) | `USP_Reassign_GetEligibleCandidates` |
| Reassign eligibility detail | `ApproveRejectButtons.js:127` | `leaveController` candidate-detail handler → `leaveDAL` | `USP_Reassign_GetCandidateEligibilityDetail` |
| Reassign (non-OT) | `ApproveRejectButtons.js:682` | `NotificationController.ReassignRequest` (`NotificationController.js:265`) → `notificationBLL.ReassignRequest` (`notificationBLL.js:15`) → `NotificationDAL.ReassignRequest` (`NotificationDAL.js:441`) | `USP_Reassign_Execute` |
| Reassign (OT) | `ApproveRejectButtons.js:668` | `NotificationController.ReassignRequestNew` (`NotificationController.js:559`) → `notificationBLL.ReassignRequestNew` (`notificationBLL.js:106`) | same `USP_Reassign_Execute`, one call per selected row |
| By Me counts | `ByMe.js:207` | `NotificationController.GetDataCountByMeSection` (`NotificationController.js:341`) → `NotificationDAL.GetDataCountByMeSection` (`NotificationDAL.js:544`) | `USP_LA_Notification_Request_Pending_ByMe_Count` |
| By Me list | `ByMe.js:242` | `NotificationController.GetHomePagePendingDetailsByMe` (`NotificationController.js:219`) → `NotificationDAL.GetHomePagePendingDetailsByMe` (`NotificationDAL.js:396`) | `USP_LA_Notification_Request_Pending_ByMe_List` |
| Action history (leave / OH / WFH / comp-off / locum / PH / encashment) | `ForMe.js:140` | `NotificationController.GetLeaveNAttendanceRequestActionHistory` (`NotificationController.js:352`) → type-specific `NotificationDAL.Get*ActionHistory` | `USP_LA_Status_History_*` / `USP_LE_Status_History` |
| Action history (claim OT) | `ForMe.js:143` | `NotificationController.GetOtRequestActionHistory` (`NotificationController.js:785`) → `NotificationDAL.GetOtRequestActionHistory` (`NotificationDAL.js:1245`) | `USP_OT_Claim_Status_History` |
| Action history (pre-approval OT) | `ForMe.js:148` | `overTimeController.GetPreApprovalOTRequestActionHistory` (`overTimeController.js:1000`) → `OverTimeDAL.GetPreApprovalOTRequestActionHistory` (`OverTimeDAL.js:719`) | `USP_OT_Planned_Status_History` |
| Action history (AR) | `ForMe.js:162` | `attendance/GetARRequestActionHistory` → `AttendanceDAL.GetARRequestActionHistory` (`AttendanceDAL.js:1319`) | `USP_LA_Status_History_AttendanceRegularize` |
| Action history (OD) | `ForMe.js:152` | `attendance/GetStatusOnDutyHistory` → `AttendanceDAL.GetStatusOnDutyHistory` (`AttendanceDAL.js:4396`) | `USP_LA_Status_History_OnDuty` |
| Action history (claim event leave) | `ForMe.js:157` | `leaveController.GetClaimEventLeaveStatusHistory` (`leaveController.js:1716`) → `leaveDAL.GetClaimEventLeaveStatusHistory` (`leaveDAL.js:2728`) | `USP_ClaimEventLeave_Status_History` |
| Comment rules | grids `GET_REASON_COMMENT_SETTINGS` | `leaveController.GetReasonCommentConfigByModuleID` (`leaveController.js:1287`) → `leaveDAL.GetReasonCommentConfigByModuleID` (`leaveDAL.js:1868`) | `USP_ReasonCommentsConfig_GetByModule` |
| Saved grid columns | `GET_GRID_CONFIG` / `SET_GRID_CONFIG` | `NotificationController.GetGridConfig` / `SetGridConfig` (`NotificationController.js:546` / `:532`) | `Sp_TS_GetGridConfig` / `Sp_TS_SetGridConfig` |

## API endpoints

This submenu is a React SPA over Node CoreAPI. There are no `[WebMethod]` / PageMethods on `AttendanceLeaveNotifications.aspx`. Routes are mounted from `Routes/routeIndex.js:66` (`/notification`), plus `/attendance`, `/overTime`, and `/leave` (reassign policy + CEL history). `NotificationRoutes_V2.js` / `NotificationRoutes_V3.js` exist as files but are **not mounted**.

Unless noted, `employeeId` / `EmployeeId` / `managerId` / `level1ManagerId` query values are overwritten from the JWT (`req.EID`) and any client-supplied value is ignored.

### Queue reads (For Me)

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `notification/GetDataCountForMeSection` | `EmployeeId` (query, int, overwritten from JWT) | Accordion counts keyed by `RPI_*_ForMe` | `NotificationController.js:330` |
| `GET` | `notification/GetAllLeaveNotifications` | `EmployeeId` (JWT); `ConsiderFreezeDate` (query, char, UI sends `Y`); `IsHomePage` (query, optional) | Pending attendance-alert rows (missed / unregularized days), not leave applications | `NotificationController.js:243` |
| `GET` | `notification/getPendingLeaveRequest` | `employeeId` (JWT); `DisplayRequest` (query, string, required by UI — `MANAGER`) | Pending leave applications for the current approver | `NotificationController.js:21` |
| `GET` | `notification/getLeaveCancellationForApproval` | `employeeId` (JWT) | Pending leave pullbacks | `NotificationController.js:78` |
| `GET` | `notification/getAttendanceRegularisationForApproval` | `employeeId` (JWT) | Pending AR | `NotificationController.js:56` |
| `GET` | `notification/getARCancellationForApproval` | `employeeId` (JWT) | Pending AR pullbacks | `NotificationController.js:89` |
| `GET` | `notification/getWFHRequestForApproval` | `employeeId` (JWT) | Pending WFH | `NotificationController.js:67` |
| `GET` | `notification/GetWFHPullbackListForApproval` | `EmployeeId` (JWT) | Pending WFH pullbacks | `NotificationController.js:230` |
| `GET` | `notification/GetLeaveWFHARLevel1RequestList` | `level1ManagerId` (JWT) | Pending L1 leave / WFH / AR for an L2 viewer | `NotificationController.js:521` |
| `GET` | `notification/GetOptionalHolidayRequestDetails` | `EmployeeId` (JWT); `DisplayRequest` (query, string, UI sends `MANAGER`) | Pending optional-holiday requests | `NotificationController.js:254` |
| `GET` | `notification/GetOptionalHolidayPullbackRequestDetails` | `ManagerId` (JWT) | Pending optional-holiday pullbacks | `NotificationController.js:286` |
| `GET` | `notification/GetPendingCompOffRequests` | `managerId` (JWT) | Pending employee-raised comp-off | `NotificationController.js:308` |
| `GET` | `notification/GetPendingCreditCompOffRequests` | `EmployeeId` (JWT) | Pending credit-comp-off | `NotificationController.js:297` |
| `GET` | `notification/GetPendingLeaveEncashmentApprovalList` | `employeeId` (JWT) | Pending leave encashment | `NotificationController.js:579` |
| `GET` | `notification/getClaimEventLeaveRequestForApproval` | `employeeId` (JWT via `req.EID` only) | Pending claim event leave | `NotificationController.js:656` |
| `GET` | `notification/getClaimEventLeavePullbackForApproval` | `employeeId` (JWT via `req.EID` only) | Pending claim event leave pullbacks | `NotificationController.js:667` |
| `GET` | `overTime/GetPendingOtNotifications` | `EmployeeId` (JWT); `DisplayRequest` (query, string, UI sends `MANAGER`) | Pending claim-OT (live For Me path) | `overTimeController.js:2262` |
| `GET` | `overTime/GetPreApprovalOTApprovalList` | `employeeId` (JWT) | Pending pre-approval OT | `overTimeController.js:690` |
| `GET` | `overTime/GetOTDeviationPendingList` | `employeeId` (JWT) | Pending claim deviation OT | `overTimeController.js:910` |
| `GET` | `overTime/FetchLocumListForApproval` | `employeeId` (JWT); `displayRequest` (query, string, UI sends `MANAGER`) | Pending claim locum | `overTimeController.js:1371` |
| `GET` | `overTime/FetchLocumCancellationListForApproval` | `employeeId` (JWT); `displayRequest` (query, `MANAGER`) | Pending locum pullbacks | `overTimeController.js:1388` |
| `GET` | `overTime/FetchPHListForApproval` | `employeeId` (JWT); `displayRequest` (query, `MANAGER`) | Pending claim-PH | `overTimeController.js:1485` |
| `GET` | `overTime/FetchPHCancellationListForApproval` | `employeeId` (JWT); `displayRequest` (query, `MANAGER`) | Pending PH pullbacks | `overTimeController.js:1502` |
| `GET` | `attendance/GetOnDutyForApproval` | `EmployeeId` (JWT; UI also appends `?EmployeeId=`) | Pending on-duty | `AttendanceController.js:3821` |
| `GET` | `attendance/GetODCancellationForApproval` | `EmployeeId` (JWT) | Pending on-duty pullbacks | `AttendanceController.js:3892` |

### Queue reads (By Me)

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `notification/GetDataCountByMeSection` | `EmployeeId` (JWT) | Accordion counts keyed by `RPI_*_ByMe` | `NotificationController.js:341` |
| `GET` | `notification/GetHomePagePEndingDetailsByMe` | `NotificationType` (query, string, required — the `RPI_*` code); `EmployeeId` (JWT) | Rows for one By Me accordion | `NotificationController.js:219` |

### Mutations

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `POST` | `attendance/ValidateApprovalRequests` | body array of `{RequestTransId, RequestType, ManagerId, action}` where `action` is `C` (approve) or `R` (reject) | Stale-request check before submit; invalid rows stay and show a reason | `AttendanceController.js:4033` |
| `POST` | `attendance/ApproveRejectRequest` | `combinedARData` (body, array, required). Each item: `actionType` (`Approve`\|`Reject`, required), `RequestTransId` (int, required), `RequestType` (string, required — e.g. `Leave`, `AttendanceOverTime`, `ClaimEventLeaveRequest`, `Pre-ApprovalOTDeviationRequest`), `RequestWorkflowTransId` (int, optional), `EmployeeId` (overwritten from JWT), `Employerid` (int, required), `comments` / `RejectionReason` (string). OT approve also sends duration/shift fields used for a UDT validation pass. | Bulk approve/reject for every For Me grid on this page | `AttendanceController.js:1035` |
| `POST` | `notification/ReassignRequest` | `RequestTransId` (string, pipe-joined ids), `ReRouteEmployeeid` (int), `RequestType` (string), `EmployerId` (int), `Reason` (string), `LoggedInEmployeeId` (int, from JWT in BLL) | Reassign non-OT pending rows | `NotificationController.js:265` |
| `POST` | `notification/ReassignRequestNew` | `requestTransId` (int array), `requestType` (string array, same length), `reRouteEmployeeid` (int), `employerId` (int), `reason` (string) | Reassign OT rows (one SP call per selected id) | `NotificationController.js:559` |

`POST notification/approvePendingLeaveRequest` and `POST notification/rejectPendingLeaveRequest` exist on `NotificationRoutes.js:11-12` and call the same `SP_CM_*` procedures, but **this React inbox does not call them** — every For Me grid goes through `attendance/ApproveRejectRequest` after `ValidateApprovalRequests`.

Dedicated `POST notification/approveClaimEventLeaveRequest` / `rejectClaimEventLeaveRequest` (and pullback siblings) also exist (`NotificationRoutes.js:64-67`) and call `USP_ClaimEventLeave_*_Approve` / `_Reject`, but **For Me does not call them** — CEL approve/reject on this page uses the shared `attendance/ApproveRejectRequest` path.

### History, freeze, comments, grid layout, reassign policy

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `attendance/GetFreezeAttendanceListingOrgWise` | `employeeId`, `employerId` (query; employer asserted) | Freeze-date banner / popup | `AttendanceController.js:3987` |
| `GET` | `notification/GetLeaveNAttendanceRequestActionHistory` | `RequestType` (query, required: `Leave`\|`OptionalHoliday`\|`WorkFromHome`\|`CompOff`\|`CompOffCredit`\|`LocumRequest`\|`PHRequest`\|`LeaveEncashment`); `TransId` (query, numeric, required) | "See all updates" drawer (non-OT) | `NotificationController.js:352` |
| `GET` | `notification/GetOtRequestActionHistory` | `RequestType`, `TransId` (query) | Claim-OT / deviation history branch used by For Me when `requestType==="Overtime"` | `NotificationController.js:785` |
| `GET` | `overTime/GetPreApprovalOTRequestActionHistory` | `transId` (query) | Pre-approval OT history | `overTimeController.js:1000` |
| `GET` | `overTime/GetOTDeviationRequestActionHistory` | `transId` (query) | Deviation OT history API exists; For Me deviation grid currently passes `"Overtime"` into the claim-OT history path instead | `overTimeController.js:1027` |
| `GET` | `attendance/GetARRequestActionHistory` | `TransId`, `EmployerId` (query) | AR history | `AttendanceDAL.js:1319` |
| `GET` | `attendance/GetStatusOnDutyHistory` | `OnDutyID` (query) | On-duty history | `AttendanceController.js:3921` |
| `GET` | `leave/GetClaimEventLeaveStatusHistory` | `transId` (query) | Claim event leave history | `leaveController.js:1716` |
| `GET` | `leave/GetReasonCommentConfigByModuleID` | `employerId` (query, asserted); `moduleCode` (query, e.g. `LEAVE`, `AR`, `WFH`, `CLAIM_OT`, `CLAIM_EVENT_LEAVE`) | Min/max comment length, mandatory flags | `leaveController.js:1287` |
| `GET` | `leave/GetReassignPolicy` | `employerId` (query) | Tenant reassignment policy for For Me | `leaveController.js:1213` |
| `POST` | `leave/GetReassignEligibleCandidates` | body with employer / request context | Candidate list under policy | `leaveController.js:1236` |
| `POST` | `leave/GetReassignCandidateEligibilityDetail` | body with candidate + selected requests | Per-row eligibility | leaveController sibling |
| `GET` | `notification/getGridConfig` | `employeeId` (JWT); `gridId` (query, string) | Saved column order | `NotificationController.js:546` |
| `POST` | `notification/setGridConfig` | `EmployeeId` (JWT); `GridId`; `GridConfig` (array of `{ConfigType, Config}`) | Persist column order | `NotificationController.js:532` |
| `GET` | `notification/GetCompensatoryOffLeaveCode` | `employerId` (query, asserted) | Leave code used when crediting comp-off | `NotificationController.js:512` |
| `GET` | `recruitment/GetInterviewPanels` | `employeeId`, `employerId` (query) | Employee picker still used in some flows; reassign candidates now prefer `leave/GetReassignEligibleCandidates` | `ForMe.js:113`, `ApproveRejectButtons.js:262` |

WebForms popups (not Node): `LeaveRequestDetails.aspx?IsPopup=1&leavetransid=…` and `ApproveRejectPage.aspx?IsPopup=1&tansid=…&reqtype=…`.

The same For Me grid components accept `isFromApproved=true` and then call `GET notification/GetApprovedNotificationData` / `POST notification/GetAllApprovedNotificationData`. **This Notifications page never passes that flag** — that path is the Approval History submenu reusing the grids.

## Stored procedures & tables involved

> There is no dedicated `llm-wiki/domain` page for this inbox. Count/list procedures below were taken from the live Node DAL. Request-table lifecycle and the approve/reject engine are already documented in `llm-wiki/domain/leave-lifecycle.md`, `llm-wiki/domain/attendance-lifecycle.md`, and `llm-wiki/domain/approval-workflow.md` — those pages are cited, not re-derived. Reassignment prose in llm-wiki still names `SP_CM_RequestReRoute`; the live Node path for this page is `USP_Reassign_Execute` (SystemModel-2 `approval-reassignment.md`).

| Object | Path | Role | llm-wiki |
|---|---|---|---|
| `USP_GetHomePagePEndingDetailsForMe_Count` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetHomePagePEndingDetailsForMe_Count.sql` | Live For Me accordion counts; unions request types into `RPI_*_ForMe` totals; attendance-alert tile via `USP_LeaveNotifications_Count` | — |
| `USP_LA_Notification_Request_Pending_ByMe_Count` | `…/USP_LA_Notification_Request_Pending_ByMe_Count.sql` | Live By Me accordion counts (`RPI_*_ByMe`) | — |
| `USP_LA_Notification_Request_Pending_ByMe_List` | `…/USP_LA_Notification_Request_Pending_ByMe_List.sql` | By Me row list for one `NotificationType` | — |
| `SP_LA_GetAllLeaveNotifications` | `…/SP_LA_GetAllLeaveNotifications.sql` | Wrapper: dashboard vs homepage attendance-alert list | — |
| `Sp_GetEmpAttendanceDetails_DashBoard` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Actual pending-attendance rows when `IsHomePage` is not `Y` | — |
| `SP_LA_GetLeaveRequestDetails` | `…/SP_LA_GetLeaveRequestDetails.sql` | For Me leave queue (`@DisplayRequest`) | `domain/leave-lifecycle.md` |
| `SP_LA_GetLeaveCancellationForApproval` | `…/STOREPROCEDURE/` | Leave pullbacks awaiting the manager | `domain/leave-lifecycle.md` |
| `SP_LA_GetAttendanceForApproval` | `…/SP_LA_GetAttendanceForApproval.sql` | AR queue | `domain/attendance-lifecycle.md` |
| `SP_LA_GetARCancellationForApproval` | `…/STOREPROCEDURE/` | AR pullbacks | `domain/attendance-lifecycle.md` |
| `SP_LA_GetWorkFromHomeRequestListForApproval` | `…/SP_LA_GetWorkFromHomeRequestListForApproval.sql` | WFH queue | `domain/attendance-lifecycle.md` |
| `SP_LA_GetWFHCancellationForApproval` | `…/STOREPROCEDURE/` | WFH pullbacks | `domain/attendance-lifecycle.md` |
| `Sp_LA_GetPendingApprovalsNotification` | `…/STOREPROCEDURE/` | L1 leave / WFH / AR still pending, shown to L2 | — |
| `SP_LA_GetOptionalHolidayRequestDetails` | `…/STOREPROCEDURE/` | Optional-holiday queue | — |
| `SP_LA_GetOptionalHolidayCancellationForApproval` | `…/STOREPROCEDURE/` | Optional-holiday pullbacks | — |
| `SP_PendingCompOffRequestByEmployee` | `…/STOREPROCEDURE/` | Employee-raised comp-off queue | — |
| `SP_LA_GetCompOffRequestDetails` | `…/STOREPROCEDURE/` | Credit-comp-off queue | — |
| `USP_OT_Notification_Claim_Pending_List` | `…/STOREPROCEDURE/` | Claim-OT queue (live For Me path via `GetPendingOtNotifications`) | — |
| `USP_OT_Notification_Planned_Pending_List` | `…/STOREPROCEDURE/` | Pre-approval OT queue | — |
| `USP_OT_Notification_Deviation_Pending_List` | `…/STOREPROCEDURE/` | Claim deviation OT queue | — |
| `USP_ClaimLocum_Notification_Request_Details` / `USP_ClaimLocum_Notification_Cancellation_Details` | `…/STOREPROCEDURE/` | Locum queue / pullbacks | — |
| `USP_ClaimPH_Notification_RequestDetails` / `USP_ClaimPH_Notification_Cancellation_Details` | `…/STOREPROCEDURE/` | Claim-PH queue / pullbacks | — |
| `USP_LE_Encashment_Notification_List` | `…/STOREPROCEDURE/` | Leave-encashment queue | — |
| `SP_OD_GetOnDutyForApproval` / `SP_LA_GetODCancellationForApproval` | `…/STOREPROCEDURE/` | On-duty queue / pullbacks | — |
| `USP_ClaimEventLeave_Notification_Request_Pending_List` / `USP_ClaimEventLeave_Notification_Pullback_Pending_List` | `…/STOREPROCEDURE/` | Claim event leave queue / pullbacks | — |
| `USP_ValidateApprovalRequests` | `…/STOREPROCEDURE/` | Stale-request gate before approve/reject | — |
| `SP_CM_ApproveWorkFlowRequest` / `SP_CM_RejectWorkFlowRequest` | `…/STOREPROCEDURE/` | Shared approve/reject engine | `domain/approval-workflow.md` |
| `USP_Reassign_GetPolicy` / `USP_Reassign_GetEligibleCandidates` / `USP_Reassign_GetCandidateEligibilityDetail` / `USP_Reassign_Execute` | `…/STOREPROCEDURE/` | Policy-driven reassignment (replaces `SP_CM_RequestReRoute` on this page) | `domain/approval-workflow.md` (still cites `SP_CM_RequestReRoute` — drift) |
| `USP_FreezeAttendance_GetDetails` | `…/STOREPROCEDURE/` | Org-wise freeze dates for the banner | `domain/attendance-lifecycle.md` |
| `USP_LA_Status_History_*` / `USP_LE_Status_History` / `USP_LA_Status_History_OnDuty` / `USP_OT_Claim_Status_History` / `USP_OT_Planned_Status_History` / `USP_ClaimEventLeave_Status_History` | `…/STOREPROCEDURE/` | Per-type action history | — |
| `USP_ReasonCommentsConfig_GetByModule` | `…/STOREPROCEDURE/` | Comment mandatory / length rules | — |
| `Sp_TS_GetGridConfig` / `Sp_TS_SetGridConfig` | `…/STOREPROCEDURE/` | Per-employee column layout (TimePort-named, reused here) | — |
| `TRequestWorkflows` | `HRMS-DATABASE/HRMS/TABLES/` | Pending routing rows the inbox is built from (`ApproveStatus='P'`) | `domain/approval-workflow.md` |
| `TLeaveRequest`, `TAttendanceRegularization`, `TWorkFromHomeRequest`, `TOptionalHolidayRequest`, `TEmployeeOnDuty`, `TClaimPHRequest`, `TLeaveEncashmentRequest`, OT / locum / comp-off request tables, `TEventLeaveClaimRequest` | `HRMS-DATABASE/HRMS/TABLES/` | Artifacts `RequestTransid` points at | `domain/leave-lifecycle.md`, `domain/attendance-lifecycle.md` |
| `THomePageNotifications` | `HRMS-DATABASE/HRMS/TABLES/THomePageNotifications.sql` | Catalog of `RequestType` / `RPI_*` codes, For Me / By Me flags, icons | `reference/tables/hrms.md` |
| `THomePageNotificationCnts` | `…/THomePageNotificationCnts.sql` | Cached home-page badge counts — **not** what this React page reads (it recomputes via the Count SPs) | `reference/tables/hrms.md` |
| `THomePageNotificationCategory`, `THomePageNotificationRoleMapping` | `…/TABLES/` | Home-page grouping and role mapping | `reference/tables/hrms.md` |
| `TRestrictEmpForAttendanceNotification` | `…/TRestrictEmpForAttendanceNotification.sql` | Employees excluded from attendance-alert notifications | `reference/tables/hrms.md` |
| `TAttendance` | `…/TABLES/` | Source of pending-attendance alert rows | `domain/attendance-lifecycle.md` |
| `TEmailNotification` | `…/TABLES/` | Email queue filled as a side effect of approve/reject — not read by this page | `architecture/event-pipeline.md` |

## Table relationships

Inbox-specific tables have **no declared FKs** except `TRestrictEmpForAttendanceNotification`. The pending queue is `TRequestWorkflows.RequestTransid` pointing at a request table chosen by `RequestType` — that polymorphic map is documented once in `llm-wiki/domain/approval-workflow.md` and only the L&A edges used here are repeated.

```mermaid
erDiagram
  THomePageNotificationCategory ||--o{ THomePageNotifications : "NotificationGroupId (no FK declared)"
  THomePageNotifications ||--o{ THomePageNotificationCnts : "NotificationId (no FK declared)"
  THomePageNotifications ||--o{ THomePageNotificationRoleMapping : "NotificationId (no FK declared)"
  TEmployee ||--o{ THomePageNotificationCnts : "Employeeid (no FK declared)"
  TEmployee ||--o{ TRestrictEmpForAttendanceNotification : "EmployeeId (FK declared)"
  TEmployerDetails ||--o{ TRestrictEmpForAttendanceNotification : "EmployerId (FK declared)"
  TRequestWorkflows }o--|| TLeaveRequest : "RequestTransid - LeaveRequest / LeaveCancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TAttendanceRegularization : "RequestTransid - AttendanceRegularize / ARCancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TWorkFromHomeRequest : "RequestTransid - WorkFromHome / WFHCancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TOptionalHolidayRequest : "RequestTransid - OptionalHoliday / OptionalHolidayCancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TEmployeeOnDuty : "RequestTransid - OnDuty (polymorphic, no FK)"
  TRequestWorkflows }o--|| TLeaveEncashmentRequest : "RequestTransid - LeaveEncashment (polymorphic, no FK)"
  TRequestWorkflows }o--|| TClaimPHRequest : "RequestTransid - ClaimPHRequest / ClaimPHCancellation (polymorphic, no FK)"
  TRequestWorkflows }o--|| TEventLeaveClaimRequest : "RequestTransid - ClaimEventLeave (polymorphic, no FK)"
```

`USP_GetHomePagePEndingDetailsForMe_Count` and the By Me count/list procedures join those same request tables to `TRequestWorkflows` where `ApproveStatus = 'P'`. They do not read `THomePageNotificationCnts`. `THomePageNotifications.RequestType` is the string the React accordions match (`RPI_PendingLeaveApp_ForMe`, …).

## Known gaps

- **By Me UI is still a subset of the By Me count SP.** `USP_LA_Notification_Request_Pending_ByMe_Count` returns locum, PH, and leave-encashment totals (`RPI_PendingClaimLocumRequest_ByMe`, `RPI_PendingClaimPHRequest_ByMe`, `RPI_PendingLeaveEncashment_ByMe`, plus their cancellations). `ByMe.js` has no matching grids, so those counts are computed and discarded. By Me **does** now show Claim Event Leave, Claim Event Leave Pullback, and Claim Deviation OT, and Credit Comp Off uses `RPI_PendingCompOffRequest_ByMe` (aligned with the count SP). The older OT/optional-holiday `RequestType` remaps in `ByMe.js` are gone.
- **`GET_L1_PENDING_LEAVE_DATA` / `LeaveRequestUnderManager` is still commented out** inside `PendingLeaveRequestGrid.js` (`getL1PendingData()` around `:197`, call at `:193`). The live L1 tile is the separate `Pending L1 Approval Leaves, WFH, AR` accordion (`Sp_LA_GetPendingApprovalsNotification`).
- **Deviation OT history wiring.** `overTime/GetOTDeviationRequestActionHistory` (`USP_OT_OTRequest_PreApprovalOTDeviation_Updates`) exists, but `PendingDeviationOTGrid` calls `handleHistory(…, "Overtime")`, which hits `notification/GetOtRequestActionHistory` → `USP_OT_Claim_Status_History`.
- **`POST notification/AddCompOffIntoLeave`** (`NotificationDAL.AddCompOffIntoLeave` → `SP_CompOff_LeaveAdjustment`) is wired in `apiURLConstants.js` but has **no caller** under `Leave_Dashboard`. Credit-comp-off approve on this page goes through `attendance/ApproveRejectRequest`.
- **`GET notification/GetAttendanceFreezeDetails`** (`USP_LA_FreezeDetails`) is unused here; the banner uses `attendance/GetFreezeAttendanceListingOrgWise`.
- **`notification/approvePendingLeaveRequest` and `rejectPendingLeaveRequest`** are live routes that this UI does not call.
- **Dedicated CEL approve/reject routes** (`approveClaimEventLeaveRequest` / `rejectClaimEventLeaveRequest` and pullback siblings → `USP_ClaimEventLeave_*`) are live but unused by this inbox; For Me uses `SP_CM_*` via `attendance/ApproveRejectRequest`.
- **`NotificationRoutes_V2.js` / `NotificationRoutes_V3.js`** (and matching DAL/controller files) are not mounted from `routeIndex.js`.
- **Legacy claim-OT list route.** `overTime/GetOvertimePendingNotificationList` → `USP_OT_Notification_List` still exists; For Me now calls `GetPendingOtNotifications` → `USP_OT_Notification_Claim_Pending_List`.
- **Shared grids with Approval History.** For Me grid files take `isFromApproved` / `isFromAllRequest` and then hit `GetApprovedNotificationData`. That is a different submenu; do not treat those endpoints as part of Notifications.
- **`NotificationController` also serves helpdesk, recruitment hiring, welcome-email, and home-page category endpoints** that this L&A submenu never calls.
- **SystemModel-2 / llm-wiki drift.** `docs/SystemModels/SystemModel-2/behavior/workflows/leave-approval.md` may still name older approve/list SPs for the manager queue. llm-wiki `domain/approval-workflow.md` still documents `SP_CM_RequestReRoute`; this page's live reassign path is `USP_Reassign_Execute`. `experience/notifications/notifications.md` is the email/scheduler/bell channel, not this inbox.
- **`ucAttendenceNotificationForMe.ascx`** remains on `AttendanceLeave.aspx` (the apply page) with its `GetPendingNotification` callers commented out. It is not the Notifications submenu.
- Dated siblings (`SP_LA_GetLeaveRequestDetails_DP.sql`, `SP_CM_GetNotificationCnt_*` backups, dual OT SP names) sit next to the live files; the Node DAL names above are the ones actually executed.

## Reference

Confidence is **high** for the live React shell → Node DAL → stored-procedure chain (file:line citations on every For Me/By Me read and on validate/approve/reassign). DB-side request lifecycle and the polymorphic `TRequestWorkflows` map are inherited from llm-wiki, not re-traced procedure-by-procedure here. Reassignment and stale-request validation were re-verified against SystemModel-2 (late Oct / Nov 2026).

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Leaves/AttendanceLeaveNotifications.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/Leave_Dashboard/Areas/LeaveNotification/` (`container/LeaveAndAttendanceNotifications.js`, `components/ForMe/ForMe.js`, `components/ByMe/ByMe.js`, `util/ApproveRejectButtons.js`, per-type `*Grid.js` including Claim Event Leave and Deviation OT)
- `HRMS.Web/HRMS.Web/HRM/Leave_Dashboard/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/ChatBot/Areas/Notification/Components/NotificationList.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/NotificationRoutes.js`, `AttendanceRoutes.js`, `OverTimeRoutes.js`, `LeaveRoutes.js`, `routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/NotificationController.js`, `AttendanceController.js`, `overTimeController.js`, `leaveController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/NotificationDAL.js`, `AttendanceDAL.js`, `OverTimeDAL.js`, `leaveDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/notificationBLL.js`
- `docs/SystemModels/SystemModel-2/domain/contexts/attendance-leave.md`
- `docs/SystemModels/SystemModel-2/behavior/workflows/approval-reassignment.md`
- `docs/SystemModels/SystemModel-2/experience/notifications/notifications.md` (email/scheduler channel, adjacent)
- `docs/SystemModels/SystemModel-2/behavior/workflows/leave-approval.md` (For Me narrative; SP names may drift)

### TDG HRMS DB

- `llm-wiki/domain/approval-workflow.md`
- `llm-wiki/domain/leave-lifecycle.md`
- `llm-wiki/domain/attendance-lifecycle.md`
- `llm-wiki/reference/tables/hrms.md` (`THomePageNotifications*`, `TRestrictEmpForAttendanceNotification`, `TEmailNotification`)
- `llm-wiki/architecture/event-pipeline.md`, `llm-wiki/reference/event-catalog.md`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/` — procedures listed in **Stored procedures & tables involved**
- `HRMS-DATABASE/HRMS/TABLES/THomePageNotifications.sql`, `THomePageNotificationCnts.sql`, `TRestrictEmpForAttendanceNotification.sql`
