---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Separation Management
---

# Separation Management

## Overview

An HR administrator sets the masters and rules that later resignation, termination, clearance, and deactivation cases use. They open **Admin Configuration → Separation Management**. `TMenuDetails` stores that item as menu id 82 with `NavigateURL` `~/HRM/MasterSetup/MasterSetup.aspx?Id=2`. The page is the same WebForms host as Setup Masters. `Id=2` sets the title to Separation Management and `bindSeparationControls` loads resignation reasons, separation types, clearance categories and activities, and the separation configuration. `Id=1` titles the page Setup Masters and calls `bindMasterControls`, which hides the separation tabs.

The story this guide follows is adding a **resignation reason**. The administrator types a name and an active flag and submits. `SP_AdminMstr_AddResignation` looks up a workflow for module page `ResignationMaster`. When one is mapped, the reason is not written yet. The procedure files a pending row through `SP_AddAdminChanges`. When none is mapped, it inserts `TResignation`. The same host also lets them add a **separation type** (`TSeparationType`), a **clearance category** (`TActivityType`), a **clearance activity** (`TActivityMaster`), a **clearance form** (`TSEP_SetupAutoClearance`), and the **separation configuration** rows in `TResignationConfigurationData`. Those rows cover resignation rules (`ConfigurationType` `R`), termination rules (`T`), clearance rules (`C`), and notification reminders (`E`). The resignation row also stores who may see Record Resignation fields (last working date, notice period, leave balance, and the related role lists).

Four tabs mount the separation React bundle on the same URL: Termination Reasons, Setup Exit Interview, Deactivation Validation Setup, and Blacklist Reasons. Saving a termination reason writes `TTerminationReason`. Saving a blacklist reason writes `TBlacklistReason`. Saving an exit-interview setup writes `TSEP_SetupAutoExitInterview` and its mapping rows, and the initiation type (`AUTO` or `MANUAL`) is stored on the resignation configuration row. Saving deactivation validation updates which checklist activities block deactivation, which informational activities are shown, and the employer master switch `TCustomerSettings.IsDeactivationChecklistEnabled`. Applying a blacklist to a person, recording a resignation, and deactivating an employee are the Separation menu (Separation Tasks on `ResignationDetails.aspx`), not this admin screen.

`docs/SystemModels/SystemModel-2` has no workflow or context page for this menu. `content/llm-wiki/domain/employee-lifecycle.md` documents the exit tables and deactivation. That page calls `TResignation` a separation-type master. On this screen `TResignation` is the resignation-reason list and `TSeparationType` is the separation-type list.

**Who's involved:**

- **HR administrator** — maintains reasons, clearance masters, exit-interview setup, deactivation checks, and separation configuration for the selected organisation. A global-access user can switch organisation in the page header.
- **Workflow approver** — when `ResignationMaster` is mapped in Workflow Management, a new resignation reason waits in admin-change approvals. Separation type, clearance, configuration, termination reason, and blacklist reason saves write their tables directly.
- **Employee** — does not open this screen. Their later resignation, termination, clearance, or deactivation uses these masters.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Separation Management"] --> Host["MasterSetup.aspx?Id=2"]
  Host --> Mode["bindSeparationControls"]
  Mode --> Reason["Resignation Reasons postback"]
  Mode --> SepType["Separation type postback"]
  Mode --> Clear["Clearance category and activity postback"]
  Mode --> Form["Setup Clearance Form postback"]
  Mode --> Config["Separation Configuration Setup postback"]
  Mode --> React["React tabs on hiddenMasterBtn"]
  Reason --> AddR["SetupMasterDAL.AddResignation"]
  AddR --> SpR["SP_AdminMstr_AddResignation"]
  SpR --> Wf{"Workflow mapped to ResignationMaster"}
  Wf -->|yes| Admin["SP_AddAdminChanges"]
  Admin --> Pending["TAdminChangesApprovals"]
  Wf -->|no| TR["TResignation"]
  SepType --> SpS["SP_AdminMstr_AddSeparationType"]
  SpS --> TS["TSeparationType"]
  Clear --> SpC["SP_AdminMstr_AddNewActivityType and SP_AdminMstr_AddActivity"]
  SpC --> TA["TActivityType and TActivityMaster"]
  Form --> SpF["SP_SEP_InsSetupAutoClearance"]
  SpF --> TF["TSEP_SetupAutoClearance"]
  Config --> SpCfg["Configuration save procedures"]
  SpCfg --> Cfg["TResignationConfigurationData"]
  React --> Term["USP_TerminationReason_SaveUpdate"]
  React --> Bl["USP_BlacklistReason_SaveUpdate"]
  React --> Exit["SP_SEP_InsSetupAutoExitInterview"]
  React --> Deact["Deactivation config save procedures"]
  Term --> TTerm["TTerminationReason"]
  Bl --> TBl["TBlacklistReason"]
  Exit --> TExit["TSEP_SetupAutoExitInterview"]
  Deact --> TDeact["TDeactivationValidationConfig and TCustomerSettings"]
