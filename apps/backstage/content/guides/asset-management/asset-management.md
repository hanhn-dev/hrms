---
confidence: high
last-analyzed: 2026-12-16
menu: Asset Management
---

# Asset Management

## Overview

An organisation owns laptops, phones, furniture, and other tagged items. An HR or Admin user needs those items catalogued, numbered, and assigned to a person, a business unit, or a location — and later taken back, extended, transferred, marked for repair, or retired. They open the left-nav item **Asset Management**. The WebForms host `EmployeeList.aspx` only stamps session identity into hidden fields. The live UI is the React SPA in the Asset Management repository, shipped as `BuildJS/assetmanagement.bundle.js`. Tabs come from `TTabDetails` for menu **300**, filtered by role and user tab rights unless the signed-in user has global access.

The usual story: an administrator defines an **Asset Category** (Laptop, with an optional auto-number prefix and named Asset Managers). A category can keep up to three reference documents; their ids sit in `TMAssetsMaster.FilePath` and the files themselves live on disk. They **register** a physical unit under that category (asset code, vendor, warranty, status, location, ownership type). Then they **allocate** it to an active employee, a business unit, or a location, with an allocation date and an optional end date. When the employer turns on **Asset Primary Selector** (`AssetKey` `AssetPrimarySelectorEnabled`), allocation can start from the asset instead of the holder: pick category and asset number, then allocate, deallocate, or extend. On that Asset sub-tab, **Assets Summary** lists holders (employee, business unit, location) with current and de-allocated counts. An editor can take back every asset still held by an inactive employee in one bulk deallocation. **Report** on an Active summary opens Asset History for a date range. They can **transfer** an employee-held unit to another employee, including in another organisation the user can reach. Transfer deallocates the current holder, then allocates to the new one, in two posts. Deallocation writes a deallocation date and description and leaves the register row available again. Soft-delete of a category or a registered unit sets `IsDelete` and writes a history row. A mapped unit cannot be dropped until it is unmapped.

**Bulk Asset Registration** uploads an Excel file, validates it, and writes a batch (`TBulkAssetRegistrationBatch` plus one row per spreadsheet line) so a later History screen can retry allocations that failed. **Asset Settings** holds email windows, a master switch and 14 fixed **preventive-email** categories, auto-registration from agent scans, per-user **display mode**, per-user **organisation scope** (all organisations, or the selected organisation only), the primary-selector switch, status toggles, category-level depreciation, and the user's **allocation sub-tab layout** (which of Employee, Business Unit, Location, and Asset are visible, and in what order). A registered unit can override the category depreciation rule. System-defined asset statuses stay protected. Extra status-detail values are maintained through the setup-master modal.

**Who is involved:**

- **HR / Admin / Asset Manager** — owns categories, registration, allocation, deallocation, extend, transfer, bulk Excel registration, custom fields, settings, the dashboard, and take-back from Assets Summary. Asset Managers named on a category receive the **Upcoming Allocations Expiry** list (allocation end date within 30 days, for employee, business-unit, and location mappings).
- **Employee** — does not run this menu. They see allocated items on **My Details**, which embeds the same SPA bundle. A manager viewing a reportee also lands in that embed.
- **Cross-platform agent / IT** — a Windows agent posts scans without a user JWT on two anonymous routes. Results land on **Scanned Asset(s)** (workstation grid plus a Scanned Assets Report sub-tab) and can auto-register when settings allow.
- **Scheduler / email** — module pages on the host fire allocation, deallocation, warranty, repair-status, and scanned-change notifications. Preventive-email settings queue reminder categories on their own cadence.
- **Global-access user** — can switch organisation in the page header. Transfer is offered only when that user also has an employee allocation on the row.

The live call chain is named in the Asset Management repo's `docs/SystemModels/SystemModel-2/` on `origin/dev` `5e01b79f` (16 Dec 2026), including workflows `asset-allocation`, `asset-transfer`, `asset-lifecycle`, `asset-summary-reports`, and surface `employee-list-workbench`. SourceCode `docs/SystemModels/SystemModel-2/` is empty in this checkout. There is no `llm-wiki/domain` page for this module. The database repo has no `llm-wiki/` folder; catalog one-liners for the register and mapping masters are in the Backstage mirror `llm-wiki/reference/tables/hrms.md`. The SPA calls the Asset Management service at `/assetmanagement/api`. CoreAPI still has the older route files, and `routeIndex.js` comments the `/assets`, `/v2/assets`, and `/crossPlatformAgent` mounts (`code moved to asset management repository`). That older DAL does not contain org-scope, preventive email, bulk-batch, summary-report, or tab-preference procedures.

## Workflow

