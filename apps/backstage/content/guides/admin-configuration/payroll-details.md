---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Payroll Details
---

# Payroll Details

## Overview

An administrator or employee needs a one-click jump from HRMS into the Poise payroll product for their employer. They open **Admin Configuration → Payroll Details**. The screen has no grid and no save button. On every load it records a page-access activity, reads the one Poise credential row stored for the session employer, and posts a user name and password to an external payroll URL in a new browser window. The dashboard iframe then returns to the home flip page.

Who gets which credentials depends on the session role:

- **Administrator** (`UserRoleType` uppercased equals `ADMINISTRATOR`) — posts the stored `UserName`, `Password`, and `RedirectionUrl`.
- **Everyone else** — builds the user name as the SHA-256 hex of `StaticText` plus the uppercase session `UUID` (set at login), posts the stored `Password`, and uses `EssUrl` as the target.

There is no Business Layer class on this path. The WebForms page calls `DBHelper.GetPoisePayrollDetails` and `CommonUtil.LogActivity` directly. The page does not write payroll configuration.

`docs/SystemModels/SystemModel-2` does not document this menu. Its payroll-core context and ADR-007 cover the in-app payroll run and a separate outbound payroll sync, and they leave Poise and SARAL out of that context. `llm-wiki/reference/tables/hrms.md` describes `TPoisePayrollDetails` as Poise connection and authentication config, with no referenced parent tables.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration → Payroll Details"] --> Page["PayrolIntegration.aspx Page_Load"]
  Page --> Log["CommonUtil.LogActivity type 341"]
  Log --> Act["ActivityHelper.LogActivity"]
  Act --> SpLog["Sp_InsertActivityLog"]
  SpLog --> TLog[("TActivityLog")]
  SpLog --> RoleLookup["TUserEmployee, TUsers, TRoles"]
  Page --> Read["DBHelper.GetPoisePayrollDetails"]
  Read --> Sp["SP_Admin_GetPoisePayrollDetails"]
  Sp --> TPoise[("TPoisePayrollDetails")]
  Page --> Role{"UserRoleType is ADMINISTRATOR?"}
  Role -->|"yes"| AdminCreds["UserName, Password, RedirectionUrl"]
  Role -->|"no"| EssCreds["SHA256 of StaticText plus UUID, Password, EssUrl"]
  AdminCreds --> Js["generateToken posts the form"]
  EssCreds --> Js
  Js --> Ext["External Poise window"]
  Js --> Flip["Dashboard iframe to DashBoardFlip.aspx"]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as Payroll Details
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Payroll Details
  User->>UI: Open PayrolIntegration.aspx
  UI->>App: Page_Load
  App->>SP: Sp_InsertActivityLog
  SP->>DB: Insert TActivityLog after role lookup
  App->>SP: SP_Admin_GetPoisePayrollDetails
  SP->>DB: Read TPoisePayrollDetails for EmployerId
  alt Role is ADMINISTRATOR
    App->>UI: Startup script with stored UserName Password RedirectionUrl
  else Other role
    App->>App: SHA-256 of StaticText plus session UUID
    App->>UI: Startup script with hash Password EssUrl
  end
  UI->>UI: generateToken posts the form and resets the dashboard iframe
  Note over User,DB: End - external payroll window opened with posted credentials
