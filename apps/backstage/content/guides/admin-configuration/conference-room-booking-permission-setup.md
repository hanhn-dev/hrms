---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Conference Room Booking Permission Setup
---

# Conference Room Booking Permission Setup

## Overview

An administrator who can open **Admin Configuration → Conference Room Booking Permission Setup** (left-nav node **122**) needs to decide which Conference Room Booking actions a **role** or **one employee** may perform. They land on `ManagePermissions.aspx`. The page logs activity **337**, then the Conference Room Booking React bundle starts. Before any screen renders, that bundle loads the signed-in user's own claim set. The permission screen then shows an organisation list, a **Role** / **Employee** switch, and two checkbox groups: claims whose `ModuleID` is `0` (**Manage Conference Room Booking Permissions**) and claims whose `ModuleID` is `1` (**Manage Access Permissions**).

The administrator picks an organisation, picks a role or one employee, ticks the claims that should remain, and clicks **Save**. The Conference Room Booking Web API deletes that role's or employee's existing rows in `TCLAIM_ASSIGNMENT` for the selected employer, then inserts one row for each ticked claim. A dialog says **Data is saved Successfully.** Unticked claims are gone because the delete already removed them and the insert does not put them back. Employees never open this screen. Their effective claims are read when any Conference Room Booking page loads, including this one.

Table blurbs for `TCLAIM` and `TCLAIM_ASSIGNMENT` are in `llm-wiki/reference/tables/crbbooking.md`. The module inventory is `llm-wiki/architecture/module-catalog.md`. Neither page has an entity diagram for these grants, so the diagram below is taken from the table scripts.

## Workflow

```mermaid
flowchart TD
  Menu["Admin Configuration node 122"] --> Page["ManagePermissions.aspx"]
  Page --> Log["Sp_InsertActivityLog activity 337"]
  Page --> Bundle["conferenceRoomBooking bundle"]
  Bundle --> Setup["GET getUserSetupDetails"]
  Setup --> SetupSP["Usp_CRB_GetUserSetupDetails"]
  Setup --> Screen["ManagePermissions screen"]
  Screen --> Org["GET getGlobalAccessEmployerList"]
  Org --> OrgSP["SP_GetGlobalAccessEmployerList on core pool"]
  Screen --> Roles["GET getAllRoles"]
  Roles --> RolesSP["Usp_CRB_GetAllRoles"]
  Screen --> Mode{"Search by Role or Employee"}
  Mode -->|Role| LoadR["GET getClaimsBySearchType searchType R"]
  Mode -->|Employee| Search["GET getEmployeeDetails"]
  Search --> SearchSP["Usp_CRB_SearchEmployee"]
  Search --> LoadE["GET getClaimsBySearchType searchType E"]
  LoadR --> ClaimsSP["Usp_CRB_GetClaimsByRole"]
  LoadE --> ClaimsSP
  Screen --> Save["POST InsertClaimsBySearchType"]
  Save --> Del["Usp_CRB_DeleteClaimsByRole"]
  Del --> Assign[("TCLAIM_ASSIGNMENT")]
  Save --> Ins["Usp_CRB_InsertClaimsByRole for ticked claims"]
  Ins --> Hist["USP_SaveHistory_MultiID"]
  Ins --> Assign
  Hist --> HistTbl[("TCLAIM_ASSIGNMENT_History")]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Manage Permissions
  participant App as CRB Web API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin clicks Save for a role or one employee
  Admin->>UI: Save the claim checkboxes
  UI->>App: POST /api/employee/InsertClaimsBySearchType
  alt posted claim list is empty
    App-->>UI: HTTP 200 and no table write
  else posted claim list has rows
    App->>SP: Usp_CRB_DeleteClaimsByRole
    SP->>DB: Delete TCLAIM_ASSIGNMENT rows for that role or employee and employer
    loop each claim with IsClaimExists true
      App->>SP: Usp_CRB_InsertClaimsByRole
      SP->>DB: Insert one TCLAIM_ASSIGNMENT row
      SP->>SP: USP_SaveHistory_MultiID
    end
  end
  UI-->>Admin: Data is saved Successfully
  Note over Admin,DB: End - success dialog after the POST resolves
```

## Entry points

