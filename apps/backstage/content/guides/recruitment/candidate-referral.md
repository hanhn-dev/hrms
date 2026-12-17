---
confidence: medium
last-analyzed: 2026-12-16
menu: Recruitment
submenu: Candidate Referral
---

# Candidate Referral

## Overview

An employee opens **Recruitment → Candidate Referral** when they know someone who might fit an open role and want that person in the hiring pipeline without waiting for a recruiter to source them. The page is a two-column work surface: a searchable list of live internal / both job postings on the left, and a **Refer A Friend** form on the right. They can pick a posting (title, experience, skills, location, recruiter) or skip the posting and send a general referral with a preferred business unit and job title. Required fields are first name, last name, email, mobile, and a resume (`.doc` / `.docx` / `.pdf`). Uploading the resume copies it into the Candidate Referral and Candidate Shortlisting document folders and, when an organisation resume-parser key exists, fills the name / email / phone from the parsed file.

Submit does two writes in order. First the parsed resume is saved as a shortlist candidate in `Sourced` status (source channel **Employee Referral**). Then a job-referral row is inserted with `JobrefStatus = Referral`, linked to that shortlist id, and a `RRSCandidateReferral` email notification is queued. The right-hand **Your Referral(s)** list shows everyone this employee has already referred. The label is computed, not `JobrefStatus`: `Pending for Action`, ` In process` (leading space in the procedure), `Hired`, or `Rejected`.

**Who's involved:**

- **Employee** — default audience. Anyone with the menu can refer. A user whose `roleName` is `Employee` is sent here automatically when they open Recruitment Dashboard; they never see the recruiter dashboards. Separately, `sp_GetDynamicMenuItems` replaces the **Recruitment** parent URL with the Candidate Referral `NavigateURL` when `TUsers.RoleID = 4`.
- **Recruiter / recruitment team** — receive the queued notification. The posting card can also show a team mailbox from scheduler config `CandidateReferralPageEmail` / `TeamEmailID`.
- **Hiring manager, reporting manager, functional manager, initiator, or a named role** — resolved from `TWorkflowDetails.LevelNotifications` (`H`, `R`, `F`, `I`, `D`, or a role name). They are not a screen on this page; the procedure returns their employee ids and the mail row is what persists.
- There is **no** recruiter-only gate on the form. The global-access organisation list is fetched on load and then unused; the referral list is always the logged-in employee's own rows for their session employer.

`TDG HRMS DB` has no `llm-wiki` tree in this checkout. The backstage mirror has no recruitment lifecycle page. Table one-liners live in `llm-wiki/reference/tables/hrms.md`. Workflow-id lookup reuses `llm-wiki/domain/approval-workflow.md` (`SP_CM_GetWorkflowTreeXmlDetailsByPageTitle`). That page does not name the `RRSCandidateReferral` template. `llm-wiki/domain/employee-lifecycle.md` only names recruitment as the candidate stage before employment.

Sibling left-nav items **Sourcing Dashboard**, **Shortlisting Dashboard**, **RRS Dashboard**, and **Recruitment Dashboard** are separate menu pages. The WebForms `CandidateReferral.aspx` (edit / delete / export grid) is still on disk and is not this React menu shell. SourceCode has no `docs/SystemModels/SystemModel-2` page for this feature.

## Workflow

