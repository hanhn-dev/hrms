---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Conference Room Booking Options Setup
---

# Conference Room Booking Options Setup

## Overview

An HR administrator opens **Admin Configuration → Conference Room Booking Options Setup** to keep the reference lists that conference-room screens share: floors, rooms, and the other lookup parents stored for one organisation. The left-nav node text is `Conference Room Booking Options Setup` (menu value `121` in `TDynamicMenuHierarchy`). The page is `~/HRM/ConferenceRoomBooking/ManageReferenceData.aspx`. On load it records activity `ConferenceRoomBookingOptionSetup` (enum value `336`) and copies the logged-in employee into hidden fields. The React bundle then asks the Conference Room Booking API for that person's claims. Claim `CRB001` (`CNST_MANAGE_REFERENCE_DATA`) shows **Manage Reference data**. Anyone else sees Access Denied.

With access, the administrator picks an organisation. A global-access user can switch employer; everyone else sees their own. Parents (`LookupParentId = 0`) fill the **Reference Type** filter. Child rows fill the grid. **Add** appears only after a specific type is chosen. The modal asks for reference type and text. When the type is `200` (room), it also requires a floor taken from children of parent `100`, saved as `SubParentId`. **Save** inserts or updates `TLOOKUP` and, when a row actually changed, snapshots it into `TLOOKUP_History`. **Delete** asks "Do you want to delete the selected record?" and then sets `isDeleted = 1` so later loads skip the row. Employees do not open this screen. Master Data and bookings later read the same employer-scoped lookups.

`content/llm-wiki/reference/tables/crbbooking.md` catalogues `TLOOKUP` for the CRB database. There is no llm-wiki domain page and no SystemModel-2 workflow for this screen. `docs/SystemModels/SystemModel-2/` has no page that names this entry point.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration, Conference Room Booking Options Setup"] --> Host["ManageReferenceData.aspx"]
  Host --> Setup["SetupUser"]
  Setup --> ClaimSp["Usp_CRB_GetUserSetupDetails"]
  ClaimSp --> Gate{"Claim CRB001"}
  Gate -->|absent| Denied["Access Denied"]
  Gate -->|present| Screen["Manage Reference data"]
  Screen --> Orgs["SP_GetGlobalAccessEmployerList"]
  Screen --> Load["Usp_CRB_GetAllLookupDetails"]
  Orgs --> Grid["Reference type filter and child grid"]
  Load --> Grid
  Grid --> Modal["Add or Edit modal"]
  Grid --> Del["Delete confirm"]
  Modal --> SaveSp["Usp_CRB_INS_UPD_Lookup_Data"]
  SaveSp --> TLookup["TLOOKUP"]
  SaveSp --> Hist["TLOOKUP_History via USP_SaveHistory_MultiID"]
  Del --> DelSp["Usp_CRB_Delete_Lookup"]
  DelSp --> TLookup
  DelSp --> Hist
```

## Request journey

### HR administrator — save a reference row

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as ManageReferenceData
  participant App as CRB WebAPI
  participant SP as Usp_CRB_INS_UPD_Lookup_Data
  participant DB as Database

  Note over Admin,DB: Start - administrator saves Add or Edit Reference Data
  Admin->>UI: Save in the reference modal
  UI->>App: POST /common/saveLookupItem
  App->>SP: execute
  alt LookupId is null or 0
    SP->>DB: insert TLOOKUP when the new Lookup_Id is free
  else existing LookupId
    SP->>DB: update Lookup_Text and Sub_Parent_ID
  end
  opt a row was inserted or updated
    SP->>DB: insert TLOOKUP_History through USP_SaveHistory_MultiID
  end
  Note over Admin,DB: End - modal closes and the grid reloads
```

History is written only when the insert or update affected a row. A colliding new `Lookup_Id` skips both the insert and the history call. The modal then still closes and the grid reloads.

## Entry points

`~/HRM/ConferenceRoomBooking/ManageReferenceData.aspx` is the live host. `Page_Load` logs `ActivityDescription.ConferenceRoomBookingOptionSetup` and copies `LoggedInEmployee` into `hdnEmpId`, `hdnEmployerId`, and the other hidden fields. `index.js` mounts `App`, which renders `SetupUser` into `#root` through `BuildJS/conferenceRoomBooking.min.js`. `SetupUser` calls `GET /employee/getUserSetupDetails` and stores claims in Redux. Client route `RouteConstants.MANAGE_REFERENCEDATA` wraps the screen with claim `CRB001`.