```mermaid
flowchart TD
  Nav["Asset Management menu 300"] --> Host["AssetManagement_React/EmployeeList.aspx"]
  Host --> Token["Session identity plus JWT"]
  Token --> App["React EmployeeList"]
  App --> Tabs["GET getTabListAssetManagement"]
  Tabs --> TabSP["SP_AssetMgmt_GetTabList"]
  TabSP --> Dash["Asset Dashboard"]
  TabSP --> Cat["Asset Category"]
  TabSP --> Reg["Asset Registration"]
  TabSP --> Alloc["Asset Allocation/Deallocation"]
  TabSP --> Bulk["Bulk Asset Registration"]
  TabSP --> Scan["Scanned Asset(s)"]
  TabSP --> Due["Upcoming Allocations Expiry"]
  TabSP --> CF["Custom Field(s)"]
  TabSP --> Set["Asset Settings"]
  Cat --> SaveCat["POST insertAssetCategory"]
  SaveCat --> CatSP["Sp_InsertAssetMaster"]
  CatSP --> CatTbl["TMAssetsMaster including FilePath"]
  Reg --> SaveReg["POST InsertRegisterAsset"]
  SaveReg --> RegSP["USP_ASSET_InsertRegisterAsset"]
  RegSP --> RegTbl["TRegisterAssets"]
  Alloc --> Emp["Employee / BU / Location"]
  Emp --> SaveAlloc["POST insertAssetAllocationDetails or insertBUAsset or insertLocationAsset"]
  SaveAlloc --> AllocSP["Sp_InsertAssetAllocationDetails_New or Sp_BusinessUnitAssets_Insert or Sp_LocationAssets_Insert"]
  AllocSP --> MapTbl["TEmployeeAssets or tBusinessUnitAssets or TLocationAssets"]
  Alloc --> Primary{"Primary Selector enabled"}
  Primary -->|yes| AssetTab["Asset tab"]
  AssetTab --> BulkAlloc["POST bulkAllocateAssets"]
  BulkAlloc --> BulkSP["BULKASSETALLOCATION_FROMREGISTRATIONGRID"]
  AssetTab --> Summary["Assets Summary"]
  Summary --> SumAPI["GET getEmployeeAssetSummary"]
  SumAPI --> SumSP["USP_ASSET_GetEmployeeAssetSummary"]
  Summary --> Take["De-allocate inactive employee"]
  Take --> TakeAPI["POST bulkUpdateAssets DEALLOCATE"]
  TakeAPI --> TakeSP["Sp_UpdateBulkAssetAllocationDetails"]
  Alloc --> Xfer["Transfer"]
  Xfer --> XferAPI["POST DEALLOCATE then POST ALLOCATE"]
  XferAPI --> AllocSP
  Bulk --> BulkAPI["POST registerBulkAssets"]
  BulkAPI --> BatchSP["USP_ASSET_InsertBulkAssetRegistrationBatch"]
  BatchSP --> BatchTbl["TBulkAssetRegistrationBatch"]
  Due --> DueAPI["GET getDueAssets"]
  DueAPI --> DueSP["SP_GetPendingAssets"]
  Set --> Mail["POST UpsertAssetSettings"]
  Mail --> PrefSP["USP_AssetPreferences_Upsert"]
  Set --> Prev["POST savePreventiveEmailSettings"]
  Prev --> PrevSP["USP_PreventiveEmail_Settings_Save"]
  PrevSP --> PrevTbl["T_PreventiveEmailSetting"]
  Set --> Scope["POST employeeOrgScope/bulkAssign"]
  Scope --> ScopeSP["USP_EmployeeOrgScope_BulkUpsert"]
  ScopeSP --> ScopeTbl["EmployeeOrgScopeSettings"]
  Set --> Disp["POST saveAssetDisplaySetting"]
  Disp --> DispSP["USP_AssetDisplaySettings_Upsert"]
  Set --> Depr["POST saveDepreciationSettings"]
  Depr --> DeprSP["usp_AssetDepreciationSetting_Save"]
  Alloc --> TabPref["POST saveTabPreferences"]
  TabPref --> TabPrefSP["USP_AssetAllocationTabPreference_Save"]
  TabPrefSP --> TabPrefTbl["T_AssetAllocationTabPreference"]
```

The host page does not bind grids. List, save, delete, bulk Excel, agent scan, dashboard, depreciation, display, org scope, preventive email, summary, and tab preferences are Axios calls to `/assetmanagement/api/*`. JWT comes from the `Authorization` header or cookie. `backend/app.js` mounts `router.use('/assetmanagement/api', ...)`. `backend/Routes/routeIndex.js` wraps each feature router in `Authorize`.

## Request journey

Allocation creates the mapping. Registration creates the inventory row. Transfer is a third request: deallocate, then allocate, possibly onto another organisation's employee. Take-back from Assets Summary is a fourth write: one bulk deallocate for an inactive employee's current units. Bulk registration is the same administrator starting a batch; it is on the workflow above and lands in `TBulkAssetRegistrationBatch`.

### HR / Admin — allocate a registered asset to an employee

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as EmployeeList React
  participant App as Asset Management API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Asset Allocation and picks an employee
  User->>UI: Asset Allocation then Active Employees
  UI->>App: GET getEmployeeList and GET getAllocatedAssetByEmployeeId
  App->>SP: SP_GetAssetCat_EmployeeList then USP_ASSET_GetAllocatedAssetByEmployeeId
  SP->>DB: read TMAssetsMaster TRegisterAssets TEmployeeAssets
  User->>UI: add a registered unit set dates then save
  UI->>App: POST insertAssetAllocationDetails Operation ALLOCATE
  App->>SP: Sp_InsertAssetAllocationDetails_New
  SP->>DB: INSERT TEmployeeAssets and TEmployeeAssets_History
  Note over User,DB: End - the unit is allocated and the employee row shows AllocatedAssets
```

Deallocation and extend use the same POST family. `updateAssetInBulk` sends Operation `DEALLOCATE` or `EXTEND` into `Sp_InsertAssetAllocationDetails_New`. The procedure sets `IsDeactived` on deallocate, writes dates and description, and copies a history row. The register row stays active so it can be allocated again. Business-unit and location holders use `insertBUAsset` / `insertLocationAsset` instead.

When **Asset Primary Selector** is on, the Asset sub-tab allocates with `POST bulkAllocateAssets` (`BULKASSETALLOCATION_FROMREGISTRATIONGRID`). Employee deallocate from that tab uses `updateAssetInBulk`. BU and location deallocate use `bulkUpdateAssets` (`Sp_UpdateBulkAssetAllocationDetails`).

### HR / Admin — register a physical asset

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as EmployeeList React
  participant App as Asset Management API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Asset Registration and adds a unit
  User->>UI: Asset Registration then New
  UI->>App: GET getCategoryList
  App->>SP: USP_ASSET_GetActiveCateogoryList
  SP->>DB: read TMAssetsMaster
  User->>UI: category code vendor warranty status then save
  UI->>App: POST InsertRegisterAsset
  App->>SP: USP_ASSET_InsertRegisterAsset
  SP->>DB: INSERT or UPDATE TRegisterAssets and history
  opt custom fields present on Asset Registration
    UI->>App: POST customFields/values
    App->>DB: INSERT AssetManagementCustomFieldValues
  end
  Note over User,DB: End - the unit is in the register and available to allocate
```

The UPDATE branch of `USP_ASSET_InsertRegisterAsset` writes `IsActive` and `IsDelete` (and `OwnershipTypeId`). Excel bulk registration posts `registerBulkAssets`, which inserts `TBulkAssetRegistrationBatch` and `TBulkAssetRegistrationBatchRow`, then registers each valid row through `USP_ASSET_InsertRegisterAsset`. History and retry read `USP_ASSET_GetBulkAssetRegistrationBatchHistory`, `USP_ASSET_GetBulkAssetRegistrationBatchDetail`, and `USP_ASSET_GetRegisterAssetForRetryAllocation`. A colliding auto-number can advance with `POST SkipToNextFreeAssetCode` (`USP_ASSET_SkipToNextFreeCategoryAssetcode`).