```mermaid
flowchart TD
  Nav["Recruitment left-nav Candidate Referral"] --> ASPX["CandidateReferral_New.aspx"]
  ASPX --> SPA["CandidateReferral React component"]

  EmpDash["Recruitment Dashboard when roleName is Employee"] --> ASPX

  SPA --> Org["GET /api/recruitment/getOrganizationList"]
  Org --> OrgSP["SP_AdminRM_GetGlobalAccessEmployerList"]
  OrgSP --> GridCfg[("TRRS_GRID_CONFIG")]

  SPA --> Key["GET /api/recruitment/getJobSchedulerConfigurations"]
  Key --> KeySP["SP_GetJobSchedulerConfigurations"]
  KeySP --> Sched[("TJobSchedulerConfiguration")]

  SPA --> List["GET /api/recruitment/getJobReferral"]
  List --> ListSP["Sp_RRS_Getjobreferral"]
  ListSP --> Ref[("TRRSjobreferral")]
  ListSP --> RRS[("TRRSDetails")]
  ListSP --> Map[("TRRSCandidateMapping")]
  ListSP --> Doc[("TDocumentPaths")]

  SPA --> Jobs["GET /api/recruitment/getJobPostings"]
  Jobs --> JobsSP["Sp_RRS_GetJobPosting"]
  JobsSP --> Post[("TRRSjobposting")]
  JobsSP --> RRS
  JobsSP --> Loc[("TLocation")]
  JobsSP --> Txn[("TRRStransactionDetails")]

  SPA --> Wf["GET /api/recruitment/getWorkFlowDetails"]
  Wf --> WfSP["SP_CM_GetWorkflowTreeXmlDetailsByPageTitle"]
  WfSP --> WfM[("TWorkflowManagement / TModulePages")]

  SPA --> Path["GET /api/recruitment/getDocumentPath"]
  Path --> PathSP["SP_CM_GetEmailTemplatesDocumentPath"]
  PathSP --> Doc

  SPA --> Src["GET /api/recruitment/getCandidateSources"]
  Src --> SrcSP["SP_RRS_GetCandidateSource"]
  SrcSP --> SrcT[("Tcandidatesource")]

  SPA --> Bu["GET /api/recruitment/getBusinessUnits"]
  Bu --> BuSP["SP_TS_GetAllBusinessUnit"]
  BuSP --> BuT[("TBusinessUnit")]

  SPA -->|"upload resume"| Up["POST /api/recruitment/upload"]
  Up --> Path
  SPA -->|"parse resume"| Rp["POST external /resumedata"]

  SPA -->|"submit"| Parse["POST WebAPI/api/recruitment/addCandidateWebApi"]
  Parse --> InsShort["Sp_RRS_InsertShortListCandidate"]
  InsShort --> Short[("TRRSShortListCandidate")]
  InsShort --> Map
  Parse --> Wf

  Parse --> InsRef["POST /api/recruitment/insertRRSJobReferral"]
  InsRef --> InsRefSP["Sp_InsertRRSjobreferral"]
  InsRefSP --> Ref
  InsRefSP --> Map
  InsRefSP --> Mail[("TEmailNotification")]
  InsRefSP --> WfD[("TWorkflowDetails")]
```

Open postings are always `PostingType` `Both` or `Internal` on a non-closed / non-cancelled RRS in the employee's root-employer group. `@PostingType` is ignored. The source id used on the shortlist row is `Tcandidatesource.SourceName = 'Employee Referral'`. Referral status on the list is `CandidateStatus` from `Sp_RRS_Getjobreferral`: `Pending for Action` when `Shortlistid` or `RRSId` is null, or when mapping `Statusid` is null; `Hired` when `Statusid = 28`; `Rejected` when `Statusid` is `19`, `14`, `5`, `25`, or `39`; otherwise the literal ` In process`.

## Request journey

The page loads lookups and the employee's existing referrals first, but the characteristic write is **submitting a referral**. That request starts with an employee filling the Refer A Friend form and ends with a `TRRSjobreferral` row plus a `Sourced` shortlist candidate and a pending email queue row.

```mermaid
sequenceDiagram
  autonumber
  actor Employee
  participant UI as CandidateReferral_New.aspx
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over Employee,DB: Start - employee submits Refer A Friend with a resume
  Employee->>UI: first name last name email phone resume and optional posting
  UI->>App: POST /api/recruitment/upload Candidate Referral and CandidateShortlisting
  opt OrganizationKey present
    UI->>App: POST external /resumedata
    App-->>UI: parsed PersonalInfo
  end
  UI->>App: POST WebAPI/api/recruitment/addCandidateWebApi
  App->>SP: Sp_RRS_InsertShortListCandidate
  SP->>DB: INSERT TRRSShortListCandidate status Sourced
  SP->>DB: INSERT TRRSCandidateMapping for the new Shortlistid
  App-->>UI: shortlist id
  UI->>App: POST /api/recruitment/insertRRSJobReferral
  App->>SP: Sp_InsertRRSjobreferral
  alt same RRS email phone and referrer already exist
    SP-->>App: ErrorCode 1
    App-->>UI: response still treated as success toast
  else new referral
    SP->>DB: INSERT TRRSjobreferral JobrefStatus Referral
    SP->>DB: UPDATE TRRSCandidateMapping recruiter when the RRS has one active recruiter
    SP->>DB: INSERT TEmailNotification RRSCandidateReferral Pending
    SP-->>App: ErrorCode 0 plus recipient employee ids
    App-->>UI: success toast and page reload
  end
  Note over Employee,DB: End - referral appears under Your Referral(s) as Pending for Action
```

