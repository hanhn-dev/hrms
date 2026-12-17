---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Options Setup
---

# Options Setup

## Overview

An HR administrator prepares Travel and Expense pick-lists before anyone raises a trip, expense, or advance. They open **Admin Configuration → Travel and Expense → Options Setup** (`~/HRM/TravelAndExpense/ManageReferenceData.aspx`). The left-nav label is **Options Setup** (menu id 1179). The WebForms host logs activity `TnEOptionsSetup`, stamps the signed-in employee into hidden fields, and loads the `travelandexpenses` bundle. Client routing mounts `MasterSetup` only when the user has claim `TE031` (`CNST_MANAGE_REFERENCE_DATA`). The page title is "Travel and Expense Options Setup". The first tab is **Manage Reference data**.

On that tab, a user with claim `TE032` (`CNST_TnE_GLOBAL_ACCESS`) can switch organisation. Everyone else stays on their own employer. The screen loads master lookup rows (`Employerid = 0`) and the selected employer's rows, builds trees (expense types, travel modes, currencies, advance request status, and related children), and lets the administrator copy a module from master, add or edit a leaf, reset text to the master value, soft-delete, or restore. Copy posts a fixed parent-id list for Expense, Travel, or Advance. The procedure skips parents 200, 240, 250, and 350 when the employer already has any of those four ids, deletes remaining children, clones the rest from master `TLOOKUP`, writes `TLOOKUP_HISTORY`, syncs `TNE_TypeRegistry`, and seeds default eligibility policies when the employer has none. If nothing is left to copy, the procedure returns an already-setup status and the UI shows that text as an error toast.

The same host has three other tabs — Add Limits, Organization Payment Setup, and Set Expense Count Limit — that are outside the call chain below. Employees never open this screen. Later travel and expense forms read the employer-scoped `TLOOKUP` values configured here.

Table catalogue notes for `TLOOKUP` live in `llm-wiki/reference/tables/travelnexpense.md`. There is no llm-wiki domain page and no SystemModel-2 workflow for this screen.

**Who's involved:**

- **HR administrator** — maintains T&E reference lists. Needs claim `TE031`. Global-access users (`TE032`) can switch employer on the reference-data tab.
- **Employee** — does not open this screen. Later requests use the lookup values set here.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration - Options Setup"] --> Host["ManageReferenceData.aspx"]
  Host --> React["MasterSetup React tabs"]
  React --> RefTab["Manage Reference data"]
  React --> Other["Add Limits / Payment / Expense count"]
  RefTab --> Org{"Claim TE032"}
  Org --> LoadMaster["GET Travel/GetLookupItems employerId 0"]
  Org --> LoadEmp["GET Travel/GetLookupItems employerId"]
  LoadMaster --> GetSp["Sp_TnE_GetLookUpDetails"]
  LoadEmp --> GetSp
  GetSp --> TLookup["TLOOKUP"]
  RefTab --> Copy["POST AddingNewEmployerInTLookup"]
  Copy --> AddSp["SP_TNE_AddingNewEmployerInTLookup"]
  AddSp --> TLookup
  AddSp --> Hist["TLOOKUP_HISTORY"]
  AddSp --> Sync["SP_TNE_SyncTypeRegistry"]
  AddSp --> DefExp["SP_TNE_CreateDefaultEligibilityPolicies"]
  AddSp --> DefTrav["SP_TNE_CreateDefaultTravelEligibilityPolicies"]
  RefTab --> Save["POST SaveLookupData"]
  Save --> InsSp["Sp_TnE_TLOOKUP_INS_UPD"]
  InsSp --> TLookup
  InsSp --> Sync
  RefTab --> Del["POST RemoveLookupItem"]
  Del --> DelSp["Sp_TnE_TLOOKUP_DEL"]
  DelSp --> TLookup
  DelSp --> HardDel["SP_TNE_PE_HardDeletePoliciesByLookupIds"]
  DelSp --> Sync
  RefTab --> Reset["POST ResetLookupText"]
  Reset --> ResetSp["SP_TNE_ResetLookupText"]
  ResetSp --> TLookup
  RefTab --> Restore["POST RestoreLookupItemByLookupId"]
  Restore --> RestSp["SP_TNE_RestoreLookupItemByLookupId"]
  RestSp --> TLookup
  Sync --> Registry["TNE_TypeRegistry"]
  Sync --> Bump["SP_TNE_PE_BumpPolicyChangeLog"]