> The live host is `HRM/ConferenceRoomBooking/ManagePermissions.aspx`. Claim reads and the save are HTTP calls to the Conference Room Booking Web API (`process.env.API_URL`, which already ends in `/api`). The ASPX does not post back the claim form. `routeConstants.js` does not define `MANAGE_PERMISSIONS`. `routes.js` still registers that constant last. On react-router-dom **4.3.1**, a `Switch` route with no `path` is the fallback match, so `ManagePermissions` mounts for this ASPX URL and for any other CRB URL that misses the earlier routes. SourceCode `docs/SystemModels/SystemModel-2` has no page for this setup.

| Entry point | Purpose | Live? |
|---|---|---|
| `~/HRM/ConferenceRoomBooking/ManagePermissions.aspx` (menu node **122**) | Host page. Seeds employee, employer, and role hidden fields. Loads `BuildJS/conferenceRoomBooking.min.js` | Yes |
| `setupUser.js` | Runs on every CRB host page, including this one, and loads the signed-in user's claims before routes render | Yes |
| `Areas/ManagePermissions/managePermissions.js` | Organisation, Role / Employee search, claim checkboxes, Save | Yes, as the router fallback |
| `CommonUtil.LogActivity(ConferenceRoomBookingPermissionSetup)` on `Page_Load` | Activity type **337** | Yes |
| `/api/V2/employee/...` and `/api/V3/employee/...` | Same actions on versioned routers | Mounted. The exported `apiURLConstants.js` does not call them |

## Code → database call chain

Page-open activity uses Enterprise Library (`Database.GetStoredProcCommand`) in the HRMS web app. Claim traffic uses the Node `mssql` driver (`.execute`) in `HRMS.ConferenceRoomBooking.WebAPI.Node`. The default pool key is `Training` and that pool is the Conference Room Booking database. Organisation lookup opens the `core` pool (HRMS) instead.

