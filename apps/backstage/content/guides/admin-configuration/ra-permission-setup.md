---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: RA Permission Setup
---

# RA Permission Setup

## Overview

An administrator who can open **Admin Configuration → RA Permission Setup** (menu node **106**) needs to decide which Resource Allocation actions a **role** or **one employee** may use. They land on `ManagePermissions.aspx`, which only seeds hidden session fields and loads the Resource Allocation React bundle. The React route `MANAGE_PERMISSIONS` mounts **Manage Permissions** with three tabs: **Setup Permission**, **View Permission**, and **RAS Setup Config**.

On Setup Permission they pick an organisation when they hold claim `RA015`, choose **Role** or **Employee**, and tick claims under **Manage Allocation Permissions** (`TCLAIM.ModuleID` 0) and **Manage Access Permissions** (`ModuleID` 1). Save is a replace for that role or employee at that employer: `Sp_RA_DeleteClaimsByRole` removes the matching `TCLAIM_ASSIGNMENT` rows, then each checked claim is inserted with `Sp_RA_InsertClaimsByRole`. Role saves store the role id and `EmployeeId` 0. Employee saves store `RoleId` 0 and that employee’s id. View Permission lists only employee-scoped rows (`EmployeeId > 0`) for the root-employer tree, so a role grant does not appear there. RAS Setup Config sets which allocation Excel columns are mandatory and how many days passed allocations stay visible (`TCustomerSettings.ShowPassedAllocationsUntilDays`). That save applies to every employer id returned for the signed-in user.

**Who is involved:**

- **Administrator** with this menu — grants or clears RA claims, and edits the RAS Excel mandatory flags.
- **Global-access administrator** (claim `RA015`) — sees the organisation dropdown on Setup Permission. The dropdown’s data comes from `SP_GetGlobalAccessEmployerList`, which keys off `TUsers.IsGlobalAccess`, a different flag from `RA015`.
- **Employee** — does not use this screen. Effective claims for a signed-in user are read elsewhere by `Sp_RA_GetUserClaims`.

This screen is the Resource Allocation claim catalog (`TCLAIM` / `TCLAIM_ASSIGNMENT`). It is separate from HRMS left-nav Access Right Management (`TRoles` / `TRolePagesMapping`). SourceCode SystemModel-2 has no Resource Allocation permission page, and `llm-wiki/domain` has no page for these tables. Relationships in this guide are taken from the Resource Allocation DDL. `TDataCatalog` maps `TCLAIM_ASSIGNMENT` and the RAS Excel config tables to this menu path.

## Workflow

```mermaid
flowchart TD
  Menu["Admin Configuration / RA Permission Setup menu 106"] --> Page["ManagePermissions.aspx loads resourceAllocation bundle"]
  Page --> Route["React route MANAGE_PERMISSIONS"]
  Route --> Setup["Setup Permission tab"]
  Route --> View["View Permission tab"]
  Route --> Config["RAS Setup Config tab"]
  Setup --> OrgAPI["GET /ra/GetGlobalAccessEmployerList"]
  OrgAPI --> OrgSP["SP_GetGlobalAccessEmployerList via synonym"]
  OrgSP --> Roles["GET /Employee/GetAllRoles"]
  Roles --> RolesSP["Sp_RA_GetAllRoles"]
  RolesSP --> Mode{"Search by Role or Employee"}
  Mode -->|Role| LoadR["GET GetClaimsBySearchType searchType R"]
  Mode -->|Employee| Search["GET GetEmployeeDetails"]
  Search --> SearchSP["Sp_RA_SearchEmployee"]
  SearchSP --> LoadE["GET GetClaimsBySearchType searchType E"]
  LoadR --> ClaimsSP["Sp_RA_GetClaimsByRole"]
  LoadE --> ClaimsSP
  ClaimsSP --> Save["POST InsertClaimsBySearchType"]
  Save --> Del["Sp_RA_DeleteClaimsByRole"]
  Del --> Ins["Sp_RA_InsertClaimsByRole for each checked claim"]
  View --> ViewAPI["GET /Employee/GetAllClaims"]
  ViewAPI --> ViewSP["Sp_RA_GetAllClaims"]
  Config --> GetCfg["GET /raProvider/getExcelConfigList"]
  GetCfg --> GetCfgSP["SP_RAS_GetExcelConfigList"]
  GetCfgSP --> SaveCfg["POST /raProvider/insertExcelConfigList"]
  SaveCfg --> SaveCfgSP["SP_RAS_InsertExcelConfigList"]
  Ins --> Assign[("TCLAIM_ASSIGNMENT")]
  Del --> Assign
  ViewSP --> Assign
  SaveCfgSP --> ExcelCfg[("tref_ras_excelConfig_custom")]
  SaveCfgSP --> Settings[("TCustomerSettings")]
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

  Note over Admin,DB: Start - admin saves Resource Allocation claim checkboxes
  Admin->>UI: Click Save
  UI->>App: POST /Employee/InsertClaimsBySearchType
  App->>SP: Sp_RA_DeleteClaimsByRole for that role or employee and employer
  SP->>DB: Delete matching TCLAIM_ASSIGNMENT rows
  loop each claim with IsClaimExists true
    App->>SP: Sp_RA_InsertClaimsByRole
    SP->>DB: Insert one TCLAIM_ASSIGNMENT row
  end
  Note over Admin,DB: End - toast Data is saved Successfully
```

