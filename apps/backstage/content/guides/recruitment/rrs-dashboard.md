---
confidence: medium
last-analyzed: 2026-12-16
menu: Recruitment
submenu: RRS Dashboard
---

# RRS Dashboard

## Overview

A recruiter or recruitment administrator opens **Recruitment → RRS Dashboard** to work the requisition list, not the candidate pipeline. The page shows which requisitions are still open, who owns them, how many positions remain, whether approval is still pending, and which row actions are still allowed. From here they filter by recruiter, status, date range, and organisation; assign recruiters; open the requisition; review the TAT timeline, notes, and comments; cancel, delete, or close an RRS; and change the remaining position count by closing, dropping, putting on hold, or reopening positions.

Assigning a recruiter writes assignment rows and sets the requisition back to `Inprocess`. Cancelling or deleting updates the requisition and its transaction rows. Closing can also reset mapped candidates and interviews. Position actions change counts on the requisition until the procedure moves the RRS to `OnHold` or `Closed`, and they can call the close procedure when the last open position is consumed. When the employer uses manual approval, shortlist and interview columns are hidden and recruiter assignment is turned off.

The requisition lifecycle itself is described in SourceCode `docs/SystemModels/SystemModel-2/behavior/state-transitions/request-lifecycles.md` (Recruitment funnel). That page cites the older WebForms `RRSDashboard.aspx.cs`; the menu shell that is live now is the React page below. Database depth for the shared approval engine is `llm-wiki/domain/approval-workflow.md` (`TRequestWorkflows.RequestTransid` → `TRRSDetails` for `RecruitmentManagement`, no FK). Table names are catalogued in `llm-wiki/reference/tables/hrms.md`. `llm-wiki/domain/employee-lifecycle.md` names RRS as the start of hire and does not extract this dashboard.

## Workflow

```mermaid
flowchart TD
  Nav["Recruitment left-nav RRS Dashboard"] --> ASPX["RRSDashboard_New.aspx"]
  ASPX --> SPA["rrs-Dashboard React component"]

  SPA --> Manual["GET /recruitment/GetCustomerManualApprovalSettings"]
  Manual --> ManualSP["USP_GetCustomerManualApprovalSettings"]
  ManualSP --> Cust[("TCustomerSettings")]

  SPA --> Donor["GET /recruitment/getRRSDonorDetailsSettings"]
  Donor --> DonorSP["SP_GetRRSDonorDetailsSettings"]
  DonorSP --> Cust

  SPA --> Config["GET /recruitment/getPageConfig"]
  Config --> ConfigSP["Sp_RRS_GetPageConfig"]
  ConfigSP --> PageCfg[("TRRSPageConfig")]

  SPA --> FilterDate["GET /recruitment/getRRSDashboardFilterDate"]
  FilterDate --> FilterSP["SP_RRS_GetRRSDashboardFilterDate"]
  FilterSP --> RRSTbl[("TRRSDetails")]

  SPA --> Wf["GET /recruitment/getWorkFlowDetails"]
  Wf --> WfSP["SP_CM_GetWorkflowTreeXmlDetailsByPageTitle"]
  WfSP --> WfDef[("TWorkflowManagement")]

  SPA --> Approvers["GET /recruitment/getAllApproverFromWorkFlow"]
  Approvers --> ApproverSP["Sp_GetAllEmployeeIdForWorkFlowApproval"]
  ApproverSP --> WfDef

  SPA --> Recruiters["GET /recruitment/getRecruitersList"]
  Recruiters --> RecruiterSP["Sp_GetRecruiterMstr"]
  RecruiterSP --> RecruiterTbl[("TRecruiter")]

  SPA --> Org["GET /recruitment/getOrganizationList"]
  Org --> OrgSP["SP_AdminRM_GetGlobalAccessEmployerList"]
  OrgSP --> EmpTbl[("TEmployerDetails")]
  OrgSP --> GridCfg[("TRRS_GRID_CONFIG")]

  Org -->|"save selected orgs"| Multi["POST /recruitment/insertMultiOrg"]
  Multi --> MultiSP["Sp_RRS_InsertMultiOrg"]
  MultiSP --> GridCfg

  SPA --> Grid["GET /recruitment/getRRSDetailsById"]
  Grid --> GridSP["Sp_RRS_GetRRSDashboard"]
  GridSP --> RRSTbl
  GridSP --> TxnTbl[("TRRStransactionDetails")]
  GridSP --> MapTbl[("TRRSCandidateMapping")]

  SPA --> Layout["GET /recruitment/getGridConfig"]
  Layout --> LayoutSP["SP_RRS_GetGridConfig"]
  LayoutSP --> PageCfg

  Grid -->|"save column order"| SaveLayout["POST /recruitment/setGridConfig"]
  SaveLayout --> SaveLayoutSP["SP_RRS_InsertGridConfig"]
  SaveLayoutSP --> PageCfg

  Grid -->|"assign recruiter"| Assign["POST /recruitment/insertRecruiterAssignDetails"]
  Assign --> AssignSP["Sp_RRS_AssignTransactionDetails"]
  AssignSP --> TxnTbl
  AssignSP --> RRSTbl
  AssignSP --> MailTbl[("TEmailNotification")]

  Grid -->|"cancel or delete"| Cancel["POST /recruitment/insertCancellationReason"]
  Cancel --> CancelSP["Sp_RRS_DeleteDetails"]
  CancelSP --> RRSTbl
  CancelSP --> TxnTbl

  Grid -->|"close RRS"| Close["POST /recruitment/insertRRSCloseReason"]
  Close --> CloseSP["Sp_RRS_CloseRRS"]
  CloseSP --> RRSTbl
  CloseSP --> MapTbl

  Grid -->|"close drop onhold reopen"| Pos["POST /recruitment/rrsClosePosition"]
  Pos --> PosSP["Sp_RRS_PositionAction"]
  PosSP --> PosLog[("TRRSPOSITIONDETAILS")]
  PosSP --> RRSTbl
  PosSP --> CloseSP
```

