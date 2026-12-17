---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Permission Setup
---

# Permission Setup

## Overview

An administrator needs Travel and Expense actions (create travel, approve expense, global organisation pickers, and the rest of the T&E claim catalog) granted by **role** or by **one employee**. On **Admin Configuration → Travel and Expense → Permission Setup** (menu node **96**, parent **95**) they open `PermissionSetup.aspx`. That page only logs activity **328**, seeds hidden session fields, and loads the webpack Travel and Expense React app. The React route `MANAGE_PERMISSIONS` mounts **ManagePermissions** with two tabs: **Setup Permission** and **View Permission**.

On Setup Permission they pick an organisation when they hold claim `TE032` (global access), choose **Role** or **Employee**, and tick Travel (`ModuleID` 1), Expense (`ModuleID` 2), or Other (`ModuleID` 0) checkboxes. Claim `TE028` (acknowledge expense request) is dropped from the list before it is shown. Save replaces that role’s or employee’s rows in `TCLAIM_ASSIGNMENT` in the Travel and Expense database. Employee-specific rows are stored with `RoleId` 0. **Reset to Role Based Permissions** deletes only that employee’s rows so the role assignment applies again. View Permission lists every employee-scoped assignment (`EmployeeId > 0`) for the signed-in employer’s root-employer tree.

**Who is involved:**

- **Administrator** with the Permission Setup menu — grants or revokes T&E claims for a role or one employee.
- **Global-access administrator** (claim `TE032`) — sees the organisation dropdown fed by `SP_GetGlobalAccessEmployerList`.
- **Employee** — never uses this screen. Their effective T&E claims are read elsewhere through `Sp_TnE_GetUserClaims`.

Access Right Management (`TRoles` page mapping) is a different Admin Configuration screen. This one writes the T&E claim catalog on `TCLAIM` / `TCLAIM_ASSIGNMENT`. Training, RA, and Conference Room Booking each have their own Permission Setup menu nodes.

There is no SystemModel-2 domain page for this screen. Table blurbs for `TCLAIM` and `TCLAIM_ASSIGNMENT` are in `llm-wiki/reference/tables/travelnexpense.md`. The glossary notes that “Claim” recurs across satellite modules (`llm-wiki/glossary/ubiquitous-language.md`, `llm-wiki/glossary/business-entities.md`). There is no domain page with an `erDiagram` for these tables, so the diagram below is taken from the table scripts.

## Workflow

```mermaid
flowchart TD
  Menu["Admin Configuration / Travel and Expense / Permission Setup menu 96"] --> Page["PermissionSetup.aspx loads travelandexpenses bundle"]
  Page --> Act["Sp_InsertActivityLog activity 328"]
  Page --> Route["React route MANAGE_PERMISSIONS ManagePermissions"]
  Route --> Setup["Setup Permission tab"]
  Route --> View["View Permission tab"]
  Setup --> Org{"Has TE032 global access"}
  Org -->|yes| OrgAPI["GET GetGlobalAccessEmployerList"]
  OrgAPI --> OrgSP["SP_GetGlobalAccessEmployerList"]
  Org -->|no| Roles["GET GetAllRoles"]
  OrgSP --> Roles
  Roles --> RolesSP["Sp_TnE_GetAllRoles"]
  RolesSP --> Mode{"Search by Role or Employee"}
  Mode -->|Role| LoadR["GET GetClaimsForEmployeeAndRole searchType R"]
  Mode -->|Employee| Search["GET GetEmployeeDetails"]
  Search --> SearchSP["Sp_TnE_SearchEmployee"]
  SearchSP --> LoadE["GET GetClaimsForEmployeeAndRole searchType E"]
  LoadR --> ClaimsSP["Sp_TnE_GetClaimsForEmployeeAndRole"]
  LoadE --> ClaimsSP
  ClaimsSP --> Merge["handleClaimData drops TE028"]
  Merge --> Save["POST InsertClaimsBySearchType"]
  Save --> Del["Sp_TnE_DeleteClaimsByRole"]
  Del --> Ins["Sp_TnE_InsertClaimsByRole for each checked claim"]
  LoadE --> Reset["POST ResetEmployeeClaims"]
  Reset --> DelOnly["Sp_TnE_DeleteClaimsByRole only"]
  View --> ViewAPI["GET GetAllClaims"]
  ViewAPI --> ViewSP["Sp_TnE_GetAllClaims"]
  Ins --> Assign[("TCLAIM_ASSIGNMENT")]
  Del --> Assign
  DelOnly --> Assign
  ViewSP --> Assign
```