```

## Request journey

### HR administrator — add a resignation reason

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as MasterSetup.aspx
  participant App as SetupMasterDAL
  participant SP as SP_AdminMstr_AddResignation
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a resignation reason
  Admin->>UI: Add on Resignation Reasons
  UI->>App: AddResignation
  App->>SP: execute
  alt workflow mapped to ResignationMaster
    SP->>DB: SP_AddAdminChanges writes a pending approval
    Note over Admin,DB: End - the reason waits for admin-change approval
  else no workflow
    SP->>DB: insert TResignation
    Note over Admin,DB: End - the reason appears on the resignation grid
  end
```

## Entry points

`Id=2` selects separation masters. `Page_Load` sets the title when the query string is `2`. `bindSeparationControls` hides tab indexes 0–3 and 12–21 (calendars, locations, employment types, bank details, and the later setup-master tabs through Background Verification) and hides `SetupMasterTables`. Indexes that stay eligible include Temporary Access Card Reason, Asset Category, and the tabs from Separation Configuration Setup through Blacklist Reasons. `showHideTab` then keeps only tabs granted on menu `SEPARATION_MGMT` (menu id 82). The default tab is Setup Resignation Reasons.

`Id=1` calls `bindMasterControls`, titles the page Setup Masters, and hides the separation panel. That mode is Setup Masters.

Selecting Termination Reasons, Setup Exit Interview, Deactivation Validation Setup, or Blacklist Reasons runs `showAssetTab`, which sets `sessionStorage.requestedPage` and clicks `#hiddenMasterBtn`. `Separation_React/routes.js` mounts `TerminationRoutes` for `/HRM/MasterSetup/MasterSetup.aspx`. Clearance Approver (Secondary) and Exit Interview Template are `Visible="false"` in the markup.

| UI page | Purpose |
|---|---|
| `HRM/MasterSetup/MasterSetup.aspx?Id=2` | Host. WebForms tabs for reasons, clearance, clearance forms, and configuration. Menu id 82 |
| `HRM/Separation_React/Areas/Termination/TerminationRoutes.js` | React tabs on the same URL: termination reasons, setup exit interview, deactivation validation, blacklist reasons |
| `HRM/Separation/ResignationDetails.aspx` | Separation Tasks. `routes.js` names this path Separation Management. It is the employee separation menu, not this admin screen |

## Code → database call chain

WebForms calls use Enterprise Library `DBHelper.m_returnDbObject` or `Database.GetStoredProcCommand`. The React tabs use the Node `mssql` driver. Procedure name constants for the WebForms reason and configuration saves are in `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`. Clearance-form saves pass the procedure name as a string.

