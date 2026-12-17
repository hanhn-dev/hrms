---
confidence: medium
last-analyzed: 2026-12-16
menu: Recruitment
submenu: Sourcing Dashboard
---

# Sourcing Dashboard

## Overview

A recruiter opens **Recruitment → Sourcing Dashboard** to capture people who are not yet a full candidate profile. The screen is a working grid. They filter by source channel and a date window (the date pickers are set to the last 30 days), add a row inline, import an Excel file, or open the full Add Candidate form. Each saved row is a first name, last name, email, phone, source, and an optional requisition (RRS). Saving it inserts a shortlist row with status `Sourced` and a mapping row for that shortlist. RRS is not required on this grid; a blank RRS is stored as it was sent, not rewritten to id `0`.

The grid only lists people still in sourcing: status `Sourced`, `Pending` (shown as `InProcess`), or `Dropped`, and only rows whose `IsDuplicate` flag is null. Rows the get procedure counts as duplicates are removed from the grid and shown as a badge. That badge opens Duplicate Candidate. Clicking a name encrypts the shortlist id and opens Add Candidate so the rest of the profile can be filled in. A right-side drawer on a row is the conversation, attachment, and milestone panel for that shortlist id.

**Who is involved:**

- **Recruiter** — the usual user. Adds rows, imports Excel, opens Add Candidate, and uses the drawer. The bulk-upload EXE menu item appears only when the page has marked them a recruiter and job-scheduler config `ResumeParsingBulkUpload` has both `OrganizationKey` and `DownloadDRPExe`.
- **Recruitment admin** — same grid, plus an **Add Candidate Config** button that leaves this menu for the admin Excel-config page. The role name `recruitmentadmin` also counts as a recruiter for the EXE menu.
- **Anyone who can open the menu** — inline add, Excel import, and search are not hidden by role in this component. A hiring-manager role only sets an `isHiringMGR` flag that the render does not read.
- **Global-access user** (`IsGlobalAccess = Y`) — organisation multi-select. Saving it stores the employer list under grid id `recruitmentDashboard_Grid` (shared with the other recruitment dashboards). The sourced-candidate query then passes those employer ids.

There is no `llm-wiki/domain` lifecycle page for sourcing. Table one-liners live in `llm-wiki/reference/tables/hrms.md`. That catalog still describes `TRRSCandidateSourcing` as the lead table. The live get and insert procedures read and write `TRRSShortListCandidate` and `TRRSCandidateMapping`. The insert into `TRRSCandidateSourcing` inside `Sp_TRRSCandidateSourcingInsert` is commented out. `llm-wiki/domain/employee-lifecycle.md` only names recruitment as the stage before employment.

Sibling left-nav items **Recruitment Dashboard**, **RRS Dashboard**, **Shortlisting Dashboard**, **Interview Dashboard**, and **Candidate Dashboard** are separate menu pages (`Tmenudetails DML.sql`: Recruitment node `69`, Sourcing Dashboard node `76`). Add Candidate, Duplicate Candidate, Recruiter Excel, and Admin Excel Config are pages this screen navigates to. They are not this menu item.

## Workflow

