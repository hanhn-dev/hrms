---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Advance Setup
---

# Advance Setup

## Overview

An HR administrator defines the cash-advance types employees may request, and the maximum each grade or designation may take. They open **Admin Configuration → Advance Setup** (`/HRM/AdvanceModule/SetupAdvanceTypes.aspx`). The WebForms page only logs the visit, loads the Advance Module webpack bundle, and writes session fields. React route `SetupAdvanceTypes` mounts `AdvanceSetupPage`, which shows two panels on one screen: **Create Advance Type** and **Setup Advance Limit**.

Creating or editing a type posts to Core API `InsertAdvanceType` or `UpdateAdvanceType`. Both call `SP_Advances_InsUpdAdvanceTypeDetails` on the Travel & Expense database. A new name is inserted into `tAdvanceTypeDetails`. A duplicate name for the same employer is rejected. Inactivating a type is rejected while an advance request of that type is still in process. A successful save then runs `SP_TNE_SyncTypeRegistry`, which merges active types into `TNE_TypeRegistry` (`ModuleKey = 'advance'`) so the Policy Engine type list stays aligned.

Setting a limit posts to `InsertAdvanceTypeLimit`, `UpdateAdvanceTypeLimit`, or `DeleteAdvanceTypeLimit`. Those call `SP_Advances_InsUpdAdvanceType_Limit` or `SP_Advances_DelAdvanceType_Limit` against `tAdvanceType_Limit`. The basis is grade (`G`), designation (`D`), or no limit (`N`). Criteria are a percent of CTC (`CTC`), a flat amount (`F`), or none (`N`). One selected grade or designation becomes one limit row. Update and delete copy the current row into `tAdvanceType_Limit_History` before changing it. When the criteria is CTC, the form first asks `GetCTCSetup` which employees in the selection have no salary row. Employees never open this screen; a later advance request reads the types and limits created here.

Menu id **1155** is still named Advance Setup and still navigates to this page. The original menu script parents it under Admin Configuration (menu 3). A later Policy Engine script sets `TMenuHierarchy.ParentMenuId` to **95** (Travel and Expense) and moves the dynamic-menu node under that parent.

There is no SystemModel-2 workflow for this screen. The Backstage wiki catalog `llm-wiki/reference/tables/travelnexpense.md` lists `tAdvanceTypeDetails`, `tAdvanceType_Limit`, and `tAdvanceType_Limit_History` and records no foreign keys. The TDG HRMS DB checkout has no `llm-wiki/` tree, and no domain page covers these procedures.

**Who's involved:**

- **HR administrator** — maintains advance types and limits for the organisation selected in the page header.
- **Employee** — does not open this screen. Later advance requests use the types and limits created here.
- **Approver / accountant** — not involved in setup; they act on advance requests that consume these masters.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration Advance Setup"] --> Host["SetupAdvanceTypes.aspx"]
  Host --> Spa["AdvanceSetupPage"]
  Spa --> Load["AdvanceSetupContext load"]
  Load --> Types["GET GetAdvanceTypes"]
  Types --> TypeRead["SP_Advances_GetAdvanceTypeDetails"]
  Load --> Drop["GET GetAdvanceTypesOfEmployer"]
  Drop --> DropSp["SP_GetAdvanceTypeList"]
  Load --> Limits["GET GetAdvanceTypeLimits"]
  Limits --> LimitRead["SP_Advances_GetAdvanceType_Limit"]
  Load --> Grades["GET GetGrades and GetDesignations"]
  Grades --> GradeSp["SP_GetAllGradeAndDesignationList"]
  Spa --> Curr["TravelClient getAllCurrency"]
  Curr --> CurrSp["Sp_TnE_GetAllCurrency"]
  Spa --> SaveType["Submit Create Advance Type"]
  SaveType --> TypeApi["POST Insert or UpdateAdvanceType"]
  TypeApi --> TypeSp["SP_Advances_InsUpdAdvanceTypeDetails"]
  TypeSp --> Dup{"Duplicate name or in-process requests?"}
  Dup -->|yes| TypeErr["error row, isSuccess false"]
  Dup -->|no| TypeTbl["write tAdvanceTypeDetails"]
  TypeTbl --> Sync["SP_TNE_SyncTypeRegistry"]
  Sync --> Reg["TNE_TypeRegistry"]
  Spa --> SaveLimit["Submit Setup Advance Limit"]
  SaveLimit --> Ctc{"Criteria is CTC?"}
  Ctc -->|yes| CtcApi["GET GetCTCSetup"]
  CtcApi --> CtcSp["SP_Advances_GetEmployeeListCTC"]
  Ctc -->|no or cleared| LimitApi["POST Insert or UpdateAdvanceTypeLimit"]
  LimitApi --> LimitSp["SP_Advances_InsUpdAdvanceType_Limit"]
  LimitSp --> LimitTbl["tAdvanceType_Limit and history"]
  Spa --> Del["Delete limit"]
  Del --> DelApi["POST DeleteAdvanceTypeLimit"]
  DelApi --> DelSp["SP_Advances_DelAdvanceType_Limit"]