| Entry | Method | Stored procedure |
|---|---|---|
| Resignation grid | `ResignationBLL.GetResignationByEmployer` (`ResignationBLL.cs:59`) → `ResignationDAL.GetResignationByEmployer` (`ResignationDAL.cs:96`) | `SP_SEP_GetResignation` |
| Resignation Reasons Add | `submitResignation` (`MasterSetup.aspx.cs:7826`) → `AddResignation` (`SetupMasterDAL.cs:1390`) | `SP_AdminMstr_AddResignation` |
| Resignation Reasons Update | `UpdateResignation` (`SetupMasterDAL.cs:1404`) | `SP_AdminMstr_UpdResignationType` |
| Resignation Reasons Delete | `DeleteResignation` (`SetupMasterDAL.cs:1379`) | `SP_AdminMstr_DelResignationType` |
| Separation type grid | `ResignationDAL.GetSeparationType` (`ResignationDAL.cs:104`) | `SP_SEP_GetSeparationType` |
| Separation type Add | `submitSeparation` (`MasterSetup.aspx.cs:8166`) → `AddSeparationType` (`SetupMasterDAL.cs:1058`) | `SP_AdminMstr_AddSeparationType` |
| Separation type Update | `UpdateSeparationType` (`SetupMasterDAL.cs:1072`) | `SP_AdminMstr_UpdSeperationType` |
| Separation type Delete | `DeleteSeparationType` (`SetupMasterDAL.cs:1046`) | `SP_AdminMstr_DelSeparationType` |
| Clearance category Add | `btnSubmitActivityType_Click` (`MasterSetup.aspx.cs:9537`) → `AddActivityType` (`SetupMasterDAL.cs:1139`) | `SP_AdminMstr_AddNewActivityType` |
| Clearance activity Add | `ShowCustomMessageOnUpdate` (`MasterSetup.aspx.cs:8577`) → `AddActivity` (`SetupMasterDAL.cs:1158`) | `SP_AdminMstr_AddActivity` |
| Setup Clearance Form Submit | `btnSubmitAutoClearance_Click` (`MasterSetup.aspx.cs:16483`) → `ResignationBLL.InsertSetupAutoClearance` (`ResignationBLL.cs:456`) → `ResignationDAL.InsertSetupAutoClearance` (`ResignationDAL.cs:1248`) | `SP_SEP_InsSetupAutoClearance` |
| Setup Clearance Form Update | `ResignationDAL.UpdateSetupAutoClearance` (`ResignationDAL.cs:1293`) | `SP_SEP_UPDSetupAutoClearance` |
| Configuration load | `GetResignationConfigurationData` (`SetupMasterDAL.cs:1682`) | `SP_AdminMstr_GetResignationConfigurationData` |
| Resignation configuration Submit | `btnSubmitConfig_Click` (`MasterSetup.aspx.cs:15711`) → `AddUpdateResignationConfigurationData` (`SetupMasterDAL.cs:1707`) | `SP_AdminMstr_ResignationConfigurationData_SaveUpdate` |
| Termination configuration Submit | `btnSubmitTerminationConfig_Click` (`MasterSetup.aspx.cs:17456`) → `AddUpdateTerminationConfigurationData` (`SetupMasterDAL.cs:1776`) | `SP_AdminMstr_TerminationConfigurationData_SaveUpdate` |
| Clearance configuration Submit | `btnSubmitClearanceConfig_Click` (`MasterSetup.aspx.cs:17396`) → `AddUpdateClearanceConfigurationData` (`SetupMasterDAL.cs:1798`) | `SP_AdminMstr_ClearanceConfigurationData_SaveUpdate` |
| Notification configuration Submit | `btnSubmitEmailReminderConfig_Click` (`MasterSetup.aspx.cs:17689`) → `AddUpdateEmailReminderConfiguration` (`SetupMasterDAL.cs:1835`) | `SP_AdminMstr_EmailReminderConfiguration_SaveUpdate` |
| Exit interview initiation (WebForms) | `btnSubmitAutoExit_Click` (`MasterSetup.aspx.cs:13876`) → `AddUpdateExitInterviewInititationTypeConfigurationData` (`SetupMasterDAL.cs:1877`) | `SP_AdminMstr_ExitInterviewInitiationConfigurationData_SaveUpdate` |
| Termination reason save | `SaveUpdateTerminationReason` (`terminationController.js:68`) → `terminationDAL.js:104` | `USP_TerminationReason_SaveUpdate` |
| Blacklist reason save | `SaveUpdateBlacklistReason` (`terminationController.js:117`) → `terminationDAL.js:167` | `USP_BlacklistReason_SaveUpdate` |
| Setup Exit Interview save | `SetupExitInterview.js:532` → `InsertSetupAutoExitInterview` (`separationRoutes.js:177`) → `separationDAL.js:2589` | `SP_SEP_InsSetupAutoExitInterview` |
| Setup Exit Interview update | `updateAutoExitInterview` (`TerminationHttpClient.js:379`) → `separationRoutes.js:178` → `separationDAL.js:2636` | `SP_SEP_UPDSetupAutoExitInterview` |
| Exit interview initiation (React) | `persistInitiationType` (`SetupExitInterview.js:508`) → `separationRoutes.js:183` → `separationDAL.js:2725` | `SP_AdminMstr_ExitInterviewInitiationConfigurationData_SaveUpdate` |
| Deactivation checklist load | `DeactivationValidationSetup.js:173` → `GetDeactivationValidationConfig` (`separationController.js:2922`) → `separationDAL.js:2449` | `SP_AdminMstr_GetDeactivationValidationConfig` |
| Deactivation blocking save | `DeactivationValidationSetup.js:366` → `SaveDeactivationValidationConfig` (`separationController.js:2935`) → `separationDAL.js:2464` | `SP_AdminMstr_DeactivationValidationConfig_Save` |
| Deactivation informational save | `DeactivationValidationSetup.js:375` → `SaveDeactivationInformationalConfig` (`separationController.js:2946`) → `separationDAL.js:2479` | `SP_AdminMstr_DeactivationInformational_Save` |
| Deactivation master switch | `DeactivationValidationSetup.js:384` → `SaveDeactivationChecklistMasterSwitch` (`separationController.js:2957`) → `separationDAL.js:2494` | `SP_AdminMstr_DeactivationChecklist_MasterSwitch_Save` |