The breadcrumb on the page is Home → Admin Configuration → Conference Room Booking Options Setup → Manage Reference data.

Training, TimePort, and Travel and Expense each have their own `ManageReferenceData` screens. They are separate modules and are outside this guide.

| UI page | Purpose |
|---|---|
| `HRM/ConferenceRoomBooking/ManageReferenceData.aspx` | WebForms host, activity log, session stamp |
| `setupUser.js` | Loads claims before routes render |
| `Areas/ManageReferenceData/manageReferenceData.js` | Organisation picker, type filter, grid, delete |
| `Areas/ManageReferenceData/refDataAddEdit.js` | Add/edit modal, room-floor rule, save |

## Code → database call chain

The active `apiURLConstants.js` export uses unversioned paths. `routeIndex.js` mounts those routers at `/employee` and `/common`. Controllers and DAL below are the V1 files.

| Entry | Method | Stored procedure |
|---|---|---|
| Bundle load (claim gate) | `SetupUser.componentWillMount` (`setupUser.js:24`) → `GetUserSetupDetails` (`employeeController.js:8`) → `GetUserSetupDetails` (`employeeDAL.js:15`) | `Usp_CRB_GetUserSetupDetails` |
| Page load (organisation list) | `getGlobalAccessEmployers` (`manageReferenceData.js:48`) → `GetGlobalAccessEmployerList` (`commonController.js:40`) → `GetGlobalAccessEmployerList` (`commonDAL.js:66`) | `SP_GetGlobalAccessEmployerList` (core connection) |
| Page load, organisation change, modal open, after save or delete | `fetchLookupData` (`manageReferenceData.js:56`) and modal mount (`refDataAddEdit.js:44`) → `GetAllLookupDetails` (`commonController.js:6`) → `GetAllLookupDetails` (`commonDAL.js:14`) | `Usp_CRB_GetAllLookupDetails` |
| Add/Edit Save | `saveFormData` (`refDataAddEdit.js:160`) → `SaveLookupItem` (`commonController.js:30`) → `SaveLookupItem` (`commonDAL.js:46`) | `Usp_CRB_INS_UPD_Lookup_Data`, then nested `USP_SaveHistory_MultiID` |
| Delete | `handleDataDelete` (`manageReferenceData.js:154`) → `DeleteLookupItem` (`commonController.js:19`) → `DeleteLookupItem` (`commonDAL.js:29`) | `Usp_CRB_Delete_Lookup`, then nested `USP_SaveHistory_MultiID` |

`SaveLookupItem` binds `LookupText` as `NVarChar(50)`. The table column is `nvarchar(100)`.

## API endpoints