### HR / Admin — transfer an allocated asset to another employee

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as EmployeeList React
  participant App as Asset Management API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens transfer on an allocated employee unit
  User->>UI: pick employer then employee then dates and description
  UI->>App: GET getOrganisationList then GET GetEmployeeListByOrg
  App->>SP: USP_EmployeeListBySiblingEmployers
  SP->>DB: read TEmployee across reachable employers
  User->>UI: submit transfer
  UI->>App: POST insertAssetAllocationDetails Operation DEALLOCATE
  App->>SP: Sp_InsertAssetAllocationDetails_New
  SP->>DB: update TEmployeeAssets IsDeactived and history
  UI->>App: POST insertAssetAllocationDetails Operation ALLOCATE
  App->>SP: Sp_InsertAssetAllocationDetails_New
  SP->>DB: INSERT TEmployeeAssets for the new employee
  Note over User,DB: End - old holder is clear and the new employee holds the unit
```

The transfer icon is shown when `isGlobalAccess` is `Y`, `AllocationStatus` is `Allocated`, and `AllocationType` is `Employee` (`asset-transfer` workflow). If the second POST fails, the UI warns that the unit is currently unallocated. There is no compensating transaction around the two posts.

### HR / Admin — take back assets from an inactive employee

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as Assets Summary
  participant App as Asset Management API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Assets Summary for inactive employees
  User->>UI: Asset tab then Assets Summary then Inactive
  UI->>App: GET getEmployeeAssetSummary
  App->>SP: USP_ASSET_GetEmployeeAssetSummary
  SP->>DB: read TEmployee TEmployeeAssets and history counts
  User->>UI: De-allocate on a row that still holds assets
  UI->>App: GET getAllocatedAssetByEmployeeId
  App->>SP: USP_ASSET_GetAllocatedAssetByEmployeeId
  User->>UI: confirm return date and description
  UI->>App: POST bulkUpdateAssets Operation DEALLOCATE
  App->>SP: Sp_UpdateBulkAssetAllocationDetails
  SP->>DB: update TEmployeeAssets IsDeactived and history
  Note over User,DB: End - those units are deallocated and the summary reloads
```

This path is shown only when Asset Primary Selector is on and the user's tab permission is editable. Business-unit and location summaries reuse `GetActiveBUAssetSummary` / `GetActiveLocationAssetSummary`. **Report** on an Active list calls `GET getAllocationHistoryReport` (`USP_ASSET_GetAllocationHistoryReport`), capped at 2,000 rows.

## Entry points

SourceCode `docs/SystemModels/SystemModel-2/` is empty. The live screen and API are named by Asset Management `docs/SystemModels/SystemModel-2/` on `origin/dev` `5e01b79f` (16 Dec 2026; SystemModel refresh commit `ae9e0dba`, merged as PR 37653). The checked-out working tree of `d:\AssetManagement` is still `d0065d6` (19 Aug 2026), 449 commits behind that tip, and was not used for line numbers below.

The left-nav item **Asset Management** (MenuId **300**) maps to `~/HRM/AssetManagement_React/EmployeeList.aspx`. The ASPX title is still **Employee List**. Tabs are not separate menu items. `routeIndex.js` wraps each feature router in JWT `Authorize`. Two agent paths stay anonymous.

| UI page / API | Purpose |
|---|---|
| `HRM/AssetManagement_React/EmployeeList.aspx` | Live host. Seeds session identity. React owns every tab. |
| `frontend/Areas/Employee/Components/EmployeeList.js` | Live SPA source for those tabs. |
| `/assetmanagement/api/assets/*` | Category, register, allocate, transfer, bulk, summary, custom fields, documents. |
| `/assetmanagement/api/assetAllocationTabPreferences/*` | Per-user visibility and order of the four allocation sub-tabs. |
| `/assetmanagement/api/assetManagementDashboard/*` | Dashboard charts and saved status-slice preference. |
| `/assetmanagement/api/assetsettings/*` | Email, auto-registration, primary-selector key, preventive email. |
| `/assetmanagement/api/assetDisplaySettings/*` | Per-user display mode, bulk assign, deactivate. |
| `/assetmanagement/api/employeeOrgScope/*` | Per-user organisation scope. |
| `/assetmanagement/api/assetDepreciation/*` | Category depreciation and per-asset override. |
| `/assetmanagement/api/agent/*` and `/assetmanagement/api/crossPlatformAgent/*` | Workstation agent scan and scanned-asset grids. |
| `HRM/MyDetails_React/.../AssetInfo.tsx` | Embeds the same `BuildJS` bundle into My Details. Adjacent to this menu. |
| `HRM/Reports_React` Asset Management tab | Runs `SP_RPT_GetAssetMappingDetails`. Documented with Reports. |
| `HRM/BulkUpload_React` Asset Category / Registration / Mapping templates | Client Onboarding SSIS path into the same tables. Adjacent to this menu. |
| `HRMS.CoreAPI` `Routes/AssetManagementRoutes.js` (unmounted) | Older Node copy. `routeIndex.js` comments `/assets`, `/v2/assets`, and `/crossPlatformAgent`. The SPA constants target `/assetmanagement/api`. |
| `HRM/MasterSetup/MasterSetup.aspx` RadPage **Asset Category** | Legacy WebForms master tab. Asset Management CSS/JS includes on that page are commented out. |

## Code → database call chain

Line numbers are `origin/dev` `5e01b79f`.