## API endpoints

Resignation reasons, separation types, clearance masters, clearance forms, and the configuration postbacks do not call `HRMS.CoreAPI`.

The React tabs do. Routes are mounted at `/api` (`app.js`) and then `/termination` or `/separation` (`routeIndex.js`). `CreatedBy`, `UpdatedBy`, and `UserID` on the termination and blacklist writes are set from the token by `setLoggedInEmployeeId`. `EmployerID` on those routes is checked by `assertEmployerAccess`. The deactivation save body sends `ChangedBy` from the page; those three routes do not call `setLoggedInEmployeeId`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/termination/TerminationReasonList` | Query `EmployerID`, required numeric. `TerminationReasonID` and `IsActive` are read by the DAL when present | List termination reasons | `TerminationRoutes.js:16`, validator `validateRequestData.js:1204` |
| POST | `/api/termination/SaveUpdateTerminationReason` | Body `TerminationReasonID`, `TerminationReason`, `IsActive`, `EmployerID`. `CreatedBy` and `UpdatedBy` from the token | Insert or update `TTerminationReason` | `TerminationRoutes.js:14`, `terminationDAL.js:95` |
| POST | `/api/termination/DeleteTerminationReason` | Body `TerminationReasonID`. `UpdatedBy` from the token | Delete a termination reason | `TerminationRoutes.js:15`, `terminationDAL.js:117` |
| GET | `/api/termination/BlacklistReasonList` | Query `EmployerID`, required numeric. `BlacklistReasonID` and `IsActive` are read by the DAL when present | List blacklist reasons | `TerminationRoutes.js:18`, `validateRequestData.js:1213` |
| POST | `/api/termination/SaveUpdateBlacklistReason` | Body `BlacklistReasonID`, `BlacklistReason`, `IsActive`, `EmployerID`. `UserID` from the token | Insert or update `TBlacklistReason` | `TerminationRoutes.js:19`, `terminationDAL.js:156` |
| POST | `/api/termination/DeleteBlacklistReason` | Body `BlacklistReasonIDs`, `EmployerID`. `UserID` from the token | Delete reasons that are not in use | `TerminationRoutes.js:20`, `terminationDAL.js:185` |
| POST | `/api/separation/InsertSetupAutoExitInterview` | Body `NoOfDays`, template id, mapping flags and id lists, `EmployerId`, `CreatedBy`, email flags, `ExitInterviewConductOn`, `EffectiveFrom`, `IsActive`, skip-reason flags and id lists | Insert one exit-interview setup and its mappings | `separationRoutes.js:177`, `separationDAL.js:2553` |
| POST | `/api/separation/UpdateSetupAutoExitInterview` | Same save fields plus `SetupAutoExitInterviewId` and `IsActive` | Update one exit-interview setup | `separationRoutes.js:178`, `separationDAL.js:2636` |
| POST | `/api/separation/AddUpdateExitInterviewInititationTypeConfigurationData` | Body `EmployerId`, `CreatedBy`, `ExitInterviewInititationType` | Write `AUTO` or `MANUAL` onto the resignation configuration row | `separationRoutes.js:183`, `separationDAL.js:2725` |
| GET | `/api/separation/GetDeactivationValidationConfig` | Query `employerId` (also accepts `Employerid` or `EmployerId`) | Load blocking, informational, and master-switch state | `separationRoutes.js:168`, `separationController.js:2922` |
| POST | `/api/separation/SaveDeactivationValidationConfig` | Body `Employerid`, `ChangedBy`, `ChangesJson` (activity id and new status) | Merge `TDeactivationValidationConfig` | `separationRoutes.js:169`, `separationDAL.js:2456` |
| POST | `/api/separation/SaveDeactivationInformationalConfig` | Body `Employerid`, `ChangedBy`, `ChangesJson` (activity id and `IsShown`) | Merge `TDeactivationInformationalConfig` | `separationRoutes.js:170`, `separationDAL.js:2471` |
| POST | `/api/separation/SaveDeactivationChecklistMasterSwitch` | Body `Employerid`, `ChangedBy`, `IsEnabled` | Set `TCustomerSettings.IsDeactivationChecklistEnabled` | `separationRoutes.js:171`, `separationDAL.js:2486` |
| GET | `/api/separation/GetDeactivationValidationConfigHistory` | Query `employerId`, optional `top` (default 200) | Read `TDeactivationValidationConfigHistory` | `separationRoutes.js:172`, `separationDAL.js:2501` |

Setup Exit Interview also calls mapping lookup GETs on `/api/separation` (`GetSetupAutoExitInterviewDesignationMappings`, location, business unit, role, employment type, combined mapping, email recipients, and mapped employees). Those reads support the form. They are not a second request type.

## Stored procedures & tables involved

`SP_AdminMstr_AddResignation` is the only resignation-reason insert that forks to approval. `SP_AdminMstr_AddSeparationType` inserts `TSeparationType` directly. `content/llm-wiki/domain/employee-lifecycle.md` covers `TResignation`, `TSeparationType`, `TActivityMaster`, and `TResignationDetails`, and the deactivation write that later consumes this configuration. On this screen `TResignation` stores resignation reasons. `TSeparationType` stores separation types. The wiki page still describes `TResignation` as the separation-type master.

| Object | File | Purpose |
|---|---|---|
| `SP_SEP_GetResignation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_GetResignation.sql` | List resignation reasons for an employer |
| `SP_AdminMstr_AddResignation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddResignation.sql` | Insert `TResignation`, or file `SP_AddAdminChanges` when `ResignationMaster` has a workflow |
| `SP_AdminMstr_UpdResignationType` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_UpdResignationType.sql` | Update a resignation reason |
| `SP_AdminMstr_DelResignationType` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_DelResignationType.sql` | Delete a resignation reason |
| `SP_SEP_GetSeparationType` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_GetSeparationType.sql` | List separation types |
| `SP_AdminMstr_AddSeparationType` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddSeparationType.sql` | Insert `TSeparationType` |
| `SP_AdminMstr_AddNewActivityType` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddNewActivityType.sql` | Insert a clearance category in `TActivityType` |
| `SP_AdminMstr_AddActivity` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddActivity.sql` | Insert a clearance activity in `TActivityMaster` |
| `SP_SEP_InsSetupAutoClearance` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_InsSetupAutoClearance.sql` | Insert `TSEP_SetupAutoClearance` and its mapping rows |
| `SP_AdminMstr_GetResignationConfigurationData` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetResignationConfigurationData.sql` | Load configuration types `R`, `T`, `C`, and `E` |
| `SP_AdminMstr_ResignationConfigurationData_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_ResignationConfigurationData_SaveUpdate.sql` | Save resignation rules (`ConfigurationType` `R`), including Record Resignation field visibility |
| `SP_AdminMstr_TerminationConfigurationData_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_TerminationConfigurationData_SaveUpdate.sql` | Save termination rules (`ConfigurationType` `T`) |
| `SP_AdminMstr_ClearanceConfigurationData_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_ClearanceConfigurationData_SaveUpdate.sql` | Save clearance rules (`ConfigurationType` `C`) |
| `SP_AdminMstr_EmailReminderConfiguration_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_EmailReminderConfiguration_SaveUpdate.sql` | Save notification reminders (`ConfigurationType` `E`) |
| `SP_AdminMstr_ExitInterviewInitiationConfigurationData_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_ExitInterviewInitiationConfigurationData_SaveUpdate.sql` | Set the exit-interview initiation type on the `R` row |
| `USP_TerminationReason_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TerminationReason_SaveUpdate.sql` | Insert or update `TTerminationReason` |
| `USP_BlacklistReason_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_BlacklistReason_SaveUpdate.sql` | Insert or update `TBlacklistReason` |
| `SP_SEP_InsSetupAutoExitInterview` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_InsSetupAutoExitInterview.sql` | Insert `TSEP_SetupAutoExitInterview`, then `SP_SEP_InsSetupAutoExitInterviewMappingData` |
| `SP_SEP_UPDSetupAutoExitInterview` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_UPDSetupAutoExitInterview.sql` | Update an exit-interview setup |
| `SP_AdminMstr_DeactivationValidationConfig_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/150465_SP/SP_AdminMstr_DeactivationValidationConfig_Save.sql` | Merge blocking status on `TDeactivationValidationConfig` and write history |
| `SP_AdminMstr_DeactivationInformational_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/150465_SP/SP_AdminMstr_DeactivationInformational_Save.sql` | Merge `IsShown` on `TDeactivationInformationalConfig` and write history |
| `SP_AdminMstr_DeactivationChecklist_MasterSwitch_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/150465_SP/SP_AdminMstr_DeactivationChecklist_MasterSwitch_Save.sql` | Set `TCustomerSettings.IsDeactivationChecklistEnabled` |
| `SP_AddAdminChanges` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddAdminChanges.sql` | Pending admin-change request when a workflow is mapped |