## Request journey

The page loads many lookups first. The write that defines this screen is assigning a recruiter. A recruitment admin, or someone allowed by the RRS Allocation workflow, picks recruiters on a row. The procedure stores the assignment, sets the requisition to `Inprocess`, and queues a notification.

```mermaid
sequenceDiagram
  autonumber
  actor RecruiterAdmin as Recruitment admin
  participant UI as RRSDashboard_New.aspx
  participant App as Recruitment API
  participant SP as Stored procedure
  participant DB as Database

  Note over RecruiterAdmin,DB: Start - admin assigns a recruiter on an open requisition
  RecruiterAdmin->>UI: choose recruiter on an RRS row
  UI->>App: POST /recruitment/insertRecruiterAssignDetails
  App->>SP: Sp_RRS_AssignTransactionDetails
  SP->>DB: upsert TRRStransactionDetails recruiter rows
  SP->>DB: update TRRSDetails to Inprocess and set RRSAssignedDate
  SP->>DB: insert TEmailNotification
  App-->>UI: success response
  UI-->>RecruiterAdmin: toast and refreshed RRS grid
  Note over RecruiterAdmin,DB: End - requisition is Inprocess and visible on the refreshed grid
```

## Entry points

> The live menu shell is `HRM/Recruitment_React/RRSDashboard_New.aspx`. React mounts it at `RouteConstants.RRS_DASHBOARD_NEW`. Notification and email links use the same path (`Notifications.aspx.cs`, `FormatEmails.cs`). SystemModel-2 `request-lifecycles.md` still lists the older WebForms page `HRM/Recruitment/RRSDashboard.aspx.cs` as a source for the recruitment funnel. That WebForms page is still in the project. It is not the page the React router or those redirects open.

| UI page / route | Purpose |
|---|---|
| `/HRM/Recruitment_React/RRSDashboard_New.aspx` | Main RRS Dashboard. `Page_Load` copies session employee, employer, role, and global-access into hidden fields and decrypts an optional `candId`. The markup loads the Vite bundle (`ViteManifestReader.GetEntryFileName()`), which renders `RRSDashboardContainer` → `rrs-Dashboard.js`. |
| `/HRM/Recruitment_React/RRSCreation_New.aspx` | Copy, edit, and create RRS, opened from row actions with `return=RRSDashboard`. |
| Drawers and modals inside `rrs-Dashboard.js` | TAT timeline, notes, comments, attachments, joined candidates, recruiter history, and position-change history. Same page, extra API calls. |

`RRSDashboard_New.aspx.cs` does not call the database. Feature behaviour is the React component plus the Node recruitment API.

## Code → database call chain

Live constants are the uncommented `/recruitment/...` block in `apiURLConstants.js` (the earlier `/v2` and `/v3` copies sit inside a block comment). `routeIndex.js` mounts only `RecruitmentRoutes.js` at `/recruitment`. There is no BLL on this path. The Node controller calls `recruitmentDAL.js`.