```

## Request journey

### HR administrator — save an advance type

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as SetupAdvanceTypes SPA
  participant App as advanceModule API
  participant SP as SP_Advances_InsUpdAdvanceTypeDetails
  participant DB as TravelNExpense DB

  Note over Admin,DB: Start - administrator submits Create Advance Type
  Admin->>UI: Submit the type form
  alt new type
    UI->>App: POST /advanceModule/InsertAdvanceType
  else existing type
    UI->>App: POST /advanceModule/UpdateAdvanceType
  end
  App->>SP: execute with req.EID as CreatedBy
  alt name already exists for this employer
    SP-->>App: Record already exists
    App-->>UI: isSuccess false
  else inactivating while requests are in process
    SP-->>App: cannot inactivate
    App-->>UI: isSuccess false
  else saved
    SP->>DB: insert or update tAdvanceTypeDetails
    SP->>DB: EXEC SP_TNE_SyncTypeRegistry
    App-->>UI: isSuccess true
  end
  Note over Admin,DB: End - the Advance Types grid reloads or shows the error
```

Saving a limit uses the same UI → API → procedure shape through `SP_Advances_InsUpdAdvanceType_Limit`. A CTC criteria check can stop the submit first and open a dialog of employees with no salary row. Delete posts `DeleteAdvanceTypeLimit`, writes a history row with action Delete, and sets `IsDeleted = 1`.

## Entry points

No SystemModel-2 page names this screen. The live host is the webpack shell below. Attendance Regularization and On Duty also use the words "Advance Setup" for a category flag (`IsAdvanceSetupEnable`). That path is a different feature and is not this menu item.

Menu DML `HRMS-DATABASE/HRMS/DML/71258_MenuDetails_Advances.sql` inserts menu **1155**, name Advance Setup, navigate URL `/HRM/AdvanceModule/SetupAdvanceTypes.aspx`, original parent Admin Configuration (menu 3). `HRMS-DATABASE/HRMS/DML/PolicyEngine/DML_Rename_PolicySetup.sql` later sets `ParentMenuId = 95` and moves the dynamic-menu node under Travel and Expense. The aspx code-behind logs `TnEAdvanceSetup`, loads `BuildJS/manifest.json`, and binds session fields. Business actions are React HTTP calls to Core API `/advanceModule/*`. A parallel router is mounted at `/v2/advanceModule`; this SPA does not call it.

| Entry point | Purpose |
|---|---|
| `HRM/AdvanceModule/SetupAdvanceTypes.aspx` | Host page and webpack shell |
| `Areas/AdvanceSetup/AdvanceSetupPage.js` | React page for create type and setup limit |
| `routes.js` path `SetupAdvanceTypes` | Client route that mounts `AdvanceSetupPage` |

## Code → database call chain

Advance setup DAL uses `mssql` against the Travel & Expense connection (`advanceModuleDAL.js`). Currency names come from the Travel Web API, not from those procedures.

