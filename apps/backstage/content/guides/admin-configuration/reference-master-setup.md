---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Reference Master Setup
---

# Reference Master Setup

## Overview

An HR administrator who is allowed to maintain Resource Allocation reference data opens **Admin Configuration → Reference Master Setup**. In the live menu (`TMenuDetails.MenuId` 105, formerly RA Options Setup) that item navigates to `~/HRM/ResourceAllocation/ManageReferenceData.aspx`. The page records activity `RAOptionsSetup`, stamps the signed-in employee into hidden fields, and mounts the React screen `ManageReferenceData`. Claim `RA016` is required to open the route. Claim `RA015` (global access) also shows an organisation picker.

On the screen they choose a **Reference Type** and add, edit, or delete a row for that organisation. Parent rows (`LookupParentId = 0`) fill the type dropdown. Child rows fill the grid. Client (`LookupParentId` 100) saves the client name and its business units. Project (`2000`) saves the project against a client, then a second save stores the project code, dates, work location, and site allowance. Allocation type (`400`) and role (`600`) also refresh RAS format rows used by allocation reporting. Reallocation configuration (`21000`) stores revocation day, the percent beyond allocation, and whether reallocation is allowed after the end date. Other types are ordinary lookup text. Delete marks the row deleted. Reallocation configuration cannot be deleted from this screen.

Employees do not open this page. Later allocation, reallocation, and RAS screens read the clients, projects, and lookup values created here.

Table notes for native Resource Allocation objects are in `content/llm-wiki/reference/tables/resourceallocation.md` (`TRASFormat`). Core `TLOOKUP`, `TProjectConfDetails`, `TReallocationConfDetails`, and `TDonorBudget` are in `content/llm-wiki/reference/tables/hrms.md`. There is no llm-wiki domain page for this screen, and SystemModel-2 has no workflow for it.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration then Reference Master Setup"] --> Host["ManageReferenceData.aspx"]
  Host --> React["ManageReferenceData React"]
  React --> Org{"Claim RA015"}
  Org -->|yes| EmpList["GetGlobalAccessEmployerList"]
  EmpList --> EmpSp["SP_GetGlobalAccessEmployerList"]
  Org -->|no| LoadUi["fetchLookupData"]
  EmpSp --> LoadUi
  LoadUi --> ListSp["Sp_GetAllLookupDetailsByEmployee"]
  ListSp --> Grid["Type dropdown and reference grid"]
  Grid --> Modal["Add or Edit modal"]
  Modal --> Loc["GetWorkLocation"]
  Loc --> LocSp["SP_AdminWM_GetLocation"]
  Modal --> Save["saveFormData"]
  Save --> SaveSp["Sp_RA_InsertUpdate_TLookup"]
  SaveSp --> Kind{"LookupParentId"}
  Kind -->|100| ClientSp["USP_Client_SaveUpdate"]
  ClientSp --> TClient["TClient and TClientBusinessUnitMapping"]
  Kind -->|2000| ProjSp["USP_Project_SaveUpdate"]
  ProjSp --> TProject["TProject and TClientProjectMapping"]
  TProject --> ProjConf["SP_InsertUpdateProjectConfDetails"]
  ProjConf --> TProjConf["TProjectConfDetails"]
  ProjConf --> Donor["TDonorBudget dates when a budget row exists"]
  Kind -->|400 or 600| LookupRas["TLOOKUP"]
  LookupRas --> Ras["Sp_RA_INS_UPD_RASFormat"]
  Ras --> TRAS["TRASFormat"]
  Kind -->|21000| LookupRe["TLOOKUP"]
  LookupRe --> ReConf["SP_InsertUpdateReallocationConfDetails"]
  ReConf --> TRe["TReallocationConfDetails"]
  Kind -->|other| LookupOnly["TLOOKUP"]
  Grid --> Del["Delete confirm"]
  Del --> DelSp["Sp_RA_Delete_TLookup"]
  DelSp --> Soft["soft-delete TClient TProject or TLOOKUP"]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as ManageReferenceData
  participant App as RA WebAPI
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator saves Add or Edit Reference Data
  Admin->>UI: Save in the reference modal
  UI->>App: POST /ra/SaveLookupData
  App->>SP: Sp_RA_InsertUpdate_TLookup
  alt Parent 100 client
    SP->>DB: USP_Client_SaveUpdate writes TClient
  else Parent 2000 project
    SP->>DB: USP_Project_SaveUpdate writes TProject
    UI->>App: POST InsertUpdateProjectConfDetails
    App->>SP: SP_InsertUpdateProjectConfDetails
    SP->>DB: TProjectConfDetails and matching TDonorBudget dates
  else Parent 21000 reallocation config
    SP->>DB: insert or update TLOOKUP
    UI->>App: POST InsertUpdateReallocationConfDetails
    App->>SP: SP_InsertUpdateReallocationConfDetails
    SP->>DB: TReallocationConfDetails
  else Parent 400 or 600
    SP->>DB: TLOOKUP then Sp_RA_INS_UPD_RASFormat on TRASFormat
  else Other parent
    SP->>DB: insert or update TLOOKUP
  end
  Note over Admin,DB: End - success toast and the grid reloads