| Entry point | DAL / controller (`file:line`) | Stored procedure |
|---|---|---|
| Page load — manual-approval flag | `GetCustomerManualApprovalSettings` (`recruitmentController.js:3186`, `recruitmentDAL.js:8376`) | `USP_GetCustomerManualApprovalSettings` |
| Page load — donor/budget toggle | `GetRRSDonorDetailsSettings` (`recruitmentController.js:2956`, `recruitmentDAL.js:7789`) | `SP_GetRRSDonorDetailsSettings` |
| Page load — `ShowAllRecruiters` | `GetPageConfig` (`recruitmentController.js:2307`, `recruitmentDAL.js:6306`) | `Sp_RRS_GetPageConfig` |
| Approved-status date window | `GetRRSDashboardFilterDate` (`recruitmentController.js:2946`, `recruitmentDAL.js:7775`) | `SP_RRS_GetRRSDashboardFilterDate` |
| Page load — cancel and allocation workflow ids | `GetWorkFlowDetails` (`recruitmentController.js:224`, `recruitmentDAL.js:155`) | `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` |
| Page load — who may assign recruiters | `GetAllApproverFromWorkFlow` (`recruitmentController.js:2488`, `recruitmentDAL.js:6554`) | `Sp_GetAllEmployeeIdForWorkFlowApproval` |
| Recruiter filter and row dropdown | `GetRecruitersList` (`recruitmentController.js:805`, `recruitmentDAL.js:2396`) | `Sp_GetRecruiterMstr` |
| Global-access organisation list | `GetOrganizationList` (`recruitmentController.js:235`, `recruitmentDAL.js:943`) | `SP_AdminRM_GetGlobalAccessEmployerList` |
| Save selected organisations | `InsertMultiOrg` (`recruitmentController.js:2461`, `recruitmentDAL.js:6488`) | `Sp_RRS_InsertMultiOrg` |
| Main requisition grid | `GetRRSDetailsById` (`recruitmentController.js:135`, `recruitmentDAL.js:860`) | `Sp_RRS_GetRRSDashboard` |
| Load saved column order | `GetGridConfig` (`recruitmentController.js:2525`, `recruitmentDAL.js:6642`) | `SP_RRS_GetGridConfig` |
| Save column order (shared `Grid`) | `SetGridConfig` (`recruitmentController.js:2534`, `recruitmentDAL.js:6657`) | `SP_RRS_InsertGridConfig` |
| Drawer — notes | `GetRRSNotes` (`recruitmentController.js:436`, `recruitmentDAL.js:1026`) | `Sp_RRS_GetRRSNotes` |
| Drawer — comments | `GetRRSComments` (`recruitmentController.js:1190`, `recruitmentDAL.js:3307`) | `Sp_RRS_GetComment` |
| Drawer — add comment | `InsertRRSComments` (`recruitmentController.js:1146`, `recruitmentDAL.js:3286`) | `Sp_RRS_InsertComment` |
| Drawer — TAT timeline | `GetRRSWorkflowStatus` (`recruitmentController.js:1155`, `recruitmentDAL.js:3321`) | `SP_GetRRSWorkflowStatus` |
| Approval preview | `GetApprovalDetails` (`recruitmentController.js:3634`, `recruitmentDAL.js:9460`) | `SP_RRS_GetApprovalLevel` |
| Joined-candidates modal | `GetRRSJoinedCandidates` (`recruitmentController.js:1164`, `recruitmentDAL.js:3334`) | `SP_GetRRSJoinedCandidates` |
| Recruiter-history modal | `GetRRSAssignRecruiterHistory` (`recruitmentController.js:1180`, `recruitmentDAL.js:3358`) | `SP_GetRRSAssignRecruiterHistory` |
| Position-change history modal | `GetRRSPositionChangeHistory` (`recruitmentController.js:1172`, `recruitmentDAL.js:3346`) | `SP_GetRRSPositionChangeHistory` |
| Attachment download | `DownloadFile` (`recruitmentController.js:416`) then `GetDocumentPath` (`recruitmentDAL.js:1013`) and `GetRRSDetailsById` | `SP_CM_GetEmailTemplatesDocumentPath`, `Sp_RRS_GetRRSDashboard` |
| Cancel/delete reason lookup | `GetCancellationReason` (`recruitmentController.js:1225`, `recruitmentDAL.js:3371`) | `Sp_AdminRM_GetCancelledReason` |
| Cancel or delete RRS | `InsertCancellationReason` (`recruitmentController.js:1234`, `recruitmentDAL.js:3385`) | `Sp_RRS_DeleteDetails` |
| Close RRS | `InsertRRSCloseReason` (`recruitmentController.js:1252`, `recruitmentDAL.js:3438`) | `Sp_RRS_CloseRRS` |
| Assign recruiter | `InsertRecruiterAssignDetails` (`recruitmentController.js:1243`, `recruitmentDAL.js:3410`) | `Sp_RRS_AssignTransactionDetails` |
| Position action | `RRSClosePosition` (`recruitmentController.js:2470`, `recruitmentDAL.js:6510`) | `Sp_RRS_PositionAction` |
| Total Positions click | `GetRRSPositionHistory` (`recruitmentController.js:2479`, `recruitmentDAL.js:6539`) | `Sp_RRS_GetRRSPositionHistory` |

