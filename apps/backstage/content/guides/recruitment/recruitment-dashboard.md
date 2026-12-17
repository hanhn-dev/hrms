---
confidence: medium
last-analyzed: 2026-12-16
menu: Recruitment
submenu: Recruitment Dashboard
---

# Recruitment Dashboard

## Overview

A recruiter (or recruitment admin) wants one screen that answers where hiring stands and what to do next for a candidate. They open **Recruitment → Recruitment Dashboard** and land on `RecruitmentDashboard_New.aspx`, which hosts the Recruitment React SPA. The page is a hub, not a form: count cards, a source pie, in-process job postings, a funnel, a recruiter team card, and this month’s joiners. Those widgets do not create an RRS, schedule an interview, or write an offer.

Across the top sits **candidate milestone**. They search a name from the list the page already loaded, pick the RRS that person is mapped to, and the bar lights interview, hiring, offer, and joining stages. Clicking a stage leaves this menu item and opens the matching sibling page (Schedule Interview, Initiate Hiring, and so on). When the viewer is a recruiter and hiring is blocked on a recruitment admin, they can send a notification from a popup on this page. That insert into `TRecruitmentNotifications` is the candidate-side write that stays here.

Users with global access (`IsGlobalAccess = Y`) also get a multi-organisation picker. Saving it stores the employer list used by the count procedures under grid id `recruitmentDashboard_Grid`.

**Who is involved:**

- **Recruiter** — default audience. Sees pipeline counts scoped to assigned requisitions, searches their candidates, and jumps to the next milestone. May notify a recruitment admin to start hiring approval.
- **Recruitment admin / Administrator / PMO** — same screen with wider scope (`withReportees` is passed as null on funnel and team card). Can create an RRS or add a candidate from the count-card plus button.
- **Hiring manager / other roles** — if they can open the menu, counts are limited to their reportees (`Fn_DirectIndirectReportee` inside the nested RRS dashboard procedure). Milestone actions still respect recruitment claims (`TRecruitmentClaim` / `TRecruitmentClaim_ASSIGNMENT`).

`llm-wiki/domain/employee-lifecycle.md` names recruitment only as the candidate stage before employment and says RRS internals are not extracted there. Table one-liners live in `llm-wiki/reference/tables/hrms.md`. This guide is the application call chain those pages do not cover.

Sibling left-nav items **RRS Dashboard**, **Sourcing Dashboard**, **Shortlisting Dashboard**, **Interview Dashboard**, and **Candidate Dashboard** are separate menu pages. This screen embeds status counts for those four and can redirect into them.

## Workflow

```mermaid
flowchart TD
  Nav["Recruitment left-nav Recruitment Dashboard"] --> ASPX["RecruitmentDashboard_New.aspx"]
  ASPX --> SPA["Recruitment-Dashboard"]
  SPA --> Org["GET /recruitment/getOrganizationList"]
  Org --> OrgSP["SP_AdminRM_GetGlobalAccessEmployerList"]
  OrgSP --> GridCfg[("TRRS_GRID_CONFIG")]
  SPA --> Rec["GET /recruitment/getRecruitersList"]
  Rec --> RecSP["Sp_GetRecruiterMstr"]
  RecSP --> RecT[("TRecruiter")]
  SPA --> Search["CandidateProcess search list"]
  Search --> CandGET["GET /recruitment/getCandidateListRecruitmentDashboard"]
  CandGET --> CandSP["Sp_RRS_GetCandidateListRecruitmentDashboard"]
  CandSP --> Map[("TRRSCandidateMapping")]
  SPA --> Counts["Dashboard count card"]
  Counts --> RrsGET["GET /recruitment/getRRSCounts"]
  RrsGET --> RrsSP["USP_RRS_GetRRSDashboard_Count"]
  RrsSP --> RrsInner["EXEC Sp_RRS_GetRRSDashboard"]
  RrsInner --> RrsT[("TRRSDetails")]
  RrsSP --> StatusT[("TRRSStatus")]
  Counts -->|"tab Interview"| IntGET["GET /recruitment/getInterviewCounts"]
  IntGET --> IntSP["USP_RRS_GetRecruiterInterviewDashboard_InterviewCount"]
  Counts -->|"tab Candidate"| CanGET["GET /recruitment/getCandidateCounts"]
  CanGET --> CanSP["USP_RRS_CandidateStatusCount"]
  Counts -->|"tab Shortlisting if workflow not skipped"| SlGET["GET /recruitment/getShortListCounts"]
  SlGET --> SlSP["USP_RRS_ShortListStatusCounts"]
  SPA --> Pie["RecruitmentSource pie"]
  Pie --> PieGET["GET /recruitment/getDashboardPieChart"]
  PieGET --> PieSP["SP_RRS_GetPieChartCount"]
  SPA --> Job["JobPosting card"]
  Job --> JobGET["GET /recruitment/getRRSJobPostingCard"]
  JobGET --> JobSP["Sp_RRS_JobPostingCard"]
  SPA --> Funnel["RecruitmentFunnel"]
  Funnel --> BuGET["GET /recruitment/getBUWiseRRS"]
  BuGET --> BuSP["SP_TS_GetBUWiseRRS"]
  Funnel --> FunGET["GET /recruitment/getFunnelCandidateCounts"]
  FunGET --> FunSP["SP_RRS_GetRecruitmentCandidateCount"]
  SPA --> Team["RecruitmentTeam"]
  Team --> TeamGET["GET /recruitment/getCandidateCountPerRRS"]
  TeamGET --> TeamSP["SP_Get_RecruitmentTeamCard"]
  SPA --> Join["NewJoinee"]
  Join --> JoinGET["GET /recruitment/getNewJoineeList"]
  JoinGET --> JoinSP["SP_GET_GetNewJoineeListAndCount"]
  Search -->|"select candidate"| Mile["GET /recruitment/getProcessStatusNew"]
  Mile --> MileSP["USP_GetProcessStatusNew"]
  Mile -->|"click stage"| Sibling["sibling Recruitment page"]
  Search -->|"recruiter notifies rec admin"| Notif["POST /recruitment/insertRecruitmentAdminNotifications"]
  Notif --> NotifSP["Sp_RRS_InsertRecruitmentNotifications"]
  NotifSP --> NotifT[("TRecruitmentNotifications")]
```

