---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Training Permission Setup
---

# Training Permission Setup

## Overview

An administrator opens **Admin Configuration → Training Permission Setup** (menu node **116**) to grant Training / LMS actions to a **role** or to **one employee**. The host page `~/HRM/Training/ManagePermissions.aspx` only seeds hidden session fields, writes activity **335** (`TrainingPermissionSetup`), and loads the LMS React bundle. The React route `MANAGE_PERMISSIONS` mounts **Manage Permissions** with two tabs: **Setup Permission** and **View Permission**.

On Setup Permission the administrator picks an organisation when they hold claim `TR022` (global access), chooses **Role** or **Employee**, and ticks claim checkboxes. The catalog is already stored on Training `TCLAIM`. Checkboxes are grouped as **Manage Training Permissions** (`ModuleID` 0) and **Manage Access Permissions** (`ModuleID` 1). Save replaces that role’s or employee’s rows in `TCLAIM_ASSIGNMENT`: it deletes the matching assignments, then inserts one row for each checkbox that is still ticked. The screen then shows **Data is saved Successfully.** View Permission lists employee-scoped assignments under the logged-in employer’s root-employer tree.

**Who is involved:**

- **Administrator** with the Training Permission Setup menu — grants or revokes Training claims for a role or one employee.
- **Global-access administrator** (claim `TR022`) — sees the organisation dropdown from `SP_GetGlobalAccessEmployerList`.
- **Employee** — does not use this screen. Effective Training claims are read elsewhere through `Sp_TR_GetUserClaims`.

This screen writes the Training claim catalog (`TCLAIM` / `TCLAIM_ASSIGNMENT`) in the Training database (`HRMS-TRAINING`). HRMS left-nav Access Right Management writes `TRoles` / `TRolePagesMapping`.

SourceCode `docs/SystemModels/SystemModel-2` has no page for this feature. The TDG HRMS DB repo has no `llm-wiki` tree; the Backstage mirror `content/llm-wiki/reference/tables/training.md` is the table catalog for `TCLAIM` and `TCLAIM_ASSIGNMENT`. Glossary notes that “Claim” recurs across satellite modules (`content/llm-wiki/glossary/ubiquitous-language.md`, `content/llm-wiki/glossary/business-entities.md`). No domain lifecycle page covers this setup screen, so the relationships below come from the Training DDL.

## Workflow

```mermaid
flowchart TD
  Menu["Admin Configuration / Training Permission Setup menu 116"] --> Page["ManagePermissions.aspx"]
  Page --> Act["Sp_InsertActivityLog activity 335"]
  Page --> Route["React route MANAGE_PERMISSIONS"]
  Route --> Setup["Setup Permission tab"]
  Route --> View["View Permission tab"]
  Setup --> Org{"Has TR022"}
  Org -->|yes| OrgAPI["GET Employee/GetGlobalAccessEmployerList"]
  OrgAPI --> OrgSP["SP_GetGlobalAccessEmployerList"]
  Org -->|no| Roles
  OrgSP --> Roles["GET employee/GetAllRoles"]
  Roles --> RolesSP["Sp_TR_GetAllRoles"]
  RolesSP --> Mode{"Role or Employee"}
  Mode -->|Role| LoadR["GET GetClaimsBySearchType searchType R"]
  Mode -->|Employee| Search["GET Employee/GetEmployeeDetails"]
  Search --> SearchSP["Sp_TR_AllSearchEmployee"]
  SearchSP --> LoadE["GET GetClaimsBySearchType searchType E"]
  LoadR --> ClaimsSP["Sp_TR_GetClaimsByRole"]
  LoadE --> ClaimsSP
  ClaimsSP --> Save["POST InsertClaimsBySearchType"]
  Save --> Del["Sp_TR_DeleteClaimsByRole"]
  Del --> Ins["Sp_TR_InsertClaimsByRole per checked claim"]
  View --> ViewAPI["GET Employee/getAllClaims"]
  ViewAPI --> ViewSP["Sp_TR_GetAllClaims"]
  Ins --> Assign[("TCLAIM_ASSIGNMENT")]
  Del --> Assign
  ViewSP --> Assign
  ClaimsSP --> Claim[("TCLAIM")]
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

  Note over Admin,DB: Start - admin saves checked Training claims
  Admin->>UI: Click Save
  UI->>App: POST /api/employee/InsertClaimsBySearchType
  alt claim list is non-empty
    App->>SP: Sp_TR_DeleteClaimsByRole
    SP->>DB: Delete matching TCLAIM_ASSIGNMENT rows
    loop each claim marked IsClaimExists
      App->>SP: Sp_TR_InsertClaimsByRole
      SP->>DB: Insert one TCLAIM_ASSIGNMENT row
    end
  else claim list is empty
    Note over App: BLL returns without calling a procedure
  end
  Note over Admin,DB: End - success dialog after HTTP 200
```