```mermaid
flowchart TD
  Nav["Recruitment left-nav Sourcing Dashboard"] --> ASPX["SourcingDashboard.aspx"]
  ASPX --> SPA["CandidateSourcing React component"]

  SPA --> Rec["GET /recruitment/getRecruitersList"]
  Rec --> RecSP["Sp_GetRecruiterMstr"]
  RecSP --> RecT[("TRecruiter")]

  SPA --> Sched["GET /recruitment/getJobSchedulerConfigurations"]
  Sched --> SchedSP["SP_GetJobSchedulerConfigurations"]
  SchedSP --> SchedT[("TJobSchedulerConfiguration")]

  SPA --> Excel["GET /recruitment/getExcelConfigList"]
  Excel --> ExcelSP["SP_RRS_GetExcelConfigList"]
  ExcelSP --> ExcelT[("tref_rrs_excelConfig / tref_rrs_excelConfig_custom")]

  SPA --> Src["GET /recruitment/getCandidateSources"]
  Src --> SrcSP["SP_RRS_GetCandidateSource"]
  SrcSP --> SrcT[("Tcandidatesource")]

  SPA --> Grid["GET /recruitment/getSourcedCandidate"]
  Grid --> GridSP["Sp_GET_TRRSCandidateSourcing"]
  GridSP --> Short[("TRRSShortListCandidate")]
  GridSP --> Map[("TRRSCandidateMapping")]
  GridSP --> RRS[("TRRSDetails")]
  GridSP --> Ref[("TRRSjobreferral")]
  GridSP --> Claim["USP_Get_RecruitmentClaim_By_EmployeeID"]

  SPA --> RrsList["GET /recruitment/getRRSList"]
  RrsList --> RrsSP["Sp_RRS_DetailsSearchByRecruiters"]
  RrsSP --> RRS
  RrsSP --> Txn[("TRRStransactionDetails")]

  SPA -->|"global access org picker"| Org["GET /recruitment/getOrganizationList"]
  Org --> OrgSP["SP_AdminRM_GetGlobalAccessEmployerList"]
  OrgSP --> GridCfg[("TRRS_GRID_CONFIG")]
  Org -->|"save selection"| SaveOrg["POST /recruitment/insertMultiOrg"]
  SaveOrg --> SaveOrgSP["Sp_RRS_InsertMultiOrg"]
  SaveOrgSP --> GridCfg

  Grid -->|"inline save or Excel import"| Ins["POST /recruitment/insertSourceCandidate"]
  Ins --> InsSP["Sp_TRRSCandidateSourcingInsert"]
  InsSP --> Short
  InsSP --> Map
  InsSP --> DupFn["Fn_CheckDuplicateCandidate"]

  Grid -->|"click candidate name"| Enc["GET api/recruitment/encryptvalue"]
  Enc --> AddCand["AddCandidate_New.aspx"]

  Grid -->|"open row drawer"| Cmt["GET /recruitment/getCandidateComments"]
  Cmt --> CmtSP["Sp_RRS_GetCandidateComment"]
  CmtSP --> CmtT[("tRRSCandidateComments")]
  Cmt -->|"post comment"| AddCmt["POST /recruitment/insertCandidateComments"]
  AddCmt --> AddCmtSP["Sp_RRS_InsertCandidateComment"]
  AddCmtSP --> CmtT
  Grid -->|"same drawer open"| Att["GET /recruitment/getCandidateAttachments"]
  Att --> AttSP["usp_GetDocumentPathCandidate"]
  Grid -->|"same drawer open"| Mile["GET /recruitment/getProcessStatus"]
  Mile --> MileSP["USP_GetCandidateProcessStatus_MileStone"]
```

The grid query also returns a second result set `DuplicateCount`. It deletes `IsDuplicate = 1` from the working set before the grid select, and the inner filter also keeps only `IsDuplicate IS NULL`. Source filter options come from `Tcandidatesource`. A row in `TRRSjobreferral` is labelled **Candidate Referral** regardless of the stored source id.

The drawer also calls `GET /dashBoard/GetCTCAccessEmployeeData` (`USP_EmployeeAccessPermission_List`). That hop is on the dashboard API, not the recruitment router, so it is left off the flowchart and listed in the call chain.

## Request journey

Lookups load first. The write that defines this screen is **saving a sourced candidate** (one inline grid row or a validated Excel import). It starts when a user enters name, email, phone, and source, and it ends as a `TRRSShortListCandidate` row plus a `TRRSCandidateMapping` row. An email that already exists on a shortlist for that employer is still inserted, flagged duplicate, and also returned in the failed-candidate set.

```mermaid
sequenceDiagram
  autonumber
  actor Recruiter
  participant UI as SourcingDashboard.aspx
  participant App as Recruitment API
  participant SP as Stored procedure
  participant DB as Database

  Note over Recruiter,DB: Start - recruiter saves a sourced candidate on the grid
  Recruiter->>UI: fill first name last name email phone source and optional RRS
  UI->>App: POST /recruitment/insertSourceCandidate
  App->>SP: Sp_TRRSCandidateSourcingInsert
  SP->>DB: lookup TRecruiter for CreatedBy
  SP->>DB: INSERT TRRSShortListCandidate status Sourced
  SP->>DB: INSERT TRRSCandidateMapping for the new Shortlistid
  alt email already on a shortlist for this employer
    SP->>DB: set IsDuplicate on rows with that email
    SP-->>App: failed-candidate rows plus SuccessCandidates
    App-->>UI: duplicate popup and refreshed grid
  else new email
    SP-->>App: SuccessCandidates count
    App-->>UI: success toast and refreshed grid
  end
  Note over Recruiter,DB: End - row is Sourced on the grid or hidden as a duplicate
```

