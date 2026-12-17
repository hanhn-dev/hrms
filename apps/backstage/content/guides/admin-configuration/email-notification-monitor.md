---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Email Notification Monitor
---

# Email Notification Monitor

## Overview

An HR administrator wants to know whether workflow and module emails for one organisation actually went out, so they open **Admin Configuration → Email Notification Monitor**. The page is `~/HRM/DashBoard_React/EmailNotificationMonitor.aspx`. That WebForms host only copies the logged-in session into hidden fields and loads the Dashboard React bundle. The React screen (`EmailNotificationMonitor.js`) is the page they work on.

The screen opens on the caller's own organisation (or the first real organisation in their accessible list) and on the last 12 hours. They can narrow the grid by business module, by status (Failed, Email Pending, or Completed), and by a created date-time range. The range cannot sit in the future, cannot be longer than one month, and cannot start more than 30 days ago. Empty module or status means "no extra restriction". The grid still shows only Failed, Email Pending, and Completed. Status chips above the grid always count all three, even when the grid is filtered to one of them. Scrolling loads the next 100 rows. Export to Excel or PDF asks for every matching row in one call. The page never changes a notification's status.

**Who is involved**

- **HR administrator** — opens the left-nav page, filters, pages the grid, and exports. Super User (`UserType` `S`), HR Admin / Admin template roles (`TUsers.RoleID` 467 or 332), and the built-in employee id `-1` see every organisation. Everyone else sees the organisations that share their root employer.
- **Email and notification schedulers** — do not open this screen. They write the queue rows, `TEmail` rows, and failure-log rows that the monitor reads.
- **Employee** — does not open this screen. They can appear as Requested By, Created By, or Actioned By, or as an address on Email To / CC / BCC.

There is no SystemModel-2 page for this screen, and no `llm-wiki/domain` page covers these procedures. Table blurbs for the core queue and the module masters are in `content/llm-wiki/reference/tables/hrms.md`. The TDG HRMS DB repo has no `llm-wiki` folder; that path is the Backstage mirror.

## Workflow

```mermaid
flowchart TD
  Nav["Open Admin Configuration then Email Notification Monitor"] --> Host["EmailNotificationMonitor.aspx"]
  Host --> React["EmailNotificationMonitor.js"]
  React --> Orgs["GET AccessibleOrgs"]
  Orgs --> OrgSp["SP_GetEmployerListGlobalAccess"]
  OrgSp --> OrgDb["TUsers TUserEmployee TEmployerDetails TEmployee"]
  React --> Mods["GET Modules"]
  Mods --> ModSp["USP_EmailNotificationMonitor_ModuleList"]
  ModSp --> ModDb["THrmsModules"]
  React --> List["POST GetEmailNotificationMonitor"]
  List --> ListGate["Intersect EmployerIds with accessible orgs"]
  ListGate --> OrgSp
  ListGate --> ListSp["USP_EmailNotificationMonitor_GetNotificationList"]
  ListSp --> Queues["Core queue satellites CRB VMS DIRECT"]
  ListSp --> Enrich["TEmail TModulePages THrmsModules failure log TEmployee"]
  React --> Sum["POST SummaryCounts"]
  Sum --> SumGate["Intersect EmployerIds with accessible orgs"]
  SumGate --> OrgSp
  SumGate --> SumSp["USP_EmailNotificationMonitor_SummaryCounts"]
  SumSp --> Queues
  React --> Export["Export Excel or PDF"]
  Export --> List
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Email Notification Monitor
  participant App as dashboardController
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator opens the page or changes filters
  Admin->>UI: Open the monitor
  UI->>App: GET GetEmailNotificationMonitorAccessibleOrgs
  App->>SP: SP_GetEmployerListGlobalAccess for JWT employee id
  SP->>DB: Read TUsers TUserEmployee TEmployerDetails TEmployee
  SP-->>App: Organisation rows
  App-->>UI: Organisation dropdown
  UI->>App: GET GetEmailNotificationMonitorModules
  App->>SP: USP_EmailNotificationMonitor_ModuleList
  SP->>DB: Read THrmsModules
  SP-->>App: Module rows including Other
  App-->>UI: Module filter
  UI->>App: POST GetEmailNotificationMonitor
  App->>SP: SP_GetEmployerListGlobalAccess
  SP->>DB: Read accessible employers again
  App->>App: Keep only EmployerIds the caller can see
  App->>SP: USP_EmailNotificationMonitor_GetNotificationList
  SP->>DB: Read queues TEmail pages modules and the failure log
  SP-->>App: Paged rows and TotalCount
  App-->>UI: Grid page
  UI->>App: POST GetEmailNotificationMonitorSummaryCounts
  App->>SP: SP_GetEmployerListGlobalAccess
  SP->>DB: Read accessible employers again
  App->>App: Keep only EmployerIds the caller can see
  App->>SP: USP_EmailNotificationMonitor_SummaryCounts
  SP->>DB: Read the same queues without paging
  SP-->>App: One summary row
  App-->>UI: Failed Email Pending and Completed chips
  opt Export Excel or PDF
    Admin->>UI: Export
    UI->>App: POST GetEmailNotificationMonitor with PageSize 0
    App->>SP: SP_GetEmployerListGlobalAccess
    SP->>DB: Read accessible employers again
    App->>App: Keep only EmployerIds the caller can see
    App->>SP: USP_EmailNotificationMonitor_GetNotificationList
    SP->>DB: Read every matching row
    SP-->>App: All rows and TotalCount
    App-->>UI: File built in the browser
  end
  Note over Admin,DB: End - the grid and chips show the matching rows and no queue row is updated
```