A general referral (no posting chosen) sends `rRSId` / `rRSJobId` as null. Preferred BU and job title are only collected when no posting is selected; the BU dropdown stores `UnitName`, not `UnitId`. Resume parse is skipped when `ResumeParsingBulkUpload` / `OrganizationKey` is missing. Submit still reads `resumeData.PersonalInfo` and fails in that case before either write. `candidateDataSource` `CandidateReferralParsing` also suppresses `USP_RRS_InsertCandidateIfSkipWorkFlow` inside the shortlist procedure.

## Entry points

> `CandidateReferral_New.aspx` is the React shell this menu is built around. `TDynamicMenuHierarchy` lists menu id `71` (Candidate Referral) under parent `69` (Recruitment). `RouteConstants.CANDIDATE_REFERRAL` points at that page. The older WebForms `HRM/Recruitment/CandidateReferral.aspx` is still compiled. `Constants.URLs.URL_REFER_CANDIDATE` still points at it, and `ucViewJobPostings.ascx.cs` redirects there. No DML in this checkout updates `TMenuDetails.NavigateURL` for menu `71`. `sp_GetDynamicMenuItems` uses whatever `NavigateURL` is stored for the menu name `Candidate Referral` when role id `4` opens the Recruitment parent. Treat the WebForms page as a sibling, not as the React call chain below. SourceCode has no SystemModel-2 page that names a live entry point.

| UI page / route | Purpose |
|---|---|
| `/HRM/Recruitment_React/CandidateReferral_New.aspx` | Live Candidate Referral SPA. Stamps employee, employer, role, global-access, optional decrypted `candId`, email, and BU label into the page, then loads `BuildJS/recruitment.min.js`. The code-behind does not log activity. |
| `/HRM/Recruitment_React/RecruitmentDashboard_New.aspx` | When `roleName` is `Employee`, `DashboardContainer.redirectToreferral` replaces the dashboard iframe with Candidate Referral. Not this menu item. |
| `/HRM/Recruitment/CandidateReferral.aspx` | Legacy WebForms grid: insert / update / delete / export. Uses `CandidateReferralDBHelper` (Enterprise Library). Logs activity `CandidateReferral` (enum `395`). Not wired in the React router. |

`CandidateReferral_New.aspx.cs` only reads session values and decrypts optional query `candId`. Feature logic lives in `candidate-referral.js` and the Node / .NET APIs.

## Code → database call chain

The live SPA constants for this page are the `/recruitment/...` keys in `apiURLConstants.js` from line 569. The earlier `/v2/` and `/v3/` copies sit inside a block comment (lines 4–568) and are not live duplicates. `routeIndex.js` mounts only `RecruitmentRoutes.js` at `/recruitment`, and `app.js` mounts that router at `/api`, so the Node routes are `/api/recruitment/...`. Resume-parse insert uses the .NET Web API (`NET_API` already ends in `/api`), not Node. Node has no `addCandidateWebApi` route.