Excel import uses the same POST after the browser parses the workbook. Client-side checks (valid RRS number, valid source name, required columns, in-file email/phone duplicates) run before the API call. Emails already on `TRRSShortListCandidate` for that employer still go through the procedure and come back in the failed-candidate set.

## Entry points

> `SourcingDashboard.aspx` is the live Recruitment → Sourcing Dashboard shell. Menu seed XML puts it at node `76` under Recruitment node `69` (`HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql`). There is no older WebForms sibling for this menu item. `routes.js` mounts `SourcingDashboardContainer` at `RouteConstants.SOURCING_DASHBOARD`. SourceCode `docs/SystemModels/SystemModel-2` has no Sourcing workflow page in this checkout. The TDG HRMS DB checkout has no `llm-wiki` folder; table catalog text below was read from the Backstage mirror of that wiki.

| UI page / route | Purpose |
|---|---|
| `/HRM/Recruitment_React/SourcingDashboard.aspx` | Main Sourcing Dashboard. Stamps employee, employer, role, global-access, optional decrypted `candId`, email, and BU label into hidden fields, then loads the Vite bundle from `BuildJS/` via `ViteManifestReader.GetEntryFileName()`. The code-behind does not call the activity enum `SourcingDashboard` (`391`). |
| `/HRM/Recruitment_React/AddCandidate_New.aspx` | Opened from **Add New Candidate** (`IsNew=true`) or from a grid name click (`ShortlistingId` encrypted, plus `employer`, `source`, `return=SourcingDashboard`). `RouteConstants.ADD_CANDIDATE`. Not this menu item. `AddCandidate.aspx` is the unused `ADD_CANDIDATE_OLD` constant. |
| `/HRM/Recruitment_React/DuplicateCandidate.aspx` | Opened from the duplicate-count badge (`return=SourcingDashboard`). |
| `/HRM/Recruitment_React/RecruiterExcel.aspx` | **Manage RRS Pipeline**, shown when `getExcelConfigList` returns rows (`RefPageId` 1). |
| `/HRM/Recruitment_React/AdminExcelConfig.aspx` | **Add Candidate Config**, shown only when `roleName` is `recruitmentadmin`. |
| `RightPanel` modal | Conversation, attachment, and milestone drawer for one `ShortListId`. Shared recruitment drawer, not a separate route. This page passes `CandidateId` and `SourceId` null. |

`SourcingDashboard.aspx.cs` only reads session values and decrypts optional query `candId`. Feature logic lives in `sourcing.js` and the Node recruitment API. Encrypt for navigation uses the .NET Web API, not the Node app.

## Code → database call chain

The live SPA constants for this page resolve to `/recruitment/...` routes. Older `/v2/recruitment/...` and `/v3/recruitment/...` keys sit earlier in `apiURLConstants.js`. Duplicate keys later in the file make the plain `/recruitment/...` versions the ones this bundle uses. `routeIndex.js` mounts only `RecruitmentRoutes.js` at `/recruitment` and `DashBoardRoutes.js` at `/dashBoard`.

