---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Payroll Integration
---

# Payroll Integration

## Overview

An administrator opens **Admin Configuration → Payroll Integration** to jump into the external payroll product without typing a second password. The menu row (menu id 1152) loads `~/HRM/Integration/Saral.aspx` with an encrypted `mode` query string. When that value decrypts to `Admin` and the employer has a Poise payroll row, the page fills a hidden form with `UserName` and `Password` and posts it to `RedirectionUrl` in a new browser target. The dashboard iframe then returns to `DashBoardFlip.aspx`, so HRMS itself stays on Home.

The same page also serves a non-admin open. If a Poise row exists, it builds an ESS login: SHA-256 of `StaticText` plus the session `UUID`, the stored `Password`, and `EssUrl`, and posts that form the same way. If there is no Poise row and the employee has an email, it opens the Saral/SPP sign-in URL in a child window (cloud token or on-premises UUID), after a no-cors call to the logout URL. A missing session employee throws before either lookup. An admin open with no Poise row registers no script at all.

There is no Business Layer type and no HRMS Core API call on this screen. `Saral.aspx.cs` calls `DBHelper` only. Table blurbs for `TPoisePayrollDetails`, `TCustomerSettings`, and `TExternal_Payroll_Configuration` are in `llm-wiki/reference/tables/hrms.md`; `TTNEEmployerConfiguration` is in `llm-wiki/reference/tables/travelnexpense.md`. Those pages describe the tables, not this launcher.

## Workflow

```mermaid
flowchart TD
  Open["Open Saral.aspx from Payroll Integration"] --> Emp["Read LoggedInEmployee from session"]
  Emp --> Present{"Session employee present?"}
  Present -->|"no"| Throw["Throw on CustomerNumber before either procedure"]
  Present -->|"yes"| Cust["SP_GetCustomerSettings"]
  Cust --> Settings[("TCustomerSettings and joined employer rows")]
  Cust --> Poise["SP_Admin_GetPoisePayrollDetails"]
  Poise --> TPoise[("TPoisePayrollDetails")]
  Poise --> AdminMode{"Decrypted mode is Admin?"}
  AdminMode -->|"yes"| AdminRow{"Poise row exists?"}
  AdminRow -->|"yes"| AdminPost["generateToken with UserName Password RedirectionUrl"]
  AdminRow -->|"no"| NoScript["No redirect script"]
  AdminMode -->|"no"| EssRow{"Poise row exists?"}
  EssRow -->|"yes"| EssPost["generateToken with SHA256 StaticText plus UUID"]
  EssRow -->|"no"| Email{"Employee email present?"}
  Email -->|"no"| NoScript
  Email -->|"yes"| Cloud{"IsCloudOrOnPremises set?"}
  Cloud -->|"set"| TokenUrl["RefreshParent with SHA256 CustName MumbaiHive UUID"]
  Cloud -->|"empty"| UuidUrl["RefreshParent with base64 UUID"]
  AdminPost --> Ext["POST frmIntegration to external URL"]
  EssPost --> Ext
  TokenUrl --> Win["Open or reuse child window"]
  UuidUrl --> Win
  Ext --> Flip["Set dashboard iframe to DashBoardFlip.aspx"]
  Win --> Flip
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Payroll Integration
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin opens Payroll Integration
  Admin->>UI: Open Saral.aspx with encrypted mode
  UI->>App: Page_Load WebForms
  App->>SP: SP_GetCustomerSettings
  SP->>DB: Read customer Saral columns and joined settings
  App->>SP: SP_Admin_GetPoisePayrollDetails
  SP->>DB: Read TPoisePayrollDetails for EmployerId
  alt Mode decrypts to Admin and a Poise row exists
    App->>UI: Register generateToken UserName Password RedirectionUrl
    UI->>UI: POST UserNameOrUPN and Password to RedirectionUrl
  else Poise row exists and mode is not Admin
    App->>UI: Register generateToken hashed StaticText plus UUID
    UI->>UI: POST that form to EssUrl
  else No Poise row and employee email is present
    App->>UI: Register RefreshParent with Saral URL and logout URL
    UI->>UI: Fetch logout URL then open or navigate the child window
  end
  Note over Admin,DB: End - external payroll or Saral opens and the iframe loads DashBoardFlip
```

