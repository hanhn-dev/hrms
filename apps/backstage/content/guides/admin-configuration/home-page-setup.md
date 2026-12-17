---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Home Page Setup
---

# Home Page Setup

## Overview

An HR administrator decides which quick-link cards an organisation shows on Home. They open **Admin Configuration → Home Page Setup** (`~/HRM/Settings/DefaultPageSettings.aspx`) and add a named link for the organisation selected in the global-access control. Each link is either an **Attachment** (category `A`, a document stored under the Dashboard Options folder) or a **Url** (category `U`, a web address). They can also attach a card image and an icon, and mark the link enabled. Submit inserts a row in `TDashboardOptions`. Edit loads that row and Update writes it back. Remove refuses the whole selection while any chosen link is still enabled. When every chosen link is disabled, the procedure sets `IsDeleted` to `Y`, and the setup list hides those rows.

Employees see the enabled links on the React Home quick-links panel. That panel calls `GET /api/dashBoard/GetDynamicLinksDetail` with `module=Dashboard`, which runs [SP_GetAllDashboardOptions](/docs/database/hrms/SP_GetAllDashboardOptions) and returns enabled, non-deleted rows.

A user whose menu 23 tab is not editable still sees the list. Submit, Reset, and Remove stay hidden. Changing the global-access organisation reloads this same page.

SystemModel-2 has no workflow or context page for this screen. The table catalog line is `llm-wiki/reference/tables/hrms.md` (`TDashboardOptions`). No domain page includes an `erDiagram` for these tables.

**Who's involved:**

- **HR administrator** — creates, edits, and removes quick links for one employer.
- **Employee** — sees enabled links on Home. Maintenance stays on this admin screen.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Home Page Setup"] --> Page["DefaultPageSettings.aspx"]
  Page --> List["GetAllDashboardOptionListSetup"]
  List --> ListSp["SP_AdminDSH_GetAllDashboardOptSetup"]
  ListSp --> Grid["TDashboardOptions for the employer"]
  Page --> Save{"Submit or Update"}
  Save -->|Submit| Ins["AddDashboardOptions"]
  Ins --> InsSp["SP_AdminDSH_InsDashboardOpt"]
  InsSp --> Prefix["Prefix IconImage with tilde-backslash when missing"]
  Prefix --> Inserted["Insert TDashboardOptions"]
  Save -->|Update| Upd["UpdateDashboardOptions"]
  Upd --> UpdSp["SP_AdminDSH_UpdDashboardOpt"]
  UpdSp --> WrongHist["USP_SaveHistory for TGeoTaggingDetails"]
  UpdSp --> Updated["Update TDashboardOptions"]
  Page --> Remove["RemoveDashboardOptions"]
  Remove --> DelSp["SP_AdminDSH_DelDashboardOpt"]
  DelSp --> Enabled{"Any selected link enabled"}
  Enabled -->|yes| Refuse["Return the message and keep the rows"]
  Enabled -->|no| Soft["USP_SaveHistory then IsDeleted Y"]
```

Category `A` stores the file on disk and sets `OptionURL` to `OpenFile.aspx?doc=` plus the option name and an encrypted employer id. Category `U` stores the text from the Url box. The click handler rejects a blank name, a name that contains `&`, a missing category, a new attachment with no file, a new Url with an empty address, and an attachment file name that fails `AppSettings` `FilenameRegex` or contains `&`. Duplicate names are rejected against the list already loaded in session, and only while the button text is Submit. The insert procedure has no uniqueness check of its own.

The description box also carries a markup validator whose expression is `^\w+[^<>]*$`. Card image and icon uploads allow `jpg`, `jpeg`, `png`, and `gif` up to 524288 bytes. Attachment uploads allow `pdf`, `doc`, `docx`, `pdfx`, `xls`, and `xlsx` up to 104857600 bytes.

## Request journey

### HR administrator — save a new quick link

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as DefaultPageSettings.aspx
  participant App as DefaultPageSetupDLL
  participant SP as SP_AdminDSH_InsDashboardOpt
  participant DB as Database

  Note over Admin,DB: Start - administrator saves a new quick link
  Admin->>UI: Submit name, category, and url or attachment
  UI->>App: AddDashboardOptions
  App->>SP: execute
  SP->>DB: insert TDashboardOptions
  Note over Admin,DB: End - the quick link is on the list
```