## API endpoints

Routes are on the Node app at `/recruitment` (`RecruitmentRoutes.js`). Query and body names are what the controller reads. The UI sends them from `rrs-Dashboard.js` unless noted.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/recruitment/GetCustomerManualApprovalSettings` | query `employerId` (int, required) | `IsManualApproval` hides shortlist/interview columns and the assign action, and swaps Pending/Submitted labels | `RecruitmentRoutes.js:278`, `recruitmentController.js:3186` |
| `GET` | `/recruitment/getRRSDonorDetailsSettings` | query `employerid` (int, required) | Donor/budget column toggle | `RecruitmentRoutes.js:254`, `recruitmentController.js:2956` |
| `GET` | `/recruitment/getPageConfig` | query `employerId` (int, required), `pageName` (string, required; page sends `ShowAllRecruiters`) | Page config flag | `RecruitmentRoutes.js:197`, `recruitmentController.js:2307` |
| `GET` | `/recruitment/getRRSDashboardFilterDate` | query `employerId` (int, required) | Day span back to the oldest Approved RRS, used as the default date window | `RecruitmentRoutes.js:253`, `recruitmentController.js:2946` |
| `GET` | `/recruitment/getWorkFlowDetails` | query `employerId` (int, required), `pageTitle` (string, required; `RRSCANCELLATION` and `RRSALLOCATION`), `employeeId` (optional; when present the controller uses the token employee id) | Workflow ids for cancel and assign | `RecruitmentRoutes.js:21`, `recruitmentController.js:224` |
| `GET` | `/recruitment/getAllApproverFromWorkFlow` | query `employeeId`, `workFlowName` (`RRS Allocation`), `routingLevel` (`0`), `employerId` | Whether the logged-in user may assign recruiters | `RecruitmentRoutes.js:210`, `recruitmentController.js:2488` |
| `GET` | `/recruitment/getRecruitersList` | query `employerid` (int, required). UI also sends `isactive`. DAL binds only `@employerid` | Recruiter filter and assignment dropdown | `RecruitmentRoutes.js:72`, `recruitmentController.js:805` |
| `GET` | `/recruitment/getOrganizationList` | query `gridId` (string). Controller uses token `req.EID`, not the query `employeeId`. This page rewrites `rrsDashboard_Grid` to `recruitmentDashboard_Grid` | Organisations plus the saved selection | `RecruitmentRoutes.js:22`, `recruitmentController.js:235` |
| `POST` | `/recruitment/insertMultiOrg` | body `employeeId`, `gridId`, `configType` (`employerDropdown`), `config` (comma-separated employer ids) | Persist the organisation multi-select | `RecruitmentRoutes.js:207`, `recruitmentController.js:2461` |
| `GET` | `/recruitment/getRRSDetailsById` | query `employerId`, `employeeId`, `rrsStatus`, `rrsId`, `multiOrg`, `notificationId`, `selectedRecruiterIds`, `fromDate`, `toDate`, `employerIds`, `fromCount`, `IsFromRRSAllocationNotification` | Main grid. Controller also reads `selectedStatusIds`; this page does not send it, and the DAL binds `CandidateStatusIds` as null | `RecruitmentRoutes.js:20`, `recruitmentController.js:135` |
| `GET` | `/recruitment/getGridConfig` | query `employerId`, `gridId` (`RRSDashboard_Grid`). Controller uses token `req.EID` for the employee | Saved column order | `RecruitmentRoutes.js:214`, `recruitmentController.js:2525` |
| `POST` | `/recruitment/setGridConfig` | body `EmployerId`, `EmployeeId`, `PageName` (`RRSDashboard_Grid`), `ConfigType` (`GridFormat`), `Config` (column id array) | Save column order from the shared grid | `RecruitmentRoutes.js:215`, `recruitmentController.js:2534` |
| `GET` | `/recruitment/getRrsNotes` | query `rrsId` (int, required) | Drawer notes | `RecruitmentRoutes.js:32`, `recruitmentController.js:436` |
| `GET` | `/recruitment/getRRSComments` | query `rrsId`, `employerid` | Drawer comments | `RecruitmentRoutes.js:104`, `recruitmentController.js:1190` |
| `POST` | `/recruitment/insertRRSComments` | body `RRSId`, `Comment`, `createdBy`, `createdForPage` (`RRS Dashboard`), `employerId` | Add a drawer comment | `RecruitmentRoutes.js:103`, `recruitmentController.js:1146` |
| `GET` | `/recruitment/getRRSWorkflowStatus` | query `rrsId` | TAT / workflow timeline | `RecruitmentRoutes.js:105`, `recruitmentController.js:1155` |
| `GET` | `/recruitment/getApprovalDetails` | query `employerId`, `RRSId` | Approval levels and pending approvers | `RecruitmentRoutes.js:340`, `recruitmentController.js:3634` |
| `GET` | `/recruitment/getRRSJoinedCandidates` | query `rrsId` | Joined-candidates modal | `RecruitmentRoutes.js:106`, `recruitmentController.js:1164` |
| `GET` | `/recruitment/getRRSAssignRecruiterHistory` | query `rrsId` | Recruiter assignment history modal | `RecruitmentRoutes.js:108`, `recruitmentController.js:1180` |
| `GET` | `/recruitment/getRRSPositionChangeHistory` | query `rrsId` | Position-action history modal | `RecruitmentRoutes.js:107`, `recruitmentController.js:1172` |
| `GET` | `/recruitment/download` | query `documentType` (`RecruitmentManagement`), `rrsId`, `employerId`, `employeeId`, `rrsStatus` | Stream the approved RRS document | `RecruitmentRoutes.js:31`, `recruitmentController.js:416` |
| `GET` | `/recruitment/getCancellationReason` | query `employerid`, `isActive` (page sends `true`) | Cancel and close reason list | `RecruitmentRoutes.js:110`, `recruitmentController.js:1225` |
| `POST` | `/recruitment/insertCancellationReason` | body `RRSId`, `RrsTransid`, `updatedby`, `comments`, `CancelledReasonId`, `RequestType`, `WorkflowId`, `Isdeleted`, `JobLocationId` | Cancel or delete | `RecruitmentRoutes.js:111`, `recruitmentController.js:1234` |
| `POST` | `/recruitment/insertRRSCloseReason` | body same shape as cancel | Close the RRS | `RecruitmentRoutes.js:113`, `recruitmentController.js:1252` |
| `POST` | `/recruitment/insertRecruiterAssignDetails` | body `RRSId`, `RecruiterId`, `RequestType`, `WorkflowId`, `UpdatedBy`, `RRsstatus`, `PositionNo`, `Employerid` | Assign recruiters | `RecruitmentRoutes.js:112`, `recruitmentController.js:1243` |
| `POST` | `/recruitment/rrsClosePosition` | body `EmployerId`, `EmployeeId`, `Comment`, `Count`, `Action`, `RRSID`, `RRSNumber`, `DropOnhold`, `JobLocationId` | Close, drop, on-hold, or reopen positions | `RecruitmentRoutes.js:208`, `recruitmentController.js:2470` |
| `GET` | `/recruitment/getRRSPositionHistory` | query `employerId`, `rrsId` | Called from the Total Positions column. The success handler does not render the payload | `RecruitmentRoutes.js:209`, `recruitmentController.js:2479` |

`encryptValue` in `rrs-Dashboard.js` calls the .NET route `api/recruitment/encryptvalue` (`RecruitmentController.cs`). Nothing in this component invokes that method.

## Stored procedures & tables involved

> Dashboard objects are in core **HRMS**. `USP_RRS_GetRRSDashboard_Count` feeds the sibling Recruitment Dashboard count cards, not this menu item. `Sp_RRS_GetDashboard` is the SSP listing (`getRRSDetailsByIdSSP` / `SSPRRSDashboard.aspx`) and `RecruitmentMasterDBHelper.GetRRSSRecords`. This grid calls `Sp_RRS_GetRRSDashboard`. The TDG HRMS DB checkout has no `llm-wiki/` folder; the pages cited below are the Backstage mirror of that wiki. Approval linkage reuses `llm-wiki/domain/approval-workflow.md`. There is no recruitment-dashboard `erDiagram` to copy.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TRRSDetails` | `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql` | Requisition row. Grid source and status owner (`Inprocess` on assign) | `llm-wiki/reference/tables/hrms.md` |
| `TRRStransactionDetails` | `HRMS-DATABASE/HRMS/TABLES/TRRStransactionDetails.sql` | Recruiter assignment rows. FK `FK_TRRStransactionDetails_rrsid` | same |
| `TRRStransactionDetailsHistory` | `HRMS-DATABASE/HRMS/DDL/PBI-87712-TAT/TRRStransactionDetailsHistory.sql` | Assignment history read by `SP_GetRRSAssignRecruiterHistory`. No FK | — |
| `TRRSPOSITIONDETAILS` | `HRMS-DATABASE/HRMS/TABLES/TRRSPOSITIONDETAILS.sql` | Position-action log. PK only, no FK | same |
| `TRRSLocationPositions` | `HRMS-DATABASE/HRMS/DDL/66430/` | Per-location counts updated by delete, close, and position action. No FK in that DDL | — |
| `TRRSCandidateMapping` | `HRMS-DATABASE/HRMS/TABLES/` | Status counts on the grid; close and joined-candidate reads. No FK declared | same |
| `TRRSCandidate` | `HRMS-DATABASE/HRMS/TABLES/TRRSCandidate.sql` | Reset on a completing close. FK `FK_TRRSCandidate_rrsid` | same |
| `TRRSCandidateInterview` | `HRMS-DATABASE/HRMS/TABLES/TRRSCandidateInterview.sql` | Soft-deleted when a close completes. FK to `TRRSCandidate` | same |
| `TRRSDetailNotes` | `HRMS-DATABASE/HRMS/TABLES/TRRSDetailNotes.sql` | Drawer notes. FK `FK_TRRSDetailNotes_rrsid` | same |
| `tRRSComments` | `HRMS-DATABASE/HRMS/TABLES/tRRSComments.sql` | Drawer comments. PK only, no FK | same |
| `TRRSPageConfig` | `HRMS-DATABASE/HRMS/TABLES/TRRSPageConfig.sql` | `ShowAllRecruiters` and saved grid format. No FK | same |
| `TRRS_GRID_CONFIG` | `HRMS-DATABASE/HRMS/TABLES/TRRS_GRID_CONFIG.sql` | Saved organisation selection (`employerDropdown`). No FK | same |
| `TRecruiter` / `TRecruiterEmployerMapping` | `HRMS-DATABASE/HRMS/TABLES/` | Recruiter master joined by `Sp_GetRecruiterMstr` | same |
| `TCustomerSettings` | core settings | Manual-approval and donor flags | same |
| `TEmployerDetails` | core employer | Organisation list for global access | same |
| `TCancelledReason` | `HRMS-DATABASE/HRMS/TABLES/TCancelledReason.sql` | Cancel/close reason master | same |
| `TRequestWorkFlows` / `TWorkflowManagement` | core workflow | Approval preview and TAT. Polymorphic, no FK | `llm-wiki/domain/approval-workflow.md` |
| `TEmailNotification` | core notification queue | Inserted by assign, delete, and position action | `llm-wiki/reference/tables/hrms.md` |
| `USP_GetCustomerManualApprovalSettings` | `STOREPROCEDURE/USP_GetCustomerManualApprovalSettings.sql` | Reads `TCustomerSettings` | — |
| `SP_GetRRSDonorDetailsSettings` | `STOREPROCEDURE/SP_GetRRSDonorDetailsSettings.sql` | Reads `TCustomerSettings` | — |
| `Sp_RRS_GetPageConfig` | `STOREPROCEDURE/Sp_RRS_GetPageConfig.sql` | Reads `TRRSPageConfig` | — |
| `SP_RRS_GetRRSDashboardFilterDate` | `STOREPROCEDURE/SP_RRS_GetRRSDashboardFilterDate.sql` | Oldest Approved `TRRSDetails.RRSCreationDate` for the employer | — |
| `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` | `STOREPROCEDURE/SP_CM_GetWorkflowTreeXmlDetailsByPageTitle.sql` | Cancel and allocation workflow ids | `llm-wiki/domain/approval-workflow.md` |
| `Sp_GetAllEmployeeIdForWorkFlowApproval` | `STOREPROCEDURE/` | Employees who may assign for `RRS Allocation` | same |
| `Sp_GetRecruiterMstr` | `STOREPROCEDURE/Sp_GetRecruiterMstr.sql` | Recruiter list | — |
| `SP_AdminRM_GetGlobalAccessEmployerList` | `STOREPROCEDURE/SP_AdminRM_GetGlobalAccessEmployerList.sql` | Employer list plus saved `TRRS_GRID_CONFIG` selection | — |
| `Sp_RRS_InsertMultiOrg` | `STOREPROCEDURE/Sp_RRS_InsertMultiOrg.sql` | Upserts `TRRS_GRID_CONFIG` | — |
| `Sp_RRS_GetRRSDashboard` | `STOREPROCEDURE/Sp_RRS_GetRRSDashboard.sql` | Grid over requisitions, mappings, locations, and config | — |
| `SP_RRS_GetGridConfig` / `SP_RRS_InsertGridConfig` | `STOREPROCEDURE/` | Read and upsert column layout in `TRRSPageConfig` | — |
| `Sp_RRS_GetRRSNotes` | `STOREPROCEDURE/Sp_RRS_GetRRSNotes.sql` | `TRRSDetailNotes` | — |
| `Sp_RRS_GetComment` / `Sp_RRS_InsertComment` | `STOREPROCEDURE/` | Read and insert `tRRSComments` | — |
| `SP_GetRRSWorkflowStatus` | `STOREPROCEDURE/SP_GetRRSWorkflowStatus.sql` | TAT from requisition, transaction, and position rows | `llm-wiki/domain/approval-workflow.md` |
| `SP_RRS_GetApprovalLevel` | `STOREPROCEDURE/SP_RRS_GetApprovalLevel.sql` | `TRRSDetails` joined to `TRequestWorkFlows` | same |
| `SP_GetRRSJoinedCandidates` | `STOREPROCEDURE/SP_GetRRSJoinedCandidates.sql` | `TRRSCandidateMapping` where status is `CandidateJoined` | — |
| `SP_GetRRSAssignRecruiterHistory` | `STOREPROCEDURE/SP_GetRRSAssignRecruiterHistory.sql` | `TRRStransactionDetailsHistory` and current assignment rows | — |
| `SP_GetRRSPositionChangeHistory` | `STOREPROCEDURE/SP_GetRRSPositionChangeHistory.sql` | `TRRSPOSITIONDETAILS` by `RRSId` | — |
| `Sp_RRS_GetRRSPositionHistory` | `STOREPROCEDURE/Sp_RRS_GetRRSPositionHistory.sql` | `TRRSPOSITIONDETAILS` by employer and `RRSId` | — |
| `Sp_AdminRM_GetCancelledReason` | `STOREPROCEDURE/Sp_AdminRM_GetCancelledReason.sql` | Reason lookup | — |
| `Sp_RRS_AssignTransactionDetails` | `STOREPROCEDURE/Sp_RRS_AssignTransactionDetails.sql` | Upsert assignments, set `rrsstatus = 'Inprocess'`, insert email | — |
| `Sp_RRS_DeleteDetails` | `STOREPROCEDURE/Sp_RRS_DeleteDetails.sql` | Cancel/delete across requisition, transaction, location, candidate, interview | — |
| `Sp_RRS_CloseRRS` | `STOREPROCEDURE/Sp_RRS_CloseRRS.sql` | Close requisition, mapping, candidates, interviews | — |
| `Sp_RRS_PositionAction` | `STOREPROCEDURE/Sp_RRS_PositionAction.sql` | Log the action, update counts, optionally `EXEC Sp_RRS_CloseRRS` | — |
| `SP_CM_GetEmailTemplatesDocumentPath` | `STOREPROCEDURE/` | Document root for the attachment download | — |