| Entry point | DAL / BLL method (`file:line`) | Stored procedure |
|---|---|---|
| Page load — is the user an active recruiter | `GetRecruitersList` (`recruitmentController.js:805`, `recruitmentDAL.js:2396`) | `Sp_GetRecruiterMstr` |
| Page load — bulk-upload EXE / org key flags | `GetJobSchedulerConfigurations` (`recruitmentController.js:1524`, `recruitmentDAL.js:4542`) | `SP_GetJobSchedulerConfigurations` |
| Page load — Excel column config presence | `GetExcelConfigList` (`recruitmentController.js:2642`, `recruitmentDAL.js:6882`) | `SP_RRS_GetExcelConfigList` |
| Page load — source dropdown | `GetCandidateSources` (`recruitmentController.js:832`, `recruitmentDAL.js:2476`) | `SP_RRS_GetCandidateSource` |
| Page load / search — main sourcing grid | `GetSourcedCandidate` (`recruitmentController.js:1915`, `recruitmentDAL.js:5349`) | `Sp_GET_TRRSCandidateSourcing` (also `USP_Get_RecruitmentClaim_By_EmployeeID`) |
| After grid load — RRS dropdown | `GetRRSList` (`recruitmentController.js:714`, `recruitmentDAL.js:2075`) | `Sp_RRS_DetailsSearchByRecruiters` |
| Employer ids for the grid, and the org picker | `GetOrganizationList` (`recruitmentController.js:235`, `recruitmentDAL.js:943`) | `SP_AdminRM_GetGlobalAccessEmployerList` |
| Save organisation selection | `InsertMultiOrg` (`recruitmentController.js:2461`, `recruitmentDAL.js:6488`) | `Sp_RRS_InsertMultiOrg` |
| Inline save or Excel import | `InsertSourceCandidate` (`recruitmentController.js:1929`, `recruitmentDAL.js:5399`) | `Sp_TRRSCandidateSourcingInsert` (also `Fn_CheckDuplicateCandidate`) |
| Click candidate name — encrypt shortlist id | `EncryptValue` (`HRMS.WebAPI/Controllers/RecruitmentController.cs:550`) | none (in-process encryption) |
| Drawer — comment list | `GetCandidateComments` (`recruitmentController.js:981`, `recruitmentDAL.js:2996`) | `Sp_RRS_GetCandidateComment` |
| Drawer — add comment | `InsertCandidateComments` (`recruitmentController.js:990`, `recruitmentDAL.js:3021`) | `Sp_RRS_InsertCandidateComment` |
| Drawer — attachment paths | `GetCandidateAttachments` (`recruitmentController.js:1261`, `recruitmentDAL.js:3463`) | `usp_GetDocumentPathCandidate` |
| Drawer — milestone / process status | `GetProcessStatus` (`recruitmentController.js:1751`, `recruitmentDAL.js:4775`) | `USP_GetCandidateProcessStatus_MileStone` |
| Drawer — CTC access units | `GetCTCAccessEmployeeData` (`dashboardController.js:3016`, `dashBoardDAL.js:4395`) | `USP_EmployeeAccessPermission_List` |

There is no BLL on the Node path. The controller calls `recruitmentDAL.js` directly. The WebForms code-behind does not make data-access calls. `InsertSourceCandidate` binds a TVP of type `UDT_TRRSCandidateSourcing` from `request.sourcedCandidatesList` inside a SQL transaction.

`getWorkFlowDetails` exists on the React class (`workFlowName` `ShortlistedCandidate`) and is never called from `componentDidMount` or the render path.