`SearchType` is `R` (role) or `E` (employee). Both modes use the same delete-then-insert procedures. The unused side is sent as `0` (`EmployeeId` for a role save, `RoleId` for an employee save).

## Entry points

> The live screen is the WebForms host `HRM/Training/ManagePermissions.aspx`. It does not post back for claim saves. Claim work goes through the Training Web API Node `employeeController` (`/api/employee/...`) against the Training database. SourceCode SystemModel-2 has no Training permission page. The React route exists only inside the LMS bundle loaded by this ASPX.

| Entry point | Purpose | Live? |
|---|---|---|
| `~/HRM/Training/ManagePermissions.aspx` (`RouteConstants.MANAGE_PERMISSIONS`, menu **116**) | Host page; seeds employee/employer hidden fields; loads the LMS bundle | Yes |
| Setup Permission tab (`ManagePermissions` eventKey 1) | Role or employee claim grant UI | Yes |
| View Permission tab (`ManagePermissions` eventKey 2) | Read-only grid of employee claim assignments | Yes |
| `CommonUtil.LogActivity(TrainingPermissionSetup)` on `Page_Load` | Activity type **335** | Yes |
| Legacy `GET /employee/getClaimsByRole` | Older claim API still registered on `employeeRoutes` | Not called from this React page |

## Code → database call chain

The React UI calls `APIHelper` (`baseURL` = `process.env.API_URL`) → Training Node `employeeController`. Live URL constants are the Version 1 block in `apiURLConstants.js`. The Version 2 block is line-commented. The Version 3 block sits inside a block comment, so this page does not call `/v3/employee/...`. `/v2/employee` and `/v3/employee` routes still exist on the server.

Reads go Controller → `EmployeeDAL`. Save goes Controller → `EmployeeBLL.InsertClaimsBySearchType` → delete, then one insert per checked claim, on `EmployeeDAL`.