| Entry point | DAL / BLL method (`file:line`) | Stored procedure |
|---|---|---|
| Page load — organisation list (result unused for queries) | `GetOrganizationList` (`recruitmentController.js:235`, `recruitmentDAL.js:943`) | `SP_AdminRM_GetGlobalAccessEmployerList` |
| Page load — resume-parser organisation key | `GetJobSchedulerConfigurations` (`recruitmentController.js:1524`, `recruitmentDAL.js:4542`) | `SP_GetJobSchedulerConfigurations` |
| Page load — existing referrals | `GetJobReferral` (`recruitmentController.js:732`, `recruitmentDAL.js:2179`) | `Sp_RRS_Getjobreferral` |
| Page load — open postings | `GetJobPostings` (`recruitmentController.js:750`, `recruitmentDAL.js:2210`) | `Sp_RRS_GetJobPosting` |
| After postings — workflow id | `GetWorkFlowDetails` (`recruitmentController.js:224`, `recruitmentDAL.js:155`) | `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` |
| After workflow — document folders | `GetDocumentPath` (`recruitmentController.js:299`, `recruitmentDAL.js:1013`) | `SP_CM_GetEmailTemplatesDocumentPath` |
| After workflow — Employee Referral source id | `GetCandidateSources` (`recruitmentController.js:832`, `recruitmentDAL.js:2476`) | `SP_RRS_GetCandidateSource` |
| After orgs — preferred-BU dropdown | `GetBusinessUnits` (`recruitmentController.js:108`, `recruitmentDAL.js:126`) | `SP_TS_GetAllBusinessUnit` |
| Resume file copy | `UploadFile` (`recruitmentController.js:308`) | `SP_CM_GetEmailTemplatesDocumentPath` then filesystem write |
| Submit — create Sourced shortlist | `GenerateCompleteResumeDataAPI` → `insertCandidateDetailsBAL` → `insertCandidateDetails` (`RecruitmentController.cs:2659`, `AddCandidateParsing.cs:135`, `RecruitmentHelper.cs:645`, `AddCandidateParsingDAL.cs:19`) | `Sp_RRS_InsertShortListCandidate` (also `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` with page `ShortlistedCandidate`) |
| Submit — insert referral | `InsertRRSJobReferral` (`recruitmentController.js:759`, `recruitmentDAL.js:2230`) | `Sp_InsertRRSjobreferral` |

There is **no BLL layer** on the Node path. The WebForms code-behind calls `RecruitmentHelper` (`RecruitmentHelper.cs:197`), which calls `CandidateReferralDBHelper`. `Sp_AddResumeParsingInformation` is only called when `ResumeSource == "BULKUPLOAD"` and is not on this page's submit path. `IsParsingEntry` is passed as `true`, so the shortlist procedure inserts `TRRSCandidateMapping` even when the incoming shortlist id is `0`.