## Entry points

No SystemModel-2 workflow names a live page for this feature. The compiled entry is the WebForms host below, and the only UI is the React route registered for that aspx path. Customer Config **Search Email Notifications** (`USP_TEmailNotification_Select` / `USP_TEmailNotification_ChangeStatus`) is a different screen and is not mounted here.

| Entry point | Purpose |
| --- | --- |
| `HRMS.Web/HRMS.Web/HRM/DashBoard_React/EmailNotificationMonitor.aspx` | Left-nav host. `Page_Load` copies the session user into hidden inputs and points the page at `BuildJS/dashboard_react.*.min.js`. No database call. |
| `Areas/EmailNotificationMonitor/EmailNotificationMonitor.js` | Filters, status chips, infinite-scroll grid, Excel/PDF export. Routed from `Areas/routes.js` at `/HRM/Dashboard_React/EmailNotificationMonitor.aspx`. |
| `HRMS.CoreAPI/.../Routes/DashBoardRoutes.js` | Four JSON endpoints under the dashboard router. Mounted from `app.js` as `/api` + `routeIndex.js` `/dashBoard`. Express routing is case-insensitive, so the client constants under `/dashboard/...` hit the same router. |

## Code → database call chain

The Node API uses the `mssql` driver (`.input(...).execute(procedure)`). There is no BusinessLayer class in this path. The controller calls `dashBoardDAL` directly. List and summary each call the org procedure again before the data procedure, and they refuse the request when the intersection is empty (`403`, "You do not have access to the requested employer.").

| Entry point | Method | Stored procedure |
| --- | --- | --- |
| `loadOrgs` (`EmailNotificationMonitor.js:427`) | `GetEmailNotificationMonitorAccessibleOrgs` (`dashboardController.js:1358`) → `dashBoardDAL.js:2017` | `SP_GetEmployerListGlobalAccess` (`@EmployeeId` = JWT `req.EID`) |
| `loadModules` (`EmailNotificationMonitor.js:442`) | `GetEmailNotificationMonitorModules` (`dashboardController.js:1367`) → `dashBoardDAL.js:1997` | `USP_EmailNotificationMonitor_ModuleList` |
| `loadData` / `loadMore` / `getRowsForExport` (`EmailNotificationMonitor.js:544`, `:577`, `:648`) | `GetEmailNotificationMonitor` (`dashboardController.js:1299`) → `dashBoardDAL.js:1947` | `SP_GetEmployerListGlobalAccess`, then `USP_EmailNotificationMonitor_GetNotificationList` |
| `loadSummaryCounts` (`EmailNotificationMonitor.js:600`) | `GetEmailNotificationMonitorSummaryCounts` (`dashboardController.js:1329`) → `dashBoardDAL.js:1977` | `SP_GetEmployerListGlobalAccess`, then `USP_EmailNotificationMonitor_SummaryCounts` |