This is a React host on a WebForms page. It calls the Conference Room Booking Node API. `Authorize` runs on every route below. Responses are HTTP 200 JSON (`recordset` for lists, `true` for save and delete).

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/employee/getUserSetupDetails` | query `roleId` (required), `employerId` (required), `EmpId` (required, employee id) | Claims for the `CRB001` gate. Also returns lookup sets this screen does not render | `employeeRoutes.js:7`, `employeeController.js:8` |
| GET | `/common/getGlobalAccessEmployerList` | query `employerId` (required). The UI puts the **employee** id in this name | Organisation dropdown | `commonRoutes.js:10`, `commonController.js:40` |
| GET | `/common/getAllLookupDetails` | query `EID` (required, employer id) | Parents and children for the filter, grid, and modal | `commonRoutes.js:7`, `commonController.js:6` |
| POST | `/common/saveLookupItem` | body `LookupId` (required; `0` inserts), `LookupText` (required), `LookupParentId` (required), `SubParentId` (optional, null when not a room), `EmployerId` (required) | Insert or update one reference row | `commonRoutes.js:9`, `commonController.js:30` |
| DELETE | `/common/deleteLookupItem` | query `lookupId` (required), `employerId` (required). The UI builds `/common/DeleteLookupItem` | Soft-delete one reference row | `commonRoutes.js:8`, `commonController.js:19` |

## Stored procedures & tables involved

`Usp_CRB_GetAllLookupDetails` is still a bare `CREATE Procedure`. The insert/update and delete procedures are `CREATE OR ALTER`.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| [`Usp_CRB_GetUserSetupDetails`](/docs/database/hrms-crbbooking/Usp_CRB_GetUserSetupDetails) | `HRMS-DATABASE/HRMS-CRBBOOKING/STOREPROCEDURE/Usp_CRB_GetUserSetupDetails.sql` | Claims from `TCLAIM` / `TCLAIM_ASSIGNMENT`, plus lookup and seating result sets the options grid does not use | `content/llm-wiki/reference/tables/crbbooking.md` |
| [`Usp_CRB_GetAllLookupDetails`](/docs/database/hrms-crbbooking/Usp_CRB_GetAllLookupDetails) | `HRMS-DATABASE/HRMS-CRBBOOKING/STOREPROCEDURE/Usp_CRB_GetAllLookupDetails.sql` | Non-deleted `TLOOKUP` rows for one employer, with parent text | `content/llm-wiki/reference/tables/crbbooking.md` |
| [`Usp_CRB_INS_UPD_Lookup_Data`](/docs/database/hrms-crbbooking/Usp_CRB_INS_UPD_Lookup_Data) | `HRMS-DATABASE/HRMS-CRBBOOKING/STOREPROCEDURE/Usp_CRB_INS_UPD_Lookup_Data.sql` | Insert or update `TLOOKUP`, then history | `content/llm-wiki/reference/tables/crbbooking.md` |
| [`Usp_CRB_Delete_Lookup`](/docs/database/hrms-crbbooking/Usp_CRB_Delete_Lookup) | `HRMS-DATABASE/HRMS-CRBBOOKING/STOREPROCEDURE/Usp_CRB_Delete_Lookup.sql` | Set `isDeleted = 1`, then history with action `D` | `content/llm-wiki/reference/tables/crbbooking.md` |
| [`USP_SaveHistory_MultiID`](/docs/database/hrms/USP_SaveHistory_MultiID) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_SaveHistory_MultiID.sql` via `HRMS-CRBBOOKING/SYNONYMS/USP_SaveHistory_MultiID.sql` | Copy the current row into `TLOOKUP_History`. `HistoryCreatedBy` is the employer id | — |
| [`SP_GetGlobalAccessEmployerList`](/docs/database/hrms/SP_GetGlobalAccessEmployerList) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Active employers for the signed-in employee | — |

Insert allocates the next `Lookup_Id` under that parent and employer (`max + 1`, or `parent + 1` when the parent has no children). `RootEmployerid` is stored as the selected employer id. If that id already exists for the employer, the insert is skipped.

Primary write tables are `TLOOKUP` and `TLOOKUP_History`. The claim gate reads `TCLAIM` and `TCLAIM_ASSIGNMENT`. Global access reads core `tUsers`, `TUserEmployee`, and `temployerdetails`. `Usp_CRB_GetAllLookupDetails` also reads the CRB synonym `TEmployerDetails` into `@RootEmployerID` and never uses the variable. `Usp_CRB_GetUserSetupDetails` additionally reads `TROOM_DETAILS` for seating capacity in a result set this screen ignores.

`DDL/RootEmployerid_Int/TLOOKUP_RootEmployerid_Int.sql` widens `RootEmployerid` from `tinyint` to `int` on both tables. `DDL/134849/TLOOKUP_ApprovalColumns.sql` adds `RequiresApproval` and `UpdatedAt`. The options save and delete procedures do not set those two columns. Insert picks up the column defaults (`0` and `GETUTCDATE()`).

## Table relationships

`TABLES/TLOOKUP.sql` declares no primary key and no foreign keys. Parent and child are `Lookup_Parent_ID` and `Sub_Parent_ID` values in the same employer. Rooms (parent `200`) store the floor lookup id in `Sub_Parent_ID`. History is a snapshot written by `USP_SaveHistory_MultiID`, not an FK. The catalogue page lists `TLOOKUP` with depends-on `—`.