## API endpoints

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/recruitment/getOrganizationList` | query `employeeId` (sent; controller uses `req.EID`), `gridId` (this page omits the argument, so the URL sends `gridId=undefined`) | Organisations for global access. This page stores `allEmployersList` and does not pass it into later queries | `RecruitmentRoutes.js:22`, `recruitmentController.js:235`, `apiURLConstants.js:584` |
| `GET` | `/api/recruitment/getJobSchedulerConfigurations` | query `SchedulerName` (this page `ResumeParsingBulkUpload` then `CandidateReferralPageEmail`), `ConfigKey` (this page `null`), `Employerid`. Guarded by `assertEmployerAccess('Employerid')` | `OrganizationKey` for the external parser; `TeamEmailID` for the posting mailto | `RecruitmentRoutes.js:136`, `recruitmentController.js:1524` |
| `GET` | `/api/recruitment/getJobReferral` | query `employeeId` (int, required on this page), `employerId` (int, required) | **Your Referral(s)** list for the logged-in referrer | `RecruitmentRoutes.js:64`, `recruitmentController.js:732` |
| `GET` | `/api/recruitment/getJobPostings` | query `employerId` (this page sends **employee id** in that name), `postingType` (this page `Both,Internal`) | Open internal / both postings. DAL binds the first value as SP `@EmployeeId` | `RecruitmentRoutes.js:66`, `recruitmentController.js:750` |
| `GET` | `/api/recruitment/getWorkFlowDetails` | query `employerId`, `pageTitle` (this page `RRSCANDIDATEREFERRAL`), `employeeId` (sent). When the query is present and not `null`, the controller passes `req.EID`, not the query value. Guarded by `assertEmployerAccess('employerId')` | Workflow id stored on the referral payload | `RecruitmentRoutes.js:21`, `recruitmentController.js:224` |
| `GET` | `/api/recruitment/getDocumentPath` | query `documentType` (`Candidate Referral` then `CandidateShortlisting`) | Root folders for upload and stored resume path | `RecruitmentRoutes.js:29`, `recruitmentController.js:299` |
| `GET` | `/api/recruitment/getCandidateSources` | query `employerId` (this page only). Signature also has `multiOrg`, `employeeid`, `gridId` | Resolve `sourceid` where `sourcename` is `Employee Referral` | `RecruitmentRoutes.js:75`, `recruitmentController.js:832` |
| `GET` | `/api/recruitment/getBusinessUnits` | query `employerid` (int, required). Uses `guards` not `Authorize` | Preferred BU options when no posting is selected | `RecruitmentRoutes.js:17`, `recruitmentController.js:108` |
| `POST` | `/api/recruitment/upload` | query `documentType`, `rrsid`, `employer`; multipart field `filetoupload` | Copy resume onto disk under the document-type folder | `RecruitmentRoutes.js:30`, `recruitmentController.js:308` |
| `POST` | `{RP_API_URL}/resumedata` | multipart `resumeName`, `overwriteResume`; header `skey` = `OrganizationKey` | External resume parse. Not an HRMS stored procedure | `apiHelper.js:203`, `candidate-referral.js:504` |
| `POST` | `api/recruitment/addCandidateWebApi` | body `record` (parsed resume JSON), `createdBy`, `employerId`, `shortlistID` (`0`), `resumePath`, `recruiterID` (`0`), `sourceId`, `rrsId`, `candidateDataSource` (`CandidateReferralParsing`). .NET Web API via `APIHelper.postNetApi`. SPA path is `/recruitment/addCandidateWebApi` on a `NET_API` base that already ends in `/api` | Insert Sourced shortlist + mapping; returns shortlist id string | `HRMS.WebAPI/Controllers/RecruitmentController.cs:2658` |
| `POST` | `/api/recruitment/insertRRSJobReferral` | body `getJobPostingsObj` fields (`rRSId`, `rRSJobId`, names, email, phone, `uploadResume`, `referredby`, `createdBy`, `empId`, `workflowId`, `employerId`, `preferredBU`, `preferredDesignation`, `shortlistID`, `requestType` `RRSCANDIDATEREFERRAL`) | Insert `TRRSjobreferral` and queue email | `RecruitmentRoutes.js:67`, `recruitmentController.js:759`, `VaribaleConstants.js:700` |

This feature has both Node recruitment routes and one .NET Web API POST. There are no PageMethods on the React shell.

## Stored procedures & tables involved

> Live referral rows are in core **`HRMS`**. `Sp_RRS_Getjobreferral` / `Sp_InsertRRSjobreferral` read and write `TRRSjobreferral`. The React submit path also creates the shortlist via `Sp_RRS_InsertShortListCandidate` before the referral insert. Update / delete procedures exist for the WebForms sibling only. Table meanings reuse `llm-wiki/reference/tables/hrms.md` (backstage mirror; the DB repo has no `llm-wiki` folder here). Workflow lookup reuses `llm-wiki/domain/approval-workflow.md`.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TRRSjobreferral` | `HRMS-DATABASE/HRMS/TABLES/TRRSjobreferral.sql` | Employee referral row. PK `RRSreferralid`. Declared FK `FK_TRRSjobreferral_rrsid` | `llm-wiki/reference/tables/hrms.md` |
| `TRRSShortListCandidate` | `HRMS-DATABASE/HRMS/TABLES/TRRSShortListCandidate.sql` | Sourced candidate created on submit. PK only; no FK declared | `llm-wiki/reference/tables/hrms.md` |
| `TRRSCandidateMapping` | `HRMS-DATABASE/HRMS/TABLES/TRRSCandidateMapping.sql` | Mapping inserted with the shortlist (`IsParsingEntry = 1`); recruiter id may be updated when the RRS has one active recruiter. `Statusid` drives the list's `CandidateStatus`. No FK declared | `llm-wiki/reference/tables/hrms.md` |
| `TRRSDetails` | `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql` | Requisition joined for title / number / hiring manager | `llm-wiki/reference/tables/hrms.md` |
| `TRRSjobposting` | `HRMS-DATABASE/HRMS/TABLES/TRRSjobposting.sql` | Open posting cards. Declared FK `FK_TRRSjobposting_rrsid` | `llm-wiki/reference/tables/hrms.md` |
| `TRRStransactionDetails` | catalogued in wiki | Active recruiter on a posting / RRS | `llm-wiki/reference/tables/hrms.md` |
| `Tcandidatesource` | `HRMS-DATABASE/HRMS/TABLES/Tcandidatesource.sql` | Source master; this page looks up `Employee Referral` | `llm-wiki/reference/tables/hrms.md` |
| `TDocumentPaths` | catalogued in wiki | Folders for `Candidate Referral` and `CandidateShortlisting` | `llm-wiki/reference/tables/hrms.md` |
| `TEmailNotification` | catalogued in wiki | Queued row `TemplateName` `RRSCandidateReferral`, `TransId` = shortlist id, `ActionName` `Notification`, `STATUS` `Pending` | `llm-wiki/reference/tables/hrms.md` |
| `TWorkflowManagement` / `TWorkflowDetails` / `TModulePages` | catalogued in wiki | Page title `RRSCANDIDATEREFERRAL` for the referral workflow id; shortlist insert looks up `ShortlistedCandidate`. Notification-only on this insert | `llm-wiki/domain/approval-workflow.md` |
| `TJobSchedulerConfiguration` | catalogued in wiki | `ResumeParsingBulkUpload` / `OrganizationKey`; `CandidateReferralPageEmail` / `TeamEmailID` | `llm-wiki/reference/tables/hrms.md` |
| `TEmployee` / `TEmployerDetails` / `TLocation` | catalogued in wiki | Referrer name, root-employer posting scope, job location label | `llm-wiki/reference/tables/hrms.md` |
| `Sp_RRS_Getjobreferral` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_Getjobreferral.sql` | Referrer's non-deleted rows plus computed `CandidateStatus` | — |
| `Sp_InsertRRSjobreferral` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertRRSjobreferral.sql` | Duplicate check, insert, optional mapping recruiter update, email queue, then a recipient select | — |
| `Sp_RRS_GetJobPosting` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_GetJobPosting.sql` | Internal / both postings for the employee's root employer | — |
| `Sp_RRS_InsertShortListCandidate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertShortListCandidate.sql` | Insert Sourced shortlist and mapping. Also writes education, skill, employment, and related child rows when the parsed payload has them. Does not run skip-workflow when `CandidateDataSource` is `CandidateReferralParsing` | — |
| `SP_RRS_GetCandidateSource` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetCandidateSource.sql` | Source dropdown | — |
| `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetWorkflowTreeXmlDetailsByPageTitle.sql` | Workflow id by page title | `llm-wiki/domain/approval-workflow.md` |
| `SP_CM_GetEmailTemplatesDocumentPath` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetEmailTemplatesDocumentPath.sql` | Document folder by type | — |
| `SP_GetJobSchedulerConfigurations` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetJobSchedulerConfigurations.sql` | Parser key and team email | — |
| `SP_AdminRM_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminRM_GetGlobalAccessEmployerList.sql` | Org list | — |
| `SP_TS_GetAllBusinessUnit` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_TS_GetAllBusinessUnit.sql` | Preferred BU list | — |
| `Vw_RRSCandidateReferral` / `usp_Vw_RRSCandidateReferral` | `HRMS-DATABASE/HRMS/VIEWS/Vw_RRSCandidateReferral.sql` / `STOREPROCEDURE/usp_Vw_RRSCandidateReferral.sql` | Email merge view keyed by shortlist `Transid`. Used by the mail engine, not by this SPA | — |
| `Sp_UpdateRRSjobreferral` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_UpdateRRSjobreferral.sql` | WebForms update only | — |
| `Sp_DeleteRRSjobreferral` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_DeleteRRSjobreferral.sql` | WebForms soft-delete (`IsDeleted = 'N'` flipped to `Y`) only | — |
| `Sp_UpdateRRSjobreferralStatus` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_UpdateRRSjobreferralStatus.sql` | WebForms assign path via `CandidateReferralDBHelper.TagCandidateDetails`. Sets `JobrefStatus = Assigned`. Sibling `Sp_RRS_UpdatejobreferralStatus` does the same write and is not called by this helper | — |