Update uses the same screen. The button text is Update, and the call is `UpdateDashboardOptions` then `SP_AdminDSH_UpdDashboardOpt`. That procedure writes history under the geo-tagging table names, then updates `TDashboardOptions` by `Optionid`.

### HR administrator — remove selected quick links

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as DefaultPageSettings.aspx
  participant App as DefaultPageSetupDLL
  participant SP as SP_AdminDSH_DelDashboardOpt
  participant DB as Database

  Note over Admin,DB: Start - administrator removes selected quick links
  Admin->>UI: Confirm remove
  UI->>App: RemoveDashboardOptions
  App->>SP: comma-separated option ids
  alt no selected link is enabled
    SP->>DB: history then IsDeleted Y
    Note over Admin,DB: End - those links leave the list
  else a selected link is enabled
    SP-->>App: enabled-link message
    Note over Admin,DB: End - no row is changed
  end
```

The page shows the procedure message with a Success toast in both branches. The refusal branch leaves the rows in place.

## Entry points

Menu id **23**, text **Home Page Setup**, sits under **Admin Configuration** in `TDynamicMenuHierarchy` (`HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql`). The page title and breadcrumb use the same name. SystemModel-2 does not name this aspx. No second compiled page implements this setup screen.

| UI page / API | Purpose |
|---|---|
| `HRM/Settings/DefaultPageSettings.aspx` | Home Page Setup. Title in the page directive is Home Page Setup. URL `~/HRM/Settings/DefaultPageSettings.aspx`. Grid Excel, PDF, and Word export the already loaded list and call no extra procedure |
| `GET /api/dashBoard/GetDynamicLinksDetail` | React Home quick links (`EmployeeQuickLinks.js`) read the cards this page stored, with `module=Dashboard`. This aspx does not call it |
| `Site.Master` `loadDynamicLinks` | Master-page link list. Calls `DashboardDAL.GetDynamicLinks` with the default module `HomePageSetup` |
| `SiteMain.Master` `loadDynamicLinks` | Same list with module `Dashboard` |
| `OpenFile.aspx` `DocumentPath` | Resolves an Attachment link by option name. Calls `GetDynamicLinks` with the default module |

The setup page is WebForms. It has no `WebMethod` and no script that posts to Core API. Edit and view open the same form from the grid. View disables the fields and hides Submit.

## Code → database call chain

| Entry | Method | Stored procedure |
|---|---|---|
| First load, audit | `Page_Load` (`DefaultPageSettings.aspx.cs:96`) → `DBHelper.AuditTrail` (`DBHelper.cs:218`) | `SP_InsertAuditTrail` |
| Open, save, update, delete activity | `Page_Load` (`DefaultPageSettings.aspx.cs:91`), add (`:487`), update (`:498`), delete (`:324`) → `CommonUtil.LogActivity` (`Common.cs:53`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` |
| List quick links | `getAllOptionList` (`DefaultPageSettings.aspx.cs:539`) → `DefaultPageSetupBLL.GetAllDashboardOptionListSetup` (`DefaultPageSetupBLL.cs:26`) → `DefaultPageSetupDLL.GetAllDashboardOptionListSetup` (`DefaultPageSetupDLL.cs:68`) | `SP_AdminDSH_GetAllDashboardOptSetup` |
| Edit or view one link | `getSelectedOptionDetails` (`DefaultPageSettings.aspx.cs:680`) → `DefaultPageSetupBLL.GetOptionDetailsByOptionId` (`DefaultPageSetupBLL.cs:31`) → `DefaultPageSetupDLL.GetOptionDetailsByOptionId` (`DefaultPageSetupDLL.cs:77`) | `SP_AdminDSH_GetDashboardOpt` |
| Submit | `insertUpdateOptionDetails` (`DefaultPageSettings.aspx.cs:486`) → `DefaultPageSetupBLL.AddDashboardOptions` (`DefaultPageSetupBLL.cs:16`) → `DefaultPageSetupDLL.AddDashboardOptions` (`DefaultPageSetupDLL.cs:18`) | `SP_AdminDSH_InsDashboardOpt` |
| Update | `insertUpdateOptionDetails` (`DefaultPageSettings.aspx.cs:497`) → `DefaultPageSetupBLL.UpdateDashboardOptions` (`DefaultPageSetupBLL.cs:21`) → `DefaultPageSetupDLL.UpdateDashboardOptions` (`DefaultPageSetupDLL.cs:43`) | `SP_AdminDSH_UpdDashboardOpt` |
| Remove | `btnRemoveSelectedOption` (`DefaultPageSettings.aspx.cs:297`) → `DefaultPageSetupBLL.RemoveDashboardOptions` (`DefaultPageSetupBLL.cs:36`) → `DefaultPageSetupDLL.RemoveDashboardOptions` (`DefaultPageSetupDLL.cs:88`) | `SP_AdminDSH_DelDashboardOpt` |
| React Home quick links | `EmployeeQuickLinks.js:38` → `GET /api/dashBoard/GetDynamicLinksDetail` → `dashboardController.GetDynamicLinksDetail` (`dashboardController.js:406`) → `dashBoardDAL.GetDynamicLinksDetail` (`dashBoardDAL.js:400`) | `SP_GetAllDashboardOptions` |
| Master page and Open File | `DashboardDAL.GetDynamicLinks` (`DashboardDAL.cs:166`) | `SP_GetAllDashboardOptions` |