`GetNotificationList` returns two recordsets. The DAL maps them to `{ rows, totalCount }`. `PageNumber` is zero-based. The screen sends `PageSize` 100. `PageSize` 0 means every matching row (export). Any other size above 500 is clamped to 500 inside the procedure. Before the name columns are read, that procedure runs `Sp_OpenEncryptionKeys` and finishes with `SP_CloseEncryptionKey`. The summary procedure does not.

## API endpoints

All four routes use `Authorize` (`authMiddleware.js`). The employee id is the JWT `EID` claim (`req.EID`). The client does not send an employee id. Body fields are not schema-validated. The screen always sends `Module` = `ALL`, the date-time range, and one organisation id as a string. An empty or non-string `EmployerIds` means "every organisation the caller can already see".

| Verb | Route | Parameters | Purpose | Source |
| --- | --- | --- | --- | --- |
| GET | `/api/dashBoard/GetEmailNotificationMonitorAccessibleOrgs` | none (employee id from JWT) | Organisations for the dropdown. Drops employer id `0` in the browser. | `DashBoardRoutes.js:102`, `dashboardController.js:1358` |
| GET | `/api/dashBoard/GetEmailNotificationMonitorModules` | none | `THrmsModules` plus a synthetic row `ModuleId` `-1`, label `Other (no module)`. | `DashBoardRoutes.js:103`, `dashboardController.js:1367` |
| POST | `/api/dashBoard/GetEmailNotificationMonitor` | `Module` string optional; `ResolvedModuleId` string optional (comma-separated module ids); `CreatedDateFrom` datetime optional; `CreatedDateTo` datetime optional; `Status` string optional (comma-separated); `EmailSentOnly` bit optional (bound in the DAL, not sent by this screen); `EmployerIds` string optional (replaced by the intersection); `PageNumber` int optional; `PageSize` int optional. Response `rows`, `totalCount`. Gzip on this route. | Paged grid, next scroll page, or full export when `PageSize` is `0`. | `DashBoardRoutes.js:100`, `dashboardController.js:1299`, `dashBoardDAL.js:1947` |
| POST | `/api/dashBoard/GetEmailNotificationMonitorSummaryCounts` | `Module`, `ResolvedModuleId`, `CreatedDateFrom`, `CreatedDateTo`, `EmployerIds` (same meaning as the list). No status and no paging. Response one row: `Total`, `NewCount`, `PendingCount`, `FailedCount`, `EmailPendingCount`, `CompletedCount`, `UnderReviewCount`, `OtherCount`. | Status chips. The UI shows Failed, Email Pending, and Completed and ignores `Total` because that total still counts New, Pending, and Other. | `DashBoardRoutes.js:101`, `dashboardController.js:1329`, `dashBoardDAL.js:1977` |

## Stored procedures & tables involved

The list procedure the API executes is `USP_EmailNotificationMonitor_GetNotificationList`. It was renamed from `USP_EmailNotificationMonitor_Select` on 2026-11-16. `USP_EmailNotificationMonitor_AccessibleOrgs` is still in the database and is still named in a React comment, but `dashBoardDAL.GetEmailNotificationMonitorAccessibleOrgs` calls `SP_GetEmployerListGlobalAccess` instead. That live procedure grants every organisation to Super User, role 467, role 332, or employee id `-1`, and otherwise returns the root-employer family. The unused procedure still keys off `TUsers.IsGlobalAccess` and `TUsers.EmployerIds`, or the caller's own employer only.

The UI always sends `@Module` = `ALL`, so every physical branch below is included. `@ResolvedModuleId` is the business-module filter (`THrmsModules.ModuleId`, or `-1` for rows whose module does not resolve).

Displayed status, after the branch mapping:

- Core `TEmailNotification.Status`: `Completed` stays Completed until send state is applied; `Pending` / `Pending_old` / `Pending2` become Pending; `Review` becomes Failed (the core scheduler's permanent failure path).
- Satellite `IsCompleted`: `C` Completed, `F` Failed, `N` New, anything else Other.
- Scheduler Completed with no sent `TEmail` row becomes **Email Pending**. Email Pending whose emails can no longer be picked up (`SentAttempts` already at the limit, or rejection codes 7 / 9) becomes **Failed**.
- The final grid keeps only Completed, Email Pending, and Failed. VMS and DIRECT status is taken from the `TEmail` row itself (sent, pending, or failed after the attempt limit). CRB Completed means the invite was sent. CRB is left out of the Email Pending rule.

`@EmailSentOnly` = 1 would keep only rows whose `TEmail` flag is sent. The React screen does not send that flag.

| Object | File | Purpose | Wiki |
| --- | --- | --- | --- |
| `USP_EmailNotificationMonitor_GetNotificationList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmailNotificationMonitor_GetNotificationList.sql` | Unions the branches below, resolves page and module, attaches recipients and errors, pages the grid, and returns `TotalCount`. | — |
| `USP_EmailNotificationMonitor_SummaryCounts` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmailNotificationMonitor_SummaryCounts.sql` | Same branches and status rules, one count row, no `@Status` and no paging. | — |
| `USP_EmailNotificationMonitor_ModuleList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmailNotificationMonitor_ModuleList.sql` | Every `THrmsModules` row, unfiltered by `IsActive` or `IsNotificationModule`, plus `Other (no module)`. | `content/llm-wiki/reference/tables/hrms.md` (`THrmsModules`) |
| `SP_GetEmployerListGlobalAccess` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerListGlobalAccess.sql` | Live organisation list and the server-side allow-list. | `content/llm-wiki/reference/tables/hrms.md` (`TUsers`, `TEmployerDetails`) |
| `USP_EmailNotificationMonitor_AccessibleOrgs` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmailNotificationMonitor_AccessibleOrgs.sql` | Older org list for this screen. Not called by the API. | — |
| `TEmailNotification` | `HRMS-DATABASE/HRMS/TABLES/TEmailNotification.sql` | Core queue. Also the rows selected when `@Module` is `CORE` or `TIMEPORT` (same branch, no extra Timeport predicate). | `content/llm-wiki/reference/tables/hrms.md` |
| `TEMAIL_NOTIFICATION_TRAINING` | `HRMS-DATABASE/HRMS/SYNONYMS/TEMAIL_NOTIFICATION_TRAINING.sql` | Synonym to `Training.dbo.TEMAIL_NOTIFICATION`. | — |
| `TEMAIL_NOTIFICATION_RESOURCEALLOCATION` | `HRMS-DATABASE/HRMS/SYNONYMS/TEMAIL_NOTIFICATION_RESOURCEALLOCATION.sql` | Synonym to `ResourceAllocation.dbo.TEMAIL_NOTIFICATION`. Resource Allocation look-back is capped at 15 days before `@CreatedDateFrom`. | — |
| `TEMAIL_NOTIFICATION_SURVEY` | `HRMS-DATABASE/HRMS/SYNONYMS/TEMAIL_NOTIFICATION_SURVEY.sql` | Synonym to `Survey.dbo.TEMAIL_NOTIFICATION`. | — |
| `TEMAIL_NOTIFICATION_TRAVELNEXPENSE` | `HRMS-DATABASE/HRMS/SYNONYMS/TEMAIL_NOTIFICATION_TRAVELNEXPENSE.sql` | Synonym to `TravelNExpense_Prod.dbo.TEMAIL_NOTIFICATION`. Failure text can fall back to the row's `Errors` JSON. | — |
| `TCONFBOOKINGS_History` | `HRMS-DATABASE/HRMS/SYNONYMS/TCONFBOOKINGS_History.sql` | Conference Room Booking. One grid row per status change the CRB scheduler recorded. Synonym to `HRM_CRBooking_Prod.dbo.TCONFBOOKINGS_History`. | — |
| `TEmail` | `HRMS-DATABASE/HRMS/TABLES/TEmail.sql` | Delivery flag, attempts, send time, and recipients. Core matches on `EmailNotificationId`. Satellites also require `EmailCreatedON` inside `CreatedOn`..`EditedOn`. VMS is `EmailNotificationId` null and subject containing `Gate Pass ID:`. DIRECT is the other null-notification emails. | `content/llm-wiki/reference/tables/hrms.md` |
| `TFailedEmailNotificationLog` | `HRMS-DATABASE/HRMS/DDL/TFailedEmailNotificationLog.sql` plus `DDL/002_TFailedEmailNotificationLog_EmailId.sql` | Scheduler errors by module and notification id. Send-stage errors use `SourceTable` `TEmail`. VMS and DIRECT match `EmailId` = `TEmail.ID`. | — |
| `TModulePages` | `HRMS-DATABASE/HRMS/TABLES/TModulePages.sql` | `TemplateName` (with a fixed set of form-name aliases) matched to `ModulePageName`. | `content/llm-wiki/reference/tables/hrms.md` |
| `THrmsModules` | `HRMS-DATABASE/HRMS/TABLES/THrmsModules.sql` | Business module via `TModulePages.PageModuleId`, or by name for Conference Room Booking and Visitor Management, or from the DIRECT subject map. | `content/llm-wiki/reference/tables/hrms.md` |
| `TEmailTemplates` | `HRMS-DATABASE/HRMS/TABLES/TEmailTemplates.sql` | DIRECT page match. Subject pattern against `EmailSubject`; `Templatemodule` is `TModulePages.ModulePageId`. | `content/llm-wiki/reference/tables/hrms.md` |
| `TCelebrationBroadcast` / `TCelebrationWish` | `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationBroadcast.sql`, `TCelebrationWish.sql` | DIRECT subjects that equal a broadcast `TitleText` or a wish `Subject` are labelled `Celebrations Hub: …` and stay under Other (no module). | — |
| `TEmployerDetails` | `HRMS-DATABASE/HRMS/TABLES` employer master | Organisation name. VMS employer is parsed from the email body and matched to `EmployerName`. DIRECT employer is inferred when every To address belongs to exactly one employer. | `content/llm-wiki/reference/tables/hrms.md` |
| `TEmployee` | `HRMS-DATABASE/HRMS/TABLES` employee master | Requested-by, created-by, and action-by names (decrypted in the list procedure). DIRECT employer inference uses `EmailID`. | `content/llm-wiki/reference/tables/hrms.md` |
| `TUsers` / `TUserEmployee` | `HRMS-DATABASE/HRMS/TABLES/TUsers.sql`, `TUserEmployee.sql` | Read by `SP_GetEmployerListGlobalAccess` (`UserType`, `RoleID`, employee-to-user map). | `content/llm-wiki/reference/tables/hrms.md` |

Writers the monitor only reads, and that this screen does not call: `USP_LogFailedEmailNotification`, `USP_LogEmailSendFailure`, `USP_RecordDirectSentEmail`, plus each module scheduler's own queue insert. Their headers still mention the retired name `USP_EmailNotificationMonitor_Select`.

## Table relationships

No domain `erDiagram` covers this feature. The diagram below is the declared foreign keys on the tables this screen reads. Joins the procedures make by name or by id, without a foreign key, are noted on the column.

```mermaid
erDiagram
  TEmployee ||--o{ TEmailNotification : "RequestOwnerEmployeeID"
  TRoles ||--o{ TUsers : "RoleID"

  TEmailNotification {
    int NotificationId PK
    int RequestOwnerEmployeeID FK
    int Employerid "no FK declared"
    int CreatedBy "no FK declared"
    int ActionByEmployeeID "no FK declared"
    int TransId "no FK declared"
    int WfId "no FK declared"
    varchar TemplateName "matched to TModulePages.ModulePageName no FK"
    varchar Status
  }
  TEmail {
    int ID PK
    int EmailNotificationId "no FK declared"
    int EmailSent
    int SentAttempts
  }
  TFailedEmailNotificationLog {
    int LogId PK
    varchar ModuleName "no FK declared"
    int NotificationId "no FK declared"
    int EmailId "no FK declared"
    int EmployerId "no FK declared"
    int EmployeeId "no FK declared"
  }
  TModulePages {
    int ModulePageId PK
    varchar ModulePageName
    int PageModuleId "no FK declared"
  }
  THrmsModules {
    int ModuleId PK
    nvarchar ModuleName
  }
  TEmailTemplates {
    int Templateid PK
    varchar Templatemodule "holds ModulePageId as text no FK"
    varchar EmailSubject
    int Employerid "no FK declared"
  }
  TEmployerDetails {
    int Employerid PK
  }
  TEmployee {
    int EmployeeId PK
    int Employerid "no FK declared on this read"
  }
  TUsers {
    int UserID PK
    int RoleID FK
    char UserType
    char IsGlobalAccess
  }
  TUserEmployee {
    int UserID "no FK declared"
    int EmployeeID "no FK declared"
  }
  TRoles {
    int RoleID PK
  }
```

`TEMAIL_NOTIFICATION_TRAINING`, `TEMAIL_NOTIFICATION_RESOURCEALLOCATION`, `TEMAIL_NOTIFICATION_SURVEY`, `TEMAIL_NOTIFICATION_TRAVELNEXPENSE`, and `TCONFBOOKINGS_History` are synonyms. Their foreign keys, if any, live in the satellite databases, not in the HRMS table scripts. `TCelebrationBroadcast` and `TCelebrationWish` are matched to `TEmail.EmailSubject` by text. That match is not a foreign key.

## Known gaps

- `USP_EmailNotificationMonitor_AccessibleOrgs` is unused. The React comment above `loadOrgs` still names it. The live allow-list is `SP_GetEmployerListGlobalAccess`, and the two procedures do not implement the same access rule.
- Comments in `USP_EmailNotificationMonitor_ModuleList`, `USP_LogFailedEmailNotification`, and `USP_LogEmailSendFailure` still say `USP_EmailNotificationMonitor_Select`. The procedure that exists and that the API calls is `USP_EmailNotificationMonitor_GetNotificationList`.
- `@Module` value `TIMEPORT` is accepted by the same `TEmailNotification` branch as `CORE`. There is no separate Timeport predicate. The screen always sends `ALL`.
- `@EmailSentOnly` is still a parameter on the list procedure and is still bound in `dashBoardDAL.js`. This screen does not send it.
- Survey status `G` and Travel & Expense status `Y` map to Other and then drop out of the grid, because the grid keeps only Completed, Email Pending, and Failed. The procedure header says current code does not write those two values.
- The client builds `CreatedDateFrom` / `CreatedDateTo` by appending `Z` to the local date and time the user picked. The grid then shows the UTC parts of the returned timestamps as wall-clock time, with no timezone conversion.
- Synonym scripts point at production database names (`Training`, `ResourceAllocation`, `Survey`, `TravelNExpense_Prod`, `HRM_CRBooking_Prod`).
- No `TDynamicMenuHierarchy` insert for this menu item was found in the database repo. The labels used here come from the page title, the breadcrumb in `EmailNotificationMonitor.js`, and `TActivityLogTypes` id 475 (`DML/PageVisitTracking/001_DML_TActivityLogTypes_PageVisits.sql`). `Enums.cs` uses the same id 475 for page-visit tracking.
- `docs/SystemModels/SystemModel-2` has no page for this feature. `llm-wiki/domain` does not either. The TDG HRMS DB checkout has no `llm-wiki` tree.

## Reference

Confidence is high. The page, the four routes, the DAL procedures, and the tables those procedures read were traced in source. The gaps above are unused objects and stale names, not an untraced call path.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/EmailNotificationMonitor.aspx` and `EmailNotificationMonitor.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/EmailNotificationMonitor/EmailNotificationMonitor.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/routeConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Middlewares/authMiddleware.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (page-visit id 475)

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmailNotificationMonitor_GetNotificationList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmailNotificationMonitor_SummaryCounts.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmailNotificationMonitor_ModuleList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmailNotificationMonitor_AccessibleOrgs.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerListGlobalAccess.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmailNotification.sql`, `TEmail.sql`, `TModulePages.sql`, `THrmsModules.sql`, `TEmailTemplates.sql`, `TUsers.sql`, `TUserEmployee.sql`
- `HRMS-DATABASE/HRMS/DDL/TFailedEmailNotificationLog.sql`, `DDL/002_TFailedEmailNotificationLog_EmailId.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationBroadcast.sql`, `TCelebrationWish.sql`
- `HRMS-DATABASE/HRMS/SYNONYMS/TEMAIL_NOTIFICATION_TRAINING.sql`, `TEMAIL_NOTIFICATION_RESOURCEALLOCATION.sql`, `TEMAIL_NOTIFICATION_SURVEY.sql`, `TEMAIL_NOTIFICATION_TRAVELNEXPENSE.sql`, `TCONFBOOKINGS_History.sql`
- `HRMS-DATABASE/HRMS/DML/PageVisitTracking/001_DML_TActivityLogTypes_PageVisits.sql`
- Wiki mirror (no domain page for this feature): `content/llm-wiki/reference/tables/hrms.md` for `TEmailNotification`, `TEmail`, `TEmailTemplates`, `THrmsModules`, `TModulePages`, `TEmployerDetails`, `TEmployee`, `TUsers`, and `TUserEmployee`. Relationships in the diagram were taken from the table DDL, not from a domain `erDiagram`.