## Table relationships

The project does not have a referral-feature ER diagram to reuse, so this diagram is derived from `llm-wiki/reference/tables/hrms.md` plus the procedure scripts and table DDL. Where the catalog or DDL does not declare a foreign key, the relationship is labelled as such.

```mermaid
erDiagram
  TRRSDetails ||--o{ TRRSjobreferral : "RRSId (FK_TRRSjobreferral_rrsid)"
  TRRSDetails ||--o{ TRRSjobposting : "RRSId (FK_TRRSjobposting_rrsid)"
  TRRSDetails ||--o{ TRRSCandidateMapping : "RRSID (no FK declared)"
  TRRSDetails ||--o{ TRRStransactionDetails : "RRSId (no FK declared here)"
  TRRSjobposting ||--o{ TRRSjobreferral : "RRSjobId (no FK declared)"
  TRRSShortListCandidate ||--o{ TRRSjobreferral : "ShortlistID (no FK declared)"
  TRRSShortListCandidate ||--o{ TRRSCandidateMapping : "ShortlistID (no FK declared)"
  Tcandidatesource ||--o{ TRRSShortListCandidate : "Source (no FK declared)"
  TEmployee ||--o{ TRRSjobreferral : "Referredby (no FK declared)"
  TLocation ||--o{ TRRSjobposting : "JobLocation (no FK declared)"
  TEmailNotification }o--|| TRRSShortListCandidate : "TransId = Shortlistid (no FK declared)"
```