```

## Entry points

`~/HRM/ResourceAllocation/ManageReferenceData.aspx` is the live host for menu 105. `Page_Load` logs `ActivityDescription.RAOptionsSetup` and copies the session employee into `hdnEmpId`, `hdnEmployerId`, and the related hidden fields. The React bundle mounts at `#root` from `BuildJS/resourceAllocation.min.js`. Client route `RouteConstants.MANAGE_REFERENCEDATA` wraps the component with claim `RA016`.

The React breadcrumb still says **RA Options Setup → Manage Reference Data**. The left-nav name, after `DML/Update_Script_for_Reference_Master_Setup.sql`, is **Reference Master Setup**.

| UI page | Purpose |
|---|---|
| `HRM/ResourceAllocation/ManageReferenceData.aspx` | WebForms host, activity log, session stamp |
| `Areas/ManageReferenceData/manageReferenceData.js` | Organisation picker, type filter, grid, delete |
| `Areas/ManageReferenceData/refDataAddEdit.js` | Add/edit modal, work locations, save |

## Code → database call chain

The active `apiURLConstants.js` export is the unversioned `/ra/...` and `/Employee/...` block (V1). Controllers below are the V1 files mounted from `routeIndex.js` at `/ra` and `/Employee`. `SaveLookupData` and `DeleteLookupItem` use the Resource Allocation connection. Client, project, and `TLOOKUP` writes reach core HRMS through synonyms. List, project configuration, reallocation configuration, and work location open the core connection directly.

| Entry | Method | Stored procedure |
|---|---|---|
| Page load when claim `RA015` is present | `populateOrganization` (`manageReferenceData.js:68`) → `GetGlobalAccessEmployerList` (`raController.js:225`) → `GetGlobalAccessEmployerList` (`raDAL.js:509`) | `SP_GetGlobalAccessEmployerList` (RA connection, synonym to core) |
| Page load, organisation change, and reload after save or delete | `fetchLookupData` (`manageReferenceData.js:87`) → `GetAllLookupDetailsByEmployee` (`raController.js:66`) → `GetAllLookupDetailsByEmployee` (`raDAL.js:478`) | `Sp_GetAllLookupDetailsByEmployee` (core) |
| Add/Edit Save | `saveFormData` (`refDataAddEdit.js:499`) → `SaveLookupData` (`raController.js:203`) → `SaveLookupData` (`raDAL.js:201`) | `Sp_RA_InsertUpdate_TLookup` (RA). Parent 100 `EXEC`s `USP_Client_SaveUpdate`. Parent 2000 `EXEC`s `USP_Project_SaveUpdate`. Parent 400 or 600 `EXEC`s `Sp_RA_INS_UPD_RASFormat`. Other parents write `TLOOKUP` |
| Project follow-up when `LookupParentId` is 2000 | `saveFormData` (`refDataAddEdit.js:522`) → `InsertUpdateProjectConfDetails` (`raController.js:311`) → `InsertUpdateProjectConfDetails` (`raDAL.js:712`) | `SP_InsertUpdateProjectConfDetails` (core) |
| Reallocation follow-up when `LookupParentId` is 21000 | `saveFormData` (`refDataAddEdit.js:561`) → `InsertUpdateReallocationConfDetails` (`raController.js:322`) → `InsertUpdateReallocationConfDetails` (`raDAL.js:741`) | `SP_InsertUpdateReallocationConfDetails` (core) |
| Delete | `handleDataDelete` (`manageReferenceData.js:226`) → `DeleteLookupItem` (`raController.js:214`) → `DeleteLookupItem` (`raDAL.js:183`) | `Sp_RA_Delete_TLookup` (RA). Parent 100 soft-deletes `TClient` and `EXEC`s `USP_ClientHistory_Save`. Parent 2000 soft-deletes `TProject` and `EXEC`s `USP_ProjectHistory_Save`. Other parents set `TLOOKUP.isDeleted` |
| Add/Edit modal locations | `componentDidMount` (`refDataAddEdit.js:143`) → `GetWorkLocation` (`employeeController.js:103`) → `GetWorkLocation` (`employeeDAL.js:198`) | `SP_AdminWM_GetLocation` (core) |