## Request journey

### Save role or employee claims

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Setup Permission
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin confirms added and removed claims
  Admin->>UI: Yes on Confirmation Required
  UI->>App: POST /api/Employee/InsertClaimsBySearchType
  App->>SP: Sp_TnE_DeleteClaimsByRole for that role or employee and employer
  SP->>DB: Delete matching TCLAIM_ASSIGNMENT rows and log activity 171
  loop each claim with IsClaimExists true
    App->>SP: Sp_TnE_InsertClaimsByRole
    SP->>DB: Insert one TCLAIM_ASSIGNMENT row and log activity 171
  end
  Note over Admin,DB: End - Permissions Updated dialog then reload
```

When the employee’s checked set is exactly the role’s set and every catalog claim is a role claim, the UI sends every `IsClaimExists` as false. Delete still runs and the insert loop adds nothing, which clears the employee-specific rows.

### Reset employee to role-based claims

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Setup Permission
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin resets one employee off user-specific claims
  Admin->>UI: Reset to Role Based Permissions
  UI->>App: POST /api/Employee/ResetEmployeeClaims
  App->>SP: Sp_TnE_DeleteClaimsByRole with searchType E
  SP->>DB: Delete that employee TCLAIM_ASSIGNMENT rows and log activity 171
  Note over Admin,DB: End - Permissions Updated dialog then reload
```

## Entry points

The live screen is the WebForms host `HRM/TravelAndExpense/PermissionSetup.aspx`. It does not post back for claim saves. Claim work goes through the Travel and Expense Web API `EmployeeController` (`[Route("api/Employee/{action}")]`) against `DBSource.TravelAndExpense`. The React route is only this ASPX path. SourceCode SystemModel-2 has no Travel and Expense permission page. `Areas/ManageClaims/ManageClaims.js` still calls the older claim APIs and is not registered in `Areas/routes.js`.

| Entry point | Purpose | Live? |
|---|---|---|
| `~/HRM/TravelAndExpense/PermissionSetup.aspx` (`RouteConstants.MANAGE_PERMISSIONS`, menu **96**, parent **95**) | Host page; seeds employee/employer hidden fields; loads React | Yes |
| Setup Permission tab (`ManagePermissions` eventKey 1) | Role or employee claim grant UI | Yes |
| View Permission tab (`ManagePermissions` eventKey 2) | Read-only grid of employee claim assignments | Yes |
| `CommonUtil.LogActivity(TnEPermissionSetup)` on `Page_Load` | Activity type **328** | Yes |
| `ManageClaims.js` plus `GET GetClaimsByRole` / `GET GetClaimsBySearchType` / `POST InsertClaimsByRole` | Older claim UI and APIs still in the repo | Not on this route |

## Code → database call chain

The React UI calls `APIHelper` (axios `baseURL` `process.env.API_URL`, Bearer token from `localStorage`) into Travel and Expense `EmployeeController`. Claim reads and writes use Dapper on `DBSource.TravelAndExpense`. Page-open activity uses Enterprise Library `DatabaseFactory` and `Sp_InsertActivityLog` on the default HRMS database. `GetAllClaims` and `GetClaimsForEmployeeAndRole` call `EmployeeDAL` directly from the controller.