```

## Entry points

SystemModel-2 `domain/contexts/payroll-core.md` and `architecture/adr/007-two-independent-payroll-paths.md` do not name this screen. They describe `HRM/PayCalculation` (payroll run) and the outbound leave/attendance payroll sync, and they mark Poise and SARAL as outside payroll-core. The live menu row is still **Payroll Details** under **Admin Configuration**.

DEV `TMenuDetails` has 220 active rows for menu id 413. Every row uses `NavigateURL` `~/HRM/Integration/PayrolIntegration.aspx` and `PageName` `PayrolIntegration.aspx`. The hierarchy XML in `DML/Tmenudetails DML.sql` places value 413 as a direct child of Admin Configuration (value 3).

| Entry | Purpose |
|---|---|
| `~/HRM/Integration/PayrolIntegration.aspx` | Hidden form plus `Page_Load` redirect into Poise. Filename spelling is `Payrol` (one `l`). |
| Session `LoggedInUser` | `SessionVariable.LOGGED_IN_USER`. Supplies `EmployerId` and `UserRoleType`. |
| Session `UUID` | Set in `Login.aspx.cs` from the login user-details row. Used only on the non-administrator path. |

The sibling menu **Payroll Integration** (id 1152) opens `Saral.aspx`. The Poise scheduler (`HRMS.PoisePayroll`) calls `SP_Get_PoisePayRollDetails`. Neither is this menu item.

## Code → database call chain

No BLL type is on this path. `DBHelper` and `ActivityHelper` use Enterprise Library `GetStoredProcCommand`.

| Entry | Method | Database |
|---|---|---|
| Every load, `PayrolIntegration.aspx.cs:20` | `CommonUtil.LogActivity` (`Common.cs:53`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`, `BeginInvoke`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog`. Inserts `TActivityLog`. Reads `TRoles` via `TUsers.RoleID` and `TUserEmployee.UserID`. Activity type id is `ActivityDescription.PayrollDetails` = 341 (`Enums.cs:284`). |
| Every load, `PayrolIntegration.aspx.cs:23` | `DBHelper.GetPoisePayrollDetails` (`DBHelper.cs:3719`) | `SP_Admin_GetPoisePayrollDetails` with `@EmployerId` (`DBHelper.cs:3722`). Selects `UserName`, `Password`, `RedirectionUrl`, `StaticText`, `EssUrl` from `TPoisePayrollDetails`. |
| Admin branch, `PayrolIntegration.aspx.cs:24-29` | `UserRoles.GetUserRole` (`Common.cs:791`) equals `Constants.Administrator` (`Constants.cs:21`, value `ADMINISTRATOR`) | No stored procedure. Uses row `UserName`, `Password`, `RedirectionUrl`. |
| Non-admin branch, `PayrolIntegration.aspx.cs:33-38` | `ComputeSha256Hash` (`PayrolIntegration.aspx.cs:42`) on `StaticText` + uppercase session `UUID` | No stored procedure. Uses row `Password` and `EssUrl`. |
| Browser, `PayrolIntegration.aspx:4-14` | `generateToken` sets history and title to Home, posts `#frmIntegration` to the chosen URL (`target="_blank"`), then sets `#MainContent_frmDashBoard` to `DashBoardFlip.aspx` | No stored procedure. External Poise login receives form fields `UserNameOrUPN` and `Password`. |

## API endpoints

This screen is a WebForms page load plus a client-side form POST to the URL from `TPoisePayrollDetails`. It does not call `HRMS.CoreAPI` and does not use a WebForms postback button.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET (page) | `~/HRM/Integration/PayrolIntegration.aspx` | Session `LoggedInUser` (`EmployerId`, `UserRoleType`, required for a successful load) and session `UUID` (optional; missing becomes an empty string on the non-admin path) | Load credentials and emit `generateToken` | `PayrolIntegration.aspx.cs:18` |
| POST (browser) | Value of `RedirectionUrl` or `EssUrl` | Form fields `UserNameOrUPN` (string, required by the posted form), `Password` (string, required by the posted form) | Open Poise in a new window or tab (`target="_blank"`) | `PayrolIntegration.aspx:20-24` |

## Stored procedures & tables involved