## Table relationships

`llm-wiki/domain/approval-workflow.md` already draws `TRequestWorkflows` to `TRRSDetails` as a polymorphic link with no FK. That edge is reused here. The other edges are the declared FKs on the dashboard tables, plus the columns these procedures join where the DDL declares no FK.

```mermaid
erDiagram
  TRRSDetails ||--o{ TRRStransactionDetails : "RRSId (FK_TRRStransactionDetails_rrsid)"
  TRRSDetails ||--o{ TRRSDetailNotes : "RRSID (FK_TRRSDetailNotes_rrsid)"
  TRRSDetails ||--o{ TRRSCandidate : "RRSId (FK_TRRSCandidate_rrsid)"
  TRRSCandidate ||--o{ TRRSCandidateInterview : "CandidateId (FK_TRRSCandidateInterview_Candidateid)"
  TRRSDetails ||--o{ TRRSPOSITIONDETAILS : "RRSId (no FK declared)"
  TRRSDetails ||--o{ TRRSLocationPositions : "RRSId (no FK declared)"
  TRRSDetails ||--o{ TRRSCandidateMapping : "RRSId (no FK declared)"
  TRRSDetails ||--o{ tRRSComments : "RRSId (no FK declared)"
  TRRSDetails ||--o{ TRRStransactionDetailsHistory : "RRSId (no FK declared)"
  TRecruiter ||--o{ TRecruiterEmployerMapping : "RecruiterId (no FK declared)"
  TRecruiter ||--o{ TRRStransactionDetails : "RecruiterId (no FK declared)"
  TRequestWorkflows }o--|| TRRSDetails : "RequestTransid RecruitmentManagement (polymorphic, no FK)"
  TWorkflowManagement ||--o{ TRequestWorkflows : "WorkflowId (no FK on TRequestWorkflows)"
```