```

After copy, save, delete, reset, and restore, `TravelDAL` also calls `SP_TNE_SyncTypeRegistry` for the employer. Insert, delete, restore, and a successful copy already sync inside the procedure, so that second call repeats the sync. Reset does not sync inside `SP_TNE_ResetLookupText`. Sync then bumps `TNE_PE_PolicyChangeLog` for expense, advance, and travel eligibility and limit keys.

## Request journey

### HR administrator — copy module reference data to an employer

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as ManageReferenceData React
  participant App as Travel WebAPI
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator confirms Setup for Expense Travel or Advance
  Admin->>UI: Confirm copy of the selected module
  UI->>App: POST Travel/AddingNewEmployerInTLookup
  App->>SP: SP_TNE_AddingNewEmployerInTLookup
  alt parent ids remain to copy
    SP->>DB: delete matching children then insert TLOOKUP and TLOOKUP_HISTORY from employer 0
    SP->>DB: sync TNE_TypeRegistry and seed default eligibility policies
  else those parents are already present and nothing remains
    SP->>DB: no insert
  end
  App->>SP: SP_TNE_SyncTypeRegistry
  SP->>DB: rebuild TNE_TypeRegistry and bump TNE_PE_PolicyChangeLog
  alt procedure status is success
    UI->>App: GET Travel/GetLookupItems
    App->>SP: Sp_TnE_GetLookUpDetails
    SP->>DB: read active TLOOKUP rows
    Note over Admin,DB: End - success toast and the employer tree reloads
  else
    Note over Admin,DB: End - already-setup status is shown as an error toast
  end
```

## Entry points

`~/HRM/TravelAndExpense/ManageReferenceData.aspx` is the live left-nav page for submenu **Options Setup**. `Page_Load` only logs activity and injects session fields plus webpack bundles. It does not post back to SQL. Other `ManageReferenceData.aspx` hosts (Training, Resource Allocation, Conference Room Booking) are separate menu items, not unused copies of this page. SystemModel-2 has no page that names a different live entry point.

| UI page | Purpose |
|---|---|
| `HRM/TravelAndExpense/ManageReferenceData.aspx` | WebForms shell. Logs `TnEOptionsSetup` and loads the React bundle |
| `Areas/routes.js` | Mounts `MasterSetup` at `/HRM/TravelAndExpense/ManageReferenceData.aspx` behind claim `TE031` |
| `Areas/RefData/MasterSetup.js` | Tab host. Breadcrumb is Admin Configuration / Travel and Expense / Options Setup |
| `Areas/RefData/refDataList.js` | Organisation picker on Manage Reference data when claim `TE032` is present |
| `Areas/RefData/_Components/TnEMasterSetup.js` | Loads master and employer trees and compares them |

## Code → database call chain

Travel WebAPI uses Dapper against `DBSource.TravelAndExpense`. The controller route template is `api/Travel/{action}`.

| Entry | Method | Stored procedure |
|---|---|---|
| Load master and employer trees | `fetchLookupMasterData` / `fetchLookupEmployerData` (`TnEMasterSetup.js:34`, `:47`) → `TravelController.GetLookupItems` (`TravelController.cs:100`) → `TravelBLL.GetLookupItems` (`TravelBLL.cs:52`) → `TravelDAL.GetLookupItems` (`TravelDAL.cs:406`) | `Sp_TnE_GetLookUpDetails` |
| Organisation list for `TE032` | `populateOrganization` (`refDataList.js:46`) | `Employee/GetGlobalAccessEmployerList` (outside TravelNExpense) |
| Setup / copy module lookups | `handleAddLookupItems` (`TnECheckboxSelection.js:70`) → `TravelController.AddingNewEmployerInTLookup` (`TravelController.cs:145`) → `TravelBLL.AddingNewEmployerInTLookup` (`TravelBLL.cs:82`) → `TravelDAL.AddingNewEmployerInTLookup` (`TravelDAL.cs:434`) | `SP_TNE_AddingNewEmployerInTLookup`, then nested sync and default-policy procedures. DAL calls `SP_TNE_SyncTypeRegistry` again (`TravelDAL.cs:50`) |
| Add or update a lookup leaf | `saveFormData` (`refDataAddEdit.js:170`) → `TravelController.SaveLookupData` (`TravelController.cs:114`) → `TravelBLL.SaveLookupData` (`TravelBLL.cs:47`) → `TravelDAL.SaveLookupData` (`TravelDAL.cs:294`) | `Sp_TnE_TLOOKUP_INS_UPD`, then DAL sync |
| Soft-delete a lookup | `handleDataDelete` (`TnEFormDialouge.js:56`) → `TravelController.RemoveLookupItem` (`TravelController.cs:130`) → `TravelBLL.DeleteLookupItem` (`TravelBLL.cs:77`) → `TravelDAL.DeleteLookupItem` (`TravelDAL.cs:182`) | `Sp_TnE_TLOOKUP_DEL` (nested hard-delete and sync), then DAL sync |
| Reset text to master | `handleResetLookup` (`TnEFormDialouge.js:31`) → `TravelController.ResetLookupText` (`TravelController.cs:156`) → `TravelBLL.ResetLookupText` (`TravelBLL.cs:87`) → `TravelDAL.ResetLookupText` (`TravelDAL.cs:466`) | `SP_TNE_ResetLookupText`, then DAL sync |
| Restore a deleted or missing master row | `handleRestoreLookupItem` (`TnEStyledTreeItem.js:359`) → `TravelController.RestoreLookupItemByLookupId` (`TravelController.cs:167`) → `TravelBLL.RestoreLookupItemByLookupId` (`TravelBLL.cs:92`) → `TravelDAL.RestoreLookupItemByLookupId` (`TravelDAL.cs:498`) | `SP_TNE_RestoreLookupItemByLookupId` (script file `Sp_TnE_RestoreLookupItemByLookupId.sql`), then DAL sync |