`SP_Admin_GetPoisePayrollDetails` and `SP_Get_PoisePayRollDetails` are not in the Liquibase `STOREPROCEDURE` tree. The bodies below were read from DEV `OBJECT_DEFINITION` on 2026-12-16. `llm-wiki/` is not present under the TDG HRMS DB repo; the table blurbs are from the Backstage mirror of `llm-wiki/reference/tables/hrms.md`. That page has no `erDiagram` for these tables.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Writes one `TActivityLog` row and looks up the employee's role name. | `llm-wiki/reference/tables/hrms.md` (`TActivityLog`) |
| `SP_Admin_GetPoisePayrollDetails` | Not in the Liquibase inventory. DEV body selects `UserName`, `Password`, `RedirectionUrl`, `StaticText`, `EssUrl` where `employerid = @EmployerId`. | Page credential read. No `IsActive` filter. | — |
| `SP_Get_PoisePayRollDetails` | Not in the Liquibase inventory. DEV body selects employer, credentials, API columns, and `ApplicationInstanceId` where `ISNULL(IsActive,1) = 1` and an optional employer match. It does not return `EssUrl`. | Scheduler read. This page does not call it. | — |
| `TPoisePayrollDetails` | `HRMS-DATABASE/HRMS/TABLES/TPoisePayrollDetails.sql` | Per-employer Poise user name, password, admin redirect URL, and related API fields. | `llm-wiki/reference/tables/hrms.md` |
| `TActivityLog` | `HRMS-DATABASE/HRMS/TABLES/TActivityLog.sql` | Page-access row for activity type 341. | `llm-wiki/reference/tables/hrms.md` |
| `TUserEmployee`, `TUsers`, `TRoles` | matching `TABLES/` scripts | Role-name lookup inside `Sp_InsertActivityLog`. | `llm-wiki/reference/tables/hrms.md` |

DEV `TPoisePayrollDetails` columns, in order: `Id`, `EmployerId`, `UserName`, `Password`, `RedirectionUrl`, `CreatedDate`, `CreatedBy`, `StaticText`, `EssUrl`, `IsActive`, `IsAuthenticateAPI`, `UpdateAPI`, `ApplicationInstanceId`. The checked-in `CREATE TABLE` stops at `UpdateAPI`. `DML/Add_Column_TPoisePayrollDetails.sql` adds only `ApplicationInstanceId`. `DDL/67752_PoiseRollChanges.sql` adds `IsActive`, `IsAuthenticateAPI`, and `UpdateAPI` when missing. No checked-in script adds `EssUrl`.

## Table relationships

`llm-wiki/reference/tables/hrms.md` lists `TPoisePayrollDetails`, `TActivityLog`, and `TUserEmployee` with no referenced parents, and lists `TUsers` against `TRoles`. The `CREATE TABLE` scripts declare a foreign key only on `TUsers.RoleID`. DEV `sys.foreign_keys` for `TPoisePayrollDetails` returns no rows. Joins below that are not declared are labeled that way.

```mermaid
erDiagram
  TPoisePayrollDetails }o..o| TEmployerDetails : "EmployerId no FK declared"
  TActivityLog }o..o| TUserEmployee : "EmployeeId no FK declared"
  TUserEmployee }o..o| TUsers : "UserID no FK declared"
  TUserEmployee }o..o| TEmployee : "EmployeeID no FK declared"
  TUsers }o--|| TRoles : "RoleID FK"
```

`TActivityLog` and `TUserEmployee` have no primary key and no foreign key in their table scripts. `TActivityLog.ActivityTypeId` is not declared against `TActivityLogTypes`.

## Known gaps