| UI | API | DAL (`file:line`) | Stored procedure |
|---|---|---|---|
| Load types grid (`AdvanceSetupContext.js:20`) | `GET /advanceModule/GetAdvanceTypes` (`advanceModuleController.js:405`) | `GetAdvanceTypes` → `_getAdvanceTypes` (`advanceModuleDAL.js:796`, `819`) | `SP_Advances_GetAdvanceTypeDetails` |
| Load type dropdown (`AdvanceSetupContext.js:21`) | `GET /advanceModule/GetAdvanceTypesOfEmployer` (`advanceModuleController.js:369`) | `GetAdvanceTypesOfEmployer` (`advanceModuleDAL.js:733`) | `SP_GetAdvanceTypeList` |
| Load limits grid (`AdvanceSetupContext.js:22`) | `GET /advanceModule/GetAdvanceTypeLimits` (`advanceModuleController.js:381`) | `GetAdvanceTypeLimits` → `_getAdvanceTypeLimits` (`advanceModuleDAL.js:752`, `776`) | `SP_Advances_GetAdvanceType_Limit` |
| Load grades (`AdvanceSetupContext.js:23`) | `GET /advanceModule/GetGrades` (`advanceModuleController.js:345`) | `GetGrades` → `_getGradeOrDesignations` (`advanceModuleDAL.js:692`, `711`) | `SP_GetAllGradeAndDesignationList` (`@Type = 'G'`) |
| Load designations (`AdvanceSetupContext.js:24`) | `GET /advanceModule/GetDesignations` (`advanceModuleController.js:357`) | `GetDesignations` → `_getGradeOrDesignations` (`advanceModuleDAL.js:701`, `711`) | `SP_GetAllGradeAndDesignationList` (`@Type = 'D'`) |
| Currency list (`AppDataContext.js:50`, `useCurrencies.js:13`) | `GET /travel/GetAllCurrency` on `TRAVEL_API_URL` (`TravelHttpClient.js:12`, `158`) | `TravelDAL.GetAllCurrency` (`TravelDAL.cs:2811`) | `Sp_TnE_GetAllCurrency` |
| Create type (`CreateAdvanceTypeForm.js:84`) | `POST /advanceModule/InsertAdvanceType` (`advanceModuleController.js:429`) | `InsertAdvanceType` → `_upsertAdvanceType` (`advanceModuleDAL.js:866`, `914`) | `SP_Advances_InsUpdAdvanceTypeDetails` |
| Update type (`CreateAdvanceTypeForm.js:83`) | `POST /advanceModule/UpdateAdvanceType` (`advanceModuleController.js:442`) | `UpdateAdvanceType` → `_upsertAdvanceType` (`advanceModuleDAL.js:886`, `914`) | `SP_Advances_InsUpdAdvanceTypeDetails` |
| CTC check (`_helpers.js:22`) | `GET /advanceModule/GetCTCSetup` (`advanceModuleController.js:455`) | `GetCTCSetup` (`advanceModuleDAL.js:1080`) | `SP_Advances_GetEmployeeListCTC` |
| Create limit (`SetupAdvanceLimitForm.js:186`) | `POST /advanceModule/InsertAdvanceTypeLimit` (`advanceModuleController.js:468`) | `InsertAdvanceTypeLimit` → `_upsertAdvanceTypeLimit` (`advanceModuleDAL.js:957`, `1035`) | `SP_Advances_InsUpdAdvanceType_Limit` |
| Update limit (`SetupAdvanceLimitForm.js:185`) | `POST /advanceModule/UpdateAdvanceTypeLimit` (`advanceModuleController.js:491`) | `UpdateAdvanceTypeLimit` → `_upsertAdvanceTypeLimit` (`advanceModuleDAL.js:995`, `1035`) | `SP_Advances_InsUpdAdvanceType_Limit` |
| Delete limit (`DeleteAdvanceTypeLimitContext.js:32`) | `POST /advanceModule/DeleteAdvanceTypeLimit` (`advanceModuleController.js:514`) | `DeleteAdvanceTypeLimit` (`advanceModuleDAL.js:1102`) | `SP_Advances_DelAdvanceType_Limit` |

`SP_Advances_InsUpdAdvanceTypeDetails` returns a one-column row only on failure. The DAL treats any recordset as `isSuccess: false` and an empty recordset as success. Nested from that procedure: `SP_TNE_SyncTypeRegistry`, which merges active `tAdvanceTypeDetails` rows into `TNE_TypeRegistry` and bumps the advance eligibility and limit policy change log. Nested from `SP_Advances_GetEmployeeListCTC`: synonym `Fn_GetEmployeeName`.

Inactivation (`@AdvanceTypeId` set and `@IsActive = 0`) is blocked when the latest status on `tAdvances_AdvanceRequestStatus` for a matching `tAdvances_AdvanceByEmployeeDetails` row is one of **1175, 1176, 1185, 1186, 1187, 1188, 1189, 1190, 1206** (submitted, in-process / L1–L5 approved, pending with accounts). Draft, paid, settled, cancelled, rejected, and completed do not block it.

## API endpoints

Routes are registered in `Routes/AdvanceModuleRoutes.js` and mounted from `Routes/routeIndex.js` at `/advanceModule`. Each setup route uses `Authorize`. Employer-scoped routes also use `assertEmployerAccess('employerId')`. There is no WebForms postback for setup actions.

