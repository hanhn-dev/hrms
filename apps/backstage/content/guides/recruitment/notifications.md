---
confidence: medium
last-analyzed: 2026-12-16
menu: Recruitment
submenu: Notifications
---

# Notifications

## Overview

A hiring manager, recruiter, or recruitment admin opens **Recruitment → Notifications** when work is waiting on them in the hiring pipeline and they need one inbox rather than hunting across dashboards. The page is not a create form. It is a stack of accordions. On load the SPA asks the shared home-page count procedure which recruitment `RPI_*` types have a non-zero **For Me** count, then renders only those sections. If every filtered count is zero, the page shows **No pending notifications.** after a two-second fallback.

What they can do depends on the accordion:

- **Hiring Approvals** (or **Hiring Approvals/RFI** when the employer is not on manual approval) — pending initiate-hiring rows. Clicking **Approve/Reject** leaves this page for the hiring-approval request screen, or opens Add / View Candidate when `IsManualApproval` is true. Clicking a name or RRS number opens the same overlays used by the other recruitment dashboards.
- **Approved Shortlist Candidate** — recruiter’s shortlisted people who do not yet have a candidate id. **View Details** opens the candidate overlay with `approvedShortlist` set.
- **RRS Pending Approval** — submitted requisitions waiting on this manager. The row action opens the RRS form (view, with comments when the action is Approve/Reject). This accordion does not post approve/reject itself.
- **Document Builder** — pending `DocumentBuilderRecruitment` workflow rows. Tick rows, comment, then approve, reject, or reassign in place. The live count procedure no longer calculates `RPI_DocumentBuilderRecruitment`, so this section stays closed unless that name still comes back with `ForMe` greater than zero from `THomePageNotifications`.
- **Offer Pending For Review** — offer-approval queue. **Approve/Reject** encrypts the candidate id and leaves for the offer-approval request screen.
- **On Hold Candidate** — mappings this person put on hold. Tick rows to approve or reject the hold, or extend the expiry date from a calendar popup.
- **Request for Information** — recruiter inbox for hiring-approver RFIs stored in `TRecruitmentNotifications`. Opening a row loads the comment thread; the recruiter saves or submits a reply here.
- **Budget Approval** — pending budgets (when budget approval is in use). The row opens the budget-approval overlay on this shell; submit there writes budget comments and status.
- **Initiate Hiring Approval** — recruitment-admin queue. **Click Here** encrypts the candidate id and leaves for initiate-hiring approval, but only when the row’s business unit is in the viewer’s CTC-access list.

**Who's involved:**

- **Hiring manager / workflow approver** — default audience for hiring, RRS, offer, document-builder, and budget accordions. Counts come from `SP_CM_GetNotificationCnt` with `NotificationFor = ForMe`.
- **Recruiter** — approved-shortlist and request-for-information accordions; they also appear as the assigned recruiter on hiring/offer/on-hold rows.
- **Recruitment admin** — initiate-hiring-approval accordion (`RPI_InitiateHiringApproval`), fed by `TRecruitmentNotifications` rows with `RequestType = InitiateHiringApproval`.
- **Global-access user** (`IsGlobalAccess = Y`) — organisation multi-select bound to grid id `NotificationDashboard_Grid`. Unlike the other recruitment dashboards, this picker does not persist the selection (`insertMultiOrg` is not called) and it starts with every organisation selected.

There is **no** `llm-wiki/domain` lifecycle page for this inbox. Table one-liners live in `llm-wiki/reference/tables/hrms.md` (`TRecruitmentNotifications`, `TRequestWorkflows`, `THomePageNotifications`). Approve/reject for document builder (and the screens this page navigates to for hiring, RRS, and offer) reuse `llm-wiki/domain/approval-workflow.md`. `docs/SystemModels/SystemModel-2` is not in this SourceCode checkout, so it does not name the live page. This guide is the application call chain those catalogs do not cover.

The left-nav item is **Recruitment → Notifications** (menu value `616` in `Tmenudetails DML.sql`). Sibling items **Recruitment Dashboard**, **RRS Dashboard**, **Sourcing Dashboard**, **Shortlisting Dashboard**, **Interview Dashboard**, **Candidate Referral**, **Candidate Dashboard**, **Resume Bank**, and **Candidate Login Link** are separate menu pages. Hiring approval, offer approval, initiate hiring, Add / View Candidate, and the RRS form are screens this inbox opens; they are not this menu item. Home-page and in-app deep links land here with `?NotificationId=` (numeric ids from other recruitment screens, or `RPI_*` strings for some accordions).

## Workflow