## API endpoints

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/recruitment/getRecruitersList` | query `employerid` (this page sends the session employer id), `isactive` (this page sends `true`), `employeeId` (optional in the URL helper; this page omits it). Controller does not reject a missing value. | Decide whether the logged-in employee is an active recruiter | `RecruitmentRoutes.js:72`, `recruitmentController.js:805` |
| `GET` | `/recruitment/getJobSchedulerConfigurations` | query `SchedulerName` (this page `ResumeParsingBulkUpload`), `ConfigKey` (this page `null`), `Employerid` (session employer id). Guarded by `assertEmployerAccess('Employerid')` | Read `OrganizationKey` and `DownloadDRPExe` for the EXE menu | `RecruitmentRoutes.js:136`, `recruitmentController.js:1524` |
| `GET` | `/recruitment/getExcelConfigList` | query `employerId`, `RefPageId` (this page `AppConstants.CNST_ADD_CANDIDATE_PAGE_CONFIG` = `1`) | Show **Manage RRS Pipeline** when config rows exist | `RecruitmentRoutes.js:227`, `recruitmentController.js:2642` |
| `GET` | `/recruitment/getCandidateSources` | query `employerId`, `multiOrg`, `employeeid` (live URL key), `gridId` (`sourcingDashboard_Grid`). Controller reads `employeeId`, so the employee id from this URL does not bind | Source-channel dropdown, including `IsDefaultSearch` | `RecruitmentRoutes.js:75`, `recruitmentController.js:832` |
| `GET` | `/recruitment/getSourcedCandidate` | query `SourceId`, `CreatedBy` (this page `null`), `EmployerId`, `FromDate`, `ToDate`, `multiOrg`, `employeeId`, `EmployerIds` | Main grid plus `DuplicateCount` | `RecruitmentRoutes.js:164`, `recruitmentController.js:1915` |
| `GET` | `/recruitment/getRRSList` | query `employeeId`, `employerId`, `rrsTitle` (this page `null`), `rrsStatus` (this page `'Inprocess','Approved'`), `multiOrg`, `gridId` (this page omits it), `skipGridId` | RRS options for inline add and Excel validation | `RecruitmentRoutes.js:62`, `recruitmentController.js:714` |
| `GET` | `/recruitment/getOrganizationList` | query `employeeId` (sent by the caller; controller uses `req.EID`), `gridId` (picker remaps `sourcingDashboard_Grid` to `recruitmentDashboard_Grid`; `getEmployerIds` uses `recruitmentDashboard_Grid` directly) | Organisations and saved selection | `RecruitmentRoutes.js:22`, `recruitmentController.js:235` |
| `POST` | `/recruitment/insertMultiOrg` | body `employeeId`, `gridId`, `configType` (`employerDropdown`), `config` (comma-separated employer ids) | Persist the organisation picker | `RecruitmentRoutes.js:207`, `recruitmentController.js:2461` |
| `POST` | `/recruitment/insertSourceCandidate` | body `sourcedCandidatesList` (array of `RRSId`, `RRSNumber`, `FirstName`, `LastName`, `Priority`, `Source`, `Email`, `Phone`, `Status`), `CreatedBy.value`, `EmployerId.value` | Insert sourced leads | `RecruitmentRoutes.js:165`, `recruitmentController.js:1929` |
| `GET` | `api/recruitment/encryptvalue` | query `value` (shortlist id). .NET Web API via `APIHelper.getNetApi` | Encrypt id for the Add Candidate query string | `HRMS.WebAPI/Controllers/RecruitmentController.cs:550` |
| `GET` | `/recruitment/getCandidateComments` | query `shortlistid`, `employerid`, `candidateId` (this page null), `SourceId` (this page null) | Drawer comment list | `RecruitmentRoutes.js:89`, `recruitmentController.js:981` |
| `POST` | `/recruitment/insertCandidateComments` | body `candidateid`, `shortlistid`, `SourceId`, `comment`, `createdBy`, `createdForPage` (`Sourcing Dashboard`), `employerId` | Insert a drawer comment | `RecruitmentRoutes.js:90`, `recruitmentController.js:990` |
| `GET` | `/recruitment/getCandidateAttachments` | query `candidateid` (null), `shortlistId`, `SourceId` (null) | Drawer resume / document paths | `RecruitmentRoutes.js:114`, `recruitmentController.js:1261` |
| `GET` | `/recruitment/getProcessStatus` | query `employerid`, `candidateid` (null), `SourceId` (null), `shortListid`, `mappingId` (this page state starts at `0`) | Drawer milestone and approval status | `RecruitmentRoutes.js:146`, `recruitmentController.js:1751` |
| `GET` | `/dashBoard/GetCTCAccessEmployeeData` | query `employerId`, `EmployeeAccessPermissionID` (this drawer passes null), `employeeId` | Business units the user may see CTC for, used inside the shared drawer | `DashBoardRoutes.js:274`, `dashboardController.js:3016` |

Excel template download is not an API. The browser opens `/HRM/Recruitment_React/DocumentTemplate.xlsx` (`RouteConstants.CNST_TEMPLATE_FILE`). Bulk-upload EXE download opens `{BULK_UPLOAD_EXE}/{DownloadDRPExe config value}` on the same host.

## Stored procedures & tables involved

> Live dashboard data is in core **`HRMS`**. `Sp_GET_TRRSCandidateSourcing` and `Sp_TRRSCandidateSourcingInsert` are named after `TRRSCandidateSourcing`, but both operate on `TRRSShortListCandidate` / `TRRSCandidateMapping`. The insert/update into `TRRSCandidateSourcing` inside `Sp_TRRSCandidateSourcingInsert` is commented out. `Sp_GET_TRRSCandidateSourcing_dp_v2` is on disk and is not referenced from SourceCode. Table one-liners reuse `llm-wiki/reference/tables/hrms.md` (Backstage mirror; the DB repo checkout has no `llm-wiki` tree).

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TRRSShortListCandidate` | `HRMS-DATABASE/HRMS/TABLES/TRRSShortListCandidate.sql` | Live sourced-lead row. Grid SELECT source and INSERT target. PK only; no FK declared | `llm-wiki/reference/tables/hrms.md` |
| `TRRSCandidateMapping` | `HRMS-DATABASE/HRMS/TABLES/TRRSCandidateMapping.sql` | Recruiter/RRS mapping inserted with each sourced row. Grid recruiter id is read from here. No FK declared in this script | `llm-wiki/reference/tables/hrms.md` |
| `TRRSCandidateSourcing` | `HRMS-DATABASE/HRMS/TABLES/TRRSCandidateSourcing.sql` | Legacy lead table the procedures were named for. PK `SourceId` only; no FK declared. Not written by the live insert | `llm-wiki/reference/tables/hrms.md` |
| `UDT_TRRSCandidateSourcing` | `HRMS-DATABASE/HRMS/UDT/UDT_TRRSCandidateSourcing.sql` | TVP for insert (`RRSId`, `RRSNumber`, `FirstName`, `LastName`, `Priority`, `Source`, `Email`, `Phone`, `Status`) | — |
| `Tcandidatesource` | `HRMS-DATABASE/HRMS/TABLES/Tcandidatesource.sql` | Source-channel master (`SourceName`, `IsDefaultSearch`). Procedures refer to it as `TCandidateSource`. PK only | `llm-wiki/reference/tables/hrms.md` |
| `TRRSDetails` | `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql` | Requisition joined for job title, BU, and RRS number. PK only | `llm-wiki/reference/tables/hrms.md` |
| `TRRSjobreferral` | `HRMS-DATABASE/HRMS/TABLES/TRRSjobreferral.sql` | Employee referral overlay. Declared FK `FK_TRRSjobreferral_rrsid` | `llm-wiki/reference/tables/hrms.md` |
| `TRRStransactionDetails` | `HRMS-DATABASE/HRMS/TABLES/TRRStransactionDetails.sql` | Recruiter list on each RRS option. Declared FK `FK_TRRStransactionDetails_rrsid` | `llm-wiki/reference/tables/hrms.md` |
| `TRecruiter` | catalogued in wiki; read by `Sp_GetRecruiterMstr` and the insert lookup | Recruiter master. Insert looks up `RecruiterId` by `CreatedBy` and employer. `Sp_GetRecruiterMstr` also joins `TRecruiterEmployerMapping` | `llm-wiki/reference/tables/hrms.md` |
| `TRRS_GRID_CONFIG` | catalogued in wiki | Saved organisation picker (`ConfigType` `employerDropdown`) | `llm-wiki/reference/tables/hrms.md` |
| `tRRSCandidateComments` | catalogued in wiki | Drawer comments | `llm-wiki/reference/tables/hrms.md` |
| `TJobSchedulerConfiguration` | catalogued in wiki | `ResumeParsingBulkUpload` keys for the EXE download | `llm-wiki/reference/tables/hrms.md` |
| `tref_rrs_excelConfig` / `tref_rrs_excelConfig_custom` | read by `SP_RRS_GetExcelConfigList` | Add-candidate Excel column labels (`RefPageId` 1) | — |
| `TRRSCandidate` | read by `usp_GetDocumentPathCandidate` when the shortlist has a `CandidateId` | Document paths for a full candidate. Shortlist-only rows fall back to `TRRSShortListCandidate.ResumePath` | — |
| `Sp_GET_TRRSCandidateSourcing` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GET_TRRSCandidateSourcing.sql` | Grid over shortlist, mapping, referral, and the claim filter. Also joins `TTitle`, `TOrgHierarchyDetails`, `TEmployerDetails` | — |
| `Sp_TRRSCandidateSourcingInsert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_TRRSCandidateSourcingInsert.sql` | Cursor insert into shortlist and mapping. Existing email is still inserted, marked duplicate, and returned as failed. Returns failed rows and `SuccessCandidates` | — |
| `SP_RRS_GetCandidateSource` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetCandidateSource.sql` | Source dropdown from `Tcandidatesource` | — |
| `Sp_RRS_DetailsSearchByRecruiters` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_DetailsSearchByRecruiters.sql` | In-process / approved RRS list | — |
| `Sp_GetRecruiterMstr` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetRecruiterMstr.sql` | Recruiter list used to set `isRecruiter` | — |
| `SP_GetJobSchedulerConfigurations` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetJobSchedulerConfigurations.sql` | Bulk-upload scheduler config | — |
| `SP_RRS_GetExcelConfigList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetExcelConfigList.sql` | Excel config rows for add-candidate | — |
| `SP_AdminRM_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminRM_GetGlobalAccessEmployerList.sql` | Org list from `tUsers` / `TEmployerDetails` plus saved `TRRS_GRID_CONFIG` | — |
| `Sp_RRS_InsertMultiOrg` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertMultiOrg.sql` | Upsert `TRRS_GRID_CONFIG` | — |
| `Sp_RRS_GetCandidateComment` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_GetCandidateComment.sql` | Drawer comment list | — |
| `Sp_RRS_InsertCandidateComment` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertCandidateComment.sql` | Insert into `tRRSCandidateComments` | — |
| `usp_GetDocumentPathCandidate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/usp_GetDocumentPathCandidate.sql` | Resume and document paths from `TRRSCandidate` or `TRRSShortListCandidate` | — |
| `USP_GetCandidateProcessStatus_MileStone` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetCandidateProcessStatus_MileStone.sql` | Drawer milestone. Reads interview, workflow, and shortlist tables beyond the sourcing model | — |
| `USP_Get_RecruitmentClaim_By_EmployeeID` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Get_RecruitmentClaim_By_EmployeeID.sql` | Called from the get procedure. Returns `@IsAll` / `@BusinessUnitId` | — |
| `Fn_CheckDuplicateCandidate` | `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_CheckDuplicateCandidate.sql` | Counts `TRRSShortListCandidate` rows for the email and employer. Drives `IsDuplicate` on the new row | — |
| `USP_EmployeeAccessPermission_List` | called from `dashBoardDAL.js` | CTC access list for the shared drawer | — |