## Table relationships

The exit-instance diagram in `content/llm-wiki/domain/employee-lifecycle.md` is reused for `TResignationDetails`. That page left `TTerminationDetail` foreign keys unverified. `TTerminationDetail.sql` declares both. Admin masters that the wiki page does not draw were taken from their `CREATE TABLE` scripts. `TResignation`, `TSeparationType`, `TActivityType`, `TActivityMaster`, `TTerminationReason`, `TBlacklistReason`, and `TResignationConfigurationData` declare a primary key and no foreign key to an employer or to each other. `TActivityMaster.ActivityType` stores `TActivityType.ActivityTypeID` with no FK. `TSEP_SetupAutoClearance` and `TSEP_SetupAutoExitInterview` declare no foreign key in their table scripts. `TEmployeeBlacklist` is written from Separation Tasks; the reason master points at it.

```mermaid
erDiagram
  TEmployee ||--o{ TResignationDetails : "EmployeeId FK"
  TResignation ||--o{ TResignationDetails : "ResignationId FK"
  TSeparationType ||--o{ TResignationDetails : "SeparationTypeId FK"
  TEmployee ||--o{ TTerminationDetail : "EmployeeId FK"
  TTerminationReason ||--o{ TTerminationDetail : "TerminationReasonID FK"
  TActivityType ||--o{ TActivityMaster : "ActivityType no FK"
  TBlacklistReason ||--o{ TEmployeeBlacklist : "BlacklistReasonId FK"
  TDeactivationChecklistCatalog ||--o{ TDeactivationValidationConfig : "ActivityId FK"
  TDeactivationChecklistCatalog ||--o{ TDeactivationInformationalConfig : "ActivityId FK"
  TResignationConfigurationData ||--o{ TResignationConfigurationData_History : "ConfigurationId FK"
```