## Known gaps

- There is **no** recruitment-specific canonical domain page in `llm-wiki/domain/`, and SourceCode `docs/SystemModels/SystemModel-2` is not present for this feature. Behaviour above is from SourceCode + procedure scripts. `llm-wiki/domain/employee-lifecycle.md` only names recruitment as the candidate stage before employment. `TDG HRMS DB` has no `llm-wiki` folder in this checkout; citations are the backstage mirror.
- Live `TMenuDetails.NavigateURL` for menu `71` was not read from a database. Shared constant `URL_REFER_CANDIDATE` still points at `~/HRM/Recruitment/CandidateReferral.aspx`. The React router and `RouteConstants.CANDIDATE_REFERRAL` point at `CandidateReferral_New.aspx`. `sp_GetDynamicMenuItems` takes `TOP 1` `NavigateURL` where `MenuName = 'Candidate Referral'` with no employer filter.
- WebForms `CandidateReferral.aspx` still supports edit, multi-select delete, and grid export through `Sp_UpdateRRSjobreferral` / `Sp_DeleteRRSjobreferral`. The React page has no update or delete. That page is also the only one that calls `LogActivity` for enum `395`.
- `TagCandidateDetails` executes `Sp_UpdateRRSjobreferralStatus`, which sets `JobrefStatus = 'Assigned'`. `Sp_RRS_UpdatejobreferralStatus` is a second script with the same assignment and is not called by that helper. `Sp_RRS_GetJobRefDashboard` and `Sp_GetRrsJobRefDashboard` are on disk. The React Candidate Referral page does not call them.
- `submitReferralApi` sets `shortlistID` on state and immediately posts `this.state.referralObject`, so the insert can run with `shortlistID` still `0`. The DAL turns `0` into SQL `null`, so `TRRSjobreferral.ShortlistID` and `TEmailNotification.TransId` can both be null even after a shortlist row was created. The list then shows `Pending for Action` because `Shortlistid` is null.
- Submit always reads `this.state.resumeData.PersonalInfo`. If `OrganizationKey` is missing, parse is skipped and submit throws before the referral insert (`Failed to Parse File.`).
- `Sp_InsertRRSjobreferral` returns `ErrorCode` `1` on duplicate (same RRS + email + phone + `@Referredby`, `IsDeleted = 'N'`). The SPA toasts success whenever the HTTP call returns a body and does not read `ErrorCode`.
- The duplicate check compares `Referredby` to `@Referredby`, but the insert writes `Referredby` from `@Empid`. The React payload sets both to the same employee id. `SourceId` is not a column in this insert.
- Sourcing Dashboard labels a row **Candidate Referral** when a `TRRSjobreferral` exists (`Sp_GET_TRRSCandidateSourcing`). This page's shortlist source lookup is `Employee Referral`, not `Candidate Referral`.
- `GET_JOB_POSTINGS` query parameter is named `employerId` but this page passes **employee id**, and the DAL binds it to `Sp_RRS_GetJobPosting.@EmployeeId`. That matches the procedure. `@PostingType` is `VARCHAR(10)` while the page sends `Both,Internal`; the procedure ignores `@PostingType` and hard-filters `Both` / `Internal`.
- `organizations()` loads `allEmployersList` and never uses it. `getJobReferral` always passes session `employerId`. `GetOrganizationList` ignores the SPA's `employeeId` query and uses `req.EID`. The URL still includes `gridId=undefined`, and the DAL OR-condition passes that string through as `GridId`.
- `GetWorkFlowDetails` uses `req.EID` whenever query `employeeId` is present. It passes `null` only when the query is missing or the string `null`.
- `saveDetailsToShortlisting` builds `ISCandidateReferral` / `JSMResumeParser` for a Node save-candidate body that this page never posts. Live submit is `addCandidateWebApi` only.
- `Vw_RRSCandidateReferral` is keyed by shortlist id (`Transid`). The insert queues `TEmailNotification.TransId` as `@ShortlistID`, which matches the view, not `RRSreferralid`. The procedure's second result set uses the new `RRSreferralid` as `TransId` for recipient employee ids and does not insert an approval row.
- `routeIndex.js` mounts only `RecruitmentRoutes.js` at `/recruitment`. `RecruitmentRoutes_V2.js` / `RecruitmentRoutes_V3.js` exist on disk and are not required by `routeIndex.js`.
- `GetCandidateReferralInfo` in `CandidateReferralDBHelper.cs` calls `Sp_RRS_Getjobreferral` with `@RRSreferralid`. The live procedure signature is `@employerId`, `@employeeId` only.
- `Sp_RRS_InsertShortListCandidate` will set `RRSId` on an existing referral whose `ShortlistID` matches and whose `RRSId` is null. This page inserts the referral after the shortlist, so that back-fill does not see the new referral row.