| Entry point | DAL / BLL method | Stored procedure |
|---|---|---|
| `EmployeeList.aspx.cs` `Page_Load` | `CommonUtil.LogActivity(AssetManagement)` (`EmployeeList.aspx.cs:27`) | — |
| GET `getTabListAssetManagement` | `assetManagementDAL.js:1546` | `SP_AssetMgmt_GetTabList` |
| GET `getEmployeeList` | `assetManagementDAL.js:94` | `SP_GetAssetCat_EmployeeList` |
| GET `GetEmployeeListByOrg` | `assetManagementDAL.js:523` | `USP_EmployeeListBySiblingEmployers` |
| GET `getEmployeeListBu` | `assetManagementDAL.js:109` | `USP_EmployeeListBySiblingEmployers` |
| POST `insertAssetCategory` | `assetManagementDAL.js:281` | `Sp_InsertAssetMaster` (includes `@FilePath` for category documents) |
| POST `deleteAssetCategory` | `assetManagementDAL.js:301` | `Sp_DeleteAssetMaster` |
| POST `InsertRegisterAsset` | `InsertRegisterAsset` (execute `assetManagementDAL.js:452`) | `USP_ASSET_InsertRegisterAsset` |
| POST `SkipToNextFreeAssetCode` | `assetManagementDAL.js:777` | `USP_ASSET_SkipToNextFreeCategoryAssetcode` |
| POST `registerBulkAssets` per row | `_registerAsset` (execute `assetManagementDAL.js:1220`) | `USP_ASSET_InsertRegisterAsset` |
| POST `deleteRegisteredAsset` | `assetManagementDAL.js:758` | `USP_ASSET_DeleteRegisteredAsset` |
| GET `getAllocatedAssetByEmployeeId` | `assetManagementDAL.js:717` | `USP_ASSET_GetAllocatedAssetByEmployeeId` |
| POST `insertAssetAllocationDetails` (allocate, deallocate, extend, transfer hops) | `assetManagementDAL.js:159` | `Sp_InsertAssetAllocationDetails_New` |
| GET `getDueAssets` | `getDueAssets` `assetManagementDAL.js:1231` via `GetDueAssetsParameters.js:11` | `SP_GetPendingAssets` |
| POST `insertBUAsset` | `assetManagementDAL.js:1318` | `Sp_BusinessUnitAssets_Insert` |
| POST `insertLocationAsset` | `assetManagementDAL.js:1343` | `Sp_LocationAssets_Insert` |
| POST `bulkUpdateAssets` | `assetManagementDAL.js:1625` | `Sp_UpdateBulkAssetAllocationDetails` |
| POST `bulkAllocateAssets` | `AssetBulkAllocationDAL.js:134` | `BULKASSETALLOCATION_FROMREGISTRATIONGRID` |
| GET `getEmployeeAssetSummary` | `assetManagementDAL.js:1423` | `USP_ASSET_GetEmployeeAssetSummary` |
| GET `getAllocationHistoryReport` | `assetManagementDAL.js:1457` | `USP_ASSET_GetAllocationHistoryReport` |
| GET `getEmployeeCurrentAssets` | `assetManagementDAL.js:1438` | `USP_ASSET_GetEmployeeCurrentAssets` (no UI caller on this tip) |
| POST `registerBulkAssets` | `assetManagementDAL.js:891` and `:942` | `USP_ASSET_InsertBulkAssetRegistrationBatch`, `USP_ASSET_InsertBulkAssetRegistrationBatchRow` |
| POST `customFields/values` | `saveCustomFieldValues` `assetManagementDAL.js:2293` | raw SQL `insertCustomFieldValue` (no procedure name) |
| POST `customFields/saveCustomFields` | `assetManagementDAL.js:2413` | `SaveCustomFieldValuesBulkRecords` |
| GET `GetAssetMgmtMenuId` | `assetManagementDAL.js:1055` | `USP_GetAssetMgmtMenuId` |
| POST `assetsettings/UpsertAssetSettings` | `AssetSettingsDAL.js:36` and `:212` | `USP_AssetPreferences_Upsert` |
| POST `assetsettings/savePreventiveEmailSettings` | `AssetSettingsDAL.js:220` | `USP_PreventiveEmail_Settings_Save` |
| GET `assetsettings/getPreventiveEmailSettings` | `AssetSettingsDAL.js:167` | `USP_PreventiveEmail_Settings_Get` |
| GET `assetDisplaySettings/getAssetDisplaySettings` | `assetDisplaySettingsDAL.js:20` | `USP_AssetDisplaySettings_Get` |
| POST `assetDisplaySettings/saveAssetDisplaySetting` | `assetDisplaySettingsDAL.js:49` | `USP_AssetDisplaySettings_Upsert` |
| POST `assetDisplaySettings/bulkAssignDisplayMode` | `assetDisplaySettingsDAL.js:76` | `USP_AssetDisplaySettings_BulkUpsert` |
| POST `employeeOrgScope/bulkAssign` | `employeeOrgScopeDAL.js:48` | `USP_EmployeeOrgScope_BulkUpsert` |
| GET `employeeOrgScope/getEffective` | `employeeOrgScopeDAL.js:20` | `USP_EmployeeOrgScope_GetEffectiveForUser` |
| POST `assetAllocationTabPreferences/saveTabPreferences` | `assetAllocationTabPreferenceDAL.js:55` | `USP_AssetAllocationTabPreference_Save` |
| GET `assetDepreciation/getDepreciationSettings` | `assetDepreciationDAL.js:22` | `usp_AssetDepreciationSetting_GetAll` |
| POST `assetDepreciation/saveDepreciationSettings` | `assetDepreciationDAL.js:76` | `usp_AssetDepreciationSetting_Save` |
| POST `assetDepreciation/saveDepreciationOverrideSettings` | `assetDepreciationDAL.js:329` | `usp_AssetDepreciationOverride_Save` |
| GET `assetManagementDashboard/getAssetDistribution` | `AssetManagementDashboardDAL.js:28` | `GetAssetDistribution` |
| POST `agent/invokeservice` | `agentDAL.js:60` | `USP_ASSET_SaveScanStatus` |
| POST `crossPlatformAgent/insertWorkStationDetails_withHistory` | `assetManagementCrossPlatformDAL.js:512` / `:541` | `USP_Insert_AgentWorkstationDetails`, `USP_GetAssetPreferencesAndWorkstation` |

Allocation history still reads `USP_ASSET_MAPPED_AssetHistory` (`assetManagementDAL.js:1019`). `allocationHistoryChanges.js` then diffs snapshots from `TEmployeeAssets_History`, `tBusinessUnitAssets_History`, and `tLocationAssets_History` in the API process. Document upload uses `SP_DOCUMENT_INS` / `SP_GET_DOCUMENT_INFO` / `SP_DOCUMENT_DEL` (`assetManagementDAL.js:844`, `:856`, `:867`). Grid column layout uses `SP_RRS_GetGridConfig` / `SP_RRS_InsertGridConfig`.

## API endpoints

The SPA calls `/assetmanagement/api/...`. `backend/app.js` mounts that prefix. `routeIndex.js` wraps each feature router in JWT `Authorize`. Token is the `Authorization` header or cookie. Two paths skip JWT: `POST /assetmanagement/api/crossPlatformAgent/insertWorkStationDetails_withHistory` and `GET /assetmanagement/api/agent/getscheduling` (`authMiddleware.js:8-9`).