### Save RAS Setup Config

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as RAS Setup Config
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin saves Excel mandatory flags and passed-allocation days
  Admin->>UI: Submit RAS Setup Config
  UI->>App: POST /raProvider/insertExcelConfigList
  App->>SP: SP_RAS_InsertExcelConfigList
  SP->>DB: Replace tref_ras_excelConfig_custom rows for the listed employers
  SP->>DB: Update TCustomerSettings.ShowPassedAllocationsUntilDays
  Note over Admin,DB: End - toast RAS Setup Config Submitted Successfully
```

## Entry points

The live screen is the WebForms host `HRM/ResourceAllocation/ManagePermissions.aspx`. Claim and config saves are not WebForms postbacks. They go through the Resource Allocation Node API (`Employee`, `ra`, and `raProvider`) against the Resource Allocation database. The React route exists only as a match on that ASPX path. SourceCode SystemModel-2 has no Resource Allocation permission page. Training, Conference Room Booking, and Travel & Expense each have their own `ManagePermissions` screen; those are different modules.

| Entry point | Purpose | Live? |
|---|---|---|
| `~/HRM/ResourceAllocation/ManagePermissions.aspx` (`RouteConstants.MANAGE_PERMISSIONS`, menu **106**) | Host page; seeds employee, employer, and role hidden fields; loads the React bundle | Yes |
| Setup Permission tab (`managePermissions.js` eventKey 1) | Role or employee claim grant UI | Yes |
| View Permission tab (eventKey 2) | Read-only grid of employee-scoped claim assignments | Yes |
| RAS Setup Config tab (eventKey 3) | Excel field mandatory flags and passed-allocation days | Yes |
| `CommonUtil.LogActivity(RAPermissionSetup)` on `Page_Load` | Activity type **333** via `Sp_InsertActivityLog` | Yes |
| `GET /Employee/getClaimsByRole` and `GET /Employee/getRASClaims` | Older claim APIs still registered on the V1 employee router | Not called from this React page |

## Code → database call chain

The React UI calls `APIHelper` with the unversioned constants at the bottom of `apiURLConstants.js` (the V3 block and the V2 block above it are comments). `routeIndex.js` mounts `/Employee`, `/ra`, and `/raProvider` from the V1 route files, and also mounts `/V2/...`. It does not mount `/V3`. Reads go controller to DAL. Claim save goes controller to BLL (one SQL transaction) to DAL.

The same `mssql` request object is reused for the delete and every insert. In `mssql` 4.3 a second `.input()` of a name already declared on that request throws, the catch rolls the transaction back, and the Setup Permission `catch` only writes to the console. A save that inserts at least one claim follows the hops below and then fails that way. A save where every loaded claim is unchecked never calls insert, so the delete can commit.

| Step | Entry point | App code | Stored procedure |
|---|---|---|---|
| Activity on open | `ManagePermissions.aspx.cs:19` | `CommonUtil.LogActivity` (`Common.cs:52`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` (HRMS; activity **333**) |
| Organisation list | `setupPermission.js:56` and `RASSetupConfig.js:37` | `raController.GetGlobalAccessEmployerList` (`raController.js:225`) → `raDAL.GetGlobalAccessEmployerList` (`raDAL.js:509`) | `SP_GetGlobalAccessEmployerList` (HRMS procedure; synonym in ResourceAllocation) |
| Role dropdown | `setupPermission.js:73` | `employeeController.GetAllRoles` (`employeeController.js:50`) → `employeeDAL.GetAllRoles` (`employeeDAL.js:90`) | `Sp_RA_GetAllRoles` |
| Load role or employee claim checkboxes | `setupPermission.js:129` | `employeeController.GetClaimsBySearchType` (`employeeController.js:61`) → `employeeDAL.GetClaimsBySearchType` (`employeeDAL.js:126`) | `Sp_RA_GetClaimsByRole` |
| Employee search | `employeeSearch.js:69` | `employeeController.GetEmployeeDetails` (`employeeController.js:8`) → `employeeDAL.GetEmployeeDetails` (`employeeDAL.js:16`) | `Sp_RA_SearchEmployee` |
| Save claims | `setupPermission.js:157` | `employeeController.InsertClaimsBySearchType` (`employeeController.js:82`) → `employeeBLL.InsertClaimsBySearchType` (`employeeBLL.js:17`) → `DeleteClaimsBySearchType` (`employeeDAL.js:145`) then `InsertClaimsBySearchType` (`employeeDAL.js:163`) | `Sp_RA_DeleteClaimsByRole`, then `Sp_RA_InsertClaimsByRole` per checked claim |
| View Permission grid | `viewPermission.js:24` | `employeeController.GetAllClaims` (`employeeController.js:92`) → `employeeDAL.GetAllClaims` (`employeeDAL.js:182`) | `Sp_RA_GetAllClaims` |
| RAS Excel config load | `RASSetupConfig.js:53` | `raProviderController.GetExcelConfigList` (`raProviderController.js:125`) → `raProviderDAL.GetExcelConfigList` (`raProviderDAL.js:247`) | `SP_RAS_GetExcelConfigList` |
| RAS Excel config save | `RASSetupConfig.js:92` | `raProviderController.InsertExcelConfigList` (`raProviderController.js:137`) → `raProviderDAL.InsertExcelConfigList` (`raProviderDAL.js:262`) | `SP_RAS_InsertExcelConfigList` |