```mermaid
flowchart TD
  Nav["Recruitment left-nav Notifications"] --> ASPX["Notifications.aspx"]
  ASPX --> SPA["Notifications.js"]

  Deep["Query NotificationId"] --> SPA

  SPA --> Cnt["GET /dashboard/getDashboardNotificationCount"]
  Cnt --> CntSP["SP_CM_GetNotificationCnt"]
  CntSP --> Flat[("TNotificationCnt_Flat")]
  CntSP --> Home[("THomePageNotifications")]
  CntSP --> HoldCnt[("TRRSCandidateMapping OnHold")]
  CntSP --> AdminCnt[("TRecruitmentNotifications")]
  CntSP --> RfiCnt[("TRRSInquiryRecipients")]

  Cnt -->|"ForMe greater than 0"| Accordions["Matching accordions"]

  SPA --> Org["GET /recruitment/getOrganizationList"]
  Org --> OrgSP["SP_AdminRM_GetGlobalAccessEmployerList"]
  OrgSP --> GridCfg[("TRRS_GRID_CONFIG")]

  SPA --> Manual["GET /recruitment/GetCustomerManualApprovalSettings"]
  Manual --> ManualSP["USP_GetCustomerManualApprovalSettings"]

  Accordions --> Hire["GET /recruitment/getInitiateHiringDetails"]
  Hire --> HireSP["SP_RRS_GetInitiateHiringForApproval"]
  HireSP --> Map[("TRRSCandidateMapping")]
  HireSP --> Cand[("TRRSCandidate")]
  HireSP --> RRS[("TRRSDetails")]
  HireSP --> Wf[("TRequestWorkflows")]

  Accordions --> Short["GET /recruitment/getApprovedShortlistCandidate"]
  Short --> ShortSP["SP_RRS_GetShortlistedCandidate"]
  ShortSP --> SL[("TRRSShortListCandidate")]
  ShortSP --> Map

  Accordions --> PendRrs["GET /recruitment/getRRSPendingForApproval"]
  PendRrs --> PendRrsSP["Sp_GetRrstoApprove"]
  PendRrsSP --> RRS
  PendRrsSP --> Wf

  Accordions --> Doc["GET /recruitment/GetDocumentBuilderData"]
  Doc --> DocSP["SP_PendingDocumentBuilderRecruitment"]
  DocSP --> Tpl[("TDocumentTemplates")]
  DocSP --> Wf
  Doc -->|"Approve or Reject"| DocAR["POST /recruitment/RecruitmentDocumentBuilderAprrovalReject"]
  DocAR --> Cm["SP_CM_ApproveWorkflowRequest / SP_CM_RejectWorkflowRequest"]
  Doc -->|"Reassign"| DocRe["POST /recruitment/RecruitmentDocumentBuilderReassign"]
  DocRe --> ReSP["SP_CM_RequestReRoute"]

  Accordions --> Offer["GET /recruitment/getOfferPendingForReview"]
  Offer --> OfferSP["SP_RRS_GetPendingForReviewForApproval"]
  OfferSP --> Map
  OfferSP --> Wf

  Accordions --> Hold["GET /recruitment/GetListofCandidatesOnhold"]
  Hold --> HoldSP["SP_GetOnHoldCandidatesList"]
  HoldSP --> Map
  Hold -->|"Approve or Reject"| HoldUpd["POST /recruitment/updateOnHoldCandidateStatus"]
  HoldUpd --> HoldUpdSP["SP_RRS_UpdOnHoldCandidateStatus"]
  Hold -->|"extend expiry"| HoldExp["POST /recruitment/UpdateOnHoldExpiry"]
  HoldExp --> HoldExpSP["SP_RRS_UpdCandidateMapping"]

  Accordions --> Rfi["GET /recruitment/GetListofCandidatesRequestForInformation"]
  Rfi --> RfiSP["SP_RRS_GetReqForInformation"]
  RfiSP --> Notif[("TRecruitmentNotifications")]
  Rfi -->|"Save or Submit"| RfiPost["POST /recruitment/insertRecruiterRequestForInformationResponse"]
  RfiPost --> RfiUpd["SP_RRS_UpdateCommentOfReqForInformation"]
  RfiUpd --> Notif

  Accordions --> Bud["GET /recruitment/GetBudgetList"]
  Bud --> BudSP["USP_RRS_GetBudgetList"]
  Bud --> BudUI["BudgetApprovalRequest overlay"]
  BudUI --> BudSave["POST /recruitment/insertBudgetApprovalComments"]
  BudSave --> BudSaveSP["USP_RRS_InsertBudgetApprovalComments"]

  Accordions --> Admin["GET /recruitment/getRecruitmentAdminInitiateHiringApproval"]
  Admin --> AdminSP["SP_RRS_GetRecAdminInitiateHiringForApproval"]
  AdminSP --> Notif
  AdminSP --> Map
```

## Request journey

This page is an inbox. The request that **starts** here is either opening the queue or deciding a row that this shell actually writes. Hiring, RRS, offer, and recruitment-admin initiate-hiring rows leave for other screens; those writes are not this menu item. On-hold is an in-page decision whose count is still computed inline.

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as Notifications SPA
  participant App as Node CoreAPI
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Recruitment then Notifications
  User->>UI: Notifications.aspx
  UI->>App: GET dashboard/getDashboardNotificationCount
  App->>SP: SP_CM_GetNotificationCnt
  SP->>DB: Read For Me counts by RPI name
  SP-->>UI: Accordion totals
  UI->>App: GET recruitment/GetListofCandidatesOnhold
  App->>SP: SP_GetOnHoldCandidatesList
  SP-->>UI: On Hold grid

  Note over User,DB: Start of an in-page decision - approver ticks on-hold rows
  alt Approve or Reject
    User->>UI: Approve or Reject
    UI->>App: POST recruitment/updateOnHoldCandidateStatus
    App->>SP: SP_RRS_UpdOnHoldCandidateStatus
    SP->>DB: Update TRRSCandidateMapping and notify the candidate
  else Extend expiry
    User->>UI: pick a new expiry date
    UI->>App: POST recruitment/UpdateOnHoldExpiry
    App->>SP: SP_RRS_UpdCandidateMapping
    SP->>DB: Write OnHoldExpiryDate
  end
  Note over User,DB: End - the hold is cleared, rejected, or given a new expiry
```

A recruiter answering an RFI is a different request type and stays on this page.

```mermaid
sequenceDiagram
  autonumber
  actor Recruiter
  participant UI as Request for Information accordion
  participant App as Node CoreAPI
  participant SP as Stored procedure
  participant DB as Database

  Note over Recruiter,DB: Start - recruiter opens an RFI row
  Recruiter->>UI: open comment thread
  UI->>App: GET recruitment/GetListofCandidatesRequestForInformationComments
  App->>SP: SP_RRS_GetReqForInformation
  SP->>DB: Read TRecruitmentNotifications thread
  Recruiter->>UI: type reply then Save or Submit
  UI->>App: POST recruitment/insertRecruiterRequestForInformationResponse
  App->>SP: SP_RRS_UpdateCommentOfReqForInformation
  SP->>DB: Write RecruiterComments and IsApproved
  Note over Recruiter,DB: End - Save keeps IsApproved false, Submit sets IsApproved to 1