## Entry points

The live menu node is **Payroll Integration** under **Admin Configuration**. `DML/Tmenudetails DML.sql` nests menu value 1152 inside the Admin Configuration node, next to Payroll Details. The original seed is `DML/64841/DML_PayrollIntegration.sql`: `NavigateURL` `~/HRM/Integration/Saral.aspx` plus an encrypted `mode` query string, `PageName` `Saral.aspx`. `Page_Load` takes the administrator post only when `EncryptionDecryption.Decrypt` returns the literal `Admin`.

`docs/SystemModels/SystemModel-2` does not name `Saral.aspx`. ADR-007 and `operations/integrations/external-hr-payroll-systems.md` describe other payroll products (in-app wage calculation, outbound payroll API sync, and batch Hive/Poise jobs). They are not this menu item.

| Entry | Purpose |
|---|---|
| `~/HRM/Integration/Saral.aspx` | Payroll Integration launcher. Optional encrypted `mode` query string. |
| `~/HRM/Integration/PayrolIntegration.aspx` | Older sibling. Always posts Poise admin or ESS credentials from the signed-in role and logs activity type 341. Not the left-nav URL for this submenu. |

## Code → database call chain

No HRMS.Shared BLL type is on this path. Both database calls use Enterprise Library `Database.GetStoredProcCommand` through `DBHelper.m_returnDbObject` (`DBHelper.cs:74`).

| Entry | Method | Database |
|---|---|---|
| Every load, `Saral.aspx.cs:19-20` | Session `LoggedInEmployee`, then `DBHelper.GetCustomerSettings` (`DBHelper.cs:3431`) | `SP_GetCustomerSettings` with `@CustomerId`. This page uses `SaralIntegrationURL`, `SaralIntegrationLogoutURL`, `IsCloudOrOnPremises`, and `CustName`. The call sits before the `employee != null` guard, so a missing session throws on `CustomerNumber`. |
| Session user present, `Saral.aspx.cs:25` | `DBHelper.GetPoisePayrollDetails` (`DBHelper.cs:3724`) | `SP_Admin_GetPoisePayrollDetails` with `@EmployerId`. Returns `UserName`, `Password`, `RedirectionUrl`, `StaticText`, `EssUrl` from `TPoisePayrollDetails`. |
| Admin branch, `Saral.aspx.cs:26-39` | Decrypt `Request.QueryString["mode"]`. When it equals `Admin` and a Poise row exists, register `generateToken` | No further stored procedure. The browser posts `UserNameOrUPN` and `Password` to `RedirectionUrl`. |
| ESS branch, `Saral.aspx.cs:52-59` | `ComputeSha256Hash(StaticText + UUID)` and register `generateToken` | No further stored procedure. The browser posts to `EssUrl`. |
| Saral fallback, `Saral.aspx.cs:61-86` | Default URL from `Web.config` key `SaralIntegration`, overridden by customer URL columns; register `RefreshParent` | No further stored procedure. The browser opens the external URL. |

`Saral.aspx.cs` does not call `CommonUtil.LogActivity`. The sibling page does, at `PayrolIntegration.aspx.cs:20`, with `ActivityDescription.PayrollDetails` (`Enums.cs:284`, value 341).

## API endpoints

This feature has no HRMS Core API, PageMethod, or Web API layer. The screen is a WebForms `Page_Load` that emits JavaScript (`Saral.aspx`).

The browser then does one of two client-side calls, neither of which hits HRMS:

| Call | Target | Parameters | Purpose |
|---|---|---|---|
| `POST` form `frmIntegration` (`Saral.aspx` `generateToken`) | `RedirectionUrl` or `EssUrl` from the Poise row, `target="_blank"` | Hidden fields `UserNameOrUPN` and `Password` | SSO into the external payroll product. |
| `fetch` then `window.open` (`Saral.aspx` `RefreshParent`) | Customer or `Web.config` Saral URL, plus logout URL | Query `token` and `strEMPID`, or `uuid` and `CookieID=ESSUUID` | Open Saral/SPP after a no-cors logout fetch. |

Default Saral base URL is `Web.config` appSetting `SaralIntegration` (`https://testing.sppcloud.com/users/sign_in` at both the first and the later duplicate key). `SaralIntegrationData` is a different key and this page does not read it.