| Step | Entry point | App code | Stored procedure |
|---|---|---|---|
| Activity on open | `ManagePermissions.aspx.cs:22` | `CommonUtil.LogActivity` (`Common.cs:52`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` (HRMS; Enterprise Library; activity **335**) |
| Organisation list when `TR022` | `setupPermission.js:64` | `employeeController.GetGlobalAccessEmployerList` (`employeeController.js:105`) → `EmployeeDAL.GetGlobalAccessEmployerList` (`employeeDAL.js:194`) | `SP_GetGlobalAccessEmployerList` (HRMS object; synonym in TRAINING) |
| Role dropdown | `setupPermission.js:91` | `employeeController.GetAllRoles` (`employeeController.js:52`) → `EmployeeDAL.GetAllRoles` (`employeeDAL.js:87`) | `Sp_TR_GetAllRoles` |
| Load role or employee claim checkboxes | `setupPermission.js:143` | `employeeController.GetClaimsBySearchType` (`employeeController.js:63`) → `EmployeeDAL.GetClaimsBySearchType` (`employeeDAL.js:123`) | `Sp_TR_GetClaimsByRole` |
| Employee search / select | `employeeSearch.js:67` | `employeeController.GetEmployeeDetails` (`employeeController.js:19`) → `EmployeeDAL.GetEmployeeDetails` (`employeeDAL.js:49`) | `Sp_TR_AllSearchEmployee` (called by DAL; **no SQL file** in `HRMS-DATABASE/HRMS-TRAINING`) |
| Save claims | `setupPermission.js:167` | `employeeController.InsertClaimsBySearchType` (`employeeController.js:84`) → `EmployeeBLL.InsertClaimsBySearchType` (`employeeBLL.js:17`) → `EmployeeDAL.DeleteClaimsBySearchType` (`employeeDAL.js:142`) then `InsertClaimsBySearchType` (`employeeDAL.js:160`) | `Sp_TR_DeleteClaimsByRole` then `Sp_TR_InsertClaimsByRole` per claim with `IsClaimExists` true |
| View Permission grid | `viewPermission.js:19` | `employeeController.GetAllClaims` (`employeeController.js:95`) → `EmployeeDAL.GetAllClaims` (`employeeDAL.js:178`) | `Sp_TR_GetAllClaims` |

`EmployeeDAL.GetClaimsByRole` (`employeeDAL.js:104`) also executes `Sp_TR_GetClaimsByRole`. The React page calls `GetClaimsBySearchType`, which hits the same procedure.

## API endpoints

Claim traffic is HTTP to the Training Web API. `app.js` mounts `routeIndex` at `/api`. `routeIndex.js` mounts `employeeRoutes.js` at `/employee`. These routes use `Authorize`. Express path matching is case-insensitive; the table lists the path the React constants actually request.

| Method | Path | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/Employee/GetGlobalAccessEmployerList` | `employeeId` (query string, required by the UI; DAL `sql.Int`) | Organisations for global-access admins | `apiURLConstants.js:144` → `employeeController.js:105` |
| GET | `/api/employee/GetAllRoles` | `employerId` (query string, required; DAL `sql.Int`) | Role dropdown | `apiURLConstants.js:108` → `employeeController.js:52` |
| GET | `/api/employee/GetClaimsBySearchType` | `roleId` (query, sent; `0` for employee mode), `employerId` (query, required), `searchType` (query, `R` or `E`), `employeeId` (query, sent; `0` for role mode). DAL types `sql.Int`, `sql.Int`, `sql.Char(1)`, `sql.Int` | Claim checkbox state | `apiURLConstants.js:109` → `employeeController.js:63` |
| GET | `/api/Employee/GetEmployeeDetails` | `EmployeeId`, `EmployerId`, `SearchKey`, `SearchType` (`A` / `M` / `E` from the searcher’s role, not `R`/`E`), `CountryId` (all query strings). DAL reads `req.query.countryId` | Employee picker rows | `apiURLConstants.js:11` → `employeeSearch.js:67` → `employeeController.js:19` |
| POST | `/api/employee/InsertClaimsBySearchType` | JSON body `ListClaims` (array of claim rows; `ClaimID`, `IsClaimExists`), `RoleId` (number), `EmployerId` (number), `SearchType` (`R` or `E`), `EmployeeId` (number). No separate DTO class | Replace role or employee assignments | `apiURLConstants.js:110` → `setupPermission.js:159` → `employeeController.js:84` |
| GET | `/api/Employee/getAllClaims` | `employerId` (query string, required; logged-in employer; DAL `sql.Int`). Constant has no leading slash (`Employee/getAllClaims`) | View Permission grid | `apiURLConstants.js:14` → `viewPermission.js:19` → `employeeController.js:95` |

Registered and unused by this page: `GET /api/employee/getClaimsByRole` (`employeeRoutes.js:14`).

## Stored procedures & tables involved

Inventory paths are under `HRMS-DATABASE/HRMS-TRAINING/` unless noted. No `llm-wiki/domain` page describes these procedures. Table blurbs are in the Backstage mirror of `llm-wiki/reference/tables/training.md`.

| Object | File | Purpose | Wiki / notes |
|---|---|---|---|
| `Sp_TR_GetAllRoles` | `STOREPROCEDURE/Sp_TR_GetAllRoles.sql` | Role id and name for default roles and the employer’s active roles (`TRoles`) | Synonym `SYNONYMS/TRoles.sql` |
| `Sp_TR_GetClaimsByRole` | `STOREPROCEDURE/Sp_TR_GetClaimsByRole.sql` | Full `TCLAIM` catalog plus `IsClaimExists` for the role or employee | Reads `TCLAIM`, `TCLAIM_ASSIGNMENT` |
| `Sp_TR_InsertClaimsByRole` | `STOREPROCEDURE/Sp_TR_InsertClaimsByRole.sql` | Insert one `TCLAIM_ASSIGNMENT` row (`ClaimID`, `RoleId`, `Employerid`, `EmployeeId`) | Writes `TCLAIM_ASSIGNMENT` |
| `Sp_TR_DeleteClaimsByRole` | `STOREPROCEDURE/Sp_TR_DeleteClaimsByRole.sql` | Delete assignments for that role or employee and employer | Writes `TCLAIM_ASSIGNMENT` |
| `Sp_TR_GetAllClaims` | `STOREPROCEDURE/Sp_TR_GetAllClaims.sql` | Employee-scoped assignment report (`EmployeeId > 0`) for the root employer tree | Reads `TCLAIM_ASSIGNMENT`, `TCLAIM`, plus synonyms |
| `Sp_TR_AllSearchEmployee` | *(not in Liquibase inventory)* | Employee search for the Employee mode picker | Closest script is `Sp_TR_SearchEmployee.sql` |
| `SP_GetGlobalAccessEmployerList` | `HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` (synonym in TRAINING) | Global-access organisation list | `SYNONYMS/SP_GetGlobalAccessEmployerList.sql` |
| `Sp_InsertActivityLog` | `HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-open activity **335** | Called from HRMS `ActivityHelper`, not the Training API |

`Sp_TR_GetAllClaims` also executes `Sp_OpenEncryptionKeys` and `SP_CloseEncryptionKey`, and calls `Fn_GetEmployeeName`. Those three objects are TRAINING synonyms onto `[HRM-CL-Prod]`. The same procedure reads synonym tables `TEmployeeInfo`, `TUsers`, `TRoles`, and `TEmployerDetails`.

`TCLAIM` columns: `ClaimID` (PK), `ClaimText`, `ClaimText_Short`, `ModuleID`. `TCLAIM_ASSIGNMENT` columns: `Claim_Assignm_ID` (PK), `ClaimID`, `EmployeeId`, `RoleId`, `Employerid`. The only declared foreign key is `FK_ClaimAssm_Claim_Id` (`TCLAIM_ASSIGNMENT.ClaimID` → `TCLAIM.ClaimID`).

## Table relationships

Declared foreign keys are labeled as such. Columns the procedures join without a foreign key are labeled **no FK declared**. `RoleId`, `Employerid`, and `EmployeeId` on `TCLAIM_ASSIGNMENT` have no foreign key in the table script. `TRoles`, `TEmployeeInfo`, and `TEmployerDetails` are synonyms to HRMS.

```mermaid
erDiagram
  TCLAIM ||--o{ TCLAIM_ASSIGNMENT : "ClaimID declared FK"
  TRoles ||--o{ TCLAIM_ASSIGNMENT : "RoleId no FK declared"
  TEmployerDetails ||--o{ TCLAIM_ASSIGNMENT : "Employerid no FK declared"
  TEmployeeInfo ||--o{ TCLAIM_ASSIGNMENT : "EmployeeId no FK declared"
```

`TCLAIM.ModuleID` is an integer the UI treats as Manage Training Permissions `0` and Manage Access Permissions `1`. The `TCLAIM` script does not declare a foreign key from `ModuleID` to a module table.

## Known gaps

- SourceCode `docs/SystemModels/SystemModel-2` has no Training or Training Permission Setup page. The TDG HRMS DB checkout has no `llm-wiki/` tree; citations use the Backstage mirror.
- `EmployeeDAL.GetEmployeeDetails` executes `Sp_TR_AllSearchEmployee`. That name is not under `HRMS-DATABASE/HRMS-TRAINING`. The inventory has `Sp_TR_SearchEmployee` with a similar parameter list (`pEmployeeId`, `pEmployerid`, `pEmployeeName`, `SearchType`, `CountryId`).
- `employeeSearch.js` passes six arguments into `GET_EMPLOYEE_DETAILS`, which accepts five. The controller reads `req.query.countryId` while the URL constant sends `CountryId`.
- `setupPermission.js` `populateRoles` always requests roles for the logged-in `employerId` from Redux, including after the `TR022` organisation dropdown changes.
- View Permission calls `getAllClaims` with the logged-in `employerId`, not the organisation selected on Setup Permission. `Sp_TR_GetAllClaims` returns only rows with `EmployeeId > 0`, so role-scoped grants do not appear on that grid.
- The View Permission export file name is hard-coded as `Resource Allocation Permission Report`.
- There is no reset-to-role-based-permissions action on this Training screen.
- `EmployeeBLL.InsertClaimsBySearchType` skips delete and insert when `ListClaims` is missing or empty, and the controller still returns HTTP 200. The UI then shows the success dialog. The same method reuses one mssql `transactionRequest` for the delete and every insert (duplicate `.input` names).
- `Sp_TR_GetUserClaims` loads a signed-in user’s effective claims elsewhere. This page does not call it.
- Several Training scripts begin with `USE [Training]`. TRAINING synonyms are scripted against `[HRM-CL-Prod]`.
- `HRMS/DML/Customer License Dashboard/TMenuDetails DML.sql` nests a node labeled Training Permission Setup with value **1317**. The Admin Configuration tree in `HRMS/DML/Tmenudetails DML.sql` uses value **116**.
- Page-open logging runs `Sp_InsertActivityLog` through shared HRMS activity code, not through the Training API.

## Reference

High confidence on the React → Training Node API → DAL/BLL → Training procedure chain for load and save, and on the declared `TCLAIM_ASSIGNMENT` → `TCLAIM` foreign key. `Sp_TR_AllSearchEmployee` is unresolved in the Liquibase tree. No domain wiki page was available to reuse for the ER diagram.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Training/ManagePermissions.aspx` and `ManagePermissions.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/ManagePermissions/Containers/managePermissions.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/ManagePermissions/Components/setupPermission.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/ManagePermissions/Components/viewPermission.js`
- `HRMS.Web/HRMS.Web/HRM/Training/SharedComponent/UI/EmployeeSearch/employeeSearch.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Common/apiURLConstants.js`, `apiHelper.js`, `routeConstants.js`, `claimConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/routes.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/app.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Controllers/employeeController.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/BusinessLogicLayer/employeeBLL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/DataAccessLayer/employeeDAL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Routes/employeeRoutes.js`, `Routes/routeIndex.js`, `Routes/employeeRoutes_v3.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`TrainingPermissionSetup = 335`)
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/ActivityLog/ActivityLog.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`

### TDG HRMS DB

- `content/llm-wiki/reference/tables/training.md` (Backstage mirror; DB repo has no `llm-wiki/` folder)
- `content/llm-wiki/glossary/ubiquitous-language.md`
- `content/llm-wiki/glossary/business-entities.md`
- `content/llm-wiki/architecture/module-catalog.md` (`HRMS-TRAINING` module row only)
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TCLAIM.sql`, `TCLAIM_ASSIGNMENT.sql`
- `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/SP_GetGlobalAccessEmployerList.sql`, `Sp_OpenEncryptionKeys.sql`, `SP_CloseEncryptionKey.sql`, `Fn_GetEmployeeName.sql`, `TRoles.sql`, `TEmployeeInfo.sql`, `TEmployerDetails.sql`, `TUsers.sql`
- Procedure scripts listed in the table above, plus `STOREPROCEDURE/Sp_TR_SearchEmployee.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (Training Permission Setup node **116** under Admin Configuration)