The four setup names are constants in `DBConstant.cs` (`ConstantStoredProcedure`, lines 692–697). Remove is the literal `SP_AdminDSH_DelDashboardOpt` in `DefaultPageSetupDLL.cs:92`. All five use Enterprise Library `GetStoredProcCommand`. Insert, update, and remove wrap that call in `TransactionScope`. The procedure scripts themselves do not open a SQL transaction.

Activity type ids are `QuickLinkHomePageSetup` 319, `AddHomePageSetupMaster` 129, `UpdateHomePageSetupMaster` 130, and `DeleteHomePageSetupMaster` 165 (`Enums.cs`).

## API endpoints

Save, update, remove, and the setup grid are WebForms postbacks. This page has no API layer.

The Home surfaces that read the same table do.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/dashBoard/GetDynamicLinksDetail` | query `employerId` (string, passed through), query `module` (string, passed through). The controller adds no required check of its own. The route runs `Authorize` and `assertEmployerAccess('employerId')` first | Return quick-link rows. `module=Dashboard` keeps `IsEnabled = 1` and non-deleted rows. Any other module, including the procedure default `HomePageSetup`, returns every non-deleted row for the employer, including disabled links | `DashBoardRoutes.js:34`, `dashboardController.js:406`, `dashBoardDAL.js:400` executes `SP_GetAllDashboardOptions` |

`EmployeeQuickLinks.js` sends `module=Dashboard`. `SiteMain.Master` does the same through `DashboardDAL`. `Site.Master` and `OpenFile.aspx` omit the module, so the procedure default `HomePageSetup` applies and disabled links stay in the result.

`DashBoardRoutes_V2.js` and `DashBoardRoutes_V3.js` declare the same path. `routeIndex.js` does not mount those files. `/api/v2/dashBoard` is `LicenseReadRoutes_V2.js`. `app.js` mounts `routeIndex` at `/api`.

## Stored procedures & tables involved

`SP_AdminDSH_UpdDashboardOpt` calls `USP_SaveHistory` with `@MainTableName = 'TGeoTaggingDetails'` and `@HistoryTableName = 'TGeoTaggingDetails_History'`. Delete calls the same procedure with `TDashboardOptions` and `TDashboardOptions_History`. `USP_SaveHistory` has no `CREATE PROCEDURE` script under `HRMS-DATABASE/HRMS`. Travel and Expense only synonyms it to `[HRM-CL-Prod].dbo.USP_SaveHistory`.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| [SP_AdminDSH_GetAllDashboardOptSetup](/docs/database/hrms/SP_AdminDSH_GetAllDashboardOptSetup) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_GetAllDashboardOptSetup.sql` | List non-deleted quick links for one employer, ordered by name | `llm-wiki/reference/tables/hrms.md` |
| [SP_AdminDSH_GetDashboardOpt](/docs/database/hrms/SP_AdminDSH_GetDashboardOpt) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_GetDashboardOpt.sql` | Read one quick link by id and employer | `llm-wiki/reference/tables/hrms.md` |
| [SP_AdminDSH_InsDashboardOpt](/docs/database/hrms/SP_AdminDSH_InsDashboardOpt) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_InsDashboardOpt.sql` | Prefix `IconImage` with `~\` when it does not already start that way, then insert one quick link. `isdeleted` stays the table default `N` | `llm-wiki/reference/tables/hrms.md` |
| [SP_AdminDSH_UpdDashboardOpt](/docs/database/hrms/SP_AdminDSH_UpdDashboardOpt) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_UpdDashboardOpt.sql` | Same icon prefix, history call against the geo-tagging names, then update one quick link by `Optionid` | `llm-wiki/reference/tables/hrms.md` |
| [SP_AdminDSH_DelDashboardOpt](/docs/database/hrms/SP_AdminDSH_DelDashboardOpt) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_DelDashboardOpt.sql` | Refuse when any selected row has `isenabled = 1`. Otherwise loop ids with `STRING_SPLIT`, write history, then set `IsDeleted` to `Y` using `dbo.Split` | `llm-wiki/reference/tables/hrms.md` |
| [Split](/docs/database/hrms/Split) | `HRMS-DATABASE/HRMS/FUNCTIONS/Split.sql` | Split the comma-separated option ids for the enabled check and the update | — |
| [SP_GetAllDashboardOptions](/docs/database/hrms/SP_GetAllDashboardOptions) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAllDashboardOptions.sql` | Home read. `Dashboard` returns enabled non-deleted rows. The default module `HomePageSetup` returns every non-deleted row | `llm-wiki/reference/tables/hrms.md` |
| [SP_InsertAuditTrail](/docs/database/hrms/SP_InsertAuditTrail) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertAuditTrail.sql` | Page-open audit row | — |
| [Sp_InsertActivityLog](/docs/database/hrms/Sp_InsertActivityLog) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Activity log for open, add, update, and delete | — |
| `USP_SaveHistory` | No script in `HRMS-DATABASE/HRMS` | Called by update and delete. Body was not read | — |
| `TDashboardOptions` | `HRMS-DATABASE/HRMS/TABLES/TDashboardOptions.sql` | Quick-link rows. Identity `Optionid`. No primary key and no foreign key in this script | `llm-wiki/reference/tables/hrms.md` |
| `TDashboardOptions_History` | No `TABLES/` script | Named in the data catalog and passed by delete into `USP_SaveHistory` | `llm-wiki/reference/tables/hrms.md` catalog row in `TDataCatalog_DML.sql` |

## Table relationships

`TABLES/TDashboardOptions.sql` declares columns and defaults. It declares no primary key and no foreign key. No other script in this database adds a foreign key on `TDashboardOptions`. Relationships below are taken from that DDL. The catalog row in `llm-wiki/reference/tables/hrms.md` also lists no parent table.

```mermaid
erDiagram
  TDashboardOptions {
    int Optionid "identity, no PK or FK declared"
    varchar OptionName
    varchar OptionDescription
    varchar ImageSource
    char OptionCategory
    varchar OptionURL
    varchar AttachmentPath
    bit IsEnabled
    int Employerid "no FK declared"
    char isdeleted
    nvarchar BackColor
    nvarchar IconImage
  }
  TDashboardOptions_History {
    string catalogOnly "named by delete history call, no CREATE TABLE script, no FK"
  }