## Stored procedures & tables involved

`SP_Admin_GetPoisePayrollDetails` is not a file under `HRMS-DATABASE`. The body below is the live DEV definition: `SELECT UserName, Password, RedirectionUrl, StaticText, EssUrl FROM TPoisePayrollDetails WHERE employerid = @EmployerId`. It does not filter `IsActive`. `SP_GetCustomerSettings` also reads `tDocSequenceNumberGenerator`, `TCustomerSettingsEmployeeTagAudit`, and the parent employer's `TCustomerSettings` row. This page does not use those columns, nor the external-payroll or travel-expense columns on the same result.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `SP_GetCustomerSettings` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomerSettings.sql` | Customer settings, including Saral URL columns, for the fallback path. | `llm-wiki/reference/tables/hrms.md` (`TCustomerSettings`) |
| `SP_Admin_GetPoisePayrollDetails` | Not inventoried (live DEV definition only) | Poise/payroll SSO fields for one employer. | `llm-wiki/reference/tables/hrms.md` (`TPoisePayrollDetails`) |
| `TPoisePayrollDetails` | `HRMS-DATABASE/HRMS/TABLES/TPoisePayrollDetails.sql` | Employer SSO user name, password, redirect URL, static text. | `llm-wiki/reference/tables/hrms.md` |
| `TCustomerSettings` | `HRMS-DATABASE/HRMS/TABLES/TCustomerSettings.sql` | `SaralIntegration`, `SaralIntegrationURL`, `SaralIntegrationLogoutURL`, `IsCloudOrOnPremises`, `CustName`. | `llm-wiki/reference/tables/hrms.md` |
| `TEmployerDetails` | `HRMS-DATABASE/HRMS/TABLES/TEmployerDetails.sql` | Inner join in `SP_GetCustomerSettings` on `EmployerId`; parent override via `ParentEmployerid`. | `llm-wiki/reference/tables/hrms.md` |
| `TExternal_Payroll_Configuration` | `HRMS-DATABASE/HRMS/TABLES/TExternal_payroll_configuration.sql` | Left join on `CustomerId`. API key and base URL columns are unused by `Saral.aspx.cs`. | `llm-wiki/reference/tables/hrms.md` |
| `TTNEEmployerConfiguration` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/TTNEEmployerConfiguration.sql` | Left join on `EmployerId`. Travel flags are unused by this page. | `llm-wiki/reference/tables/travelnexpense.md` |

## Table relationships

`llm-wiki/reference/tables/hrms.md` lists these tables and has no `erDiagram`. The diagram uses the `CREATE TABLE` scripts and the joins the procedures perform. A join is drawn as a foreign key only when the script declares one.

`TEmployerDetails` declares `FK_Pref_Employerid` from `Employerid` to itself. That is not `ParentEmployerid`. `TPoisePayrollDetails` has no primary-key or foreign-key constraint in `TABLES/TPoisePayrollDetails.sql`. `TCustomerSettings` primary key is `Id`; `EmployerId` is not a declared foreign key. `TExternal_Payroll_Configuration` has a unique `CustomerId` and no foreign key to `TCustomerSettings`.

```mermaid
erDiagram
  TCustomerSettings }o..o| TEmployerDetails : "EmployerId no FK declared"
  TPoisePayrollDetails }o..o| TEmployerDetails : "EmployerId no FK declared"
  TExternal_Payroll_Configuration }o..o| TCustomerSettings : "CustomerId no FK declared"
  TTNEEmployerConfiguration }o..o| TEmployerDetails : "EmployerId no FK declared"
  TEmployerDetails ||--o{ TEmployerDetails : "ParentEmployerid no FK declared"
```

Live DEV `TPoisePayrollDetails` includes `EssUrl`, which `SP_Admin_GetPoisePayrollDetails` selects. `TABLES/TPoisePayrollDetails.sql` and `DDL/67752_Createtable_TPoisePayrollDetails.sql` do not. `DML/Add_Column_TPoisePayrollDetails.sql` adds `ApplicationInstanceId` only, and the read procedure does not return that column.

## Known gaps

- **No SystemModel-2 page for this menu.** ADR-007 (`architecture/adr/007-two-independent-payroll-paths.md`) splits in-app `HRM/PayCalculation` from outbound payroll API sync. `operations/integrations/external-hr-payroll-systems.md` covers Hive payroll pull, HRMS-to-Hive push, and the HighRise/Poise employee-master jobs. None of them name `Saral.aspx`.
- **`SP_Admin_GetPoisePayrollDetails` is not in the Liquibase tree.** `DBHelper` calls it and DEV has the object. There is no `STOREPROCEDURE/SP_Admin_GetPoisePayrollDetails.sql`. `TDataCatalog_DML.sql` lists it as a reader of `TPoisePayrollDetails` and records no writer.
- **`EssUrl` is missing from the baseline table script** even though the ESS branch and the live procedure require it.
- **No activity log on the menu page.** `PayrolIntegration.aspx.cs` logs activity 341. `Saral.aspx.cs` does not. The sibling also indexes `Rows[0]` with no empty-table check.
- **Admin mode with no Poise row is a no-op.** The `else if` ESS/Saral path runs only when `mode` is not `Admin`.
- **Null session throws.** `GetCustomerSettings(employee.CustomerNumber)` runs before `if (employee != null)` (`Saral.aspx.cs:20-21`).
- **Credentials go to the browser.** Admin and ESS branches embed user name and password in `ScriptManager.RegisterStartupScript` and post them from the client. `GetSaltSize`, `GetRandomBytes`, and `AES_Encrypt` on the same class are not called by `Page_Load`.
- **`SaralIntegration` bit is unused here.** The fallback chooses the token URL from a non-empty `IsCloudOrOnPremises` string, not from the `SaralIntegration` flag. `Web.config` defines `SaralIntegration` twice (lines 75 and 126); both values are currently the testing SPP URL.
- **Other Poise objects are out of scope.** `SP_Get_PoisePayRollDetails` is called by `HRMS.PoisePayroll`, not by this page. `HRMS_SARAL_WebAPI` and `HRMS.HighRise` read and write `tPoisePayroll*` staging tables through `SP_GETPoisePayroll*` / `SP_InsertPoisePayroll*`. Those are employee-master sync jobs, not the Admin Configuration launcher.
- **DB repo has no `llm-wiki` folder in this workspace.** Table blurbs were read from the Backstage mirror of those paths. No domain page supplies an ER diagram for this feature.

## Reference

Confidence is **high** for the WebForms page, the `DBHelper` methods, and the DEV body of `SP_Admin_GetPoisePayrollDetails`. Foreign keys are only those declared on the table scripts. The joins in the diagram are not declared. SystemModel-2 covers neighboring payroll products and does not name this screen.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Integration/Saral.aspx`
- `HRMS.Web/HRMS.Web/HRM/Integration/Saral.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Integration/PayrolIntegration.aspx.cs` (sibling launcher only)
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs` (`m_returnDbObject`, `GetCustomerSettings`, `GetPoisePayrollDetails`)
- `HRMS.Shared/HRMS.Security/Security-Class/Encryption-Decryption.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`PayrollDetails` = 341, sibling page only)
- `HRMS.Web/HRMS.Web/Web.config` (`SaralIntegration`)
- `docs/SystemModels/SystemModel-2/architecture/adr/007-two-independent-payroll-paths.md` (adjacent, not this menu)
- `docs/SystemModels/SystemModel-2/operations/integrations/external-hr-payroll-systems.md` (adjacent batch jobs)

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (Backstage mirror; no `llm-wiki` tree in the DB repo)
- `llm-wiki/reference/tables/travelnexpense.md` (`TTNEEmployerConfiguration`)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomerSettings.sql`
- `HRMS-DATABASE/HRMS/TABLES/TPoisePayrollDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TCustomerSettings.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployerDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TExternal_payroll_configuration.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/TTNEEmployerConfiguration.sql`
- `HRMS-DATABASE/HRMS/DML/64841/DML_PayrollIntegration.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (menu 1152 under Admin Configuration)
- `HRMS-DATABASE/HRMS/DML/Add_Column_TPoisePayrollDetails.sql`
- Live DEV `dbo.SP_Admin_GetPoisePayrollDetails` (not inventoried as a SQL file)