Default count-card tab is **RRS Dashboard** (`dashboardType: 'r'`). Shortlisting is hidden when `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` for page title `ShortListedCandidate` returns `SkipWorkFlow`. Funnel phases in `VaribaleConstants.recruitmentPhases` are Applications, Interview, Approvals, Shortlist, Hire (pie titles Sourced / Cleared / Offered / Shortlisted / Onboarded). Funnel dates default to the last 30 days.

`USP_RRS_GetRRSDashboard_Count` does not read `TRRSDetails` itself. It `EXEC`s `Sp_RRS_GetRRSDashboard` with `@IsStatusCount = 1`, then labels the counts from `TRRSStatus` (`DashBoardType = 'RRS'`) and reads `TCustomerSettings.IsManualApproval` so Pending / Pending For Submission text can change.

## Request journey

The everyday request is **opening the dashboard**. It ends as SELECT counts painted on the widgets. Searching a candidate and clicking a milestone is the same recruiter starting a **navigation** to another menu item. Sending a recruitment-admin notification is the write that stays on this page.

```mermaid
sequenceDiagram
  autonumber
  actor Recruiter
  participant UI as RecruitmentDashboard_New.aspx
  participant App as Recruitment API v1
  participant SP as Stored procedure
  participant DB as HRMS_PROD

  Note over Recruiter,DB: Start - recruiter opens Recruitment Dashboard
  Recruiter->>UI: open Recruitment Dashboard
  UI->>App: GET /recruitment/getOrganizationList
  App->>SP: SP_AdminRM_GetGlobalAccessEmployerList
  SP->>DB: SELECT employers plus TRRS_GRID_CONFIG SelectedOrgs
  UI->>App: GET /recruitment/getRecruitersList
  App->>SP: Sp_GetRecruiterMstr
  SP->>DB: SELECT TRecruiter mapped to TEmployee
  UI->>App: GET /recruitment/getCandidateListRecruitmentDashboard
  App->>SP: Sp_RRS_GetCandidateListRecruitmentDashboard
  SP->>DB: SELECT mapped candidates for search
  UI->>App: GET /recruitment/getRRSCounts
  App->>SP: USP_RRS_GetRRSDashboard_Count
  SP->>DB: EXEC Sp_RRS_GetRRSDashboard then label from TRRSStatus
  UI-->>Recruiter: widgets with pipeline counts
  opt recruiter searches a candidate then clicks a milestone
    Recruiter->>UI: pick candidate in milestone bar
    UI->>App: GET /recruitment/getProcessStatusNew
    App->>SP: USP_GetProcessStatusNew
    SP->>DB: SELECT interview hiring offer joining rows
    Recruiter->>UI: click a lit stage
    Note over Recruiter,DB: End - sibling page Schedule Interview Initiate Hiring or similar
  end
  opt recruiter asks a recruitment admin to start hiring approval
    Recruiter->>UI: confirm notify RecruitmentAdmin
    UI->>App: POST /recruitment/insertRecruitmentAdminNotifications
    App->>SP: Sp_RRS_InsertRecruitmentNotifications
    SP->>DB: INSERT TRecruitmentNotifications RequestType InitiateHiringApproval
    Note over Recruiter,DB: End - toast Notification sent to the RecruitmentAdmin
  end
  Note over Recruiter,DB: End - dashboard widgets showing pipeline counts
```

## Entry points

> `docs/SystemModels/SystemModel-2` has no recruitment workflow or domain context. `RecruitmentDashboard_New.aspx` is the live Recruitment → Recruitment Dashboard shell. React route `RouteConstants.RECRUITMENT_DASHBOARD` is `/HRM/Recruitment_React/RecruitmentDashboard_New.aspx` and renders `DashboardContainer`. `JobPosting_New.aspx` is a drill-out from the JOB POSTING card. `DashboardTest_New.aspx` (title “Dashboard Test Page”) is a second shell with the same Vite script tag and is not registered in `Areas/routes.js`. `TeamRollRecruitmentTeamCard.js` is not imported.