## Table relationships

There is no sourcing-feature ER diagram in `llm-wiki/domain`. This diagram is taken from declared foreign keys in the table scripts, plus the joins the get and insert procedures actually use. Where the DDL does not declare a foreign key, the relationship is labelled that way.

`USP_GetCandidateProcessStatus_MileStone` also reads interview and workflow tables (`TRRSCandidateInterview`, `TRequestWorkflows`, `TWorkflowManagement`, and others). Those are drawer lookups, not the sourcing lead model, so they are not drawn here.

```mermaid
erDiagram
  TRRSDetails ||--o{ TRRSShortListCandidate : "RRSId (no FK declared)"
  TRRSDetails ||--o{ TRRSCandidateMapping : "RRSID (no FK declared)"
  TRRSDetails ||--o{ TRRSjobreferral : "RRSId (FK_TRRSjobreferral_rrsid)"
  TRRSDetails ||--o{ TRRStransactionDetails : "RRSId (FK_TRRStransactionDetails_rrsid)"
  TRRSShortListCandidate ||--o{ TRRSCandidateMapping : "ShortlistID (no FK declared)"
  TRRSShortListCandidate ||--o{ TRRSjobreferral : "Shortlistid (no FK declared)"
  TRRSShortListCandidate ||--o{ tRRSCandidateComments : "Shortlistid (no FK declared)"
  Tcandidatesource ||--o{ TRRSShortListCandidate : "Source (no FK declared)"
  TRecruiter ||--o{ TRRSCandidateMapping : "RecruiterID (no FK declared)"
  TEmployee ||--o{ TRRS_GRID_CONFIG : "EmployeeId (no FK declared)"
  TRRSCandidateSourcing ||--o{ TRRSDetails : "RRSId unused by live insert (no FK declared)"
```