## Known gaps

- Left-nav text **Recruitment → RRS Dashboard** is in `TDynamicMenuHierarchy` (menu node value `70`). Scripts in this checkout do not store an `.aspx` NavigateURL for that node. The live page is inferred from the React route, notification redirect, and email links.
- `RouteConstants.RRS_DASHBOARD` points at `/HRM/Recruitment/RRSDashboard_New.aspx`. The file on disk is `HRM/Recruitment_React/RRSDashboard_New.aspx`. `RRSCreation.aspx.cs` still returns to the `HRM/Recruitment/` path.
- `HRM/Recruitment/RRSDashboard.aspx` is the older WebForms dashboard. SystemModel-2 cites it for the funnel. The React router does not mount it.
- `SSPRRSDashboard.aspx` posts to `getRRSDetailsByIdSSP` → `Sp_RRS_GetDashboard`. That is a different page.
- `USP_RRS_GetRRSDashboard_Count` / recruitment count cards belong to the Recruitment Dashboard, not this grid.
- `getPositionHistory` calls `getRRSPositionHistory` and ignores the response. The history the user can see is `getRRSPositionChangeHistory`.
- `GetRecruitersList` accepts `isactive` and `employeeId` and binds only `@employerid`.
- `GetRRSDetailsById` reads query `selectedStatusIds`, but the dashboard URL puts the organisation list in `employerIds`, and the DAL sets `CandidateStatusIds` to null.
- Organisation config uses grid id `recruitmentDashboard_Grid` (rewritten from `rrsDashboard_Grid`). Column layout uses `RRSDashboard_Grid`. They are two keys in two tables (`TRRS_GRID_CONFIG` vs `TRRSPageConfig`).
- `POST /recruitment/SetGridConfigEmployer` exists and is used by candidate view, not by this page.
- `encryptValue` is defined on the component and is never called.
- The DB repo checkout has no `llm-wiki/` tree. Citations are the Backstage mirror. There is no recruitment feature `erDiagram` there. `employee-lifecycle.md` leaves RRS internals as an open question.