## API endpoints

The ASPX does not post claim or config data. Traffic is HTTP to the Resource Allocation Node API, with `Authorize` on each route below. Paths are the live V1 client constants. Router registrations use different casing (`getAllRoles`, `getClaimsBySearchType`, `getAllClaims`, `getEmployeeDetails`, `getGlobalAccessEmployerList`). Express case-sensitive routing is off by default, so those registrations match the client paths. There is no Core API controller for this screen.

| Method | Path | Parameters | Purpose | Handler |
|---|---|---|---|---|
| GET | `/ra/GetGlobalAccessEmployerList` | `employeeId` query int, required by the procedure | Organisations for the signed-in user (`IsGlobalAccess` Y returns the `EmployerIds` list; otherwise the user’s own employer) | `raController.js:225` |
| GET | `/Employee/GetAllRoles` | `employerId` query int, required | Role id and name (`IsDefault = 1` or active for that employer) | `employeeController.js:50` |
| GET | `/Employee/GetClaimsBySearchType` | `roleId` query int, optional (DAL default 0); `employerId` query int, required; `searchType` query char, required (`R` role or `E` employee); `employeeId` query int, optional (DAL default 0) | Full claim catalog plus `IsClaimExists` for that role or employee | `employeeController.js:61` |
| GET | `/Employee/GetEmployeeDetails` | `EmployeeId` query int, optional; `EmployerId` query, required; `SearchKey` query string, optional; `SearchType` query char, required (`A` administrator, `M` manager, `E` employee — not the claim `R`/`E` flag); `CountryId` query int, sent by the client; `IsInitiateReallocation` query int, sent by the client | Employee picker rows | `employeeController.js:8` |
| POST | `/Employee/InsertClaimsBySearchType` | JSON body `ListClaims` array, required (each item `ClaimID` int, `IsClaimExists` bool); `RoleId` int; `EmployerId` int; `SearchType` char `R` or `E`; `EmployeeId` int | Delete then insert assignments for that role or employee | `employeeController.js:82` |
| GET | `/Employee/GetAllClaims` | `employerId` query int, required. The client also appends `employeeId`, which the V1 DAL ignores | Employee-scoped assignment grid for the root employer tree | `employeeController.js:92` |
| GET | `/raProvider/getExcelConfigList` | `employerId` query int, required | Two recordsets: Excel field rows, then `ShowPassedAllocationsUntilDays` | `raProviderController.js:125` |
| POST | `/raProvider/insertExcelConfigList` | JSON `excelConfigList` array (`ID` int used as `ReferenceId`, `IsMandatory` bit); `employeeId` int sent by the UI; `employerId` string of comma-separated employer ids; `showPassedAllocationsUntilDays` int, required by the UI | Replace custom Excel rows and update passed-allocation days | `raProviderController.js:137` |