## Known gaps

- Update and delete bodies for resignation reasons, separation types, clearance categories, and clearance activities were not opened this pass. The page calls `SP_AdminMstr_UpdResignationType`, `SP_AdminMstr_DelResignationType`, `SP_AdminMstr_UpdSeperationType`, `SP_AdminMstr_DelSeparationType`, `SP_AdminMstr_UpdActivityType`, `SP_AdminMstr_DelActivityType`, `SP_AdminMstr_UpdActivity`, and `SP_AdminMstr_RemoveActivityById`.
- `USP_SaveHistory` is executed by the resignation-reason insert and by the exit-interview and blacklist saves. Its script is not in `HRMS-DATABASE` (only `USP_SaveHistory_MultiID` and `USP_SaveHistory_MultiFilter` are).
- `USP_TerminationReason_List`, `USP_TerminationReason_Delete`, `USP_BlacklistReason_List`, and `USP_BlacklistReason_Delete` are used by the React tabs. Their bodies were not opened. `USP_BlacklistReason_List` calls `FN_SEP_BlacklistReasonUsage`.
- Setup Exit Interview mapping lookup GET parameter lists were not tabulated. The write routes above are the ones that persist a setup.
- `content/llm-wiki/domain/employee-lifecycle.md` labels `TResignation` as the separation-type master. This screen stores resignation reasons there and separation types in `TSeparationType`.
- `TDG HRMS DB/llm-wiki` is not in that repo. The employee-lifecycle page used here is the Backstage mirror. SystemModel-2 has no context page for menu 82.
- Applying a blacklist (`TEmployeeBlacklist`) and running deactivation (`SP_SEP_DeActivateEmployee`) belong to Separation Tasks. This screen only stores the reason list and the checklist configuration those flows read.