Copy parent ids sent by the UI are Expense `200, 240, 250, 350, 700, 704, 705, 750, 800, 1000`, Travel `200, 150, 160, 240, 250, 300, 450, 350, 550`, and Advance `1082`. Add Limits, Organization Payment Setup, and Set Expense Count Limit call other Travel, Expense, and payment-setup endpoints and are not expanded here.

## API endpoints

Reference data is not a WebForms postback. The React tab calls Travel WebAPI. Class route `api/Travel/{action}` is on `TravelController.cs:16`. Every action also requires claim `TnE` / `HRMS`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `api/Travel/GetLookupItems` | `employerId` (int, required). `0` is the master employer | List non-deleted lookups, excluding lookup ids 100 and 101 | `TravelController.cs:100` |
| POST | `api/Travel/SaveLookupData` | body `LookUpItems` (`LookupId`, `LookupText`, `LookupParentId`, `SubParentId`, `EmployerId`, `AdditionalInfo`, `CostCenter`, `Sub_Parent_ID`, `CreatedBy`, `CreatedOn`, `LookupConfiguration`, `DisplayId`). The React save posts the first of those fields and does not send `LookupConfiguration` or `DisplayId`. `CreatedBy` is replaced from the JWT actor | Insert or update one `TLOOKUP` row | `TravelController.cs:114`, `LookUpItems.cs:9` |
| POST | `api/Travel/RemoveLookupItem` | body `DeleteLookupPayload` (`lookupId` int array, `employerId`, `UpdatedBy`, `UpdatedOn`). `UpdatedBy` is replaced from the JWT actor | Soft-delete the posted lookup ids | `TravelController.cs:130`, `LookUpItems.cs:35` |
| POST | `api/Travel/AddingNewEmployerInTLookup` | body `AddNewEmployerInTLookupPayload` (`Employerid`, `LookupId` int array, `CreatedBy`, `CreatedOn`). `CreatedBy` stays the value the UI sent | Copy master branches onto the employer | `TravelController.cs:145`, `LookUpItems.cs:27` |
| POST | `api/Travel/ResetLookupText` | body `ModifyLookupItemPayload` (`Employerid`, `LookupId`, `LookupText`, `UpdatedBy`, `UpdatedOn`). `UpdatedBy` is not overwritten | Copy master lookup text onto the employer row | `TravelController.cs:156`, `LookUpItems.cs:43` |
| POST | `api/Travel/RestoreLookupItemByLookupId` | body `ModifyLookupItemPayload` (same fields). `UpdatedBy` is not overwritten | Restore or re-insert one master row for the employer | `TravelController.cs:167` |

Successful mutations return `LookupItemsResponse` rows (`IsSuccess`, `Status`). The UI treats `IsSuccess == "true"` as a success toast and otherwise shows `Status` as an error.

## Stored procedures & tables involved