## Stored procedures & tables involved

The live claim and Excel procedures are the V1 DAL names below. `employeeDAL.GetClaimsByRole` still executes `Sp_RA_GetClaimsByRole` for `GET /Employee/getClaimsByRole`, which this page does not call. `GetRASClaims` executes `Sp_RA_GetUserClaims` and is also unused here. Inventory paths are under `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/` unless noted. There is no `llm-wiki` domain or table page for these objects.

| Object | File | Purpose |
|---|---|---|
| `Sp_RA_GetAllRoles` | `STOREPROCEDURE/Sp_RA_GetAllRoles.sql` | Role id and name from synonym `TRoles` |
| `Sp_RA_GetClaimsByRole` | `STOREPROCEDURE/Sp_RA_GetClaimsByRole.sql` | Every `TCLAIM` row plus `IsClaimExists` against `TCLAIM_ASSIGNMENT` for search type `R` or `E` |
| `Sp_RA_InsertClaimsByRole` | `STOREPROCEDURE/Sp_RA_InsertClaimsByRole.sql` | Insert one `TCLAIM_ASSIGNMENT` row (`ClaimID`, `RoleId`, `Employerid`, `EmployeeId`) |
| `Sp_RA_DeleteClaimsByRole` | `STOREPROCEDURE/Sp_RA_DeleteClaimsByRole.sql` | Delete assignments for that employer where `RoleId` matches (`R`) or `EmployeeId` matches (`E`) |
| `Sp_RA_GetAllClaims` | `STOREPROCEDURE/Sp_RA_GetAllClaims.sql` | Employee-scoped assignments (`EmployeeId > 0`) for the root employer tree, with employment number, name, role name, and claim text |
| `Sp_RA_SearchEmployee` | `STOREPROCEDURE/Sp_RA_SearchEmployee.sql` | Dynamic employee search (`Sp_executesql`) for the picker |
| `SP_RAS_GetExcelConfigList` | `STOREPROCEDURE/SP_RAS_GetExcelConfigList.sql` | Custom Excel rows when that employer has more than one custom row; otherwise the global `tref_ras_excelConfig` template. Second recordset is `ShowPassedAllocationsUntilDays` |
| `SP_RAS_InsertExcelConfigList` | `STOREPROCEDURE/SP_RAS_InsertExcelConfigList.sql` | Delete and reinsert `tref_ras_excelConfig_custom` for each employer id in the comma list, then update `ShowPassedAllocationsUntilDays` |
| `SP_GetGlobalAccessEmployerList` | `HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` (synonym `HRMS-RESOURCEALLOCATION/SYNONYMS/SP_GetGlobalAccessEmployerList.sql`) | Employer names for a user with `IsGlobalAccess = Y`, or that user’s own employer |
| `UDT_TRASExcelConfigList` | `UDT/UDT_TRASExcelConfigList.sql` | Table-valued `@ConfigList` (`ReferenceId`, `IsMandatory`) for the Excel insert |
| `Sp_InsertActivityLog` | HRMS activity log (called from `ActivityHelper.cs:13`) | Page-open audit, activity type **333** |