`GetAdvanceTypeDetails` and `GetAdvanceTypeLimitDetails` sit on the same router. This page edits from the grid payload and does not call them.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/advanceModule/GetAdvanceTypes` | `employerId` (query, required) | List advance types for the grid, including status and attachment flag | `AdvanceModuleRoutes.js:30` |
| GET | `/advanceModule/GetAdvanceTypesOfEmployer` | `employerId` (query, required) | Active types for the limit dropdown | `AdvanceModuleRoutes.js:27` |
| GET | `/advanceModule/GetAdvanceTypeLimits` | `employerId` (query, required) | Active, non-deleted limits whose type is still active | `AdvanceModuleRoutes.js:28` |
| GET | `/advanceModule/GetGrades` | `employerId` (query, required) | Active grades | `AdvanceModuleRoutes.js:25` |
| GET | `/advanceModule/GetDesignations` | `employerId` (query, required) | Active designations | `AdvanceModuleRoutes.js:26` |
| GET | `/advanceModule/GetAdvanceTypeDetails` | `employerId`, `advanceTypeId` (query) | One type. Not called by this page | `AdvanceModuleRoutes.js:31` |
| GET | `/advanceModule/GetAdvanceTypeLimitDetails` | `employerId`, `advanceTypeLimitId` (query) | One limit. Not called by this page | `AdvanceModuleRoutes.js:29` |
| POST | `/advanceModule/InsertAdvanceType` | body `employerId`, `advanceType`, `isActive`; optional `isAttachmentMandatory`. Actor is `req.EID` | Create type | `AdvanceModuleRoutes.js:34` |
| POST | `/advanceModule/UpdateAdvanceType` | body `employerId`, `advanceType`, `isActive`, `advanceTypeId`; optional `isAttachmentMandatory`. Actor is `req.EID` | Update or inactivate type | `AdvanceModuleRoutes.js:35` |
| GET | `/advanceModule/GetCTCSetup` | `employerId`, `limitOn`, `values` (query) | Employees in the selected grades or designations with no salary row | `AdvanceModuleRoutes.js:36` |
| POST | `/advanceModule/InsertAdvanceTypeLimit` | body `advanceTypeId`, `employerId`, `limitOn`, `gradeIds`, `designationIds`, `limitCriteria`, `maxLimit`, `currencyId`. `setLoggedInEmployeeId('createdBy')` overwrites `createdBy` | Create one row per grade or designation, or one No Limit row | `AdvanceModuleRoutes.js:37` |
| POST | `/advanceModule/UpdateAdvanceTypeLimit` | same body plus `advanceTypeLimitId`. Actor is `req.EID` | Update limit and write history | `AdvanceModuleRoutes.js:38` |
| POST | `/advanceModule/DeleteAdvanceTypeLimit` | body `advanceTypeLimitId`. Actor is `req.EID`. No `assertEmployerAccess` on this route | Soft-delete limit and write history | `AdvanceModuleRoutes.js:39` |
| GET | Travel Web API `api/Travel/GetAllCurrency` | none. SPA calls `/travel/GetAllCurrency` | Currency codes for the limit form and grid | `TravelController.cs:1117` |

## Stored procedures & tables involved

No domain wiki page owns this screen. `llm-wiki/reference/tables/travelnexpense.md` lists the three advance-type tables and shows no declared foreign keys. Procedures below live under `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/` unless noted. Several scripts start with `USE [TravelNExpense_Prod]`; deploy them in the Travel & Expense database context. Backstage database slug: `hrms-travelnexpense`.

| Object | Path | Purpose |
|---|---|---|
| `SP_Advances_GetAdvanceTypeDetails` | `STOREPROCEDURE/SP_Advances_GetAdvanceTypeDetails.sql` | List or one type, with employer name and attachment Yes/No |
| `SP_GetAdvanceTypeList` | `STOREPROCEDURE/SP_GetAdvanceTypeList.sql` | Active types for the dropdown |
| `SP_Advances_GetAdvanceType_Limit` | `STOREPROCEDURE/SP_Advances_GetAdvanceType_Limit.sql` | Active non-deleted limits for active types |
| `SP_GetAllGradeAndDesignationList` | `STOREPROCEDURE/SP_GetAllGradeAndDesignationList.sql` | Grades (`G` from `TGrade`) or designations (`D` from `TTitle`) |
| `SP_Advances_InsUpdAdvanceTypeDetails` | `STOREPROCEDURE/SP_Advances_InsUpdAdvanceTypeDetails.sql` | Insert or update a type, block bad inactivation, sync the registry |
| `SP_Advances_InsUpdAdvanceType_Limit` | `STOREPROCEDURE/SP_Advances_InsUpdAdvanceType_Limit.sql` | Insert or update limit rows; history on update |
| `SP_Advances_DelAdvanceType_Limit` | `STOREPROCEDURE/SP_Advances_DelAdvanceType_Limit.sql` | History action Delete, then `IsDeleted = 1` |
| `SP_Advances_GetEmployeeListCTC` | `STOREPROCEDURE/SP_Advances_GetEmployeeListCTC.sql` | Active employees in the given grades or designations with no `TEmpSalary` row |
| `SP_TNE_SyncTypeRegistry` | `STOREPROCEDURE/SP_TNE_SyncTypeRegistry.sql` | Merge active advance types into `TNE_TypeRegistry` |
| `Sp_TnE_GetAllCurrency` | `STOREPROCEDURE/Sp_TnE_GetAllCurrency.sql` | Currency list from synonym `TCountry` |
| `tAdvanceTypeDetails` | `TABLES/tAdvanceTypeDetails.sql` plus `DDL/Add_Column_Advances_RequestType.sql` | Advance type master. `isAttachmentMandatory` is an added column |
| `tAdvanceType_Limit` | `TABLES/tAdvanceType_Limit.sql` | Limit master (`SetLimitBasedOn` G/D/N, `LimitCriteria` CTC/F/N) |
| `tAdvanceType_Limit_History` | `TABLES/tAdvanceType_Limit_History.sql` | Limit history |
| `TNE_TypeRegistry` | `DDL/DDL_TNE_TypeRegistry.sql` | Policy Engine type registry. Self FK on `ParentTypeId` only |
| `tAdvances_AdvanceByEmployeeDetails` | read on inactivation | Request lines that still use the type |
| `tAdvances_AdvanceRequestStatus` | read on inactivation | Latest status used to decide if inactivation is blocked |

`TEmployerDetails`, `TGrade`, `TTitle`, `TEmployee` (`TEMPLOYEE`), `TEmployeeInfo`, `TEmpSalary`, `TCountry`, and `Fn_GetEmployeeName` are synonyms in `HRMS_TRAVELNEXPENSE/SYNONYMS/` to the HRMS database.

## Table relationships

Checked-in DDL declares no foreign keys on `tAdvanceTypeDetails`, `tAdvanceType_Limit`, or `tAdvanceType_Limit_History`. `TNE_TypeRegistry` declares only a self-reference on `ParentTypeId`. Advance types are stored with `ParentTypeId` null. Links below are how the procedures join, not declared constraints. The wiki catalog agrees that the three limit tables depend on nothing.

```mermaid
erDiagram
  tAdvanceTypeDetails ||--o{ tAdvanceType_Limit : "AdvanceTypeId (no FK declared)"
  tAdvanceType_Limit ||--o{ tAdvanceType_Limit_History : "AdvanceTypeLimitId (no FK declared)"
  TEmployerDetails ||--o{ tAdvanceTypeDetails : "EmployerId (no FK declared)"
  TEmployerDetails ||--o{ tAdvanceType_Limit : "EmployerId (no FK declared)"
  TGrade ||--o{ tAdvanceType_Limit : "GradeId (no FK declared)"
  TTitle ||--o{ tAdvanceType_Limit : "DesignationId (no FK declared)"
  tAdvanceTypeDetails ||--o{ TNE_TypeRegistry : "SourceTypeId when ModuleKey advance (no FK declared)"
  tAdvanceTypeDetails ||--o{ tAdvances_AdvanceByEmployeeDetails : "AdvanceTypeId (no FK declared)"
  tAdvances_AdvanceByEmployeeDetails ||--o{ tAdvances_AdvanceRequestStatus : "AdvanceRequestDetailId (no FK declared)"
```

## Known gaps

- `GetCTCSetup` binds `@Entity_Flag` and `@Entity_Value` (`advanceModuleDAL.js:1086`). `SP_Advances_GetEmployeeListCTC` declares `@GradeIds` and `@DesignationIds`. The CTC dialog can fail or return no rows until those names match. The procedure also joins `TEmpSalary.EmployerID` to `TEmployeeInfo.EmployeeId`.
- The HTTP client builds `GetCTCSetup` without a leading slash (`advanceModule/GetCTCSetup?...` at `AdvanceModuleHttpClient.js:622`). The other advanceModule URLs start with `/`.
- Create Advance Type does not send `isAttachmentMandatory`. Insert stores the flag only when the bit is 1; otherwise it stores null. An update that inactivates writes the raw parameter, so a save from this form can clear a flag that was set elsewhere.
- `SP_Advances_GetAdvanceType_Limit` looks up grade and title with `WHERE GradeId = GradeId` and `WHERE ID = DesignationId` inside subqueries that do not qualify the outer columns. Those predicates do not filter to the limit row's grade or designation.
- Checked-in `tAdvanceType_Limit_History.CurrencyId` is `bit`. The limit procedures copy the integer `CurrencyId` from `tAdvanceType_Limit` into that column.
- The SPA currency URL is `/travel/GetAllCurrency`. The Travel Web API action is `[Route("api/Travel/{action}")]` `GetAllCurrency`. This guide did not trace a proxy between those two paths. The procedure behind the Web API action is `Sp_TnE_GetAllCurrency`.
- `/v2/advanceModule` (`AdvanceModuleRoutes_V2.js`, `advanceModuleDAL_V2.js`) still exposes the setup routes. `InsertAdvanceType` on that DAL does not pass `isAttachmentMandatory`. The setup SPA calls `/advanceModule` only.
- Delete limit has no `assertEmployerAccess`. The body is only `advanceTypeLimitId`.
- Policy Engine limit evaluation for a later advance request is a different screen. This guide covers the classic setup writes and the registry sync those writes trigger.
- Attendance and On Duty "Advance Setup" (`USP_LA_Validate_AdvanceSetup_MutliAR`, `USP_OnDuty_Validate_AdvanceSetup`, and the category flag on `AttendanceManagement.aspx`) is unrelated to menu 1155.

## Reference

Confidence is high for the React → `/advanceModule` → Travel & Expense procedure chain on `SetupAdvanceTypes.aspx`, including the inactivation status list and the registry sync. Confidence is medium for the CTC check because the DAL parameter names do not match the procedure.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/AdvanceModule/SetupAdvanceTypes.aspx` and `SetupAdvanceTypes.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/AdvanceModule/routes.js`
- `HRMS.Web/HRMS.Web/HRM/AdvanceModule/AppDataContext.js`
- `HRMS.Web/HRMS.Web/HRM/AdvanceModule/Areas/AdvanceSetup/` (`AdvanceSetupPage.js`, `contexts/AdvanceSetupContext.js`, `contexts/DeleteAdvanceTypeLimitContext.js`, `forms/CreateAdvanceTypeForm.js`, `forms/SetupAdvanceLimitForm.js`, `forms/_helpers.js`, `constants.js`, `hooks/useCurrencies.js`)
- `HRMS.Web/HRMS.Web/HRM/AdvanceModule/Common/HttpClients/AdvanceModuleHttpClient.js`
- `HRMS.Web/HRMS.Web/HRM/AdvanceModule/Common/HttpClients/TravelHttpClient.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/AdvanceModuleRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/AdvanceModuleRoutes_V2.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/advanceModuleController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/advanceModuleDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/advanceModuleDAL_V2.js`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.WebAPI/Controllers/TravelController.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.DAL/Travel/TravelDAL.cs`
- No matching page under `docs/SystemModels/SystemModel-2/`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_Advances_GetAdvanceTypeDetails.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_GetAdvanceTypeList.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_Advances_GetAdvanceType_Limit.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_GetAllGradeAndDesignationList.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_Advances_InsUpdAdvanceTypeDetails.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_Advances_InsUpdAdvanceType_Limit.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_Advances_DelAdvanceType_Limit.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_Advances_GetEmployeeListCTC.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_SyncTypeRegistry.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_GetAllCurrency.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/tAdvanceTypeDetails.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/tAdvanceType_Limit.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/tAdvanceType_Limit_History.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/Add_Column_Advances_RequestType.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_TypeRegistry.sql`
- `HRMS-DATABASE/HRMS/DML/71258_MenuDetails_Advances.sql`
- `HRMS-DATABASE/HRMS/DML/PolicyEngine/DML_Rename_PolicySetup.sql`
- Wiki catalog only (no domain ER): `llm-wiki/reference/tables/travelnexpense.md` in the Backstage mirror. Relationships were derived from the DDL and procedure text above.