## Reference

Confidence is **medium**: the live React page was traced to v1 DAL `file:line` and named procedures, plus the .NET resume-parse insert. Declared FKs come from table DDL (`FK_TRRSjobreferral_rrsid`, `FK_TRRSjobposting_rrsid`). There is no domain `erDiagram` to reuse. Confidence is not high because live menu `NavigateURL` was not queried, the WebForms sibling is still present, and submit has a shortlist-id state race.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/CandidateReferral_New.aspx`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/CandidateReferral_New.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/apiHelper.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/VaribaleConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Candidate/Containers/candidateReferralContainer.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Candidate/Components/candidate-referral.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Dashboard/Containers/dashboardContainer.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment/CandidateReferral.aspx`
- `HRMS.Web/HRMS.Web/HRM/Recruitment/CandidateReferral.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Recruitment/ucViewJobPostings.ascx.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/recruitmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/recruitmentDAL.js`
- `HRMS.Shared/HRMS.WebAPI/Controllers/RecruitmentController.cs`
- `HRMS.Shared/HRMS.Common/AddCandidateParsing.cs`
- `HRMS.Shared/HRMS.BusinessLayer/RecruitmentHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/AddCandidateParsingDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/CandidateReferralDBHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Constants.cs`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (backstage mirror)
- `llm-wiki/domain/employee-lifecycle.md` (backstage mirror)
- `llm-wiki/domain/approval-workflow.md` (backstage mirror)
- `HRMS-DATABASE/HRMS/TABLES/TRRSjobreferral.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSjobposting.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSShortListCandidate.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSCandidateMapping.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_Getjobreferral.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertRRSjobreferral.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_GetJobPosting.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertShortListCandidate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_UpdateRRSjobreferral.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_DeleteRRSjobreferral.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_UpdateRRSjobreferralStatus.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_UpdatejobreferralStatus.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetDynamicMenuItems.sql`
- `HRMS-DATABASE/HRMS/VIEWS/Vw_RRSCandidateReferral.sql`
- `HRMS-DATABASE/HRMS/DML/DML TMenuDetails Notifications under Recruitment.sql`