| UI page / route | Purpose |
|---|---|
| `/HRM/Recruitment_React/RecruitmentDashboard_New.aspx` | Recruitment → Recruitment Dashboard. Hidden fields stamp employee, employer, role, global-access, email, business-unit label, and optional decrypted `candId`. The script tag is `BuildJS/` plus `ViteManifestReader.GetEntryFileName()` (`index.html` in `BuildJS/.vite/manifest.json`, fallback `recruitment.min.js`). |
| `/HRM/Recruitment_React/JobPosting_New.aspx` | Opened from the JOB POSTING card when the RRS status is `Inprocess` and the user is a recruiter / recruitment admin. Query `RRS`, `employer`, `org`. |
| Sibling Recruitment pages (`RRSDashboard`, `InterviewDashboard`, `CandidateDashboard`, `CandidateShortListing`, `AddCandidate`, `RRSCreation`, Schedule Interview / Initiate Hiring / Offer / Joining) | Redirects from count-card bars, plus buttons, and milestone icons. Each is its own menu feature. |

`RecruitmentDashboard_New.aspx.cs` only stamps session into hidden fields and decrypts `candId`. There is no WebForms postback DAL. `ActivityDescription.RecruitmentDashboard = 389` exists in `Enums.cs` and has no caller in SourceCode.

## Code → database call chain

Live SPA constants are **v1** (`/recruitment/…`, `/dashBoard/…`). They start at the `// V1 routes` comment in `apiURLConstants.js` (line 569). The block above that (`/*V2 routes` at line 3 through `*/` at line 568) holds unused `/v2/` and `/v3/` twins. `RecruitmentRoutes_V2.js` and `RecruitmentRoutes_V3.js` exist on disk and are not mounted from `routeIndex.js`. The Node app mounts v1 at `/api/recruitment` (`app.js` → `routeIndex.js`).

There is **no BLL** on this page. Controllers call `recruitmentDAL.js` (or `dashBoardDAL.js`) and bind parameters by name.

| Entry point | DAL / BLL method (`file:line`) | Stored procedure |
|---|---|---|
| Page load — org picker | `GetOrganizationList` (`recruitmentDAL.js:943`) via `recruitmentController.js:235` | `SP_AdminRM_GetGlobalAccessEmployerList` |
| Page load — recruiter list | `GetRecruitersList` (`recruitmentDAL.js:2396`) via `recruitmentController.js:805` | `Sp_GetRecruiterMstr` |
| Page load — candidate search list | `GetCandidateListRecruitmentDashboard` (`recruitmentDAL.js:6850`) via `recruitmentController.js:2624` | `Sp_RRS_GetCandidateListRecruitmentDashboard` |
| Count card — RRS tab (default) | `GetRRSCounts` (`recruitmentDAL.js:2194`) via `recruitmentController.js:741` | `USP_RRS_GetRRSDashboard_Count` |
| RRS counts — nested exec | `EXEC` inside `USP_RRS_GetRRSDashboard_Count.sql:49` | `Sp_RRS_GetRRSDashboard` (`@IsStatusCount = 1`) |
| Count card — Interview tab | `GetInterviewCounts` (`recruitmentDAL.js:2329`) via `recruitmentController.js:769` | `USP_RRS_GetRecruiterInterviewDashboard_InterviewCount` |
| Count card — Candidate tab | `GetCandidateCounts` (`recruitmentDAL.js:2346`) via `recruitmentController.js:778` | `USP_RRS_CandidateStatusCount` |
| Count card — Shortlisting tab | `GetShortListCounts` (`recruitmentDAL.js:2364`) via `recruitmentController.js:787` | `USP_RRS_ShortListStatusCounts` |
| Count card — hide shortlisting / skip flags | `GetWorkFlowDetails` (`recruitmentDAL.js:155`) via `recruitmentController.js:224` | `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` |
| Count card — plus-button visibility | `AccessRightManagement` (`recruitmentDAL.js:8311`) via `recruitmentController.js:3150` | `USP_MenuTabDetails` |
| Source pie | `GetDashboardPieChart` (`recruitmentDAL.js:2538`) via `recruitmentController.js:859` | `SP_RRS_GetPieChartCount` |
| Funnel — BU tree | `GetBUWiseRRS` (`recruitmentDAL.js:5328`) via `recruitmentController.js:1906` | `SP_TS_GetBUWiseRRS` |
| Funnel — phase counts | `GetFunnelCandidateCounts` (`recruitmentDAL.js:2493`) via `recruitmentController.js:841` | `SP_RRS_GetRecruitmentCandidateCount` |
| JOB POSTING card | `GetRRSJobPostingCard` (`recruitmentDAL.js:3045`) via `recruitmentController.js:1026` | `Sp_RRS_JobPostingCard` |
| Recruitment team card | `GetCandidateCountPerRRS` (`recruitmentDAL.js:2960`) via `recruitmentController.js:972` | `SP_Get_RecruitmentTeamCard` |
| New joinee list | `GetNewJoineeList` (`recruitmentDAL.js:5470`) via `recruitmentController.js:2021` | `SP_GET_GetNewJoineeListAndCount` |
| Global-access org save | `InsertMultiOrg` (`recruitmentDAL.js:6488`) via `recruitmentController.js:2461` | `Sp_RRS_InsertMultiOrg` |
| Milestone after candidate select | `GetProcessStatusNew` (`recruitmentDAL.js:8439`) via `recruitmentController.js:3222` | `USP_GetProcessStatusNew` |
| Milestone — CTC lock | `GetCTCAccessEmployeeData` (`dashBoardDAL.js:4395`) via `dashboardController.js:3016` | `USP_EmployeeAccessPermission_List` |
| Milestone — employment history | `GetCandidateEmpHistory` (`recruitmentDAL.js:1378`) via `recruitmentController.js:561` | `Sp_RRS_GetHrCandidateDetails` |
| Milestone — claim gates | `GetRRSClaimByEmployeeId` (`recruitmentDAL.js:8403`) via `recruitmentController.js:3204` | `USP_Get_RRS_Claim_By_EmployeeID` |
| Milestone — manual-approval flag | `GetCustomerManualApprovalSettings` (`recruitmentDAL.js:8376`) via `recruitmentController.js:3186` | `USP_GetCustomerManualApprovalSettings` |
| Milestone — current status (method name `getJoiningIntemationStatus`) | `GetCandidateCurrentStatus` (`recruitmentDAL.js:8643`) via `recruitmentController.js:3319` | `USP_GetCandidateStatus` |
| Milestone — hiring comments | `GetInitiateHiringComments` (`recruitmentDAL.js:3236`) via `recruitmentController.js:1128` | `Sp_RRS_GetCandidateInitiateHiringComments` |
| Milestone — interview levels | `GetInterviewLevel` (`recruitmentDAL.js:4307`) via `recruitmentController.js:1333` | `Sp_RRS_GetInterviewLevel` |
| Milestone — rec-admin list | `GetRecruitmentAdminList` (`recruitmentDAL.js:9329`) via `recruitmentController.js:3597` | `Sp_AdminRM_GetRecruitmentAdminMaster` |
| Milestone — pending hiring notify | `GetRecruitmentAdminInitiateHiringApproval` (`recruitmentDAL.js:9424`) via `recruitmentController.js:3759` | `SP_RRS_GetRecAdminInitiateHiringForApproval` |
| Notify recruitment admin | `InsertRecruitmentAdminNotifications` (`recruitmentDAL.js:9399`) via `recruitmentController.js:3625` | `Sp_RRS_InsertRecruitmentNotifications` |
| Encrypt candidate id before sibling hop | `EncryptValue` (`HRMS.WebAPI/Controllers/RecruitmentController.cs:551`) | none (in-process encrypt) |