| Step | Entry point | App code | Stored procedure |
|---|---|---|---|
| Activity on open | `ManagePermissions.aspx.cs:20` | `CommonUtil.LogActivity` (`Common.cs:53`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` (HRMS; activity **337**) |
| Signed-in user claims, before the screen | `setupUser.js:24` | `employeeController.GetUserSetupDetails` (`employeeController.js:8`) → `employeeDAL.GetUserSetupDetails` (`employeeDAL.js:15`) | `Usp_CRB_GetUserSetupDetails` |
| Organisation list | `managePermissions.js:179` | `commonController.GetGlobalAccessEmployerList` (`commonController.js:40`) → `commonDAL.GetGlobalAccessEmployerList` (`commonDAL.js:66`, `CreateConnection('core')`) | `SP_GetGlobalAccessEmployerList` (HRMS, core pool) |
| Role dropdown | `managePermissions.js:60` | `employeeController.GetAllRoles` (`employeeController.js:28`) → `employeeDAL.GetAllRoles` (`employeeDAL.js:53`) | `Usp_CRB_GetAllRoles` |
| Load role or employee checkboxes | `managePermissions.js:113` | `employeeController.GetClaimsBySearchType` (`employeeController.js:38`) → `employeeDAL.GetClaimsBySearchType` (`employeeDAL.js:69`) | `Usp_CRB_GetClaimsByRole` |
| Employee search list | `employeeSearch.js:61` | `employeeController.GetEmployeeDetails` (`employeeController.js:18`) → `employeeDAL.GetEmployeeDetails` (`employeeDAL.js:33`) | `Usp_CRB_SearchEmployee` |
| Save claims | `managePermissions.js:124` | `employeeController.InsertClaimsBySearchType` (`employeeController.js:48`) → `employeeBLL.InsertClaimsBySearchType` (`employeeBLL.js:17`) → `DeleteClaimsBySearchType` (`employeeDAL.js:87`) then `InsertClaimsBySearchType` (`employeeDAL.js:104`) for each claim with `IsClaimExists == true` | `Usp_CRB_DeleteClaimsByRole`, then `Usp_CRB_InsertClaimsByRole` (nested `USP_SaveHistory_MultiID`) |

`componentDidMount` calls `populateRoles` twice (`managePermissions.js:50` and `:57`). Both calls hit `Usp_CRB_GetAllRoles`.

## API endpoints

Active front-end constants are the unversioned block at the bottom of `apiURLConstants.js`. `app.js` mounts `routeIndex` at `/api`, and the webpack `API_URL` values already include `/api`, so the browser calls the paths below. Every claim route uses the `Authorize` middleware. V2 and V3 copies of these routes are registered in `routeIndex.js` and are not what the exported constants call.

| Method | Path | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/employee/getUserSetupDetails` | `roleId` query string, required. `employerId` query string, required. `EmpId` query string, required. Values come from `hdnEmpRoleId`, `hdnEmployerId`, and `hdnEmpId` | Role-union-employee claims, lookup rows, and root employer id for the React shell | `employeeRoutes.js:7`, `employeeController.js:8` |
| GET | `/api/common/getGlobalAccessEmployerList` | `employerId` query string, required. The UI passes the logged-in **employee** id. The DAL parameter name is `EmployeeId` | Organisation dropdown | `commonRoutes.js:10`, `commonController.js:40` |
| GET | `/api/employee/getAllRoles` | `employerId` query string, required | Role dropdown (default roles plus active roles for that employer) | `employeeRoutes.js:9`, `employeeController.js:28` |
| GET | `/api/employee/getClaimsBySearchType` | `roleId` query string, optional (DAL default `0`). `employerId` query string, required. `searchType` query string, required (`R` or `E`). `employeeId` query string, optional (DAL default `0`) | Full claim catalog with `IsClaimExists` for the selected role or employee | `employeeRoutes.js:10`, `employeeController.js:38` |
| GET | `/api/employee/getEmployeeDetails` | `EmployeeId` query string, optional. `EmployerId` query string, required. `SearchKey` query string, optional. `SearchType` query string, required (`A`, `M`, or `E` from the logged-in role). `CountryId` query string, optional. The controller reads `countryId`, which this URL does not set | Employee picker rows for Employee mode | `employeeRoutes.js:8`, `employeeController.js:18`, `employeeSearch.js:61` |
| POST | `/api/employee/InsertClaimsBySearchType` | JSON body. `ListClaims` array, required for a write (empty array returns without a delete). `RoleId` number (`0` in Employee mode). `EmployerId` number. `SearchType` string `R` or `E`. `EmployeeId` number (`0` in Role mode) | Replace assignments for that role or employee and employer | `employeeRoutes.js:11`, `employeeController.js:48`, `managePermissions.js:127` |

There is no WebForms postback and no Core API controller for this screen.

## Stored procedures & tables involved

CRB object scripts live under `HRMS-DATABASE/HRMS-CRBBOOKING/`. HRMS objects stay under `HRMS-DATABASE/HRMS/`. Explain pages use `/docs/database/hrms-crbbooking/` and `/docs/database/hrms/`.

| Object | File | Purpose | Wiki / explain page |
|---|---|---|---|
| `Usp_CRB_GetUserSetupDetails` | `STOREPROCEDURE/Usp_CRB_GetUserSetupDetails.sql` | Claims for the signed-in role union claims for the signed-in employee, plus lookup and root-employer result sets. Called by the React shell, not by Save | `llm-wiki/reference/tables/crbbooking.md`; [Usp_CRB_GetUserSetupDetails](/docs/database/hrms-crbbooking/Usp_CRB_GetUserSetupDetails) |
| `Usp_CRB_GetAllRoles` | `STOREPROCEDURE/USp_CRB_GetAllRoles.sql` | `RoleID` and `RoleName` from synonym `TRoles` where the role is default or active for the employer | [Usp_CRB_GetAllRoles](/docs/database/hrms-crbbooking/Usp_CRB_GetAllRoles) |
| `Usp_CRB_GetClaimsByRole` | `STOREPROCEDURE/Usp_CRB_GetClaimsByRole.sql` | Every `TCLAIM` row, with `IsClaimExists` when a matching `TCLAIM_ASSIGNMENT` row exists for the role or employee and employer | [Usp_CRB_GetClaimsByRole](/docs/database/hrms-crbbooking/Usp_CRB_GetClaimsByRole) |
| `Usp_CRB_DeleteClaimsByRole` | `STOREPROCEDURE/Usp_CRB_DeleteClaimsByRole.sql` | Deletes `TCLAIM_ASSIGNMENT` rows for that role (`searchType` `R`) or employee (`E`) and employer. Does not write history | [Usp_CRB_DeleteClaimsByRole](/docs/database/hrms-crbbooking/Usp_CRB_DeleteClaimsByRole) |
| `Usp_CRB_InsertClaimsByRole` | `STOREPROCEDURE/Usp_CRB_InsertClaimsByRole.sql` | Inserts one `TCLAIM_ASSIGNMENT` row and calls `USP_SaveHistory_MultiID` with action `I`. `HistoryCreatedBy` is the employer id | [Usp_CRB_InsertClaimsByRole](/docs/database/hrms-crbbooking/Usp_CRB_InsertClaimsByRole) |
| `Usp_CRB_SearchEmployee` | `STOREPROCEDURE/USp_CRB_SearchEmployee.sql` | Employee rows for the picker. Builds dynamic SQL and calls `SP_GetGlobalAccessEmployerList` through the CRB synonym | [Usp_CRB_SearchEmployee](/docs/database/hrms-crbbooking/Usp_CRB_SearchEmployee) |
| `SP_GetGlobalAccessEmployerList` | `HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Organisation list. The permission screen calls it on the core pool. Employee search calls the CRB synonym | [SP_GetGlobalAccessEmployerList](/docs/database/hrms/SP_GetGlobalAccessEmployerList) |
| `USP_SaveHistory_MultiID` | `HRMS/STOREPROCEDURE/USP_SaveHistory_MultiID.sql` | Nested history copy into `TCLAIM_ASSIGNMENT_History`. CRB synonym points at HRMS | [USP_SaveHistory_MultiID](/docs/database/hrms/USP_SaveHistory_MultiID) |
| `Sp_InsertActivityLog` | `HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-open activity **337** | [Sp_InsertActivityLog](/docs/database/hrms/Sp_InsertActivityLog) |

Tables written or read by those procedures in the CRB database: `TCLAIM`, `TCLAIM_ASSIGNMENT`, `TCLAIM_ASSIGNMENT_History` (`TABLES/CRB_History.sql`), `TLOOKUP`, `TROOM_DETAILS`, and `temployerdetails` (synonym `TEmployerDetails`). `Usp_CRB_GetAllRoles` reads synonym `TRoles`. `Usp_CRB_SearchEmployee` also reads synonyms `TEmployee`, `TEmployeeInfo`, `TORGChart`, `TOrgHierarchyDetails`, `TGender`, `TTitle`, `TGrade`, and calls `Fn_GetEmployeeName`, `Fn_DecryptData`, `FN_LocationBU_GetEmployeeDetails`, and `SP_CloseEncryptionKey`. `SP_GetGlobalAccessEmployerList` on the core pool reads HRMS user and employer tables (see that procedure's explain page).

`llm-wiki/reference/tables/crbbooking.md` lists `TCLAIM` and `TCLAIM_ASSIGNMENT` and records the declared foreign key from `TCLAIM_ASSIGNMENT` to `TCLAIM`. It does not list `TCLAIM_ASSIGNMENT_History`.

## Table relationships

The only declared foreign key on these grant tables is `TCLAIM_ASSIGNMENT.ClaimID` → `TCLAIM.ClaimID` (`FK_ClaimAssm_Claim_Id` in `TABLES/TCLAIM_ASSIGNMENT.sql`). `RoleId`, `Employerid`, and `EmployeeId` have no foreign key. `TCLAIM_ASSIGNMENT_History.Claim_Assignm_ID` has no foreign key. `TRoles`, `TEmployee`, and `TEmployerDetails` in the diagram are CRB synonyms to HRMS, not local CRB tables. `TCLAIM.ModuleID` has no foreign key. The UI treats `0` and `1` as the two checkbox groups.

```mermaid
erDiagram
  TCLAIM ||--o{ TCLAIM_ASSIGNMENT : "ClaimID declared FK"
  TCLAIM_ASSIGNMENT }o--o| TRoles : "RoleId no FK declared"
  TCLAIM_ASSIGNMENT }o--o| TEmployerDetails : "Employerid no FK declared"
  TCLAIM_ASSIGNMENT }o--o| TEmployee : "EmployeeId no FK declared"
  TCLAIM_ASSIGNMENT ||--o{ TCLAIM_ASSIGNMENT_History : "Claim_Assignm_ID no FK declared"
```

## Known gaps

- SourceCode `docs/SystemModels/SystemModel-2` has no Conference Room Booking Permission Setup page.
- `TDynamicMenuHierarchy` names node **122** Conference Room Booking Permission Setup. No `tMenuDetails` script in this inventory sets `NavigateURL` for menu **122**. The host page is identified from `ManagePermissions.aspx` and the React title, not from a menu URL seed.
- `RouteConstants.MANAGE_PERMISSIONS` is missing, so this screen is the React Router 4 fallback rather than an exact path. Other unmatched CRB URLs mount the same component.
- `managePermissions.js` binds the first panel to `openTravelSection` and the second to `openExpenseSection` and `toggleExpenseHandler`. State and the first toggle use `openRASection`, `openRPSection`, `toggleRAHandler`, and `toggleRPHandler`. Those travel/expense names are not defined on this class.
- `getGlobalAccessEmployerList` query name is `employerId` while the UI sends the logged-in employee id.
- `getEmployeeDetails` sends `CountryId`. `employeeController.GetEmployeeDetails` reads `req.query.countryId`, so the country argument is undefined and the procedure treats a null country as `-1`.
- Save shows the success dialog whenever the POST resolves. An empty `ListClaims` array returns HTTP 200 and writes nothing. A failed POST is only written to the browser console.
- Role saves store `EmployeeId` `0`. Employee saves store `RoleId` `0`. The procedure allows null. The client sends zero.
- `Usp_CRB_DeleteClaimsByRole` does not write `TCLAIM_ASSIGNMENT_History`. Only inserts call `USP_SaveHistory_MultiID`, and `HistoryCreatedBy` is the employer id.
- `Usp_CRB_SearchEmployee` concatenates ids into dynamic SQL and runs `Sp_executesql`. `Sp_OpenEncryptionKeys` is commented out. `SP_CloseEncryptionKey` still runs. `Fn_DecryptData` is used for date of birth.
- Claim short codes in `claimConstants.js` (`CRB001` manage reference data, `CRB002` view master data, `CRB003` view or delete any booking) gate other CRB routes. This screen does not check them, and no `TCLAIM` seed script was found in `HRMS-CRBBOOKING`.
- `Usp_CRB_GetClaimsByRole` returns every claim in `TCLAIM`. It does not filter by employer or module. The checkboxes split on `ModuleID` in the browser.
- Active `apiURLConstants.js` exports the unversioned paths. V2 and V3 constant blocks are comments. V2 and V3 routes are still mounted. V3 `GetUserSetupDetails` reads `req.EID` instead of the `EmpId` query used by version 1.
- Several CRB scripts start with `USE [HRM_CRBooking_Prod]`. Synonyms such as `TRoles` and `SP_GetGlobalAccessEmployerList` target `[HRM-CL-Prod]`.
- `llm-wiki` in the database repo has no domain page and no `erDiagram` for this grant. Relationships above come from the `CREATE TABLE` scripts.

## Reference

High confidence on the ASPX → React shell → version-1 CRB API → DAL/BLL → procedure chain, read from the files below on 2026-12-16. The menu URL for node 122 is not in the SQL inventory, and the React route match is inferred from react-router-dom 4.3.1 `Switch` (a missing `path` uses the parent match).

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/ManagePermissions.aspx` and `ManagePermissions.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/setupUser.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Areas/ManagePermissions/managePermissions.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/SharedComponent/UI/EmployeeSearch/employeeSearch.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Common/apiURLConstants.js`, `apiHelper.js`, `routeConstants.js`, `claimConstants.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Areas/routes.js`, `package.json` (react-router-dom 4.3.1, `API_URL` ending in `/api`)
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/app.js`, `Routes/routeIndex.js`, `employeeRoutes.js`, `commonRoutes.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Controllers/employeeController.js`, `commonController.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Core/BusinessLogicLayer/employeeBLL.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Core/DataAccessLayer/employeeDAL.js`, `commonDAL.js`, `connectionFactory.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`ConferenceRoomBookingPermissionSetup = 337`)
- `HRMS.Shared/HRMS.Common/Common.cs`, `TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Web/HRMS.Web/HRM/UserManual/Areas/HTMLPages/conferenceroombookingpermissionssetup.html`
- No matching page under `docs/SystemModels/SystemModel-2`

### TDG HRMS DB

- `llm-wiki/reference/tables/crbbooking.md` (catalog only; no entity diagram)
- `llm-wiki/architecture/module-catalog.md` (`HRMS-CRBBOOKING` / `HRM_CRBooking_Prod`)
- `HRMS-DATABASE/HRMS-CRBBOOKING/TABLES/TCLAIM.sql`, `TCLAIM_ASSIGNMENT.sql`, `CRB_History.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/SYNONYMS/TRoles.sql`, `TEmployerDetails.sql`, `TEMPLOYEE.sql`, `SP_GetGlobalAccessEmployerList.sql`, `USP_SaveHistory_MultiID.sql`, `Fn_GetEmployeeName.sql`, `Fn_DecryptData.sql`, `FN_LocationBU_GetEmployeeDetails.sql`, `SP_CloseEncryptionKey.sql`
- Procedure scripts named in the table above
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (node **122** under Admin Configuration)