The get procedure also joins `TTitle` (designation), `TOrgHierarchyDetails` (business unit name), and `TEmployerDetails` (employer name). Those scripts were not given a declared FK to the shortlist row in this pass.

## Known gaps

- There is no recruitment domain page under `llm-wiki/domain/`, and SourceCode `docs/SystemModels/SystemModel-2` has no Sourcing page in this checkout. `d:\TDG HRMS DB\llm-wiki` is not present; the table catalog was read from `apps/backstage/content/llm-wiki`. `llm-wiki/domain/employee-lifecycle.md` only names recruitment as the candidate stage before employment.
- Wiki drift: `llm-wiki/reference/tables/hrms.md` still describes `TRRSCandidateSourcing` as the sourced-lead store. Live get/insert use `TRRSShortListCandidate`. The `TRRSCandidateSourcing` DML in `Sp_TRRSCandidateSourcingInsert` is commented out.
- `Sp_GET_TRRSCandidateSourcing_dp_v2` is a sibling procedure on disk. No SourceCode caller was found. `RecruitmentRoutes_V2.js` / `RecruitmentRoutes_V3.js` and `recruitmentDAL_V2.js` / `recruitmentDAL_V3.js` still contain the same two procedure names and are not mounted from `routeIndex.js`.
- Activity enum `SourcingDashboard = 391` exists in `HRMS.DataContract/Common/Enums.cs`. `SourcingDashboard.aspx.cs` does not reference it.
- `setDefaultDates` sets the pickers to the last 30 days with `setState`. `getCandidateSources` is called in the same `componentDidMount` and loads the grid from its callback. That first request can still see the constructor dates (both today) because the date `setState` has not committed.
- Organisation picker saves and reads `TRRS_GRID_CONFIG` under grid id `recruitmentDashboard_Grid`. `Sp_GET_TRRSCandidateSourcing` would fall back to `sourcingDashboard_Grid` only when `EmployerIds` is null. The live page passes `EmployerIds` from the shared recruitment-dashboard config when `IsGlobalAccess` is `Y`, and the session employer id otherwise. `getEmployerIds` still calls the organisation API on every grid load.
- `SP_RRS_GetCandidateSource` builds `#TableMultiEmployerID` from the grid config, then the final SELECT filters `Tcandidatesource` with `EmployerId = @EmployerId` only, so the dropdown is single-employer. The live URL sends `employeeid` and the controller reads `employeeId`, so that employee id does not bind.
- `GetRecruitersList` accepts `isactive` and `employeeId` on the controller, but the DAL only binds `@employerid` before `Sp_GetRecruiterMstr`. The page filters `IsActive` in the browser.
- `getWorkFlowDetails` (`pageTitle` `ShortlistedCandidate`) is never called. `isHiringMGR` is set when the role is `manager` and is not used in the render. Inline add and Excel import are not role-gated.
- `changeFlagValue` posts `insertSourceCandidate` without `sourcedCandidatesList` and shows toast `Candidate Dropped successfully.` The onClick wiring is commented out.
- Excel `bulkInsert` calls `setState({ bulkArray: finalObj })` and then posts `this.state.bulkArray`, so the request body can be the previous array rather than `finalObj`.
- `GetSourcedCandidate` loops `data.length` to reformat `SourceDate`. The DAL returns the full procedure result, and the SPA reads `data.recordsets[0]` / `data.recordsets[1]`. That loop does not walk the recordsets.
- `INSERT_MULTIORG` in the live constants block is `recruitment/insertMultiOrg` (no leading `/`). Other live keys keep the leading slash.
- `tref_rrs_excelConfig` / `tref_rrs_excelConfig_custom` are not catalogued in `llm-wiki/reference/tables/hrms.md`.
- The shared drawer can call further recruitment endpoints (images, offer letters, document export) on other panels. On this page `CandidateId` and `SourceId` are null and `ShortListId` is set, so the calls that fire on open are comments, attachments, process status, organisation list with an empty grid id, and CTC access.