`TLOOKUP` is catalogued in `llm-wiki/reference/tables/travelnexpense.md`. `TLOOKUP_HISTORY`, `TNE_TypeRegistry`, `Policies`, and `TNE_PE_PolicyChangeLog` are not on that page. No llm-wiki domain ER covers this screen, so the diagram below is taken from the DDL scripts.

| Object | File | Purpose |
|---|---|---|
| `Sp_TnE_GetLookUpDetails` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_GetLookUpDetails.sql` | Active `TLOOKUP` rows for one employer. Skips deleted rows and lookup ids 100 and 101 |
| `Sp_TnE_TLOOKUP_INS_UPD` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_TLOOKUP_INS_UPD.sql` | Insert or update `TLOOKUP`, write `TLOOKUP_HISTORY`, then sync the type registry |
| `Sp_TnE_TLOOKUP_DEL` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_TLOOKUP_DEL.sql` | Soft-delete (`isDeleted`), write history, hard-delete related policies, then sync |
| `SP_TNE_AddingNewEmployerInTLookup` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_AddingNewEmployerInTLookup.sql` | Clone master lookups, write history, sync the registry, seed default policies |
| `SP_TNE_ResetLookupText` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_ResetLookupText.sql` | Set employer text from master `Employerid = 0` and write history. Does not call sync |
| `Sp_TnE_RestoreLookupItemByLookupId` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_RestoreLookupItemByLookupId.sql` | Update or re-insert one master lookup and write history, then sync. DAL name is `SP_TNE_RestoreLookupItemByLookupId` |
| `SP_TNE_SyncTypeRegistry` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_SyncTypeRegistry.sql` | Rebuild `TNE_TypeRegistry` from `TLOOKUP` and `tAdvanceTypeDetails`, then bump the policy change log |
| `SP_TNE_CreateDefaultEligibilityPolicies` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_CreateDefaultEligibilityPolicies.sql` | Insert `Policies`, `PolicyPayloads`, and `TNE_PolicyHistory` when the employer has no expense eligibility policies |
| `SP_TNE_CreateDefaultTravelEligibilityPolicies` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_CreateDefaultTravelEligibilityPolicies.sql` | Same pattern for travel schedule and accommodation eligibility |
| `SP_TNE_PE_BumpPolicyChangeLog` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_PE_BumpPolicyChangeLog.sql` | Merge one `TNE_PE_PolicyChangeLog` row so the eval cache invalidates |
| `TLOOKUP` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/TLOOKUP.sql` | Hierarchical lookup text. Composite PK `(Lookup_ID, Employerid)`. See `llm-wiki/reference/tables/travelnexpense.md` |
| `TLOOKUP_HISTORY` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/TLOOKUP_HISTORYddlstatement.sql` | Audit copy written by insert, update, delete, reset, restore, and copy |
| `TNE_TypeRegistry` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_TypeRegistry.sql` | Policy-engine map of lookup and advance types. Self-FK on `ParentTypeId` |
| `Policies` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_Policies.sql` | Policy header seeded when an employer has none |
| `PolicyPayloads` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PolicyPayloads.sql` | Policy outcome rows. Declared FK to `Policies` |
| `TNE_PE_PolicyChangeLog` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PE_PolicyCache.sql` | One row per employer, module, and policy type. No FK to `Policies` |

`SP_TNE_PE_HardDeletePoliciesByLookupIds` is executed from `Sp_TnE_TLOOKUP_DEL` and has no script under `HRMS_TRAVELNEXPENSE` in this checkout.

## Table relationships

`TLOOKUP` declares a composite primary key and no foreign keys. Parent and child are `Lookup_Parent_ID` and `Sub_Parent_ID` on the same `Employerid`. History rows are copied by procedure, not by a declared FK. `TNE_TypeRegistry.SourceTypeId` points at a lookup or advance type id with no FK to `TLOOKUP`. `ParentTypeId` on that table is a declared self-FK. `PolicyPayloads.PolicyId` is a declared FK to `Policies`. `ExpenseTypeId` on payloads is not a declared FK to `TNE_TypeRegistry`.