`GetRecruitersList` binds only `@employerid`. Query `isactive` and `employeeId` are ignored. A previous `Sp_AdminRM_GetRecruiter` call is commented in the DAL.

`GetOrganizationList` passes `req.EID` into the DAL. The SPA still puts `employeeId` on the query string; the controller does not read it. `GetWorkFlowDetails` does the same substitution when query `employeeId` is present and not the string `null`. `GetRecruitmentAdminList` always passes `null` for the employee argument.

## API endpoints

`Authorize` (`authMiddleware.js`) verifies JWT except in `NODE_ENV === 'development'`, where it hard-codes `req.EID = 1431`. Most dashboard GETs still take **employee id from the query string** (filled from hidden `hdnEmpId` / Redux). The exceptions on this page are `getOrganizationList` and `getWorkFlowDetails`, which pass `req.EID` into the DAL.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/recruitment/getOrganizationList` | query `gridId` (string, this page uses `recruitmentDashboard_Grid`). SPA also sends `employeeId`; controller uses JWT `req.EID` | Employers the user may pick; `SelectedOrgs` from grid config | `recruitmentController.js:235` |
| `POST` | `/recruitment/insertMultiOrg` | body `employeeId` (int, required), `gridId` (string, required), `configType` (string, this page `employerDropdown`), `config` (comma-separated employer ids) | Persist multi-org selection | `recruitmentController.js:2461` |
| `GET` | `/recruitment/getRecruitersList` | query `employerid` (int, required), `isactive` (unused), `employeeId` (unused) | Recruiter photos/names for the team card | `recruitmentController.js:805` |
| `GET` | `/recruitment/getCandidateListRecruitmentDashboard` | query `employeeid` (int, required), `employerid` (int, required), `multiOrg` (bit) | Milestone search list | `recruitmentController.js:2624` |
| `GET` | `/recruitment/getWorkFlowDetails` | query `employerId` (int, required; `assertEmployerAccess`), `pageTitle` (string, required — `ShortListedCandidate`, `InitiateHiring`, `ScheduleInterview`), `employeeId` (sent by the SPA; DAL receives `req.EID` when the query value is present) | Skip-workflow flags | `recruitmentController.js:224`, route `RecruitmentRoutes.js:21` |
| `GET` | `/recruitment/getRRSCounts` | query `employeeid` (int, required), `employerid` (int, required), `multiOrg` (bit) | RRS status bars | `recruitmentController.js:741` |
| `GET` | `/recruitment/getInterviewCounts` | query `employeeid` (int, required), `employerid` (int, required), `multiOrg` (bit), `EmployerIds` (string, optional) | Interview status bars | `recruitmentController.js:769` |
| `GET` | `/recruitment/getCandidateCounts` | query `employeeid` (int, required), `employerid` (int, required), `multiOrg` (bit), `EmployerIds` (string, optional) | Candidate status bars | `recruitmentController.js:778` |
| `GET` | `/recruitment/getShortListCounts` | query `employeeid` (int, required), `employerid` (int, required), `multiOrg` (bit), `EmployerIds` (string, optional) | Shortlisting status bars | `recruitmentController.js:787` |
| `GET` | `/recruitment/AccessRightManagement` | query `roleId` (int, required), `employerId` (int, required), `UserId` (int, required) | Menu-tab rights (plus button on Candidate tab) | `recruitmentController.js:3150` |
| `GET` | `/recruitment/getDashboardPieChart` | query `employerId` (int, required), `businessUnitid` (int, optional), `recruitmentPhase` (string, required), `employeeId` (int, required), `multiOrg` (bit) | Source pie for the selected funnel phase | `recruitmentController.js:859` |
| `GET` | `/recruitment/getBUWiseRRS` | query `employerId` (int, required), `employeeId` (int, required), `withReportees` (int, optional), `multiOrg` (bit) | Funnel business-unit tree | `recruitmentController.js:1906` |
| `GET` | `/recruitment/getFunnelCandidateCounts` | query `employerId` (int, required), `businessUnitid` (int, optional), `employeeid` (int, required), `multiOrg` (bit), `fromDate` (datetime, optional), `toDate` (datetime, optional) | Funnel numbers | `recruitmentController.js:841` |
| `GET` | `/recruitment/getRRSJobPostingCard` | query `employeeId` (int, required), `employerId` (int, required), `rrsTitle` (string, optional), `rrsStatus` (string, this page `'Inprocess','Approved'`), `userRole` (string, required), `multiOrg` (bit) | JOB POSTING cards | `recruitmentController.js:1026` |
| `GET` | `/recruitment/getCandidateCountPerRRS` | query `recruiterId` (int, required), `employerid` (int, required), `employeeid` (int, required), `withReportees` (int, optional), `multiOrg` (bit) | Team card per-RRS stage counts | `recruitmentController.js:972` |
| `GET` | `/recruitment/getNewJoineeList` | query `employerid` (int, required), `monthDate` (datetime, required), `employeeId` (int, required), `multiOrg` (bit), `pageNumber` (int, optional), `pageSize` (int, this page 10) | New joinee list and monthly totals | `recruitmentController.js:2021` |
| `GET` | `/recruitment/getProcessStatusNew` | query `employerid` (int, required), `candidateid` (int, required), `SourceId` (optional), `shortListid` (optional), `mappingId` (int, required) | Milestone stage rows | `recruitmentController.js:3222` |
| `GET` | `/dashBoard/GetCTCAccessEmployeeData` | query `employerId` (int, required), `EmployeeAccessPermissionID` (int, optional), `employeeId` (int, required) | Whether the viewer may see CTC for the candidate’s BU | `dashboardController.js:3016` |
| `GET` | `/recruitment/getCandidateEmpHistory` | query `interviewId` (int, this page `0`), `candidateId` (int, required), `mappingId` (int, required) | HR candidate details used after search | `recruitmentController.js:561` |
| `POST` | `/recruitment/GetRRSClaimByEmployeeId` | body `EmployeeId` (int, required), `EmployerId` (int, required), `RequestPage` (string, required — view-initiate-hiring / schedule-interview / offer / joining constants) | Claim gates on milestone icons | `recruitmentController.js:3204` |
| `GET` | `/recruitment/GetCustomerManualApprovalSettings` | query `employerId` (int, required) | Manual vs workflow hiring approval | `recruitmentController.js:3186` |
| `GET` | `/recruitment/getCandidateCurrentStatus` | query `candidateID` (int, required), `employerID` (int, required) | Status used to decide rec-admin popup | `recruitmentController.js:3319` |
| `GET` | `/recruitment/getInitiateHiringComments` | query `candidateid` (int, required), `employerid` (int, required) | Hiring comments after search | `recruitmentController.js:1128` |
| `GET` | `/recruitment/getInterviewLevel` | query `employerId` (int, required) | Interview round labels on the bar | `recruitmentController.js:1333` |
| `GET` | `/recruitment/getRecruitmentAdminList` | query `employerId` (int, required), `IsActive` (optional, this page `null`). Query `EmployeeId` is ignored; the controller passes `null` | Who counts as recruitment admin | `recruitmentController.js:3597` |
| `GET` | `/recruitment/getRecruitmentAdminInitiateHiringApproval` | query `EmployerId` (int, required), `ManagerId` (int, required), `candidateID` (int, required), `candidateMappingId` (int, required), `EmployerIds` (optional) | Whether a hiring-admin notify was already sent | `recruitmentController.js:3759` |
| `POST` | `/recruitment/insertRecruitmentAdminNotifications` | body `RequestTransid` (int, candidate id), `RequestType` (`InitiateHiringApproval`), `ReferenceType` (`CandidateId`), `EmployerId`, `IsApproved` (false), `CreatedBy`, `mappingID` | Insert rec-admin notification | `recruitmentController.js:3625` |
| `GET` | `/recruitment/encryptvalue` | query `value` (string, required) — **.NET** `HRMS.WebAPI`, not Node | Encrypt id for sibling query string | `RecruitmentController.cs:551` |

`GET_JOINING_INTEMATION_STATUS` (`POST /preonboarding/getJoiningIntemationStatus` → `USP_RRS_GetCandidateJoiningIntimiationStatus`) is declared twice in the v1 block of `apiURLConstants.js` (lines 915 and 981; the later key wins, same path). **This page does not call it.** The method named `getJoiningIntemationStatus` in `candidateProcess.js` calls `getCandidateCurrentStatus` instead. `GET_CANDIDATE_CURRENT_STATUS` is also declared twice (lines 999 and 1011); both point at the same v1 path.

## Stored procedures & tables involved

> Live dashboard data is in core **`HRMS_PROD`** (`HRMS-DATABASE/HRMS`). There is no recruitment satellite database (`llm-wiki/architecture/module-catalog.md`). Count procedures share a multi-org pattern: read `TRRS_GRID_CONFIG` for grid `recruitmentDashboard_Grid`, then filter `TRRSDetails.EmployerId`. Recruiter / admin / PMO roles pass `withReportees` as null; other roles pass the logged-in employee id and the nested RRS procedure calls `Fn_DirectIndirectReportee`. RRS bar numbers come from `Sp_RRS_GetRRSDashboard` (`@IsStatusCount = 1`); `USP_RRS_GetRRSDashboard_Count` only shapes labels from `TRRSStatus` and `TCustomerSettings`.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TRRSDetails` | `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql` | Requisition (job opening). Nested RRS dashboard, funnel, pie, job-posting, and team procedures filter on it. No FK declared. | `llm-wiki/reference/tables/hrms.md` |
| `TRRSCandidate` | `…/TRRSCandidate.sql` | Candidate master. FK to `TRRSDetails`. | same |
| `TRRSCandidateMapping` | `…/TRRSCandidateMapping.sql` | Candidate ↔ RRS ↔ recruiter ↔ status. Search list and most counts. No FK declared. | same |
| `TRRSShortListCandidate` | `…/TRRSShortListCandidate.sql` | Shortlist row; source for the pie. No FK declared. | same |
| `TRRSCandidateInterview` | `…/TRRSCandidateInterview.sql` | Interview rounds. FK to `TRRSCandidate`. | same |
| `TRRSjobposting` | `…/TRRSjobposting.sql` | Published posting on an RRS. FK to `TRRSDetails`. | same |
| `TRRSStatus` | `…/TRRSStatus.sql` | Status labels/sequence for RRS, interview, and shortlisting dashboards. | same |
| `tref_candidate_status` | catalogued in wiki | Candidate / shortlist status hierarchy. Search list also reads `tref_candidate_status_custom`. | same |
| `Tcandidatesource` | `…/` | Source channel labels on the pie. | same |
| `TInterviewLevel` | `…/` | Round names on milestone and pie reject buckets. | same |
| `TRecruiter` | `…/TRecruiter.sql` | Recruiter master. No FK declared. | same |
| `TRecruiterEmployerMapping` | used by `Sp_GetRecruiterMstr` | Recruiter ↔ employer. | — |
| `TRRS_GRID_CONFIG` | catalogued in wiki | Saved multi-org list for `recruitmentDashboard_Grid`. | same |
| `TCustomerSettings` | catalogued in wiki | `IsManualApproval` changes RRS Pending labels in the count wrapper. | same |
| `TRecruitmentAdminMaster` | `…/TRecruitmentAdminMaster.sql` | Employees flagged as recruitment admins. | same |
| `TRecruitmentNotifications` | `…/TRecruitmentNotifications.sql` | Rec-admin notify write. No FK declared. | same |
| `TRecruitmentClaim` / `TRecruitmentClaim_ASSIGNMENT` | `HRMS-DATABASE/HRMS/DDL/64448/` | Milestone icon claims. No FK declared. Wiki catalogs `TRecruitmentClaim_Permission` only. | permission row in wiki |
| `TEmployee` / `TEmployeeInfo` / `TEmployerDetails` / `TOrgHierarchyDetails` / `TTitle` | core HR | Names, photos, BU, designation. | `llm-wiki/reference/tables/hrms.md` |
| `TRequestWorkflows` / `TWorkflowManagement` | read by `USP_GetProcessStatusNew` | Hiring / offer stage rows. Not written from this page. | `llm-wiki/domain/approval-workflow.md` |
| `TAttendanceTransaction` / `TLeaveRequestDays` | read by `SP_GET_GetNewJoineeListAndCount` | Attendance/leave on the joiner card. | same table wiki |
| `SP_AdminRM_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Org dropdown. | — |
| `Sp_GetRecruiterMstr` | same | Recruiter list. | — |
| `Sp_RRS_GetCandidateListRecruitmentDashboard` | same | Milestone search. | — |
| `USP_RRS_GetRRSDashboard_Count` | same | RRS bar labels. | — |
| `Sp_RRS_GetRRSDashboard` | same | Nested status counts for the RRS tab. | — |
| `USP_RRS_GetRecruiterInterviewDashboard_InterviewCount` | same | Interview bars. | — |
| `USP_RRS_CandidateStatusCount` | same | Candidate bars. | — |
| `USP_RRS_ShortListStatusCounts` | same | Shortlisting bars. | — |
| `SP_RRS_GetPieChartCount` | same | Source pie. | — |
| `SP_TS_GetBUWiseRRS` | same | Funnel BU tree. | — |
| `SP_RRS_GetRecruitmentCandidateCount` | same | Funnel counts. | — |
| `Sp_RRS_JobPostingCard` | same | JOB POSTING cards. | — |
| `SP_Get_RecruitmentTeamCard` | same | Team card. | — |
| `SP_GET_GetNewJoineeListAndCount` | same | New joiners (three recordsets). | — |
| `Sp_RRS_InsertMultiOrg` | same | UPSERT `TRRS_GRID_CONFIG`. | — |
| `USP_GetProcessStatusNew` | same | Milestone stages. | — |
| `Sp_RRS_InsertRecruitmentNotifications` | same | INSERT rec-admin notify. | — |
| `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` | same | Skip-workflow. | `llm-wiki/domain/approval-workflow.md` |
| `USP_MenuTabDetails` | same | Access-right tabs. | — |
| `USP_EmployeeAccessPermission_List` | same | CTC BU access. | — |
| `USP_Get_RRS_Claim_By_EmployeeID` | same | Claim gates. | — |
| `USP_GetCustomerManualApprovalSettings` | same | Manual hiring approval. | — |
| `USP_GetCandidateStatus` | same | Mapping status for rec-admin popup. | — |
| `Sp_RRS_GetHrCandidateDetails` | same | HR history after search. | — |
| `Sp_RRS_GetCandidateInitiateHiringComments` | same | Hiring comments. | — |
| `Sp_RRS_GetInterviewLevel` | same | Interview levels. | — |
| `Sp_AdminRM_GetRecruitmentAdminMaster` | same | Rec-admin master. | — |
| `SP_RRS_GetRecAdminInitiateHiringForApproval` | same | Already-sent notify check. | — |

## Table relationships

Declared FKs are taken from each table’s `CREATE TABLE` (same edges as `llm-wiki/reference/tables/hrms.md` “Depends on”). There is no recruitment domain `erDiagram` to reuse. Tables with no `FOREIGN KEY` are labelled as such. Only objects the dashboard procedures actually read or write are shown.

```mermaid
erDiagram
  TRRSDetails ||--o{ TRRSCandidate : "RRSId (FK_TRRSCandidate_rrsid)"
  TRRSDetails ||--o{ TRRSjobposting : "RRSId (FK_TRRSjobposting_rrsid)"
  TRRSCandidate ||--o{ TRRSCandidateInterview : "CandidateId (FK_TRRSCandidateInterview_Candidateid)"
  TRRSDetails ||--o{ TRRSCandidateMapping : "RRSID (no FK declared)"
  TRRSCandidate ||--o{ TRRSCandidateMapping : "CandidateID (no FK declared)"
  TRRSShortListCandidate ||--o{ TRRSCandidateMapping : "ShortlistID (no FK declared)"
  TRecruiter ||--o{ TRRSCandidateMapping : "RecruiterID (no FK declared)"
  TRRSShortListCandidate ||--o{ Tcandidatesource : "source (no FK declared)"
  TRRSCandidateInterview ||--o{ TInterviewLevel : "level (no FK declared)"
  TRRSCandidateMapping ||--o{ tref_candidate_status : "Statusid (no FK declared)"
  TRRSDetails ||--o{ TRRSStatus : "RRSStatus (no FK declared)"
  TRecruiter ||--o{ TRecruiterEmployerMapping : "RecruiterId (no FK declared)"
  TRecruiter ||--o{ TEmployee : "Employeeid (no FK declared)"
  TRecruitmentAdminMaster ||--o{ TEmployee : "EmployeeId (no FK declared)"
  TRecruitmentNotifications ||--o{ TRRSCandidateMapping : "CandidateMappingID (no FK declared)"
  TRRSCandidateMapping ||--o{ TRequestWorkflows : "CandidateMappingID (no FK declared)"
  TRRS_GRID_CONFIG ||--o{ TEmployee : "EmployeeID grid recruitmentDashboard_Grid (no FK declared)"
  TCustomerSettings ||--o{ TRRSDetails : "EmployerId IsManualApproval (no FK declared)"
```

## Known gaps

- **No SystemModel-2 page** for Recruitment Dashboard, and **no** `llm-wiki/domain` recruitment lifecycle page. `employee-lifecycle.md` stops at naming the RRS stage.
- **`d:\TDG HRMS DB\llm-wiki` is not in the database repo.** Wiki pages cited here were read from the Backstage mirror `apps/backstage/content/llm-wiki`.
- **SPA talks v1, not v2/v3.** Recruitment URLs inside the comment block of `apiURLConstants.js` (lines 3–568) are unused. `RecruitmentRoutes_V2.js` / `RecruitmentRoutes_V3.js` are not mounted in `routeIndex.js`.
- **Employee id is mixed.** Count, search, funnel, pie, team, joiner, and milestone GETs bind the query-string employee id. `getOrganizationList` and `getWorkFlowDetails` pass JWT `req.EID` into the DAL. In development, `Authorize` sets `req.EID = 1431`.
- **`getWorkFlowDetails` is the only dashboard route on this page with `assertEmployerAccess('employerId')`.** The other GETs in the table above use `Authorize` only.
- **`GetRecruitersList` ignores `isactive` and `employeeId`.** Only `@employerid` is bound to `Sp_GetRecruiterMstr`.
- **`INSERT_MULTIORG` v1 constant has no leading slash** (`recruitment/insertMultiOrg` at `apiURLConstants.js:798`). Axios resolves that against `API_URL`.
- **Multi-org change may not refresh widgets.** `organizations()` runs only on mount. `onSelectOrganization` only `history.push`es the same pathname and does not rewrite `employerIds`. The picker still writes `TRRS_GRID_CONFIG`.
- **Count card first paint waits on a second props update.** `dashboard.js` `componentDidMount` loads workflow skip flags and access rights only. The first `componentWillReceiveProps` skips `changeDashboard` because `isInitialLoad` is true; later prop updates (employer ids or recruiter flag) call it. Default type `'r'` then calls `getRRSStatus`.
- **`getJoiningIntemationStatus` is a misnamed wrapper** around `getCandidateCurrentStatus`. `USP_RRS_GetCandidateJoiningIntimiationStatus` is unused by this page.
- **`TeamRollRecruitmentTeamCard.js` is unimported.** **`UseRecruitmentDashboardPermission`** is a customer-setting toggle under DashBoard React; no `Recruitment_React` file reads it.
- **`DashboardTest_New.aspx` is an unused test shell** (same Vite entry, no route in `Areas/routes.js`).
- **JOB POSTING create/update** (`INSERT_JOB_POSTINGS`, `UPDATE_RRS_DETAILS`) lives on `JobPosting_New.aspx`, not on this menu item.
- **`TRRSCandidateMapping` has no declared FKs** despite being the join hub for search, counts, and milestone. `TRecruitmentClaim` and `TRecruitmentClaim_ASSIGNMENT` live under `DDL/64448/`, not `TABLES/`.

## Reference

Confidence is **medium**: the live page, v1 routes, controller `file:line` values, and named procedures were re-read on this pass, including the RRS-count wrapper’s nested `EXEC`. Interview, candidate, and shortlist count procedure bodies were not re-derived line by line. There is no domain `erDiagram` to reuse; relationships are declared FKs from DDL, with “no FK declared” where `CREATE TABLE` has none.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/RecruitmentDashboard_New.aspx` (+ `.cs`), `ViteManifestReader.cs`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Containers/dashboardContainer.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Components/Recruitment-Dashboard.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Components/dashboard.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Components/candidateProcess.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Components/recruitmentSource.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Components/jobPosting.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Components/recruitmentFunnel.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Components/recruitmentTeam.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Components/newJoinee.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/SharedComponent/UI/OrganizationMultiSelectDropDown/organizationMultiSelectDropDown.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/apiURLConstants.js`, `routeConstants.js`, `VaribaleConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`, `Routes/routeIndex.js`, `Routes/RecruitmentRoutes.js`, `Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/recruitmentController.js`, `dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/recruitmentDAL.js`, `dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Middlewares/authMiddleware.js`
- `HRMS.Shared/HRMS.WebAPI/Controllers/RecruitmentController.cs` (`encryptvalue`)
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`ActivityDescription.RecruitmentDashboard = 389`, no caller found)
- `docs/SystemModels/SystemModel-2` — no recruitment dashboard page
- v2/v3 twins (not the live SPA path): `RecruitmentRoutes_V2.js`, `RecruitmentRoutes_V3.js`, `recruitmentDAL_V2.js`, `recruitmentDAL_V3.js`

### TDG HRMS DB

- `llm-wiki/architecture/module-catalog.md` — core `HRMS` / `HRMS_PROD` (recruitment/RRS lives here, not a satellite). Read from the Backstage mirror; the database repo has no `llm-wiki` tree.
- `llm-wiki/reference/tables/hrms.md` — table catalog and declared-FK “Depends on” list
- `llm-wiki/domain/employee-lifecycle.md` — names recruitment as the candidate stage; RRS internals not extracted
- `llm-wiki/domain/approval-workflow.md` — generic `TRequestWorkflows` engine read by the milestone procedure, and `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle`
- `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql`, `TRRSCandidate.sql`, `TRRSCandidateMapping.sql`, `TRRSCandidateInterview.sql`, `TRRSjobposting.sql`, `TRecruiter.sql`, `TRecruitmentNotifications.sql`, `TRecruitmentAdminMaster.sql`
- `HRMS-DATABASE/HRMS/DDL/64448/TRecruitmentClaim-64448.sql`, `TRecruitmentClaim_ASSIGNMENT-64448.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_GetCandidateListRecruitmentDashboard.sql`, `USP_RRS_GetRRSDashboard_Count.sql`, `Sp_RRS_GetRRSDashboard.sql`, `USP_RRS_GetRecruiterInterviewDashboard_InterviewCount.sql`, `USP_RRS_CandidateStatusCount.sql`, `USP_RRS_ShortListStatusCounts.sql`, `SP_RRS_GetPieChartCount.sql`, `SP_RRS_GetRecruitmentCandidateCount.sql`, `SP_TS_GetBUWiseRRS.sql`, `Sp_RRS_JobPostingCard.sql`, `SP_Get_RecruitmentTeamCard.sql`, `SP_GET_GetNewJoineeListAndCount.sql`, `Sp_GetRecruiterMstr.sql`, `Sp_RRS_InsertMultiOrg.sql`, `USP_GetProcessStatusNew.sql`, `Sp_RRS_InsertRecruitmentNotifications.sql`