## Reference

Confidence is **medium**. The live page was traced to the v1 DAL `file:line` and the named procedures, and the two declared FKs were read from table DDL (`FK_TRRSjobreferral_rrsid`, `FK_TRRStransactionDetails_rrsid`). There is no domain `erDiagram` to reuse, the checkout has no DB-repo `llm-wiki` tree, and the table the procedures are named for is not the live store.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/SourcingDashboard.aspx`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/SourcingDashboard.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Common/AppConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Candidate/Containers/sourcingDashboardContainer.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/Candidate/Components/sourcing.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/SharedComponent/UI/OrganizationMultiSelectDropDown/organizationMultiSelectDropDown.js`
- `HRMS.Web/HRMS.Web/HRM/Recruitment_React/Areas/RightPanel.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/recruitmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/recruitmentDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.Shared/HRMS.WebAPI/Controllers/RecruitmentController.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (read from `apps/backstage/content/llm-wiki`; not present under `d:\TDG HRMS DB`)
- `llm-wiki/domain/employee-lifecycle.md` (same mirror)
- `llm-wiki/architecture/module-catalog.md` (HRMS module row only; no sourcing page)
- `HRMS-DATABASE/HRMS/TABLES/TRRSShortListCandidate.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSCandidateMapping.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSCandidateSourcing.sql`
- `HRMS-DATABASE/HRMS/TABLES/Tcandidatesource.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSjobreferral.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRStransactionDetails.sql`
- `HRMS-DATABASE/HRMS/UDT/UDT_TRRSCandidateSourcing.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GET_TRRSCandidateSourcing.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_TRRSCandidateSourcingInsert.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetCandidateSource.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_DetailsSearchByRecruiters.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_RRS_InsertMultiOrg.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetExcelConfigList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/usp_GetDocumentPathCandidate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetCandidateProcessStatus_MileStone.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_CheckDuplicateCandidate.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql`