```mermaid
erDiagram
  TLOOKUP {
    int Lookup_ID
    int Employerid
    nvarchar Lookup_Text
    int Lookup_Parent_ID
    int Sub_Parent_ID
    bit isDeleted
  }
  TLOOKUP_HISTORY {
    int HID
    int Lookup_ID
    int Employerid
    nvarchar Lookup_Text
  }
  TNE_TypeRegistry {
    int TypeId PK
    varchar ModuleKey
    int SourceTypeId
    int ParentTypeId FK
    int EmployerId
  }
  Policies {
    int PolicyId PK
    varchar ModuleKey
    varchar PolicyTypeKey
    int EmployerId
  }
  PolicyPayloads {
    int PayloadId PK
    int PolicyId FK
    int ExpenseTypeId
  }
  TNE_PE_PolicyChangeLog {
    int EmployerId PK
    varchar ModuleKey PK
    varchar PolicyTypeKey PK
  }
  TLOOKUP ||--o{ TLOOKUP : "Lookup_Parent_ID same Employerid no FK"
  TLOOKUP ||--o{ TLOOKUP_HISTORY : "audit copy no FK"
  TLOOKUP ||--o{ TNE_TypeRegistry : "SourceTypeId sync no FK"
  TNE_TypeRegistry ||--o{ TNE_TypeRegistry : "ParentTypeId declared FK"
  TNE_TypeRegistry ||--o{ Policies : "default seed no FK"
  Policies ||--o{ PolicyPayloads : "PolicyId declared FK"
  Policies ||--o{ TNE_PE_PolicyChangeLog : "cache bump no FK"
```

## Known gaps

- Add Limits (`usp_GetTLevelWiseExpenseDetails`, `usp_InsUpdt_LevelWiseExpenseDetails`), Organization Payment Setup, and Set Expense Count Limit share this host and are not in the call chain above. The organisation dropdown on MasterSetup itself is shown only on the expense-count tab. The reference-data tab has its own picker in `refDataList.js`.
- `SP_TNE_PE_HardDeletePoliciesByLookupIds` is called on delete and has no `STOREPROCEDURE` script in this repo snapshot, so the tables it deletes were not mapped.
- `Employee/GetGlobalAccessEmployerList` is outside `HRMS_TRAVELNEXPENSE`.
- DAL sync errors are written to the console and swallowed (`TravelDAL.SyncTypeRegistryForEmployer`). A failed extra sync does not fail the mutation that already committed inside the procedure.
- Several T&E scripts still open with `USE [TravelNExpense_Prod]`.
- `TLOOKUP_HISTORY`, `TNE_TypeRegistry`, `Policies`, and `TNE_PE_PolicyChangeLog` live under `DDL/`, not `TABLES/`. The table catalogue does not list the policy-engine tables.
- Training, Resource Allocation, and Conference Room Booking each have their own Options Setup page. They are separate features.
- SystemModel-2 has no Options Setup workflow page. `docs\SystemModels\SystemModel-2` was not present in this SourceCode checkout.

## Reference

Confidence is medium. The Manage Reference data load, copy, save, delete, reset, and restore path was read from the React handlers through `TravelController` / `TravelBLL` / `TravelDAL` and the `HRMS_TRAVELNEXPENSE` scripts. The other three tabs on the same host were not traced, and the hard-delete procedure has no script here.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/ManageReferenceData.aspx`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/ManageReferenceData.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/RefData/MasterSetup.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/RefData/refDataList.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/RefData/_Components/TnEMasterSetup.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/RefData/_Components/TnECheckboxSelection.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/RefData/_Components/TnEFormDialouge.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/RefData/_Components/TnEStyledTreeItem.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/RefData/refDataAddEdit.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Common/ClaimConstants.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Common/apiURLConstants.js`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.WebAPI/Controllers/TravelController.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.BLL/Travel/TravelBLL.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.DAL/Travel/TravelDAL.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.DAL/DTOs/Travel/LookUpItems.cs`

### TDG HRMS DB

- `llm-wiki/reference/tables/travelnexpense.md` (mirrored under `apps/backstage/content/llm-wiki`; `TLOOKUP` only)
- `HRMS-DATABASE/HRMS/DML/TNE_AdminconfigRename.sql` (menu name Options Setup, page `ManageReferenceData.aspx`)
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_GetLookUpDetails.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_TLOOKUP_INS_UPD.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_TLOOKUP_DEL.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_AddingNewEmployerInTLookup.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_ResetLookupText.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/Sp_TnE_RestoreLookupItemByLookupId.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_SyncTypeRegistry.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_CreateDefaultEligibilityPolicies.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_CreateDefaultTravelEligibilityPolicies.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_PE_BumpPolicyChangeLog.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/TLOOKUP.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/TLOOKUP_HISTORYddlstatement.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_TypeRegistry.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_Policies.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PolicyPayloads.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PE_PolicyCache.sql`