## API endpoints

This is not a WebForms postback. The React host calls the Resource Allocation Node API. Authorize middleware is on these routes. Paths below are the V1 constants the UI exports. Express registers several of them in camelCase (see Known gaps).

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/ra/GetGlobalAccessEmployerList` | `employeeId` query, int, required by `SP_GetGlobalAccessEmployerList` | Organisation dropdown for global access | `raRoutes.js:27`, `raController.js:225` |
| GET | `/ra/GetAllLookupDetailsByEmployee` | `employerId` query, int, required; `employeeId` query, int, required | Parents and children for the type dropdown and grid | `raRoutes.js:12`, `raController.js:66` |
| POST | `/ra/SaveLookupData` | Body `LookupId` int (0 for insert), `LookupText` nvarchar required, `LookupParentId` int required, `LookupBUs` nvarchar optional, `SubParentId` int optional, `AdditionalInfo` nvarchar optional, `EmployerId` int required, `CreatedBy` int optional in the procedure and sent by the UI | Insert or update the reference row | `raRoutes.js:25`, `raController.js:203`, `refDataAddEdit.js:507` |
| POST | `/ra/InsertUpdateProjectConfDetails` | Body `ProjectConfDetailsID` int optional, `LookupID` int required, `ProjectCode` varchar, `StartDate` datetime, `EndDate` datetime, `IsActive` bit, `LoginUserID` int, `EmployerID` int, `WorkLocationID` int, `siteAllowanceAmnt` int, `AmountType` varchar. The procedure does not default those last fields | Project code, dates, location, and site allowance after a project lookup save | `raRoutes.js:35`, `raController.js:311`, `raDAL.js:712` |
| POST | `/ra/InsertUpdateReallocationConfDetails` | Body `ReallocationConfDetailsID` int optional (null on insert), `LookupID` int, `EmployerID` int, `CreatedBy` int, `RevocationDay` int, `BeyondAllocationsPercent` int, `AllowReallocationForPassedEndDate` bit, `UpdatedBy` int optional | Reallocation rules after a parent-21000 lookup save | `raRoutes.js:36`, `raController.js:322`, `raDAL.js:741` |
| DELETE | `/ra/DeleteLookupItem` | `lookupId` int, `employerId` int, `lookupParentId` int, `createdBy` int, all query, all sent by the UI | Soft-delete the selected row | `raRoutes.js:26`, `raController.js:214` |
| GET | `/Employee/GetWorkLocation` | `employerId` query, int, required; `employeeId` query, int, optional on `SP_AdminWM_GetLocation` and sent by the UI | Work-location dropdown on the project modal | `employeeRoutes.js:16`, `employeeController.js:103` |

## Stored procedures & tables involved

`routeIndex.js` mounts `/ra` from `raRoutes.js` and `/V2/ra` from `raRoutes_V2.js`. It does not mount `/V3/ra`. The UI constant block that is actually exported is V1.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `Sp_GetAllLookupDetailsByEmployee` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetAllLookupDetailsByEmployee.sql` | Union of clients, projects, and `TLOOKUP` children for one employer, limited by `UFN_GetClientbyEmployeeBU` | `content/llm-wiki/reference/tables/hrms.md` |
| `Sp_RA_InsertUpdate_TLookup` | `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/STOREPROCEDURE/Sp_RA_InsertUpdate_TLookup.sql` | Insert or update. Parent 100 and 2000 delegate to the USP helpers. Other parents write `TLOOKUP` | `content/llm-wiki/reference/tables/resourceallocation.md` |
| `Sp_RA_Delete_TLookup` | `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/STOREPROCEDURE/Sp_RA_Delete_TLookup.sql` | Soft-delete client, project, or `TLOOKUP` | same |
| `USP_Client_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Client_SaveUpdate.sql` | Insert or update `TClient` and `TClientBusinessUnitMapping`. RA synonym | `hrms.md` does not list `TClient` |
| `USP_Project_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Project_SaveUpdate.sql` | Insert or update `TProject` and `TClientProjectMapping`. May return early when Task Handoff is on and the project has active tasks. RA synonym | `hrms.md` does not list `TProject` |
| `Sp_RA_INS_UPD_RASFormat` | `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/STOREPROCEDURE/Sp_RA_INS_UPD_RASFormat.sql` | Keep `TRASFormat` aligned when allocation type (400, `Billable_Type`) or role (600, `Category`) changes | `resourceallocation.md` (`TRASFormat`) |
| `SP_InsertUpdateProjectConfDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertUpdateProjectConfDetails.sql` | Insert or update `TProjectConfDetails`. On update, copy start and end dates onto matching `TDonorBudget` rows | `hrms.md` (`TProjectConfDetails`, `TDonorBudget`) |
| `SP_InsertUpdateReallocationConfDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertUpdateReallocationConfDetails.sql` | Insert or update `TReallocationConfDetails` | `hrms.md` (`TReallocationConfDetails`) |
| `SP_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Employers the employee may switch to. Reads `tUsers`, `TUserEmployee`, `TEmployerDetails` | `hrms.md` |
| `SP_AdminWM_GetLocation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminWM_GetLocation.sql` | Work locations for the project modal. Reads `TLocation` and `TCOUNTRY` | `hrms.md` |
| `UFN_GetClientbyEmployeeBU` | `HRMS-DATABASE/HRMS/FUNCTIONS/UFN_GetClientbyEmployeeBU.sql` | Client filter used by the list procedure | — |

`ResourceAllocation.dbo.tlookup`, `TClient`, `TProject`, `TClientBusinessUnitMapping`, `TClientProjectMapping`, `USP_Client_SaveUpdate`, and `USP_Project_SaveUpdate` are synonyms to core HRMS. `TRASFormat` is a native Resource Allocation table.

## Table relationships

No llm-wiki domain page covers this screen, so the diagram is taken from the table scripts. None of these tables declare a foreign key to each other. `TClient` and `TProject` have no `CREATE TABLE` under `HRMS/TABLES/`; their columns below are the ones the save procedures write. Linking columns are labeled as undeclared.

```mermaid
erDiagram
  TLOOKUP {
    int Lookup_ID PK
    int Employerid PK
    nvarchar Lookup_Text
    int Lookup_Parent_ID "no FK declared"
    int Sub_Parent_ID "no FK declared"
    bit isDeleted
  }
  TClient {
    int ClientID
    nvarchar ClientName
    int EmployerID "no FK declared"
    bit IsDeleted
    nvarchar Lookup_BUs
  }
  TClientBusinessUnitMapping {
    int ClientBusinessUnitMappingID PK
    int ClientID "no FK declared"
    int BusinessUnitID "no FK declared"
    bit IsDeleted
  }
  TProject {
    int ProjectID
    nvarchar ProjectName
    int EmployerID "no FK declared"
    int LookUp_ID "no FK declared"
    int Sub_Parent_ID "no FK declared"
    bit IsDeleted
  }
  TClientProjectMapping {
    int ClientProjectMappingID PK
    int ClientID "no FK declared"
    int ProjectID "no FK declared"
    bit IsDeleted
  }
  TProjectConfDetails {
    int ProjectConfDetailsID PK
    int LookupID "no FK declared"
    int EmployerID "no FK declared"
    int WorkLocationID "no FK declared"
  }
  TReallocationConfDetails {
    int ReallocationConfDetailsID
    int LookupID "no FK declared"
    int Employerid "no FK declared"
  }
  TDonorBudget {
    int BudgetId PK
    int ProjectID "no FK declared"
    int EmployerId "no FK declared"
  }
  TRASFormat {
    int ID PK
    varchar Category
    varchar Billable_Type
  }