```

Delete passes `@HistoryTableName = 'TDashboardOptions_History'` into `USP_SaveHistory`. Update passes `TGeoTaggingDetails` and `TGeoTaggingDetails_History`. Those geo-tagging names are arguments on the update procedure. They are not a declared relationship of `TDashboardOptions`.

## Known gaps

- `SP_AdminDSH_UpdDashboardOpt` calls `USP_SaveHistory` with `@MainTableName = 'TGeoTaggingDetails'`, `@HistoryTableName = 'TGeoTaggingDetails_History'`, and `@ID = 'Id'`. The older unprefixed `SP_UpdateDashboardOptions` passes `TDashboardOptions`, `TDashboardOptions_History`, and `@ID = 'Optionid'`. This page calls the `SP_AdminDSH_UpdDashboardOpt` constant.
- `USP_SaveHistory` is not scripted under `HRMS-DATABASE/HRMS/STOREPROCEDURE` or `Stored Procedures`. Its body was not read, so this guide does not state whether a mismatched history table aborts the following `UPDATE`.
- `DBHelper.AddDashboardOptions` (`DBHelper.cs:2470`), `DBHelper.UpdateDashboardOptions` (`DBHelper.cs:2493`), and `DBHelper.DeleteDashboardOptions` (`DBHelper.cs:2517`) still call the unprefixed names `SP_InsertDashboardOptions`, `SP_UpdateDashboardOptions`, and `SP_DeleteDashboardOptions`. No other file calls those three helpers. `DefaultPageSettings.aspx` uses `DefaultPageSetupBLL`.
- The matching unprefixed scripts remain in `STOREPROCEDURE/` (`SP_InsertDashboardOptions`, `SP_UpdateDashboardOptions`, `SP_GetDashboardOptions`, `SP_GetAllDashboardOptionsSetup`). `SP_DeleteDashboardOptions` is a constant and a `DBHelper` string, and it has no script in this database folder. None of these unprefixed names are the procedures this page executes.
- `DBHelper` region `Home Page Setup` (`DBHelper.cs:2795`) loads and saves home-page notification role mapping (`Sp_GetHomePageNotifications`, `SP_GetHomePageNotificationRoleMapping`, `SP_InsertHomePageNotificationMapping`). That region is a different screen.
- Delete refuses the whole selection when any chosen row has `isenabled = 1`. The administrator disables a link before it can be removed. The page always shows the returned message as a Success toast, including the refusal text. The `ErrorCode` branch in the click handler is commented out.
- `btnRemoveSelectedOption` increments `numberofRowsSelected` for every grid row. The "Please select atleast one record" warning runs only when that count is zero. With rows on the grid and none checked, the handler skips the procedure and shows no warning.
- Update sends `Optionid` and does not send `Employerid`. The get-one procedure filters by both.
- Attachment, image, and icon files are written to disk before the procedure runs. A failed procedure does not remove those files.
- `TDashboardOptions_History` is a catalog row and a history-procedure argument. It has no `CREATE TABLE` under `TABLES/`.
- SystemModel-2 does not name `DefaultPageSettings.aspx`. `docs/SystemModels/SystemModel-2/` has no workflow or context page for this feature. The TDG HRMS DB repo has no `llm-wiki/` tree; the catalog line was read from the Backstage mirror of that wiki.

## Reference

Confidence is high for the postback path from `DefaultPageSettings.aspx.cs` through `DefaultPageSetupBLL` and `DefaultPageSetupDLL` into the five `SP_AdminDSH_*` scripts, and for the Home read through `SP_GetAllDashboardOptions`. The history procedure those scripts execute has no body in this database folder.

### SourceCode

- `docs/SystemModels/SystemModel-2/` was searched. No page covers Home Page Setup or `TDashboardOptions`.
- `HRMS.Web/HRMS.Web/HRM/Settings/DefaultPageSettings.aspx`
- `HRMS.Web/HRMS.Web/HRM/Settings/DefaultPageSettings.aspx.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Masters/DefaultPageSetupBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Masters/DefaultPageSetupDLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DashboardDAL.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Components/EmployeeQuickLinks.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/Site.Master.cs`
- `HRMS.Web/HRMS.Web/SiteMain.Master.cs`
- `HRMS.Web/HRMS.Web/OpenFile.aspx.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (`TDashboardOptions`), read from the Backstage mirror. No domain page covers this table.
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (menu 23 under Admin Configuration)
- `HRMS-DATABASE/HRMS/DML/TDataCatalog_DML.sql` (`TDashboardOptions`, `TDashboardOptions_History`)
- `HRMS-DATABASE/HRMS/TABLES/TDashboardOptions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_InsDashboardOpt.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_UpdDashboardOpt.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_GetAllDashboardOptSetup.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_GetDashboardOpt.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminDSH_DelDashboardOpt.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAllDashboardOptions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateDashboardOptions.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Split.sql`