## Reference

Confidence is **medium**. The React page, Node routes, DAL methods, and procedure scripts were read for this pass, including declared FKs (`FK_TRRStransactionDetails_rrsid`, `FK_TRRSDetailNotes_rrsid`, `FK_TRRSCandidate_rrsid`, `FK_TRRSCandidateInterview_Candidateid`). It is not high because the menu row’s NavigateURL is not in the SQL scripts checked here, and the canonical wiki has no dashboard ER diagram of its own.

### SourceCode

- `docs/SystemModels/SystemModel-2/behavior/state-transitions/request-lifecycles.md`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/RRSDashboard_New.aspx`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/RRSDashboard_New.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Candidate/Containers/rrsDashboardContainer.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Candidate/Components/rrs-Dashboard.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/SharedComponent/UI/Grid/grid.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/SharedComponent/UI/OrganizationMultiSelectDropDown/organizationMultiSelectDropDown.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/recruitmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/recruitmentDAL.js`
- `HRMS.Shared/HRMS.WebAPI/Controllers/RecruitmentController.cs` (`encryptvalue` only)

### TDG HRMS DB

- `llm-wiki/architecture/module-catalog.md` (Backstage mirror; not present under the DB repo root)
- `llm-wiki/reference/tables/hrms.md`
- `llm-wiki/domain/approval-workflow.md`
- `llm-wiki/domain/employee-lifecycle.md`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_GetRRSDashboard.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_AssignTransactionDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_DeleteDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_CloseRRS.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_PositionAction.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminRM_GetGlobalAccessEmployerList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertMultiOrg.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetGridConfig.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_InsertGridConfig.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetRRSDashboardFilterDate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetCustomerManualApprovalSettings.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetRRSJoinedCandidates.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetRRSAssignRecruiterHistory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetRRSPositionChangeHistory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_GetRRSPositionHistory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetApprovalLevel.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetRRSWorkflowStatus.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRStransactionDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSDetailNotes.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSCandidate.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSPOSITIONDETAILS.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSPageConfig.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRS_GRID_CONFIG.sql`
- `HRMS-DATABASE/HRMS/TABLES/tRRSComments.sql`
- `HRMS-DATABASE/HRMS/DML` menu XML nodes named `RRS Dashboard` (value `70`) under Recruitment