Tables written by this screen: `TCLAIM_ASSIGNMENT`, `tref_ras_excelConfig_custom`, and `TCustomerSettings` (synonym; column added by `DML/ShowPassedAllocationsUntilDays Column and TCustomerSettings Synonym.sql`). Tables read: `TCLAIM`, `TRoles`, `TEmployee`, `TEmployeeInfo`, `TORGChart`, `TOrgHierarchyDetails`, `TGender`, `TTitle`, `TGrade`, `TEmployerDetails`, `TUsers`, `TUserEmployee`, `tref_ras_excelConfig`, `TCustomerSettings`. Nested helpers used by the search and the view grid: `Sp_OpenEncryptionKeys`, `SP_CloseEncryptionKey`, `Fn_GetEmployeeName`, `Fn_DecryptData`, `FN_LocationBU_GetEmployeeDetails`.

`employeeDAL.GetEmployeeDetails` (`employeeDAL.js:27`) also sends `@IsInitiateReallocation`. Inventory `Sp_RA_SearchEmployee` declares `@pEmployeeId`, `@pEmployerid`, `@pEmployeeName`, `@SearchType`, and `@CountryId` only. The controller reads `req.query.countryId` while the client query string uses `CountryId`, so the country argument falls through to the DAL default `-1`.

`raProviderDAL.InsertExcelConfigList` (`raProviderDAL.js:282`) binds procedure parameter `@EmployeeId` from `request.employerId` (the comma-separated employer id string), not from `request.employeeId`. That value is stored as `tref_ras_excelConfig_custom.CreatedBy`.

## Table relationships

The only declared foreign key on the tables this screen writes is `TCLAIM_ASSIGNMENT.ClaimID` → `TCLAIM.ClaimID` (`FK_ClaimAssm_Claim_Id` in `TABLES/TCLAIM_ASSIGNMENT.sql`). `RoleId`, `Employerid`, and `EmployeeId` are not foreign keys. `tref_ras_excelConfig_custom.ReferenceId` matches `tref_ras_excelConfig.ID` with no foreign key. `TCLAIM.ModuleID` is only an integer the UI splits into allocation permissions (`0`) and access permissions (`1`). `TCustomerSettings` is reached through a synonym; `ShowPassedAllocationsUntilDays` is not in the base `HRMS/TABLES/TCustomerSettings.sql` script (the column is added by the Resource Allocation DML noted above). `TCustomerSettings` does have an `Id` identity column, so the `ORDER BY ID` on the settings select in the Excel-config fallback branch resolves to that column.

```mermaid
erDiagram
  TCLAIM_ASSIGNMENT }o--|| TCLAIM : "ClaimID declared FK"
  TCLAIM_ASSIGNMENT }o--o| TRoles : "RoleId no FK declared"
  TCLAIM_ASSIGNMENT }o--o| TEmployerDetails : "Employerid no FK declared"
  TCLAIM_ASSIGNMENT }o--o| TEmployee : "EmployeeId no FK declared"
  tref_ras_excelConfig_custom }o--o| tref_ras_excelConfig : "ReferenceId no FK declared"
  tref_ras_excelConfig_custom }o--o| TEmployerDetails : "EmployerId no FK declared"
  TCustomerSettings }o--o| TEmployerDetails : "EmployerId no FK declared"
```

## Known gaps