```

Document-builder approve, reject, and reassign are also in-page writes (`SP_CM_ApproveWorkflowRequest`, `SP_CM_RejectWorkflowRequest`, `SP_CM_RequestReRoute` with `RequestType` `DocumentBuilderRecruitment`). The parent renders that accordion only when `RPI_DocumentBuilderRecruitment` has `ForMe` greater than zero, and the live count procedure does not calculate that name.

## Entry points

> The live shell is `HRM/Recruitment_React/Notifications.aspx`, compiled in `HRMS.Web.csproj`, routed in `Areas/routes.js` to `Notifications.js`. The shell loads the Vite bundle (`ViteManifestReader.GetEntryFileName()`). Sibling `RNotifications.aspx` (and `RNotifications.aspx.cs`) is the same React class (`Inherits="HRMS.Web.HRM.Recruitment_React.Notifications"`) but is **not** in the csproj. `docs/SystemModels/SystemModel-2` is not present in this SourceCode checkout.

| UI page / API endpoint | Purpose |
|---|---|
| `HRM/Recruitment_React/Notifications.aspx` | WebForms shell. `Page_Load` stamps session identity into hidden fields and decrypts `candId` when present. It does not call a stored procedure |
| `Areas/Notifications/Notifications.js` | Inbox shell. Counts, org picker, hiring and approved-shortlist grids, hosts the other accordions |
| `RRS_PendingApproval.js` | RRS pending accordion |
| `PendingDocumentBuilderGridComponent.js` | Document-builder accordion plus in-place approve / reject / reassign |
| `OfferPendingForReview.js` | Offer-pending accordion |
| `OnHoldCandidate.js` | On-hold accordion plus in-place approve / reject / extend expiry |
| `RequestForInformation.js` | RFI accordion plus save / submit reply |
| `BudgetApproval.js` + `BudgetSetup/BudgetApprovalRequest.js` | Budget accordion and overlay |
| `InitiateHiringApproval.js` | Recruitment-admin initiate-hiring accordion |
| `?NotificationId=` | Deep link. Numeric ids `12` / `13` / `33` / `42` / `46` auto-expand matching accordions (`AppConstants`). String ids `RPI_OnHoldCandidate`, `RPI_RequestforInformation`, `RPI_BudgetApprovals`, `RPI_InitiateHiringApproval` auto-expand those four. `ON_HOLD_CANDIDATE` is declared twice; the string overwrites numeric `66`. `checkNotificationId` is read and unused |

## Code → database call chain

There is **no BLL layer** on most of this Node path. Document-builder approve/reject/reassign and on-hold status update go through `recruitmentBLL` only to wrap the DAL transaction. The WebForms code-behind does not make data-access calls.

| Entry point | DAL/BLL method (`file:line`) | Stored procedure |
|---|---|---|
| Page load | `Notifications.aspx.cs` `Page_Load` (`Notifications.aspx.cs:27-46`) | none |
| Accordion visibility | `GetDashboardNotificationCount` (`dashboardController.js:155`, `dashBoardDAL.js:104`) | `SP_CM_GetNotificationCnt` |
| Organisation picker | `GetOrganizationList` (`recruitmentController.js:235`, `recruitmentDAL.js:943`) | `SP_AdminRM_GetGlobalAccessEmployerList` |
| Manual-approval title | `GetCustomerManualApprovalSettings` (`recruitmentController.js:3186`, `recruitmentDAL.js:8376`) | `USP_GetCustomerManualApprovalSettings` |
| Hiring Approvals grid / column order | `GetInitiateHiringDetails` (`recruitmentController.js:3064`, `recruitmentDAL.js:8149`); `GetGridConfig` (`recruitmentController.js:2525`, `recruitmentDAL.js:6642`) | `SP_RRS_GetInitiateHiringForApproval`; `SP_RRS_GetGridConfig` (`InitiateHiring_Grid`) |
| Hiring / candidate / shortlist click — encrypt | `EncryptValue` / `EncryptionValue` (`HRMS.WebAPI/Controllers/RecruitmentController.cs:550` and `:535`) | none (in-process encryption) |
| Approved Shortlist grid | `GetApprovedShortlistCandidate` (`recruitmentController.js:3249`, `recruitmentDAL.js:8525`) | `SP_RRS_GetShortlistedCandidate` |
| RRS Pending grid | `GetRRSPendingForApproval` (`recruitmentController.js:3073`, `recruitmentDAL.js:8165`) | `Sp_GetRrstoApprove` |
| Document Builder grid | `GetDocumentBuilderData` (`recruitmentController.js:3259`, `recruitmentDAL.js:8478`) | `SP_PendingDocumentBuilderRecruitment` |
| Document Builder reassign picker | `GetEmployeesByOrganization` (`recruitmentController.js:35`, `recruitmentDAL.js:16`) | `SP_AdminEMP_GetEmpListByOrg` |
| Document Builder approve / reject | `RecruitmentDocumentBuilderAprrovalReject` (`recruitmentController.js:3268`, `recruitmentDAL.js:8540`) | `SP_CM_ApproveWorkflowRequest` or `SP_CM_RejectWorkflowRequest` (`RequestType` `DocumentBuilderRecruitment`) |
| Document Builder reassign | `RecruitmentDocumentBuilderReassign` (`recruitmentController.js:3277`, `recruitmentDAL.js:8571`) | `SP_CM_RequestReRoute` |
| Offer Pending grid | `GetOfferPendingForReview` (`recruitmentController.js:1297`, `recruitmentDAL.js:8206`) | `SP_RRS_GetPendingForReviewForApproval` |
| On Hold grid | `GetListofCandidatesOnhold` (`recruitmentController.js:3787`, `recruitmentDAL.js:8690`) | `SP_GetOnHoldCandidatesList` |
| On Hold approve / reject | `updateOnHoldCandidateStatus` (`recruitmentController.js:3805`, `recruitmentDAL.js:8729`) | `SP_RRS_UpdOnHoldCandidateStatus` |
| On Hold extend expiry | `UpdateOnHoldExpiry` (`recruitmentController.js:3796`, `recruitmentDAL.js:8706`) | `SP_RRS_UpdCandidateMapping` |
| RFI grid | `GetListofCandidatesRequestForInformation` (`recruitmentController.js:3822`, `recruitmentDAL.js:9546`) | `SP_RRS_GetReqForInformation` (first result set; `CandidateId` passed as null) |
| RFI comment thread | `GetListofCandidatesRequestForInformationComments` (`recruitmentController.js:3831`, `recruitmentDAL.js:9562`) | `SP_RRS_GetReqForInformation` (`recordsets[1]`) |
| RFI attachment employer / path / files | `GetEmployerIdFromCandidate` (`recruitmentController.js:1053`, `recruitmentDAL.js:2885`); `GetDocumentPath` (`recruitmentController.js:299`, `recruitmentDAL.js:1013`); `DownloadCandidateDocuments` (`recruitmentController.js:1062`) | `Sp_RRS_GetEmployerFromCandidate`; `SP_CM_GetEmailTemplatesDocumentPath`; file system (no SP) |
| RFI save / submit | `InsertRecruiterRequestForInformationResponse` (`recruitmentController.js:3839`, `recruitmentDAL.js:9585`) | `SP_RRS_UpdateCommentOfReqForInformation` |
| Budget grid | `GetBudgetList` (`recruitmentController.js:3678`, `recruitmentDAL.js:9034`); `GetGridConfig` (`BudgetApproval_Grid`) | `USP_RRS_GetBudgetList`; `SP_RRS_GetGridConfig` |
| Budget overlay | `GetBudgetDetails` (`recruitmentController.js:3551`, `recruitmentDAL.js:9050`); `GetBudgetApprovalComments` (`recruitmentController.js:5215`, `recruitmentDAL.js:10722`); `GetBuWiseEmployeeList` (`recruitmentController.js:5206`, `recruitmentDAL.js:10706`) | `USP_RRS_GetBudgetDetails`; `USP_RRS_GetBudgetApprovalComments`; `USP_RRS_GetEmployeeDetails` |
| Budget decide | `InsertBudgetApprovalComments` (`recruitmentController.js:5233`, `recruitmentDAL.js:10750`) | `USP_RRS_InsertBudgetApprovalComments` |
| Initiate Hiring Approval grid | `GetRecruitmentAdminInitiateHiringApproval` (`recruitmentController.js:3759`, `recruitmentDAL.js:9424`); `GetCTCAccessEmployeeData` (`dashboardController.js:3016`, `dashBoardDAL.js:4395`) | `SP_RRS_GetRecAdminInitiateHiringForApproval`; `USP_EmployeeAccessPermission_List` |
| Save column order (hiring / budget / admin hiring grids) | shared `Grid` (`grid.js:2149`) → `SetGridConfig` (`recruitmentController.js:2534`, `recruitmentDAL.js:6657`) | `SP_RRS_InsertGridConfig` |

`GET_CANDIDATE_DASHBOARD_LIST` / `ApproveRejectRrsPendingApproval` / `ApproveRejectBudgetApprovalRequest` / `insertRecruitmentAdminNotifications` remain on the Node DAL and are **not** called from this React inbox. RFI rows are inserted from the hiring-approval request screen (`Sp_RRS_InsertReqForInfoNotifications`). Recruitment-admin hiring rows are inserted from initiate-hiring (`Sp_RRS_InsertRecruitmentNotifications`).

## API endpoints

The live SPA constants for this page resolve to `/recruitment/...` routes (and `/dashboard/...` for counts, `/dashBoard/...` for CTC access). Duplicate keys later in `apiURLConstants.js` overwrite earlier `/v2` and `/v3` copies, so the trailing `/recruitment/...` and `/dashboard/...` values are the ones this bundle uses. An earlier `GET_DASHBOARD_NOTIFICATION_COUNT` includes `RequestFrom=Web`; the winning key at the bottom of the file omits it. `SP_CM_GetNotificationCnt` defaults `@RequestFrom` to `Web`. `routeIndex.js` mounts only `RecruitmentRoutes.js` at `/recruitment` and `DashBoardRoutes.js` at `/dashBoard`. `RecruitmentRoutes_V2.js` and `RecruitmentRoutes_V3.js` are not mounted.

This feature has Node recruitment and dashboard routes, plus .NET encrypt GETs. There are no PageMethods on the React shell.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/dashboard/getDashboardNotificationCount` | query `moduleName` (`DSH`), `employeeId` (sent; live controller uses `req.EID`), `notificationFor` (`ForMe`). `RequestFrom` omitted; SP default `Web` | Accordion visibility (`ForMe` per `NotificationName`) | `DashBoardRoutes.js:18`, `dashboardController.js:155` |
| `GET` | `/recruitment/getOrganizationList` | query `employeeId` (sent; live controller uses `req.EID`), `gridId` (`NotificationDashboard_Grid`) | Global-access organisation list. Selection is not saved | `RecruitmentRoutes.js:22`, `recruitmentController.js:235` |
| `GET` | `/recruitment/GetCustomerManualApprovalSettings` | query `employerId` (int, required) | Hiring accordion title and whether approve goes to View Candidate | `RecruitmentRoutes.js:278`, `recruitmentController.js:3186` |
| `GET` | `/recruitment/getGridConfig` | query `employerId`, `employeeId` (sent; live controller uses `req.EID`), `gridId` (`InitiateHiring_Grid`, `BudgetApproval_Grid`, or `InitiateHiringApproval_Grid`) | Saved `GridFormat` column order | `RecruitmentRoutes.js:214`, `recruitmentController.js:2525` |
| `GET` | `/recruitment/getInitiateHiringDetails` | query `ManagerId` (int, required), `EmployerIds` (comma-separated) | Hiring Approvals grid | `RecruitmentRoutes.js:266`, `recruitmentController.js:3064` |
| `GET` | `/recruitment/getApprovedShortlistCandidate` | query `EmployerID`, `EmployeeID`, `EmployerIds` | Approved Shortlist grid | `RecruitmentRoutes.js:285`, `recruitmentController.js:3249` |
| `GET` | `/recruitment/getRRSPendingForApproval` | query `employeeid`, `EmployerIds` | RRS Pending grid | `RecruitmentRoutes.js:267`, `recruitmentController.js:3073` |
| `GET` | `/recruitment/GetDocumentBuilderData` | query `employeeId`, `EmployerIds` | Document Builder grid | `RecruitmentRoutes.js:286`, `recruitmentController.js:3259` |
| `GET` | `/recruitment/getOrganizationEmployees` | query `organizationId`, `employeeId` | Reassign employee picker | `RecruitmentRoutes.js:9`, `recruitmentController.js:35` |
| `POST` | `/recruitment/RecruitmentDocumentBuilderAprrovalReject` | body `rrsId` (document ids, comma-separated), `comments`, `employerId`, `employeeId`, `status` (`Approve` / `Reject`) | In-place document-builder decision | `RecruitmentRoutes.js:287`, `recruitmentController.js:3268` |
| `POST` | `/recruitment/RecruitmentDocumentBuilderReassign` | body `RequestTransId`, `Reason`, `employerId`, `ReRouteEmployeeid`, `RequestType` (`DocumentBuilderRecruitment`) | Reassign pending document-builder workflow | `RecruitmentRoutes.js:288`, `recruitmentController.js:3277` |
| `GET` | `/recruitment/getOfferPendingForReview` | query `EmployerId`, `EmployeeId`, `EmployerIds` | Offer Pending grid | `RecruitmentRoutes.js:269`, `recruitmentController.js:1297` |
| `GET` | `/recruitment/GetListofCandidatesOnhold` | query `employeeId`, `employerId`, `EmployerIds` | On Hold grid | `RecruitmentRoutes.js:314`, `recruitmentController.js:3787` |
| `POST` | `/recruitment/updateOnHoldCandidateStatus` | body `employerId`, `employeeId`, `candidateIds`, `rrsId`, `comments`, `status` (`Approved` / `Rejected`), `candidateMappingIds`, `shortListIds` (comma-separated) | Clear or reject on-hold mappings | `RecruitmentRoutes.js:316`, `recruitmentController.js:3805` |
| `POST` | `/recruitment/UpdateOnHoldExpiry` | body `EmployerId`, `UpdatedBy`, `CandidateId`, `RRSId`, `UpdatedExpiryDate`, `CandidateMappingId` | Extend on-hold expiry | `RecruitmentRoutes.js:315`, `recruitmentController.js:3796` |
| `GET` | `/recruitment/GetListofCandidatesRequestForInformation` | query `employeeId`, `employerId`, `EmployerIds` | RFI grid | `RecruitmentRoutes.js:345`, `recruitmentController.js:3822` |
| `GET` | `/recruitment/GetListofCandidatesRequestForInformationComments` | query `employeeId`, `employerId`, `EmployerIds`, `CandidateId`, `RecruitmentNotificationId` | RFI comment thread | `RecruitmentRoutes.js:346`, `recruitmentController.js:3831` |
| `GET` | `/recruitment/getEmployerIdFromCandidate` | query `candidatemappingid` | Employer for RFI attachments | `RecruitmentRoutes.js:94`, `recruitmentController.js:1053` |
| `GET` | `/recruitment/getDocumentPath` | query `documentType` | RFI attachment folder | `RecruitmentRoutes.js:29`, `recruitmentController.js:299` |
| `GET` | `/recruitment/DownloadCandidateDocuments` | query `downloadFile` | List files in that folder | `RecruitmentRoutes.js:96`, `recruitmentController.js:1062` |
| `GET` | `/recruitment/exportFile` | query `fileName`, `filePath` | Open one RFI attachment | `RecruitmentRoutes.js:39` |
| `POST` | `/recruitment/insertRecruiterRequestForInformationResponse` | body `Status` (`Save` / `Submit`), `RecruitmentNotificationId`, `Employerid`, `CandidateId`, `UpdateBy`, `RecruiterComments` | Recruiter RFI reply. `Save` writes comments only. `Submit` sets `IsApproved = 1` and queues email | `RecruitmentRoutes.js:347`, `recruitmentController.js:3839` |
| `GET` | `/recruitment/GetBudgetList` | query `employerId`, `employeeId` (sent; live controller uses `req.EID`), `isFromNotification` (`1`) | Budget accordion rows plus attachments (`recordsets[0]` / `[1]`) | `RecruitmentRoutes.js:306`, `recruitmentController.js:3678` |
| `GET` | `/recruitment/GetBudgetDetails` | query `employerId`, `budgetId`, `isFromNotification` (overlay sends `0`) | Budget overlay header and lines | `RecruitmentRoutes.js:307`, `recruitmentController.js:3551` |
| `GET` | `/recruitment/getBudgetApprovalComments` | query `budgetId` | Prior approver comments | `RecruitmentRoutes.js:390`, `recruitmentController.js:5215` |
| `GET` | `/recruitment/getBuWiseEmployeeList` | query `employerId`, `title` (this overlay `null`), `buId` | Replacement-employee picker | `RecruitmentRoutes.js:389`, `recruitmentController.js:5206` |
| `POST` | `/recruitment/insertBudgetApprovalComments` | body `BudgetId`, `EmployerId`, `ManagerId`, `LevelId`, amount/comment fields, `Status`, `UDTNewHireBudget` | Approve or reject the budget from the overlay | `RecruitmentRoutes.js:392`, `recruitmentController.js:5233` |
| `GET` | `/recruitment/getRecruitmentAdminInitiateHiringApproval` | query `EmployerId`, `ManagerId`, `candidateID`, `candidateMappingId`, `EmployerIds` | Recruitment-admin hiring grid (`recordsets[0]`) | `RecruitmentRoutes.js:325`, `recruitmentController.js:3759` |
| `GET` | `/dashBoard/GetCTCAccessEmployeeData` | query `employerId`, `EmployeeAccessPermissionID` (this page `null`), `employeeId` | Gate **Click Here** on the admin hiring grid | `DashBoardRoutes.js:274`, `dashboardController.js:3016` |
| `GET` | `api/recruitment/encryption` / `api/recruitment/encryptvalue` | query `value` | Encrypt candidate or shortlist id before leaving this page. .NET Web API via `APIHelper.getNetApi` | `RecruitmentController.cs:535` and `:550` |
| `POST` | `/recruitment/setGridConfig` | body `EmployerId`, `EmployeeId`, `PageName`, `ConfigType` (`GridFormat`), `Config` | Persist column order on hiring / budget / admin hiring grids | `RecruitmentRoutes.js:215`, `recruitmentController.js:2534` |
| `GET` | `/Document/Download` | query `documentId` | Budget attachment view / download. Node mount is `/document/download` | budget overlay `BudgetApprovalRequest.js`; `documentRoutes.js:11` |