```mermaid
erDiagram
  TLOOKUP ||--o{ TLOOKUP : "Lookup_Parent_ID (no FK declared)"
  TLOOKUP ||--o{ TLOOKUP_History : "Lookup_ID snapshot (no FK declared)"
  TLOOKUP {
    int Lookup_ID
    int Employerid
    int RootEmployerid
    nvarchar Lookup_Text
    int Lookup_Parent_ID
    int Sub_Parent_ID
    bit isDeleted
    bit RequiresApproval
    datetime UpdatedAt
  }
  TLOOKUP_History {
    int HistoryId PK
    int Lookup_ID
    nvarchar Lookup_Text
    int Lookup_Parent_ID
    int Sub_Parent_ID
    int Employerid
    int HistoryCreatedBy
    char ActionType
  }
```

## Known gaps

- Live UI constants are unversioned `/common` and `/employee`. `routeIndex.js` also mounts `/V2/common` and `/V2/employee`. `commonRoutes_V3.js` and the V3 controller and DAL exist, and `routeIndex.js` does not import them.
- The delete helper builds `/common/DeleteLookupItem`. Express registers `/deleteLookupItem`. A case-sensitive host will not match.
- `GET_GLOBAL_ACESS_EMPLOYERLIST` names the query `employerId` and the screen passes the employee id. The controller forwards that value to `@EmployeeId`.
- `Usp_CRB_GetAllLookupDetails` selects `@RootEmployerID` from `temployerdetails` and does not filter by it.
- The modal treats any loaded `LookupText` as a duplicate, including the row being edited, so saving an edit without changing the text shows "Record already exists". The procedure itself does not check text uniqueness.
- `TLOOKUP_History` is created in `TABLES/CRB_History.sql`. `content/llm-wiki/reference/tables/crbbooking.md` does not list it. `TLOOKUP_CL_UAT` and `tlookup012025` are in that catalogue and are not read or written by this screen.
- CRB synonyms `USP_SaveHistory_MultiID` and `TEmployerDetails` target `[HRM-CL-Prod]`.
- Client-onboard bulk upload (`Sp_UpdateSSIS_Temp_CRBManageReferenceDataTemplate` and `SSIS_Temp_CRBManageReferenceDataTemplate`) is a different screen. This page does not call it.
- `Page_Load` activity logging goes through `CommonUtil.LogActivity`. That audit write was not followed into a stored procedure for this guide.
- SystemModel-2 has no workflow for this screen. No llm-wiki domain ER page covers Options Setup. Nested dynamic SQL inside `USP_SaveHistory_MultiID` is not expanded here.

## Reference

Confidence is medium. The React V1 path through the CRB WebAPI into `TLOOKUP` is clear in source, including the core connection for organisations and the CRB synonym for history. Versioned route files, delete-route casing, the employerId query name, and the environment-specific synonyms leave runtime ambiguity.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/ManageReferenceData.aspx`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/ManageReferenceData.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/setupUser.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/App.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Areas/ManageReferenceData/manageReferenceData.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Areas/ManageReferenceData/refDataAddEdit.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Common/claimConstants.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/ConferenceRoomBooking/Infrastructure/Authorization.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Routes/commonRoutes.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Routes/employeeRoutes.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Controllers/commonController.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Controllers/employeeController.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Core/DataAccessLayer/commonDAL.js`
- `HRMS.ConferenceRoomBooking/HRMS.ConferenceRoomBooking.WebAPI.Node/Core/DataAccessLayer/employeeDAL.js`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS-CRBBOOKING/STOREPROCEDURE/Usp_CRB_GetUserSetupDetails.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/STOREPROCEDURE/Usp_CRB_GetAllLookupDetails.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/STOREPROCEDURE/Usp_CRB_INS_UPD_Lookup_Data.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/STOREPROCEDURE/Usp_CRB_Delete_Lookup.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/SYNONYMS/USP_SaveHistory_MultiID.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/SYNONYMS/TEmployerDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_SaveHistory_MultiID.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/TABLES/TLOOKUP.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/TABLES/CRB_History.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/DDL/RootEmployerid_Int/TLOOKUP_RootEmployerid_Int.sql`
- `HRMS-DATABASE/HRMS-CRBBOOKING/DDL/134849/TLOOKUP_ApprovalColumns.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql`
- `content/llm-wiki/reference/tables/crbbooking.md`
- `content/llm-wiki/architecture/module-catalog.md`