CoreAPI `Routes/routeIndex.js` comments `router.use('/assets', ...)`, `router.use('/v2/assets', ...)`, and `router.use('/crossPlatformAgent', ...)` (`code moved to asset management repository`). The route and DAL files remain on disk as an older copy with no preventive-email, org-scope, bulk-batch, summary, or tab-preference procedures. The workbench constants do not call those paths.

### Core writes

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| POST | `/assetmanagement/api/assets/insertAssetCategory` | body category fields including `assetId`, `assetCategory`, `employerId`, `employeeId` (Asset Manager ids), `createdBy`, optional `filePath` | Insert or update a category, including its document id list | `AssetManagementRoutes.js:18` |
| POST | `/assetmanagement/api/assets/deleteAssetCategory` | body `assetId`, `createdBy`, `employerId` | Soft-delete category | `AssetManagementRoutes.js:22` |
| POST | `/assetmanagement/api/assets/InsertRegisterAsset` | body register fields including `registerAssetId`, `categoryId`, `assetCode`, `employerId`, status, vendor, warranty, `isActive`, `isDelete`, `ownershipTypeId` | Insert or update a registered unit | `AssetManagementRoutes.js:27` |
| POST | `/assetmanagement/api/assets/SkipToNextFreeAssetCode` | category / employer identity for the auto-number | Advance a colliding auto-sequence code | `AssetManagementRoutes.js:26` |
| POST | `/assetmanagement/api/assets/deleteRegisteredAsset` | register body with `registerAssetId` | Soft-delete register row | `AssetManagementRoutes.js:35` |
| POST | `/assetmanagement/api/assets/insertAssetAllocationDetails` | body `employeeId`, `loggedInUserId`, `employerid`, `operation` (`ALLOCATE` / `DEALLOCATE` / `EXTEND`), `allocationDetails[]` | Allocate, deallocate, extend, or one hop of transfer | `AssetManagementRoutes.js:14` |
| GET | `/assetmanagement/api/assets/GetEmployeeListByOrg` | query `employerId`, `employeeId` | Employees in reachable orgs | `AssetManagementRoutes.js:17` |
| POST | `/assetmanagement/api/assets/insertBUAsset` | body for `Sp_BusinessUnitAssets_Insert` | Allocate or deallocate a business unit | `AssetManagementRoutes.js:66` |
| POST | `/assetmanagement/api/assets/insertLocationAsset` | body for `Sp_LocationAssets_Insert` | Allocate or deallocate a location | `AssetManagementRoutes.js:67` |
| POST | `/assetmanagement/api/assets/updateAssetInBulk` | bulk extend or deallocate payload | Extend end date or deallocate in bulk, including Primary Selector employee deallocate | `AssetManagementRoutes.js:54` |
| POST | `/assetmanagement/api/assets/bulkAllocateAssets` | registration-grid or Primary Selector selection plus targets | Bulk allocate | `AssetManagementRoutes.js:115` |
| POST | `/assetmanagement/api/assets/bulkUpdateAssets` | mapping updates, `Operation` `DEALLOCATE` on take-back | BU/location bulk update, and inactive-employee take-back | `AssetManagementRoutes.js:82` |
| POST | `/assetmanagement/api/assets/registerBulkAssets` | multipart `file` | Validate-and-register Excel into a batch plus the register | `AssetManagementRoutes.js:46` |
| POST | `/assetmanagement/api/assets/validateTemplate` | multipart `file` | Validate bulk-registration Excel | `AssetManagementRoutes.js:45` |
| GET | `/assetmanagement/api/assets/bulkAssetRegistrationHistory` | query employer (JWT) | List past bulk batches | `AssetManagementRoutes.js:48` |
| POST | `/assetmanagement/api/assets/retryBulkAssetRegistrationAllocation` | batch row identity | Retry a failed allocation on a batch row | `AssetManagementRoutes.js:50` |
| GET | `/assetmanagement/api/assets/getDueAssets` | query `employerId` (required). The manager id is `req.EID` from the JWT. | Allocations ending within 30 days for named Asset Managers | `assetManagementController.js` `GetDueAssets` |
| GET | `/assetmanagement/api/assets/getEmployeeAssetSummary` | query `employerId`, `isActive`, `includeZero`; optional `employeeId`, `businessUnitId`, `locationId` | Assets Summary employee counts | `AssetManagementRoutes.js:74` |
| GET | `/assetmanagement/api/assets/getAllocationHistoryReport` | query `employerId`, optional `holderType`, `isActive`, `fromDate`, `toDate` | Asset History for an Active summary | `AssetManagementRoutes.js:76` |
| POST | `/assetmanagement/api/assetsettings/UpsertAssetSettings` | body `EmployerID`, `AssetKey`, `AssetValue`, `EmployeeID` | Email, scan, and `AssetPrimarySelectorEnabled` preferences | `AssetSettingRoutes.js` |
| GET | `/assetmanagement/api/assetsettings/getAssetSettingsByEmployerAndKey` | query `employerId`, `assetKey` | Read one preference, including the primary-selector switch | `AssetSettingRoutes.js` |
| POST | `/assetmanagement/api/assetsettings/savePreventiveEmailSettings` | body `employerId` (number, required), `masterEnabled` (boolean, required), `categories[]` with `key`, `isEnabled`, `frequencyType` (`Monthly` / `Quarterly` / `Days`), `intervalDays` when frequency is Days | Save the 14 fixed reminder categories | `AssetSettingsDAL.js:220` |
| POST | `/assetmanagement/api/employeeOrgScope/bulkAssign` | body `employerId` (required), `userIds` (non-empty integer array, required), `orgScopeMode` (`1` all organisations or `2` selected organisation only, required), `remarks` (optional) | Upsert per-user org scope. Caller must be able to edit the Asset Settings tab. | `EmployeeOrgScopeRoutes.js` `BulkAssign` |
| POST | `/assetmanagement/api/employeeOrgScope/deactivate` | body `employerId`, `userId` (both required) | Remove one org-scope override | `EmployeeOrgScopeController.js` `Deactivate` |
| POST | `/assetmanagement/api/assetDisplaySettings/saveAssetDisplaySetting` | body employer, user, display mode | Save one user's display mode | `AssetDisplaySettingsRoutes.js` |
| POST | `/assetmanagement/api/assetDisplaySettings/bulkAssignDisplayMode` | body `employerId` (required), `userIds` (non-empty integer array, required), `displayMode` (`1` or `2`, required), `remarks` (optional). The updater is `req.EID`. | Assign display mode to many users | `AssetDisplaySettingsController.js` `BulkAssignDisplayMode` |
| POST | `/assetmanagement/api/assetAllocationTabPreferences/saveTabPreferences` | body `employerId` (required number) and `tabs` (required). The user id is `req.EID`, not a body field. | Save the signed-in user's allocation sub-tab layout | `AssetAllocationTabPreferenceController.js` `SaveTabPreferences` |
| POST | `/assetmanagement/api/assetDepreciation/saveDepreciationSettings` | body category, method, useful life, cost, residual | Save category depreciation | `assetDepreciationDAL.js:76` |
| POST | `/assetmanagement/api/assetDepreciation/saveDepreciationOverrideSettings` | body per-asset override | Override the category rule on one unit | `assetDepreciationDAL.js:329` |