| Step | Entry point | App code | Stored procedure |
|---|---|---|---|
| Activity on open | `PermissionSetup.aspx.cs:32` | `CommonUtil.LogActivity` (`Common.cs:53`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:13`) | `Sp_InsertActivityLog` (HRMS; activity **328**) |
| Organisation list when `TE032` | `setupPermissions.js:91` | `EmployeeController.GetGlobalAccessEmployerList` (`EmployeeController.cs:204`) → `EmployeeBLL.GetGlobalAccessEmployerList` (`EmployeeBLL.cs:130`) → `EmployeeDAL.GetGlobalAccessEmployerList` (`EmployeeDAL.cs:124`) | `SP_GetGlobalAccessEmployerList` (HRMS object; synonym in TRAVELNEXPENSE) |
| Role dropdown | `setupPermissions.js:110` | `EmployeeController.GetAllRoles` (`EmployeeController.cs:73`) → `EmployeeBLL.GetAllRoles` (`EmployeeBLL.cs:98`) → `EmployeeDAL.GetAllRoles` (`EmployeeDAL.cs:357`) | `Sp_TnE_GetAllRoles` |
| Load role or employee claim checkboxes | `setupPermissions.js:273` then `helper.js:3` | `EmployeeController.GetClaimsForEmployeeAndRole` (`EmployeeController.cs:322`) → `EmployeeDAL.GetClaimsForEmployeeAndRole` (`EmployeeDAL.cs:724`) | `Sp_TnE_GetClaimsForEmployeeAndRole` |
| Employee picker | `employeeSearchV1.js:66` | `EmployeeController.GetEmployeeDetails` (`EmployeeController.cs:21`) → `EmployeeBLL.GetEmployeeDetails` (`EmployeeBLL.cs:13`) → `EmployeeDAL.GetEmployeeDetails` (`EmployeeDAL.cs:22`) | `Sp_TnE_SearchEmployee` |
| Save claims | `setupPermissions.js:333` | `EmployeeController.InsertClaimsBySearchType` (`EmployeeController.cs:169`) → `EmployeeBLL.InsertClaimsBySearchType` (`EmployeeBLL.cs:58`) → `EmployeeDAL.DeleteClaimsBySearchType` (`EmployeeDAL.cs:218`) then `InsertClaimsBySearchType` (`EmployeeDAL.cs:270`) | `Sp_TnE_DeleteClaimsByRole` then `Sp_TnE_InsertClaimsByRole` per claim with `IsClaimExists` true |
| Reset employee claims | `setupPermissions.js:428` | `EmployeeController.ResetEmployeeClaims` (`EmployeeController.cs:345`) → `EmployeeBLL.ResetEmployeeClaims` (`EmployeeBLL.cs:138`) → `EmployeeDAL.DeleteClaimsBySearchType` (`EmployeeDAL.cs:218`) | `Sp_TnE_DeleteClaimsByRole` |
| View Permission grid | `viewPermission.js:23` | `EmployeeController.GetAllClaims` (`EmployeeController.cs:105`) → `EmployeeDAL.GetAllClaims` (`EmployeeDAL.cs:414`) | `Sp_TnE_GetAllClaims` |

`GetClaimsForEmployeeAndRole` returns one result set for `searchType` `R` (existence by `RoleId`) and two for `E` (role existence, then employee existence). The UI merges them in `handleClaimData` and hides `ClaimShortText` `TE028`. Role save sends `RoleId` of the selected role and `EmployeeId` 0. Employee save sends `RoleId` 0, `SearchType` `E`, and the selected `EmployeeId`. Delete matches `RoleId` when `searchType` is `R`, and `EmployeeId` when it is `E`, always scoped by `Employerid`.

## API endpoints

This screen is not a WebForms postback for claim data. The ASPX only loads the React shell. Claim traffic is HTTP to the Travel and Expense Web API, controller route `api/Employee/{action}`, with `[ClaimsAuthorize("TnE", "HRMS")]`. Paths below are relative to `process.env.API_URL`.

| Method | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/Employee/GetGlobalAccessEmployerList` | `employeeId` int, optional, default 0. Ignored. JWT employee id is required; missing JWT returns 401 | Organisations for global-access admins | `EmployeeController.cs:204` |
| GET | `/api/Employee/GetAllRoles` | `employerId` int, required | Role dropdown (`RoleID`, `RoleName`) | `EmployeeController.cs:73` |
| GET | `/api/Employee/GetClaimsForEmployeeAndRole` | `roleId` int required; `employerId` int required; `searchType` string required (`R` or `E`); `employeeId` int optional, default 0 | Claim checkbox state. Body is `ClaimsResponseDto` (`StatusCode`, `Data` as two claim arrays, `Message`), not `Ok(...)` | `EmployeeController.cs:322` |
| GET | `/api/Employee/GetEmployeeDetails` | `EmployeeId` string required; `EmployerId` string required; `SearchKey` string required (empty string when omitted); `SearchType` char required (`A`, `M`, or `E`); `CountryId` int optional, default -1 | Employee picker. This screen loads once with an empty `SearchKey` and filters in the browser | `EmployeeController.cs:21` |
| POST | `/api/Employee/InsertClaimsBySearchType` | Body `ClaimsDTO`: `ListClaims` `Claims[]` (save returns false when null or empty); `RoleId` int; `EmployerId` int; `SearchType` string; `EmployeeId` int. Each `Claims` item uses `ClaimID` int and `IsClaimExists` bool | Replace role or employee assignments. HTTP 201 on success, 500 when the BLL returns false | `EmployeeController.cs:169` |
| POST | `/api/Employee/ResetEmployeeClaims` | Same `ClaimsDTO` body. UI sends `SearchType` `E`, `RoleId` 0, and the selected `EmployeeId` | Delete employee-scoped assignments. HTTP 201 or 500 | `EmployeeController.cs:345` |
| GET | `/api/Employee/GetAllClaims` | `employerId` int, required. View tab sends the signed-in employer | View Permission grid | `EmployeeController.cs:105` |

`GetGlobalAccessEmployerList` replaces the query-string employee id with the JWT employee id (`EmployeeController.cs:206-211`).

## Stored procedures & tables involved

`Sp_TnE_GetClaimsForEmployeeAndRole` is the live checkbox procedure. `Sp_TnE_GetClaimsByRole` is still executed by `GetClaimsByRole` and `GetClaimsBySearchType`, which this React page does not call.

Inventory paths are under `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/` unless noted. Procedure pages for Travel and Expense objects are under `/docs/database/hrms-travelnexpense/`. Shared HRMS objects keep the `hrms` slug.

| Object | File | Purpose | Database page |
|---|---|---|---|
| `Sp_TnE_GetAllRoles` | `STOREPROCEDURE/Sp_TnE_GetAllRoles.sql` | `RoleID` and `RoleName` from synonym `TRoles` where `Employerid` is 0 or the requested employer | [Sp_TnE_GetAllRoles](/docs/database/hrms-travelnexpense/Sp_TnE_GetAllRoles) |
| `Sp_TnE_GetClaimsForEmployeeAndRole` | `STOREPROCEDURE/Sp_TnE_GetClaimsForEmployeeAndRole.sql` | Claim catalog plus `IsClaimExists`. `R` returns one set matched on `RoleId`. `E` returns a role set, then an employee set | [Sp_TnE_GetClaimsForEmployeeAndRole](/docs/database/hrms-travelnexpense/Sp_TnE_GetClaimsForEmployeeAndRole) |
| `Sp_TnE_InsertClaimsByRole` | `STOREPROCEDURE/Sp_TnE_InsertClaimsByRole.sql` | Insert one `TCLAIM_ASSIGNMENT` row (`ClaimID`, `RoleId`, `Employerid`, `EmployeeId`) and activity log **171** | [Sp_TnE_InsertClaimsByRole](/docs/database/hrms-travelnexpense/Sp_TnE_InsertClaimsByRole) |
| `Sp_TnE_DeleteClaimsByRole` | `STOREPROCEDURE/Sp_TnE_DeleteClaimsByRole.sql` | Delete assignments for an employer by `RoleId` (`R`) or `EmployeeId` (`E`), then activity log **171** | [Sp_TnE_DeleteClaimsByRole](/docs/database/hrms-travelnexpense/Sp_TnE_DeleteClaimsByRole) |
| `Sp_TnE_GetAllClaims` | `STOREPROCEDURE/Sp_TnE_GetAllClaims.sql` | Employee-scoped assignment report (`EmployeeId > 0`) for employers sharing the caller’s `RootEmployerId` | [Sp_TnE_GetAllClaims](/docs/database/hrms-travelnexpense/Sp_TnE_GetAllClaims) |
| `Sp_TnE_SearchEmployee` | `STOREPROCEDURE/Sp_TnE_SearchEmployee.sql` | Active employees for the picker. Builds dynamic SQL and returns name, role, grade, and business unit | [Sp_TnE_SearchEmployee](/docs/database/hrms-travelnexpense/Sp_TnE_SearchEmployee) |
| `SP_GetGlobalAccessEmployerList` | `HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` (synonym in TRAVELNEXPENSE) | Employers on the user’s global-access list (`IsGlobalAccess = Y`) | [SP_GetGlobalAccessEmployerList](/docs/database/hrms/SP_GetGlobalAccessEmployerList) |

Tables these procedures read or write in Travel and Expense: `TCLAIM`, `TCLAIM_ASSIGNMENT`. Synonym / cross-database reads include `TRoles`, `TEmployee`, `TEmployeeInfo`, `TORGChart`, `TEmployerDetails`, `TUsers` / `TUserEmployee` (via `SP_GetGlobalAccessEmployerList`), plus name and role helpers. `llm-wiki/reference/tables/travelnexpense.md` catalogs `TCLAIM` and `TCLAIM_ASSIGNMENT` and records the declared FK `TCLAIM_ASSIGNMENT` → `TCLAIM`. `llm-wiki/architecture/module-catalog.md` lists the `HRMS_TRAVELNEXPENSE` module. Neither page is a domain workflow for Permission Setup.

Direct nested callees (one level): `Sp_OpenEncryptionKeys`, `SP_CloseEncryptionKey`, `Fn_GetEmployeeName`, `Sp_InsertActivityLog`, `USP_TFN_TUserEmployeeRole`, `Fn_DecryptData`, `FN_LocationBU_GetEmployeeDetails`.

## Table relationships

Declared foreign keys are labeled as such. Columns the procedures join without a foreign key are labeled **no FK declared**. `TCLAIM_ASSIGNMENT` declares only `FK_ClaimAssm_Claim_Id`. `RoleId`, `Employerid`, and `EmployeeId` have indexes or joins and no foreign key in the table script. `TRoles` in this database is a synonym, not a local table.

```mermaid
erDiagram
  TCLAIM_ASSIGNMENT }o--|| TCLAIM : "ClaimID declared FK"
  TCLAIM_ASSIGNMENT }o--o| TRoles : "RoleId no FK declared"
  TCLAIM_ASSIGNMENT }o--o| TEmployerDetails : "Employerid no FK declared"
  TCLAIM_ASSIGNMENT }o--o| TEmployee : "EmployeeId no FK declared"
  Sp_TnE_GetAllRoles }o--o| TRoles : "reads RoleID RoleName no FK"
```

`TCLAIM.ModuleID` is an integer used by the UI as Travel `1`, Expense `2`, Other `0`. The `TCLAIM` script has no foreign key from `ModuleID` to a module table.

## Known gaps

- SourceCode `docs/SystemModels/SystemModel-2` has no Travel and Expense or Permission Setup domain page. The only page there is a 360 Feedback ADR.
- `llm-wiki/reference/tables/travelnexpense.md` describes `TCLAIM` as “claim types/labels associated with a module.” On this screen those rows are permission claims (short codes such as `TE032`), not expense documents.
- `GetClaimsByRole`, `GetClaimsBySearchType`, and `InsertClaimsByRole` remain on `EmployeeController`. `ManageClaims.js` calls `GetClaimsBySearchType` and `InsertClaimsBySearchType` and is not mounted by `Areas/routes.js`.
- `EmployeeDAL.DeleteClaimsByRole` and `InsertClaimsByRole` pass only role and employer. The current `Sp_TnE_DeleteClaimsByRole` and `Sp_TnE_InsertClaimsByRole` scripts require `@pSearchType` with no default. The live page uses the search-type DAL methods, which do pass `@pSearchType`.
- `Sp_TnE_GetUserClaims` loads a signed-in user’s effective claims elsewhere. It is not called from Permission Setup.
- Insert and delete always call `Fn_GetEmployeeName` and `Sp_InsertActivityLog` with `@pEmployeeId`. Role saves send `EmployeeId` 0.
- Several TRAVELNEXPENSE scripts start with `USE [TravelNExpense_Prod]`. The `SP_GetGlobalAccessEmployerList` and `TRoles` synonym scripts name a specific HRMS database.
- `GetAllClaims` and `GetClaimsForEmployeeAndRole` skip `EmployeeBLL`. `GetClaimsForEmployeeAndRole` returns `ClaimsResponseDto` from the action, so a caught error still leaves HTTP 200 with `StatusCode` 500 in the body.
- `Sp_TnE_SearchEmployee` builds dynamic SQL (`Sp_executesql`). Nested helpers are documented one level only.
- View Permission always queries the signed-in `employerId`. The procedure then includes every employer with the same `RootEmployerId`. The Setup organisation dropdown does not change that grid.
- Checkbox rendering hides `TE028`. The Reset button is shown only when `WebOtherTNEConfiguration.permissionFormConfig.ResetButton.isShow` is set. If that web-config object is missing, `formConfig` stays unset and the Setup tab throws when it reads `ResetButton`.

## Reference

High confidence on the React → API → DAL → Travel and Expense procedure chain for the live `PermissionSetup.aspx` route. Nested encryption and name helpers resolve through TRAVELNEXPENSE synonyms into HRMS. The TDG HRMS DB checkout has no `llm-wiki/` tree; citations use the Backstage mirror of those pages.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/PermissionSetup.aspx` and `PermissionSetup.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/ManagePermissions/Containers/managePermissions.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/ManagePermissions/Components/setupPermissions.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/ManagePermissions/Components/viewPermission.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/ManagePermissions/Components/helper.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/SharedComponent/UI/EmployeeSearch/employeeSearchV1.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Common/apiURLConstants.js`, `apiHelper.js`, `routeConstants.js`, `ClaimConstants.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/ManageClaims/ManageClaims.js` (unrouted)
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.WebAPI/Controllers/EmployeeController.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.BLL/Employee/EmployeeBLL.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.DAL/Employee/EmployeeDAL.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.DAL/DTOs/Employee/Claims.cs`
- `HRMS.Shared/HRMS.Common/Common.cs` and `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`TnEPermissionSetup = 328`)

### TDG HRMS DB

- `llm-wiki/reference/tables/travelnexpense.md` (Backstage mirror)
- `llm-wiki/architecture/module-catalog.md`
- `llm-wiki/glossary/ubiquitous-language.md`
- `llm-wiki/glossary/business-entities.md`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/TCLAIM.sql`, `TCLAIM_ASSIGNMENT.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/SYNONYMS/SP_GetGlobalAccessEmployerList.sql`, `TRoles.sql`
- Procedure scripts listed in the table above
- `HRMS-DATABASE/HRMS/DML/DML_118422_MenuDetails.sql` (menu **96** under parent **95**, page `~/HRM/TravelAndExpense/PermissionSetup.aspx`)