- **No SystemModel-2 page for this menu.** `payroll-core` and ADR-007 name other payroll paths and exclude Poise and SARAL from payroll-core. They do not say whether `PayrolIntegration.aspx` is compiled or dead. The menu table and the page source are the evidence that this URL is the live Admin Configuration item.
- **`SP_Admin_GetPoisePayrollDetails` is not in the Liquibase inventory.** There is no matching `.sql` under `HRMS-DATABASE/HRMS/STOREPROCEDURE/`. The procedure body used here was read from DEV.
- **`SP_Get_PoisePayRollDetails` is also missing from the inventory.** Same DEV-only source. It filters `IsActive` and does not return `EssUrl`, so it is not a drop-in replacement for the page procedure.
- **`EssUrl` is live but not in the checked-in CREATE or ALTER scripts.** DEV has the column as `nvarchar(500)` nullable. `TABLES/TPoisePayrollDetails.sql` omits it.
- **No empty-row guard.** `Page_Load` always uses `dtPayrollDetails.Rows[0]`. A null table (the helper returns null when the command yields no dataset) or a missing employer row throws before the redirect script runs. A null `LoggedInUser` throws on `EmployerId` before the role branch.
- **No `IsActive` filter on the page SP.** `SP_Admin_GetPoisePayrollDetails` selects by `employerid` only.
- **Credentials are posted to the external URL in clear form fields.** The page also embeds them inside a `RegisterStartupScript` string.
- **Non-admin path needs session `UUID`.** Login sets it from the user-details query. A missing `UUID` still hashes `StaticText` concatenated with an empty string (`Convert.ToString` of a null session value).
- **Activity insert is fire-and-forget.** `LogUserActivity.LogActivity` calls `BeginInvoke`. `ActivityLog.LogActivityAsync` throws `NotImplementedException` when the insert does not return 1, on that background path. Activity type 341 is an application enum; the procedure does not read `TActivityLogTypes`.
- **No writer on this screen.** `TDataCatalog_DML.sql` records `No writer found` for `TPoisePayrollDetails` on Admin Configuration > Payroll Details. `DML/Add_Column_TPoisePayrollDetails.sql` contains only a commented `UPDATE`. How rows are maintained is outside this page.
- **Related payroll paths are out of scope.** Menu 1152 (`Saral.aspx`), `HRM/PayCalculation`, `HRMS.FetchPayrollDetail`, `HRMS.PoisePayroll`, and the `SP_GETPoisePayroll*` / `SP_InsertPoisePayroll*` sync procedures are different features.
- **DB repo has no `llm-wiki/` tree.** Table descriptions were taken from the Backstage mirror, not from a domain page with its own diagram.

## Reference

Confidence is **high** for the WebForms page, the `DBHelper` call, the activity-log path, the menu URL (220 DEV rows), and the DEV definitions of `SP_Admin_GetPoisePayrollDetails` and `SP_Get_PoisePayRollDetails`. Confidence is lower for cross-environment procedure parity because those two procedures have no Liquibase script. Foreign keys are only those declared on the table scripts, plus a DEV check that `TPoisePayrollDetails` has none.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Integration/PayrolIntegration.aspx`
- `HRMS.Web/HRMS.Web/HRM/Integration/PayrolIntegration.aspx.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.Shared/HRMS.DataContract/Common/SessionVariable.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/HRMS.Common/Constants.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/ActivityLog/ActivityLog.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Web/HRMS.Web/Login.aspx.cs` (session `UUID`)
- `HRMS.PoisePayroll/HRMS.PoisePayroll/HRMSDBContext.cs` (scheduler path only)
- `docs/SystemModels/SystemModel-2/domain/contexts/payroll-core.md`
- `docs/SystemModels/SystemModel-2/architecture/adr/007-two-independent-payroll-paths.md`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (read from `apps/backstage/content/llm-wiki/reference/tables/hrms.md`; no `llm-wiki/` folder in the DB repo)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql`
- `HRMS-DATABASE/HRMS/TABLES/TPoisePayrollDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TActivityLog.sql`
- `HRMS-DATABASE/HRMS/TABLES/TUserEmployee.sql`
- `HRMS-DATABASE/HRMS/TABLES/TUsers.sql`
- `HRMS-DATABASE/HRMS/DDL/67752_Createtable_TPoisePayrollDetails.sql`
- `HRMS-DATABASE/HRMS/DDL/67752_PoiseRollChanges.sql`
- `HRMS-DATABASE/HRMS/DML/Add_Column_TPoisePayrollDetails.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (menu node text Payroll Details, value 413, under Admin Configuration)
- `HRMS-DATABASE/HRMS/DML/64841/DML_PayrollIntegration.sql` (sibling menu 1152, not this page)
- `HRMS-DATABASE/HRMS/DML/TDataCatalog_DML.sql` (`TPoisePayrollDetails` catalog row)
- DEV `OBJECT_DEFINITION` for `SP_Admin_GetPoisePayrollDetails` and `SP_Get_PoisePayRollDetails`
- DEV `TMenuDetails` for menu ids 413 and 1152
- DEV `sys.columns` and `sys.foreign_keys` for `TPoisePayrollDetails`