## Reference

Confidence is high because the menu URL, the `Id=2` branch, the WebForms save methods, the React reason, exit-interview, clearance-form, and deactivation saves, and the procedure bodies for those writes were read. Update and delete procedure bodies, and `USP_SaveHistory`, were not.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/MasterSetup/MasterSetup.aspx`
- `HRMS.Web/HRMS.Web/HRM/MasterSetup/MasterSetup.aspx.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Masters/SetupMasterDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Separation/ResignationDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Separation/ResignationBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`SEPARATION_MGMT` = 82)
- `HRMS.Web/HRMS.Web/HRM/Separation_React/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Separation_React/Areas/Termination/TerminationRoutes.js`
- `HRMS.Web/HRMS.Web/HRM/Separation_React/Areas/SetupExitInterview/Components/SetupExitInterview.js`
- `HRMS.Web/HRMS.Web/HRM/Separation_React/Areas/DeactivationValidationSetup/Components/DeactivationValidationSetup.js`
- `HRMS.Web/HRMS.Web/HRM/Separation_React/Common/HttpClients/TerminationHttpClient.js`
- `HRMS.Web/HRMS.Web/HRM/Separation_React/Common/HttpClients/SeparationHttpClient.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/TerminationRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/separationRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/terminationController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/separationController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/terminationDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/separationDAL.js`

### TDG HRMS DB

- `content/llm-wiki/domain/employee-lifecycle.md` (Backstage mirror; `llm-wiki` is absent from the database repo)
- QA `TMenuDetails` menu id 82, `NavigateURL` `~/HRM/MasterSetup/MasterSetup.aspx?Id=2`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddResignation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddSeparationType.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddNewActivityType.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddActivity.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_InsSetupAutoClearance.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_ResignationConfigurationData_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetResignationConfigurationData.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_InsSetupAutoExitInterview.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TerminationReason_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_BlacklistReason_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/150465_SP/SP_AdminMstr_DeactivationValidationConfig_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/150465_SP/SP_AdminMstr_DeactivationInformational_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/150465_SP/SP_AdminMstr_DeactivationChecklist_MasterSwitch_Save.sql`
- `HRMS-DATABASE/HRMS/TABLES/TResignation.sql`
- `HRMS-DATABASE/HRMS/TABLES/TResignationDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TActivityMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TActivityType.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTerminationReason.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTerminationDetail.sql`
- `HRMS-DATABASE/HRMS/TABLES/TSEP_SetupAutoClearance.sql`
- `HRMS-DATABASE/HRMS/TABLES/TSEP_SetupAutoExitInterview.sql`
- `HRMS-DATABASE/HRMS/DDL/70680/DDL_TResignationConfigurationData.sql`
- `HRMS-DATABASE/HRMS/DDL/150465_DDL/150465_DDL.sql`
- `HRMS-DATABASE/HRMS/DDL/158462_DDL/158462_DDL.sql`