```

## Known gaps

- Active UI constants are `/ra/...` (V1). The V3 block at the top of `apiURLConstants.js` and the whole V2 block are comments. `routeIndex.js` still mounts `/V2/ra` and does not mount `/V3/ra`.
- The UI calls `/ra/SaveLookupData`, `/ra/DeleteLookupItem`, and `/ra/GetGlobalAccessEmployerList`. Express registers `/saveLookupData`, `/deleteLookupItem`, and `/getGlobalAccessEmployerList`. This guide does not prove the host is case-insensitive.
- The React breadcrumb still says **RA Options Setup / Manage Reference Data**. Menu 105 in Dev is **Reference Master Setup** and points at `ManageReferenceData.aspx`.
- Delete is blocked in the UI when `LookupParentId` is 21000. The handler shows a warning and returns.
- Lookup id `29000` is left out of the type dropdown. This pass did not find a business name for it in the screen code.
- `USP_Project_SaveUpdate` insert writes `@SubParentId` into `LookUp_ID` and `@LookupBUs` into `Sub_Parent_ID`. The update statement sets `Sub_Parent_ID` from `@SubParentId` and `Lookup_BUs` from `@LookupBUs`. The screen does not send `PrimaryBuID` or `ParentProjectID`, so both stay null. A project that already has a primary business unit can hit the Task Handoff early return instead of saving.
- `TABLES/TReallocationConfDetails.sql` has no primary key and does not declare `AllowReallocationForPassedEndDate`. `SP_InsertUpdateReallocationConfDetails` inserts and updates that column. No `ALTER` for the column was found under `HRMS/DDL/`.
- `TClient` and `TProject` have no `CREATE TABLE` script under `HRMS/TABLES/`, so they are absent from `content/llm-wiki/reference/tables/hrms.md`.
- Training, Travel and Expense, Conference Room Booking, TimePort, and compensation each have their own `ManageReferenceData` screen. Those menus are not menu 105.
- A customer-license XML snapshot still labels node 1326 **Reference Master Setup**. In Dev, menu 1326 is a different row (`MenuName` "new one") and is not this page.
- `USP_ClientHistory_Save` and `USP_ProjectHistory_Save` are one call deep. Their callees were not expanded.
- SystemModel-2 has no workflow page for this screen.

## Reference

Confidence is medium. The menu, React page, V1 Resource Allocation API, and procedure bodies line up. Route casing, the project insert column order, and the missing `TClient` / `TProject` / reallocation-column scripts are still open.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/ManageReferenceData.aspx`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/ManageReferenceData.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Areas/ManageReferenceData/manageReferenceData.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Areas/ManageReferenceData/refDataAddEdit.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/ResourceAllocation/Common/claimConstants.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Routes/raRoutes.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Routes/employeeRoutes.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Controllers/raController.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Controllers/employeeController.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Core/DataAccessLayer/raDAL.js`
- `HRMS.ResourceAllocation/HRMS.ResourceAllocation.WebAPI.Node/Core/DataAccessLayer/employeeDAL.js`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/DML/Update_Script_for_Reference_Master_Setup.sql`
- `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/STOREPROCEDURE/Sp_RA_InsertUpdate_TLookup.sql`
- `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/STOREPROCEDURE/Sp_RA_Delete_TLookup.sql`
- `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/STOREPROCEDURE/Sp_RA_INS_UPD_RASFormat.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetAllLookupDetailsByEmployee.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Client_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Project_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertUpdateProjectConfDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertUpdateReallocationConfDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminWM_GetLocation.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/UFN_GetClientbyEmployeeBU.sql`
- `HRMS-DATABASE/HRMS/TABLES/TLOOKUP.sql`
- `HRMS-DATABASE/HRMS/TABLES/TProjectConfDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TReallocationConfDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TDonorBudget.sql`
- `HRMS-DATABASE/HRMS-RESOURCEALLOCATION/TABLES/TRASFormat.sql`
- `content/llm-wiki/reference/tables/resourceallocation.md`
- `content/llm-wiki/reference/tables/hrms.md`