- SourceCode `docs/SystemModels/SystemModel-2` has no Resource Allocation or RA Permission Setup page. `llm-wiki/domain` does not cover these tables.
- `Sp_RA_GetUserClaims` (via `GET /Employee/getRASClaims`) loads a signed-in user’s effective claims elsewhere. This page does not call it.
- `GET /Employee/getClaimsByRole` still runs `Sp_RA_GetClaimsByRole`. This page calls `GetClaimsBySearchType`, which uses the same procedure.
- V2 route files are mounted. V3 controller, DAL, and route files exist, and `routeIndex.js` does not mount `/V3`. The client export in use is the unversioned block.
- `employeeBLL.InsertClaimsBySearchType` reuses one `transactionRequest` for `Sp_RA_DeleteClaimsByRole` and every `Sp_RA_InsertClaimsByRole`. A second `.input()` of `pRoleID`, `pEmployerId`, `pSearchType`, or `pEmployeeId` throws under `mssql` 4.3, and the catch rolls the transaction back. Clearing every checkbox can still commit the delete, because that path never calls insert. The Setup Permission save `catch` only logs to the console.
- `setupPermission.js` `roleChangeHandler` (line 124) and `handleSearchType` (line 182) read an undeclared `employerId` when claim `RA015` is absent, which throws before the claim reload. `handleSearchType(0)` also reloads role id `1`, not the role currently selected.
- The organisation dropdown is shown only for claim `RA015`. `SP_GetGlobalAccessEmployerList` filters on `TUsers.IsGlobalAccess`. Setup Permission still calls that procedure on every mount. RAS Setup Config always saves Excel flags for every employer id in that result.
- View Permission always queries with the signed-in `employerId`. `Sp_RA_GetAllClaims` then expands to the root employer tree and omits rows with `EmployeeId` 0, so role-only grants are absent from the grid.
- `Sp_RA_SearchEmployee` builds dynamic SQL and has no `@IsInitiateReallocation` parameter, which the V1 DAL still sends.
- `raProviderDAL.InsertExcelConfigList` stores `CreatedBy` from `request.employerId` rather than `request.employeeId`.
- Several Resource Allocation scripts start with `USE [ResourceAllocation]`. Synonym scripts and the `ShowPassedAllocationsUntilDays` alter target `[HRM-CL-Prod]`.
- Menu XML in `HRMS/DML/Tmenudetails DML.sql` places **RA Permission Setup** at node **106** under Admin Configuration. `HRMS/DML/Customer License Dashboard/TMenuDetails DML.sql` also uses the same label with value **1325** on another tree.
- Training, Conference Room Booking, and Travel & Expense have separate permission-setup pages and APIs. They are not this feature.

## Reference

High confidence on the React to Node V1 API to Resource Allocation procedure chain for claims and RAS Excel config. The save-transaction and employee-search parameter gaps above are visible in the current source and inventory; they are defects in that chain, not missing files.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/ManagePermissions.aspx` and `ManagePermissions.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Areas/ManagePermissions/Containers/managePermissions.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Areas/ManagePermissions/Components/setupPermission.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Areas/ManagePermissions/Components/viewPermission.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Areas/RASSetupConfig/RASSetupConfig.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/SharedComponent/UI/EmployeeSearch/employeeSearch.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Common/apiURLConstants.js`, `routeConstants.js`, `claimConstants.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Areas/routes.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Routes/routeIndex.js`, `employeeRoutes.js`, `raRoutes.js`, `raProviderRoutes.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Controllers/employeeController.js`, `raController.js`, `raProviderController.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Core/BusinessLogicLayer/employeeBLL.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Core/DataAccessLayer/employeeDAL.js`, `raDAL.js`, `raProviderDAL.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`RAPermissionSetup = 333`)
- `HRMS.Shared/HRMS.Common/Common.cs` and `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/TABLES/TCLAIM.sql`, `TCLAIM_ASSIGNMENT.sql`, `tref_ras_excelConfig.sql`, `tref_ras_excelConfig_custom.sql`
- `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/UDT/UDT_TRASExcelConfigList.sql`
- Procedure scripts listed in the table above
- `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/SYNONYMS/TRoles.sql`, `TCustomerSettings.sql`, `SP_GetGlobalAccessEmployerList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql`
- `HRMS-DATABASE/HRMS/TABLES/TCustomerSettings.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (node **106**)
- `HRMS-DATABASE/HRMS/DML/TDataCatalog_DML.sql` (catalog rows for `TCLAIM_ASSIGNMENT` and the Excel config tables)
- No `llm-wiki/domain` or `llm-wiki/reference/tables` page covers this feature; the ER diagram is derived from the table scripts