## Stored procedures & tables involved

> Live objects are in core **`HRMS`**. The inventoried procedure is `STOREPROCEDURE/SP_CM_GetNotificationCnt.sql`. Hiring, offer, approved-shortlist, pending RRS, budget, pending-shortlist, and RRS-allocated counts are names inserted into `@AllowedNotifications` and read from `TNotificationCnt_Flat` (built by `USP_Build_NotificationCnt_Flat`). The matching inline `SELECT` blocks are commented. On-hold, request-for-information, and recruitment-admin initiate-hiring counts are still computed inline. `RPI_DocumentBuilderRecruitment` is absent from the live procedure and from `TNotificationFlatConfig` (that config has `RPI_DocumentBuilderESS` only). Older copies such as `SP_CM_GetNotificationCnt_version4232025.sql` still count the recruitment document-builder name. Table meanings reuse `llm-wiki/reference/tables/hrms.md` where a row exists. Budget list/detail/comment procedures are called from the live DAL but have **no** matching `.sql` files in this `HRMS-DATABASE` checkout.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TRecruitmentNotifications` | `HRMS-DATABASE/HRMS/TABLES/TRecruitmentNotifications.sql` plus `DDL/87297` (`CandidateMappingID`) and `DDL/93476` (`ApproverComments`, `ApprovalLevel`, `RecruiterComments`) | RFI and recruitment-admin hiring inbox rows. PK only; no FK declared | `llm-wiki/reference/tables/hrms.md` |
| `TRequestWorkflows` | catalogued in wiki | Pending hiring (`InitiateHiring` / `RevisedInitiateHiring`), RRS (`RecruitmentManagement`), offer (`OfferPendingForReview`), document builder (`DocumentBuilderRecruitment`), budget (`BudgetApproval`) | `llm-wiki/reference/tables/hrms.md` |
| `THomePageNotifications` | catalogued in wiki | `NotificationName` / `RPI_*` master used by the count procedure | `llm-wiki/reference/tables/hrms.md` |
| `TNotificationCnt_Flat` | `HRMS-DATABASE/HRMS/TABLES/TNotificationCnt_Flat.sql` | Precomputed For Me counts for recruitment names listed in `@AllowedNotifications` | — |
| `TNotificationFlatConfig` | `HRMS-DATABASE/HRMS/TABLES/TNotificationFlatConfig.sql` | Join recipe for flat counts, including `RPI_BudgetApprovals` and `RPI_PendingRRS` | — |
| `TRRSCandidateMapping` | `HRMS-DATABASE/HRMS/TABLES/TRRSCandidateMapping.sql` | Hiring / offer / on-hold / approved-shortlist grain. `OnHoldBy`, `OnHoldExpiryDate`, `Statusid`. No FK declared | `llm-wiki/reference/tables/hrms.md` |
| `TRRSCandidate` | `HRMS-DATABASE/HRMS/TABLES/TRRSCandidate.sql` | Hiring / admin-hiring candidate master | `llm-wiki/reference/tables/hrms.md` |
| `TRRSShortListCandidate` | `HRMS-DATABASE/HRMS/TABLES/TRRSShortListCandidate.sql` | Approved-shortlist and RFI name/source | `llm-wiki/reference/tables/hrms.md` |
| `TRRSDetails` | `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql` | Requisition joined on every candidate/RRS accordion | `llm-wiki/reference/tables/hrms.md` |
| `TDocumentTemplates` | used by `SP_PendingDocumentBuilderRecruitment` | Document-builder row (`documentid` = workflow `RequestTransid`) | — |
| `tref_candidate_status` | catalogued in wiki | On-hold status (`OnHold`, `RevHiringOnHold`) and hiring pending statuses | `llm-wiki/reference/tables/hrms.md` |
| `TRecruiter` | catalogued in wiki | Assigned recruiter; approved-shortlist filter is `TRecruiter.EmployeeId = @EmployeeId` | `llm-wiki/reference/tables/hrms.md` |
| `TRRS_GRID_CONFIG` | catalogued in wiki | Column order. Organisation picker for this page reads `NotificationDashboard_Grid` and does not write it | `llm-wiki/reference/tables/hrms.md` |
| `TCustomerSettings` | used by count + offer list | `IsManualApproval`, `IsUseBudgetApproval` | `llm-wiki/reference/tables/hrms.md` |
| `TRRSBudget` / `TRRSBudgetStatus` | used by commented count SQL, flat config, and workflow approve/reject | Budget header and status. No `CREATE TABLE` in this checkout | — |
| `TRRSInquiryRecipients` | used by `SP_CM_GetNotificationCnt` RFI count | Count source for `RPI_RequestforInformation` (`Status = Awaiting`). No `CREATE TABLE` in this checkout | — |
| `TDocumentPaths` | used by `SP_CM_GetEmailTemplatesDocumentPath` | RFI attachment folder | `llm-wiki/reference/tables/hrms.md` |
| `SP_CM_GetNotificationCnt` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetNotificationCnt.sql` | For Me counts. Module `DSH`. `@RequestFrom` defaults to `Web` | — |
| `USP_Build_NotificationCnt_Flat` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Build_NotificationCnt_Flat.sql` | Builds flat rows for hiring, offer, approved shortlist, pending shortlist, and RRS allocated | — |
| `SP_RRS_GetInitiateHiringForApproval` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetInitiateHiringForApproval.sql` | Hiring Approvals grid | — |
| `SP_RRS_GetShortlistedCandidate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetShortlistedCandidate.sql` | Approved Shortlist grid (`STATUS = ShortListed` and `candidateid` is 0) | — |
| `Sp_GetRrstoApprove` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetRrstoApprove.sql` | RRS Pending grid | — |
| `SP_PendingDocumentBuilderRecruitment` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PendingDocumentBuilderRecruitment.sql` | Document Builder grid | — |
| `SP_RRS_GetPendingForReviewForApproval` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetPendingForReviewForApproval.sql` | Offer Pending grid | — |
| `SP_GetOnHoldCandidatesList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetOnHoldCandidatesList.sql` | On Hold grid | — |
| `SP_RRS_UpdOnHoldCandidateStatus` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_UpdOnHoldCandidateStatus.sql` | Approve/reject on-hold (also calls `SP_RecruitmentNotificationToCandidate`) | — |
| `SP_RRS_UpdCandidateMapping` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_UpdCandidateMapping.sql` | On-hold expiry | — |
| `SP_RRS_GetReqForInformation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetReqForInformation.sql` | RFI grid and comment thread | — |
| `SP_RRS_UpdateCommentOfReqForInformation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_UpdateCommentOfReqForInformation.sql` | Recruiter RFI reply | — |
| `Sp_RRS_GetEmployerFromCandidate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Employer for RFI files | — |
| `SP_RRS_GetRecAdminInitiateHiringForApproval` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetRecAdminInitiateHiringForApproval.sql` | Recruitment-admin hiring grid | — |
| `Sp_RRS_InsertRecruitmentNotifications` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertRecruitmentNotifications.sql` | Producer (initiate-hiring send), not called from this page | — |
| `Sp_RRS_InsertReqForInfoNotifications` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertReqForInfoNotifications.sql` | Producer (hiring-approval RFI), not called from this page | — |
| `SP_CM_ApproveWorkflowRequest` / `SP_CM_RejectWorkflowRequest` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Document-builder decision on this page; hiring/RRS/offer decisions on the screens this page opens | `llm-wiki/domain/approval-workflow.md` |
| `SP_CM_RequestReRoute` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Document-builder reassign | `llm-wiki/domain/approval-workflow.md` |
| `USP_RRS_GetBudgetList` / `USP_RRS_GetBudgetDetails` / `USP_RRS_GetBudgetApprovalComments` / `USP_RRS_InsertBudgetApprovalComments` | executed from `recruitmentDAL.js`; **no script in this checkout** | Budget accordion and overlay | — |
| `USP_RRS_GetEmployeeDetails` | executed from `GetBuWiseEmployeeList` | Budget overlay employee picker | — |
| `SP_AdminRM_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Organisation list | — |
| `SP_RRS_GetGridConfig` / `SP_RRS_InsertGridConfig` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Column-order read / write | — |
| `USP_GetCustomerManualApprovalSettings` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Manual-approval flag | — |
| `USP_EmployeeAccessPermission_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | CTC-access unit ids | — |
| `SP_AdminEMP_GetEmpListByOrg` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Reassign picker | — |
| `SP_CM_GetEmailTemplatesDocumentPath` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | RFI attachment path | — |
| `SP_ApproveRejectBudgetApproval` | executed from unused `ApproveRejectBudgetApprovalRequest` (`recruitmentDAL.js:9190`) | Alternate budget decide path, not called from this overlay | — |

## Table relationships

The project does not have a recruitment-notifications ER diagram to reuse. `llm-wiki/domain` has no page for this inbox. This diagram is derived from `llm-wiki/reference/tables/hrms.md` plus the procedure-level table usage above. Where the catalog or DDL does not declare a foreign key, the relationship is labelled as such.

```mermaid
erDiagram
  THomePageNotifications ||--o{ TNotificationCnt_Flat : "NotificationName (no FK declared)"
  TEmployee ||--o{ TNotificationCnt_Flat : "EmployeeId (no FK declared)"
  TEmployee ||--o{ TRecruitmentNotifications : "ManagerId CreatedBy (no FK declared)"
  TRRSCandidateMapping ||--o{ TRecruitmentNotifications : "CandidateMappingID (no FK declared)"
  TRRSCandidate ||--o{ TRecruitmentNotifications : "RequestTransid (no FK declared)"
  TRRSDetails ||--o{ TRRSCandidateMapping : "RRSID (no FK declared)"
  TRRSDetails ||--o{ TRequestWorkflows : "RequestTransid RecruitmentManagement (no FK declared)"
  TRRSCandidate ||--o{ TRequestWorkflows : "RequestTransid InitiateHiring (no FK declared)"
  TDocumentTemplates ||--o{ TRequestWorkflows : "documentid DocumentBuilderRecruitment (no FK declared)"
  TRRSShortListCandidate ||--o{ TRRSCandidateMapping : "ShortlistID (no FK declared)"
  tref_candidate_status ||--o{ TRRSCandidateMapping : "Statusid (no FK declared)"
  TRecruiter ||--o{ TRRSCandidateMapping : "RecruiterID (no FK declared)"
  TEmployee ||--o{ TRRSCandidateMapping : "OnHoldBy (no FK declared)"
  TCustomerSettings ||--o{ TRRSDetails : "EmployerId IsManualApproval (no FK declared)"
```

## Known gaps

- There is **no** recruitment-notifications canonical domain page in `llm-wiki/domain/`. `docs/SystemModels/SystemModel-2` is not in this SourceCode checkout. Behaviour above is from SourceCode + procedure scripts. The DB-repo `llm-wiki/` folder is absent; table and approval citations were read from the Backstage mirror `apps/backstage/content/llm-wiki`.
- `RNotifications.aspx` and `RNotifications.aspx.cs` are uncompiled siblings. The code-behind declares the same partial class `Notifications` as the live page. It is not in `HRMS.Web.csproj`.
- `routeIndex.js` mounts only `RecruitmentRoutes.js` at `/recruitment`. `RecruitmentRoutes_V2.js` / `RecruitmentRoutes_V3.js` exist on disk and are not mounted. Duplicate keys in `apiURLConstants.js` leave the trailing `/recruitment/...` constants as the live SPA values.
- Count URL is `/dashboard/getDashboardNotificationCount` (lowercase `d`). The Node mount is `/dashBoard`. IIS is usually case-insensitive; a case-sensitive host would miss the count call and render **No pending notifications.** Budget download uses `/Document/Download` while the Node mount is `/document/download`.
- Accordion render uses unguarded `.find(item => item.NotificationName == '...').ForMe` for hiring, approved shortlist, RRS, document builder, and offer. A missing name in the count payload throws before the fallback empty state. On-hold, RFI, and budget use optional chaining.
- Live `SP_CM_GetNotificationCnt` does not insert `RPI_DocumentBuilderRecruitment` into `@AllowedNotifications` and does not count it inline. `TNotificationFlatConfig` has `RPI_DocumentBuilderESS` only. The SPA still filters and renders on `RPI_DocumentBuilderRecruitment`. If `THomePageNotifications` has no such row, the unguarded find throws. If the row exists and is excluded from `@AllowedNotifications`, the second result set returns `ForMe` 0 via `ELSE 0`, and the accordion never mounts. No seed script in this checkout inserts that notification name.
- `getDashboardNotification` also keeps `RPI_PendingShortlistCandidate` and `RPI_RRSAllocated` in the filtered count list. Neither has an accordion on this page, so a non-zero count hides the empty state and shows no section. The count procedure also computes `RPI_ReplacementHire`, `RPI_InterviewFeedbackApproval`, and `RPI_PendingInterviews`; the SPA filter drops them.
- Deep-link auto-expand is inconsistent. Hiring / RRS / offer / document-builder / approved-shortlist compare `NotificationId` to integers `13` / `12` / `42` / `33` / `46`. On-hold / RFI / budget / admin hiring compare to `RPI_*` strings. A home-page link that passes `RPI_PendingInitiateHiring` does not expand Hiring Approvals. A document-builder deep link (`33`) cannot expand a component the parent never mounted.
- `SP_CM_GetNotificationCnt` counts `RPI_RequestforInformation` from `TRRSInquiryRecipients` (`InquiryID`, `Status = Awaiting`). The RFI accordion lists `TRecruitmentNotifications` (`RequestType = RequestforInformation`, `IsApproved = 0`). The badge and the grid can disagree.
- `USP_RRS_GetBudgetList`, `USP_RRS_GetBudgetDetails`, `USP_RRS_GetBudgetApprovalComments`, and `USP_RRS_InsertBudgetApprovalComments` are executed by the live DAL and have no `.sql` files in this `HRMS-DATABASE` checkout. `TRRSBudget` / `TRRSInquiryRecipients` have no `CREATE TABLE` scripts here either.
- Budget overlay posts `insertBudgetApprovalComments`, not `ApproveRejectBudgetApprovalRequest` (`SP_ApproveRejectBudgetApproval`). The latter route is registered twice in `RecruitmentRoutes.js` (`:310` and `:338`) and is unused by this page.
- Organisation picker for this page uses `NotificationDashboard_Grid` and never calls `insertMultiOrg`. Sibling dashboards remap to `recruitmentDashboard_Grid` and persist the selection.
- `GetOrganizationList`, `GetGridConfig`, `GetDashboardNotificationCount`, and `GetBudgetList` ignore the SPA `employeeId` query and use `req.EID`. Hiring / RRS / offer / on-hold / RFI / document-builder list endpoints use the query employee id instead.
- Hiring Approvals `Grid` is passed `approve` and `toggleApprovalPopUp`, but `Notifications.js` never defines `toggleApprovalPopUp`. Approve on that accordion is the link column that navigates away.
- RRS Pending keeps comment text in component state and never posts it. Approve/Reject only opens the RRS form with `showCommentDetails`.
- `GetDocumentBuilderData` returns the full mssql result. The SPA reads `data.recordset`. Sibling hiring list helpers return `data.recordset` already.
- `InsertRecruitmentAdminNotifications` and `UpdateHiringApprovalRequestForInformation` produce inbox rows from other screens. This page only consumes them.
- `SP_RecruitmentNotificationToCandidate` (email/WhatsApp to the candidate) is called from on-hold status update and from shared approve/reject, not from a dedicated accordion on this page.

## Reference

Confidence is medium because there is no recruitment-notifications domain wiki page, the live count procedure no longer produces `RPI_DocumentBuilderRecruitment`, several budget procedures are missing from the DB checkout, and the RFI badge and grid read different tables.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Notifications.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/RNotifications.aspx` (+ `.cs`, uncompiled sibling)
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/Notifications.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/RRS_PendingApproval.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/PendingDocumentBuilderGridComponent.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/OfferPendingForReview.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/OnHoldCandidate.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/RequestForInformation.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/BudgetApproval.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/InitiateHiringApproval.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Notifications/OrganizationDropDown.js.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/BudgetSetup/BudgetApprovalRequest.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/SharedComponent/UI/Grid/grid.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/AppConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/routeConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/documentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/recruitmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/recruitmentDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.Shared/HRMS.WebAPI/Controllers/RecruitmentController.cs`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (read from `apps/backstage/content/llm-wiki`; `d:\TDG HRMS DB\llm-wiki` is not in this workspace)
- `llm-wiki/domain/approval-workflow.md`
- `llm-wiki/architecture/module-catalog.md`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (Recruitment → Notifications, value `616`)
- `HRMS-DATABASE/HRMS/TABLES/TRecruitmentNotifications.sql`
- `HRMS-DATABASE/HRMS/DDL/87297 Alter Statement for CandidateMappingID.sql`
- `HRMS-DATABASE/HRMS/DDL/93476_Alter Statement for TRecruitmentNotifications.sql`
- `HRMS-DATABASE/HRMS/TABLES/TNotificationCnt_Flat.sql`
- `HRMS-DATABASE/HRMS/TABLES/TNotificationFlatConfig.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetNotificationCnt.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Build_NotificationCnt_Flat.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetInitiateHiringForApproval.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetShortlistedCandidate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetRrstoApprove.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PendingDocumentBuilderRecruitment.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetPendingForReviewForApproval.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetOnHoldCandidatesList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_UpdOnHoldCandidateStatus.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetReqForInformation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_UpdateCommentOfReqForInformation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetRecAdminInitiateHiringForApproval.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertRecruitmentNotifications.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertReqForInfoNotifications.sql`