### Other routes this SPA calls

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/assetmanagement/api/assets/getTabListAssetManagement` | query `employerId`, `employeeId` | Tabs for menu 300 | `AssetManagementRoutes.js:81` |
| GET | `/assetmanagement/api/assets/getEmployeeList` | query `employerId` | Employee list with allocation counts | `assetManagementDAL.js:94` |
| GET | `/assetmanagement/api/assets/getAllocatedAssetByEmployeeId` | query `employeeId`, `employerId`; `categoryId` optional | Units already on that employee | `assetManagementDAL.js:717` |
| GET | `/assetmanagement/api/assets/getCategoryList` | query `EmployerID` | Active categories | `AssetManagementRoutes.js:28` |
| GET | `/assetmanagement/api/employeeOrgScope/getEffective` | query `employerId` required. User id is `req.EID` from the JWT, not the query `userId` the client also sends. | Effective org-scope mode for the signed-in user. Default mode `1` when no row exists. | `EmployeeOrgScopeController.js` `GetEffective` |
| GET | `/assetmanagement/api/assetManagementDashboard/getAssetDistribution` | query `employerId`, `categoryId`, `isGlobalAccess`, `employeeId`, optional status lists | Dashboard status mix. Slice clicks drill into Asset Registration. | `assetManagementDashboardRouter.js` |
| POST | `/assetmanagement/api/agent/invokeservice` | body scan request | Trigger a workstation scan | `agentDAL.js:60` |

Custom-field CRUD stays under `/assetmanagement/api/assets/customFields` and is mostly raw SQL in the DAL. Grid config stays under `getGridConfig` / `setGridConfig`. Category and register attachments use `upload` / `download` / `delete` / `getAttachment`.

## Stored procedures & tables involved

There is no `llm-wiki/domain` page to reuse. The database repo has no `llm-wiki/` folder. Catalog one-liners that do exist are in the Backstage mirror `llm-wiki/reference/tables/hrms.md`. Relationships below come from the procedure bodies and the CREATE scripts. Asset Management SystemModel `data/relationships/relationships.md` describes the same joins in prose and was used as a cross-check, not as a substitute ER diagram.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `SP_AssetMgmt_GetTabList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AssetMgmt_GetTabList.sql` | Tabs for menu 300 | — |
| `Sp_InsertAssetMaster` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertAssetMaster.sql` | Insert or update `TMAssetsMaster`, including `FilePath` | `llm-wiki/reference/tables/hrms.md` (`TMAssetsMaster`) |
| `Sp_DeleteAssetMaster` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_DeleteAssetMaster.sql` | Soft-delete category plus history | — |
| `USP_ASSET_InsertRegisterAsset` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_InsertRegisterAsset.sql` | Insert or update `TRegisterAssets`, including `IsActive` / `IsDelete` | `llm-wiki/reference/tables/hrms.md` (`TRegisterAssets`) |
| `USP_ASSET_DeleteRegisteredAsset` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_DeleteRegisteredAsset.sql` | Soft-delete register row | — |
| `USP_ASSET_SkipToNextFreeCategoryAssetcode` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_SkipToNextFreeCategoryAssetcode.sql` | Advance a colliding auto-sequence code | — |
| `Sp_InsertAssetAllocationDetails_New` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertAssetAllocationDetails_New.sql` | Employee allocate, deallocate, extend, transfer hops | `llm-wiki/reference/tables/hrms.md` (`TEmployeeAssets`) |
| `USP_EmployeeListBySiblingEmployers` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmployeeListBySiblingEmployers.sql` | Employees for allocate and transfer | — |
| `Sp_BusinessUnitAssets_Insert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_BusinessUnitAssets_Insert.sql` | BU allocate or deallocate | `llm-wiki/reference/tables/hrms.md` (`tBusinessUnitAssets`) |
| `Sp_LocationAssets_Insert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_LocationAssets_Insert.sql` | Location allocate or deallocate | `llm-wiki/reference/tables/hrms.md` (`TLocationAssets`) |
| `SP_GetPendingAssets` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetPendingAssets.sql` | Employee, BU, and location allocations ending within 30 days for named Asset Managers | — |
| `BULKASSETALLOCATION_FROMREGISTRATIONGRID` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/BulkAssetAllocation_FromRegistrationGrid.sql` | Bulk allocate, including Primary Selector | — |
| `Sp_UpdateBulkAssetAllocationDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_UpdateBulkAssetAllocationDetails.sql` | Bulk mapping update, including inactive-employee take-back | — |
| `USP_ASSET_GetEmployeeAssetSummary` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_GetEmployeeAssetSummary.sql` | Employee counts for Assets Summary | — |
| `USP_ASSET_GetAllocationHistoryReport` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_GetAllocationHistoryReport.sql` | Date-range allocation history, max 2,000 rows | — |
| `USP_ASSET_GetEmployeeCurrentAssets` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_GetEmployeeCurrentAssets.sql` | Current assets for one employee. No UI caller on this tip. | — |
| `USP_ASSET_InsertBulkAssetRegistrationBatch` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_InsertBulkAssetRegistrationBatch.sql` | Insert a bulk-registration batch header | — |
| `USP_AssetPreferences_Upsert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AssetPreferences_Upsert.sql` | Upsert `T_ASSETPREFERENCES`, including `AssetPrimarySelectorEnabled` | — |
| `USP_PreventiveEmail_Settings_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_PreventiveEmail_Settings_Save.sql` | Upsert `T_PreventiveEmailSetting` and history | — |
| `USP_PreventiveEmail_QueueDue` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_PreventiveEmail_QueueDue.sql` | SQL job queues due preventive-email reminders. Not called from the Node DAL. | — |
| `USP_EmployeeOrgScope_BulkUpsert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmployeeOrgScope_BulkUpsert.sql` | Upsert `EmployeeOrgScopeSettings` | — |
| `USP_AssetDisplaySettings_Upsert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AssetDisplaySettings_Upsert.sql` | Per-user display mode | — |
| `USP_AssetDisplaySettings_BulkUpsert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AssetDisplaySettings_BulkUpsert.sql` | Display mode for many users | — |
| `USP_AssetAllocationTabPreference_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AssetAllocationTabPreference_Save.sql` | Save four allocation sub-tab rows | — |
| `usp_AssetDepreciationSetting_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/usp_AssetDepreciationSetting_Save.sql` | Category depreciation rule | — |
| `usp_AssetDepreciationOverride_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/usp_AssetDepreciationOverride_Save.sql` | Per-asset override | — |
| `USP_Insert_AgentWorkstationDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Insert_AgentWorkstationDetails.sql` | Persist an agent workstation scan | `llm-wiki/reference/tables/hrms.md` (`T_AgentWorkStationInformation`) |
| `SP_RPT_GetAssetMappingDetails` | `HRMS-DATABASE/HRMS/Stored Procedures/SP_RPT_GetAssetMappingDetails.sql` | Reports tab only | — |

Core tables: `TMAssetsMaster`, `TRegisterAssets`, `TEmployeeAssets`, `tBusinessUnitAssets`, `TLocationAssets`, plus `*_History` mirrors. Settings: `T_ASSETPREFERENCES`, `AssetDisplaySettings`, `EmployeeOrgScopeSettings`, `T_PreventiveEmailSetting`, `T_AssetAllocationTabPreference`. Bulk Excel history: `TBulkAssetRegistrationBatch`, `TBulkAssetRegistrationBatchRow`. Depreciation: `T_AssetDepreciationSetting`, `T_AssetDepreciationOverride`. Custom fields: `AssetManagementCustomFields`, `AssetManagementCustomFieldValues`. Agent: `T_AgentWorkstationDetails` / `T_AgentWorkStationInformation`, `Asset_Info_SetUpMaster`. SSIS staging `SSIS_Temp_Asset*` is the Client Onboarding bulk path.

## Table relationships

No foreign keys are declared on the category, register, or employee/BU/location mapping tables. The diagram uses the columns the procedures join. `TRegisterAssets.OwnershipTypeId` does declare a foreign key to `Asset_Info_SetUpMaster` (`HRMS-DATABASE/HRMS/DDL/TRegisterAssets_OwnershipType_Add.sql`). Custom-field history does declare foreign keys (`HRMS-DATABASE/HRMS/DDL/112173/custom-fields.sql`). The bulk-batch child row declares a foreign key to the batch header (`HRMS-DATABASE/HRMS/DDL/BulkAssetRegistrationHistory.sql`). `T_AssetAllocationTabPreference` has unique keys on `(EmployerId, EmployeeId, TabKey)` and no foreign key.

```mermaid
erDiagram
  TMAssetsMaster ||--o{ TRegisterAssets : "CategoryId (no FK declared)"
  TMAssetsMaster ||--o{ TEmployeeAssets : "AssetId (no FK declared)"
  TRegisterAssets ||--o{ TEmployeeAssets : "RegisterAssetId (no FK declared)"
  TRegisterAssets ||--o{ tBusinessUnitAssets : "RegisterAssetId (no FK declared)"
  TRegisterAssets ||--o{ TLocationAssets : "RegisterAssetId (no FK declared)"
  TEmployee ||--o{ TEmployeeAssets : "EmployeeId (no FK declared)"
  TOrgHierarchyDetails ||--o{ tBusinessUnitAssets : "BusinessUnitid (no FK declared)"
  TLocation ||--o{ TLocationAssets : "LocationId (no FK declared)"
  Asset_Info_SetUpMaster ||--o{ TRegisterAssets : "OwnershipTypeId FK declared"
  TMAssetsMaster ||--o{ TMAssetsMaster_History : "AssetId history"
  TRegisterAssets ||--o{ TRegisterAssets_History : "RegisterAssetId history"
  TEmployeeAssets ||--o{ TEmployeeAssets_History : "AssetMappingId history"
  TMAssetsMaster ||--o{ T_AssetDepreciationSetting : "AssetCategoryId (no FK declared)"
  TRegisterAssets ||--o{ T_AssetDepreciationOverride : "RegisterAssetId (no FK declared)"
  TEmployee ||--o{ AssetDisplaySettings : "UserId (no FK declared)"
  TEmployee ||--o{ EmployeeOrgScopeSettings : "UserId unique (no FK declared)"
  TEmployee ||--o{ T_AssetAllocationTabPreference : "EmployeeId (no FK declared)"
  T_PreventiveEmailSetting ||--o{ T_PreventiveEmailSetting_History : "setting history (no FK declared)"
  T_AssetAllocationTabPreference ||--o{ T_AssetAllocationTabPreference_History : "preference history"
  TBulkAssetRegistrationBatch ||--o{ TBulkAssetRegistrationBatchRow : "BatchID FK declared"
  AssetManagementCustomFields ||--o{ AssetManagementCustomFieldsHistory : "FK AssetCustomFieldId"
  AssetManagementCustomFields ||--o{ AssetManagementCustomFieldValues : "CustomFieldId"
  TRegisterAssets ||--o{ AssetManagementCustomFieldValues : "recordId (no FK declared)"
```

`TMAssetsMaster.AssetManager` is a comma-separated list of employee ids. `TMAssetsMaster.FilePath` is a comma-separated list of document ids (at most three from the category UI); the bytes are not in the table. `EmployeeOrgScopeSettings` is unique on `UserId` alone (`OrgScopeMode` 1 = all organisations, 2 = selected organisation only). `T_PreventiveEmailSetting` is unique on `(EmployerId, CategoryKey)`. `AssetDisplaySettings` is unique on `(EmployerId, UserId)`. Baseline `TEmployeeAssets.sql` omits `RegisterAssetId` and `AllocationEndDate`. Later alters and `Sp_InsertAssetAllocationDetails_New` write those columns. Primary Selector does not add a table. It is the preference key `AssetPrimarySelectorEnabled`.

## Known gaps

- **Live UI and API sit outside SourceCode.** Screens and DAL line numbers are Asset Management `origin/dev` `5e01b79f` (16 Dec 2026). The local checkout is 449 commits behind that tip (`d0065d6`, 19 Aug 2026) and was not updated for this pass.
- **SourceCode `docs/SystemModels/SystemModel-2/` is empty.** The canonical workflows live in the Asset Management repo. The lifecycle page on that tip still says a status edit on a de-registered unit never writes `IsActive` / `IsDelete` because the follow-up `UPDATE` in `InsertRegisterAsset` is commented out. The database procedure `USP_ASSET_InsertRegisterAsset` writes both columns on its UPDATE branch (around the `IsDelete = @IsDelete` / `IsActive = @IsActive` assignments). The commented application `UPDATE` is the duplicate path the DAL comment says was removed on 2026-10-01.
- **No `llm-wiki` tree in the database repo.** Catalog rows for the register and mapping masters are in the Backstage mirror `llm-wiki/reference/tables/hrms.md`. Newer tables (`EmployeeOrgScopeSettings`, `T_PreventiveEmailSetting`, `T_AssetAllocationTabPreference`, `TBulkAssetRegistrationBatch`, depreciation, display settings, custom fields) are not in that catalog. Relationships were taken from DDL and procedure joins.
- **CoreAPI asset mounts are commented** in `HRMS.CoreAPI/.../Routes/routeIndex.js` (`/assets`, `/v2/assets`, `/crossPlatformAgent`, note: code moved to the asset management repository). The route and DAL files are still on disk as an older copy. The SPA calls `/assetmanagement/api`.
- **Asset Settings is not injected by the client.** `EmployeeList.js` `getTabList` still has the push of an `Asset Settings` tab commented out. The tab renders only when `TTabDetails` already returns it.
- **`SP_GetPendingAssets` header** still says "Unallocated Assets for Mapping". The body selects **allocated** employee, business-unit, and location rows whose `AllocationEndDate` is within 30 days, limited to categories whose `AssetManager` list contains the caller.
- **Transfer is two sequential POSTs** with no database transaction across them. If allocate fails after deallocate, the unit is left unallocated.
- **`GET getEmployeeCurrentAssets`** (`USP_ASSET_GetEmployeeCurrentAssets`) is mounted and has a procedure. SystemModel `asset-summary-reports` records that no UI on this tip calls it. The holder panel uses `getAllocatedAssetByEmployeeId` instead.
- **Custom-field definition and single-record values** use raw SQL in `assetManagementDAL.js`, not a named procedure. Bulk save uses `SaveCustomFieldValuesBulkRecords`.
- **`employeeOrgScope/getEffective` ignores query `userId`.** The controller uses `req.EID`.
- **Legacy siblings** still exist: MasterSetup Asset Category, Bulk Upload SSIS templates, Reports `SP_RPT_GetAssetMappingDetails`, Separation `SP_SEP_DeActivateEmployeeWithAssets`.
- **My Details `AssetInfo.tsx`** injects the same `BuildJS` bundle.

## Reference

Confidence is **high** for the category, register, allocate, transfer, take-back, bulk-batch, org-scope, preventive-email, display-mode, tab-preference, and summary-report chains. Routes, DAL `.execute` names, SystemModel workflows, and the matching procedure files were read on Asset Management `origin/dev` `5e01b79f` (16 Dec 2026) and in `HRMS-DATABASE`. The local Asset Management working tree was left untouched.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/AssetManagement_React/EmployeeList.aspx` and `EmployeeList.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/MyDetails_React/src/components/AssetInfo.tsx` (embed, adjacent)
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js` (asset `router.use` lines commented)
- `llm-wiki/reference/tables/hrms.md` (Backstage mirror; no domain page)
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/assetManagementDAL.js` (older copy)

### Asset Management repository (`origin/dev` @ `5e01b79f`)

- `docs/SystemModels/SystemModel-2/behavior/workflows/asset-allocation.md`
- `docs/SystemModels/SystemModel-2/behavior/workflows/asset-transfer.md`
- `docs/SystemModels/SystemModel-2/behavior/workflows/asset-lifecycle.md`
- `docs/SystemModels/SystemModel-2/behavior/workflows/asset-summary-reports.md`
- `docs/SystemModels/SystemModel-2/behavior/workflows/asset-registration.md`
- `docs/SystemModels/SystemModel-2/experience/surfaces/employee-list-workbench.md`
- `docs/SystemModels/SystemModel-2/domain/contexts/settings-and-display.md`
- `docs/SystemModels/SystemModel-2/data/entities/documents.md`
- `frontend/Areas/Employee/Components/EmployeeList.js`
- `backend/app.js`
- `backend/Routes/routeIndex.js`
- `backend/Routes/AssetManagementRoutes.js`
- `backend/Routes/AssetAllocationTabPreferenceRoutes.js`
- `backend/Routes/AssetSettingRoutes.js`
- `backend/Routes/EmployeeOrgScopeRoutes.js`
- `backend/Middlewares/authMiddleware.js`
- `backend/Core/DataAccessLayer/assetManagementDAL.js`
- `backend/Core/DataAccessLayer/assetAllocationTabPreferenceDAL.js`
- `backend/Core/DataAccessLayer/employeeOrgScopeDAL.js`
- `backend/Core/DataAccessLayer/AssetSettingsDAL.js`
- `backend/Core/Parameters/GetDueAssetsParameters.js`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertAssetAllocationDetails_New.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_InsertRegisterAsset.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetPendingAssets.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_GetEmployeeAssetSummary.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_ASSET_GetAllocationHistoryReport.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AssetAllocationTabPreference_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_PreventiveEmail_Settings_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmployeeOrgScope_BulkUpsert.sql`
- `HRMS-DATABASE/HRMS/TABLES/TMAssetsMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRegisterAssets.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeAssets.sql`
- `HRMS-DATABASE/HRMS/DDL/T_AssetAllocationTabPreference.sql`
- `HRMS-DATABASE/HRMS/DDL/TRegisterAssets_OwnershipType_Add.sql`
- `HRMS-DATABASE/HRMS/DDL/CREATE_EmployeeOrgScopeSettings.sql`
- `HRMS-DATABASE/HRMS/DDL/T_PreventiveEmailSetting.sql`
- `HRMS-DATABASE/HRMS/DDL/BulkAssetRegistrationHistory.sql`
- `HRMS-DATABASE/HRMS/DDL/112173/custom-fields.sql`
