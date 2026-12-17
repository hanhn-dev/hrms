---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Training Options Setup
---

# Training Options Setup

## Overview

An HR administrator prepares the Training / LMS pick-lists and evaluation scales before anyone creates a training, a TNI topic, a question, or an evaluation. They open **Admin Configuration → Training Options Setup** (`~/HRM/Training/ManageReferenceData.aspx`). The WebForms host logs activity `TrainingOptionSetup`, stamps the logged-in employee into hidden fields, and loads the Training webpack bundle. Client routing mounts `TrainingOptionSetup` behind claim `TR020` (`CNST_MANAGE_TR_REFERENCE_DATA`).

The shell has two tabs. **Manage Reference Data** (default) loads every non-deleted `TLOOKUP` row for the root employer. Parent rows become the Reference Type dropdown, except Training Type (`4000`). Child rows fill the grid. The administrator adds or edits a leaf (category, sub-category, topic, skill level, cooling period, and the other parent types), or soft-deletes it when the row is editable and not already in use. Edit and delete first call `SP_TR_GetMasterDataIsInUse` with the parent type name. When `DataIsInUse = 1` the UI blocks the change. Organisation switching for global access is present in code but hardcoded off (`showOrganization = false`), so the grid always uses `rootEmployerId`. Parent type Assessment Type (`5000`) hides Add. Rows with `IsEditable = false` show "System Default" instead of edit and delete.

**Training Evaluation Setup** is the second tab (`SelectRatingLevel`). The administrator defines a rating scale (name, level count, active flag, then min/max and description per level) and a separate evaluation duration (effective date and number of days). Scales are stored on `TRatingScaleTypes` and `TRatingScales` for the logged-in `employerId`, not the root employer used by the lookup tab. Delete is blocked in the UI when `TrainingRatingCount` is not zero (active `TTrainingEvaluation` rows that point at that scale type). Duration save inserts a new active `TEvaluationConfiguration` row and does not turn older rows off.

Employees do not open this screen. Later Training, TNI, question, waiver, and evaluation flows read the values configured here.

Table catalogue notes live in `content/llm-wiki/reference/tables/training.md` (`TLOOKUP`, `TRatingScaleTypes`, `TRatingScales`, `TEvaluationConfiguration`, `TTrainingEvaluation`). SystemModel-2 has no workflow page for this screen. There is no llm-wiki domain ER page dedicated to Training Options Setup.

**Who's involved:**

- **HR administrator** — maintains Training reference lists, rating scales, and evaluation duration. Needs claim `TR020`.
- **Employee** — does not open this screen. Later Training / LMS flows consume the lookup values and scales set here.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration - Training Options Setup"] --> Host["ManageReferenceData.aspx"]
  Host --> React["TrainingOptionSetup tabs"]
  React --> RefTab["Manage Reference Data"]
  React --> EvalTab["Training Evaluation Setup"]

  RefTab --> Load["GET GetAllLookupDetails"]
  Load --> GetSp["Sp_TR_GetAllLookupDetails"]
  GetSp --> TLookup["TLOOKUP"]
  RefTab --> Guard{"Edit or delete a leaf?"}
  Guard --> InUse["SP_TR_GetMasterDataIsInUse"]
  InUse -->|in use| Block["Alert and stop"]
  InUse -->|free| Modal["Add or edit modal, or delete confirm"]
  Modal --> Save["POST SaveLookupData"]
  Save --> InsSp["Sp_TR_INS_UPD_Lookup_Data"]
  InsSp --> TLookup
  Modal --> Del["DELETE DeleteLookupItem"]
  Del --> DelSp["Sp_TR_Delete_Lookup"]
  DelSp --> TLookup

  EvalTab --> ListScales["GET ListRatingScales and ListRatingScaleDetails"]
  ListScales --> ListSp["sp_tr_list_rating_scales and sp_tr_list_rating_scale_details"]
  ListSp --> Scales["TRatingScaleTypes and TRatingScales"]
  EvalTab --> NewType["POST InsertRatingScaleType"]
  NewType --> TypeSp["sp_tr_ins_rating_scale_type"]
  TypeSp --> Scales
  EvalTab --> NewLevels["POST InsertRatingScale"]
  NewLevels --> LevelSp["sp_tr_ins_rating_scale"]
  LevelSp --> Scales
  EvalTab --> EditScale["POST UpdateRatingScale"]
  EditScale --> UpdName["sp_tr_update_rating_name"]
  EditScale --> UpdScale["sp_tr_update_rating_scale"]
  UpdName --> Scales
  UpdScale --> Scales
  EvalTab --> DelClick{"Delete a rating scale?"}
  DelClick -->|TrainingRatingCount is not 0| BlockDel["Validation popup, no API call"]
  DelClick -->|count is 0| DelScale["DELETE DeleteRatingScale"]
  DelScale --> DelScaleSp["sp_tr_delete_rating_scale"]
  DelScaleSp --> Scales
  EvalTab --> Dur["POST InsertEvaluationDurationDetails"]
  Dur --> DurSp["SP_InsertTEvaluationConfiguration"]
  DurSp --> EvalCfg["TEvaluationConfiguration"]
```

## Request journey

### HR administrator — save a reference row

The default request on this screen is saving one lookup leaf. Rating-scale and evaluation-duration saves are separate requests on the second tab; they are on the workflow above and in the call chain below.

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Manage Reference Data
  participant App as Training WebAPI
  participant SP as Sp_TR_INS_UPD_Lookup_Data
  participant DB as Database

  Note over Admin,DB: Start - administrator saves Add or Edit Reference Data
  Admin->>UI: Save in the reference modal
  UI->>App: POST /training/SaveLookupData
  App->>SP: execute with lookup text, parent, and sub ids
  alt LookupId is null or 0
    SP->>DB: insert a TLOOKUP row for that employer key
  else existing LookupId
    SP->>DB: update TLOOKUP text and sub ids
  end
  Note over Admin,DB: End - success dialog then the grid reloads
```

## Entry points

`~/HRM/Training/ManageReferenceData.aspx` is the live host. `Page_Load` logs `ActivityDescription.TrainingOptionSetup` and copies `LoggedInEmployee` into page fields (`EmployeeId`, `EmployerId`, and related). The React bundle mounts at `#root`. Client route `RouteConstants.MANAGE_REFERENCEDATA` wraps `TrainingOptionSetup` with claim `TR020`.

A sibling folder `Areas/ManageReferenceData/` also defines a Manage Reference Data component, but `Areas/routes.js` imports `Areas/TrainingOptionSetup/Containers/trainingOptionSetup` for this URL. `Components/ratingScale.js` in the same folder is not imported by the live container. The evaluation tab mounts `SelectRatingLevel`.

| UI page | Purpose |
|---|---|
| `HRM/Training/ManageReferenceData.aspx` | WebForms host and session stamp |
| `Areas/TrainingOptionSetup/Containers/trainingOptionSetup.js` | Tab host (Manage Reference Data, Training Evaluation Setup) |
| `Areas/TrainingOptionSetup/Components/manageReferenceData.js` | Lookup grid, type filter, edit/delete guards |
| `Areas/TrainingOptionSetup/Components/refDataAddEdit.js` | Add/edit modal and lookup save |
| `Areas/TrainingOptionSetup/Components/SelectRatingLevel.js` | Rating scales and evaluation duration |

## Code → database call chain

Active `apiURLConstants.js` exports unversioned `/Common/...` and `/training/...` paths (V1). `routeIndex.js` mounts those handlers at `/common` and `/training`. V2 constants are line-commented. V3 constants sit inside a block comment, so they are not the exported object. Controllers below are the V1 files. Lookup save and delete go controller to DAL. Rating-level insert and rating update go through `trainingBLL.js` so the level rows share one transaction.

Reference data uses `user.rootEmployerId`. Rating scales and evaluation duration use `user.employerId`.

| Entry | Method | Stored procedure |
|---|---|---|
| Page load / after save / after delete | `fetchLookupData` (`manageReferenceData.js:68`) → `GetAllLookupDetails` (`commonController.js:32`) → `GetAllLookupDetails` (`commonDAL.js:72`) | `Sp_TR_GetAllLookupDetails` |
| Modal open | `GET_ALL_LOOKUPITEMS` (`refDataAddEdit.js:75`) → same controller and DAL | `Sp_TR_GetAllLookupDetails` |
| Edit click (in-use guard) | `updateHandler` (`manageReferenceData.js:169`) → `GetMasterDataIsInUse` (`trainingController.js:1086`) → `GetMasterDataIsInUse` (`trainingDAL.js:2259`) | `SP_TR_GetMasterDataIsInUse` |
| Delete click (in-use guard) | `deleteHandler` (`manageReferenceData.js:199`) → same controller and DAL | `SP_TR_GetMasterDataIsInUse` |
| Add/Edit Save | `saveFormData` (`refDataAddEdit.js:227`) → `SaveLookupData` (`trainingController.js:270`) → `SaveLookupData` (`trainingDAL.js:633`) | `Sp_TR_INS_UPD_Lookup_Data` |
| Delete confirm | `handleDataDelete` (`manageReferenceData.js:222`) → `DeleteLookupItem` (`trainingController.js:281`) → `DeleteLookupItem` (`trainingDAL.js:616`) | `Sp_TR_Delete_Lookup` |
| Evaluation tab load (scales) | `getRatingScaleList` (`SelectRatingLevel.js:77`) → `ListRatingScales` (`commonController.js:71`) → `ListRatingScales` (`commonDAL.js:136`) | `sp_tr_list_rating_scales` |
| Evaluation tab load (level rows) | `getRatingScaleListDetails` (`SelectRatingLevel.js:90`) → `ListRatingScaleDetails` (`trainingController.js:820`) → `ListRatingScaleDetails` (`trainingDAL.js:1761`) | `sp_tr_list_rating_scale_details` |
| Save rating type | `saveFormData` (`SelectRatingLevel.js:333`) → `InsertRatingScaleType` (`trainingController.js:840`) → `InsertRatingScaleType` (`trainingDAL.js:1793`) | `sp_tr_ins_rating_scale_type` |
| Save rating levels | `saveRatings` (`SelectRatingLevel.js:362`) → `InsertRatingScale` (`trainingController.js:850`) → `InsertRatingScale` (`trainingBLL.js:567`) → `InsertRatingScale` (`trainingDAL.js:1813`) | `sp_tr_ins_rating_scale` |
| Update rating scale | `handleUpdate` (`SelectRatingLevel.js:462`) → `UpdateRatingScale` (`trainingController.js:860`) → `UpdateRatingScale` (`trainingBLL.js:592`) → `UpdateRatingName` (`trainingDAL.js:1831`) and `UpdateRatingScale` (`trainingDAL.js:1848`) | `sp_tr_update_rating_name`, then `sp_tr_update_rating_scale` |
| Delete rating scale | `handleDialogClick` (`SelectRatingLevel.js:495`) → `DeleteRatingScale` (`trainingController.js:871`) → `DeleteRatingScale` (`trainingDAL.js:1865`) | `sp_tr_delete_rating_scale` |
| Evaluation duration load | `getEvaluationDurationDetails` (`SelectRatingLevel.js:69`) → `ListEvaluationDurationDetails` (`trainingController.js:999`) → `ListEvaluationDurationDetails` (`trainingDAL.js:2039`) | `SP_GetEvaluationConfiguration` |
| Evaluation duration save | `saveData` (`SelectRatingLevel.js:534`) → `InsertEvaluationDurationDetails` (`trainingController.js:989`) → `InsertEvaluationDurationDetails` (`trainingDAL.js:2019`) | `SP_InsertTEvaluationConfiguration` |

`deleteHandler` on the evaluation grid (`SelectRatingLevel.js:479`) does not call the API when `TrainingRatingCount` is not zero.

## API endpoints

Not WebForms postback. The React host calls the Training Node API. Authorize middleware applies on these routes. Controllers do not declare a bound model; they forward query fields or `req.body` into the DAL. The UI always sends the fields listed below.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/Common/GetAllLookupDetails` (route registers `/common/getAllLookupDetails`) | `EId` query (employer id) | Load non-deleted lookups for the root employer | `commonRoutes.js:10`, `commonController.js:32` |
| GET | `/training/getMasterDataIsInUse` | `employerId`, `LookupId`, `LookupText` query (parent type name) | Whether the lookup row is referenced | `trainingRoutes.js:111`, `trainingController.js:1086` |
| POST | `/training/SaveLookupData` (route registers `/saveLookupData`) | Body `LookupId`, `LookupText`, `LookupParentId`, `SubParentId`, `SubChildId`, `EmployerId` | Insert or update a lookup leaf | `trainingRoutes.js:30`, `trainingController.js:270` |
| DELETE | `/training/DeleteLookupItem` (route registers `/deleteLookupItem`) | `lookupId`, `employerId` query | Soft-delete the lookup and related children | `trainingRoutes.js:31`, `trainingController.js:281` |
| GET | `/Common/ListRatingScales` (route registers `/common/ListRatingScales`) | `EmployerId` query | Rating scale types with min/max and in-use count | `commonRoutes.js:13`, `commonController.js:71` |
| GET | `/training/ListRatingScaleDetails` (route registers `/listRatingScaleDetails`) | `EmployerId` query | Level rows for those scale types | `trainingRoutes.js:83`, `trainingController.js:820` |
| POST | `/training/InsertRatingScaleType` | Body `RatingName`, `RatingLevel`, `EmployerId`, `IsActive`, `LoginUserId` | Insert a scale type; returns the new id | `trainingRoutes.js:85`, `trainingController.js:840` |
| POST | `/training/InsertRatingScale` | Body array of `RatingScaleTypeId`, `MinRating`, `MaxRating`, `LevelDescription`, `Remark` | Insert one row per level in a transaction | `trainingRoutes.js:86`, `trainingController.js:850` |
| POST | `/training/UpdateRatingScale` | Body array including `RatingScaleId`, `RatingName`, `IsActive`, `EmployerId`, `LoginUserId`, plus level fields | Update the type name, then each level | `trainingRoutes.js:87`, `trainingController.js:860` |
| DELETE | `/training/DeleteRatingScale` | `RatingScaleTypeId` query | Hard-delete levels, then the type | `trainingRoutes.js:88`, `trainingController.js:871` |
| GET | `/training/ListEvaluationDurationDetails` | `employerId` query | Active duration rows for the employer | `trainingRoutes.js:96`, `trainingController.js:999` |
| POST | `/training/InsertEvaluationDurationDetails` | Body `EffectiveDate`, `EvaluationDuration`, `EmployerId`, `CreatedBy` | Insert a new active duration row | `trainingRoutes.js:95`, `trainingController.js:989` |

## Stored procedures & tables involved

Live UI constants call the unversioned V1 routes. V2 and V3 route files exist and call the same controller methods and the same procedure names. This table is the V1 chain.

`SP_GetEvaluationConfiguration` calls `Fn_GetEmployeeName` and joins `TEmployeeInfo`. The lookup procedures do not call nested procedures. `sp_tr_list_rating_scales` also reads `TTrainingEvaluation` for `TrainingRatingCount`. `SP_TR_GetMasterDataIsInUse` only reads; the parent-type branches are listed under Known gaps.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `Sp_TR_GetAllLookupDetails` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetAllLookupDetails.sql` | List non-deleted `TLOOKUP` rows for the root employer, with parent text and `IsEditable` | `content/llm-wiki/reference/tables/training.md` (`TLOOKUP`) |
| `Sp_TR_INS_UPD_Lookup_Data` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_INS_UPD_Lookup_Data.sql` | Insert a new leaf or update text and sub ids. Writes `RootEmployerid` from `@pEmployerid` with no root lookup | same |
| `Sp_TR_Delete_Lookup` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_Delete_Lookup.sql` | Set `isDeleted = 1` on the row, its children, and rows that use it as `Sub_Parent_ID` | same |
| `SP_TR_GetMasterDataIsInUse` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/SP_TR_GetMasterDataIsInUse.sql` | Branch on parent type name and probe training, question, waiver, and evaluation tables | same (`TTraining`, `TQuestion`, `TWaiver`, `TTrainingEvaluation`) |
| `sp_tr_list_rating_scales` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_list_rating_scales.sql` | Scale types for the employer, with min/max and active evaluation count | same (`TRatingScaleTypes`, `TRatingScales`, `TTrainingEvaluation`) |
| `sp_tr_list_rating_scale_details` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_list_rating_scale_details.sql` | Level rows joined to the employer's scale types | same |
| `sp_tr_ins_rating_scale_type` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_ins_rating_scale_type.sql` | Insert `TRatingScaleTypes` and return the identity | same |
| `sp_tr_ins_rating_scale` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_ins_rating_scale.sql` | Insert one `TRatingScales` level | same |
| `sp_tr_update_rating_name` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_update_rating_name.sql` | Update name and active flag on `TRatingScaleTypes` | same |
| `sp_tr_update_rating_scale` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_update_rating_scale.sql` | Update min, max, description, and remark on one level | same |
| `sp_tr_delete_rating_scale` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_delete_rating_scale.sql` | Delete levels, then the type, in one transaction. Does not check `TTrainingEvaluation` | same |
| `SP_InsertTEvaluationConfiguration` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/SP_InsertTEvaluationConfiguration.sql` | Insert one `TEvaluationConfiguration` row with `IsActive = 1` | same (`TEvaluationConfiguration`) |
| `SP_GetEvaluationConfiguration` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/SP_GetEvaluationConfiguration.sql` | List active duration rows, with submitter name from `Fn_GetEmployeeName` and `TEmployeeInfo` | same |
| `TEmployerDetails` | synonym `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployerDetails.sql` | Resolve `RootEmployerId` for the lookup list and the in-use check | core HRMS employer |
| `TEmployeeInfo` | synonym `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployeeInfo.sql` | Join submitter employment number on the duration list | core HRMS employee |
| `Fn_GetEmployeeName` | synonym `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/Fn_GetEmployeeName.sql` | Submitter display name on the duration list | core HRMS function |

## Table relationships

No llm-wiki domain page covers this screen, so the diagram is taken from the `CREATE TABLE` scripts. None of these tables declare a foreign key. Links below are the joins and write targets in the procedures, labeled the same way as other domain diagrams.

```mermaid
erDiagram
  TEmployerDetails ||--o{ TLOOKUP : "RootEmployerid (no FK declared)"
  TLOOKUP ||--o{ TLOOKUP : "Lookup_Parent_ID (no FK declared)"
  TLOOKUP ||--o{ TLOOKUP : "Sub_Parent_ID (no FK declared)"
  TLOOKUP ||--o{ TLOOKUP : "Sub_Child_ID (no FK declared)"
  TEmployerDetails ||--o{ TRatingScaleTypes : "EmployerId (no FK declared)"
  TRatingScaleTypes ||--o{ TRatingScales : "RatingScaleTypeId (no FK declared)"
  TRatingScaleTypes ||--o{ TTrainingEvaluation : "RatingScaleId (no FK declared)"
  TEmployerDetails ||--o{ TEvaluationConfiguration : "EmployerId (no FK declared)"
  TEmployeeInfo ||--o{ TEvaluationConfiguration : "CreatedBy (no FK declared)"
  TLOOKUP {
    int Lookup_ID PK
    int RootEmployerid PK
    nvarchar Lookup_Text
    int Lookup_Parent_ID
    int Sub_Parent_ID
    int Sub_Child_ID
    bit isDeleted
    bit IsEditable
  }
  TRatingScaleTypes {
    int RatingScaleTypeId
    varchar RatingName
    int Levels
    int EmployerId
    bit IsActive
  }
  TRatingScales {
    int RatingScaleId
    int RatingScaleTypeId
    decimal MinRating
    decimal MaxRating
    varchar LevelDescription
  }
  TEvaluationConfiguration {
    int EvaluationConfigurationId PK
    date EffectiveDate
    int EvaluationDuration
    int EmployerId
    bit IsActive
    int CreatedBy
  }
```

`TLOOKUP` is the only one of these with a declared primary key (`Lookup_ID`, `RootEmployerid`). `TEvaluationConfiguration` declares a primary key on `EvaluationConfigurationId`. `TRatingScaleTypes` and `TRatingScales` use identity columns and declare neither a primary key nor a foreign key. `TEmployerDetails`, `TEmployeeInfo`, and `Fn_GetEmployeeName` are Training synonyms to core HRMS. The checked-in synonym scripts target `[HRM-CL-Prod]`.

`SP_TR_GetMasterDataIsInUse` also reads `TTraining`, `TMiscellaneousTrainings`, `TExternalTrainings`, `TAdhoc_Training_Request`, `TTrainingProductMapping`, `TWaiver`, `TQuestion`, and `TTrainingEvaluation`. Those columns are not foreign keys on `TLOOKUP`.

## Known gaps

- Active UI constants use unversioned V1 paths. V2 is line-commented. V3 sits inside a block comment in `apiURLConstants.js`. `routeIndex.js` still mounts `/v2/...` and `/v3/...`. This guide documents the live V1 export.
- Several UI paths use PascalCase (`SaveLookupData`, `GetAllLookupDetails`, `ListRatingScaleDetails`) while Express registers camelCase (`saveLookupData`, `getAllLookupDetails`, `listRatingScaleDetails`). Production likely depends on a case-insensitive host.
- Global organisation picker is hardcoded off (`showOrganization = false`). `GET_ALL_EMPLOYER_LIST` → `SP_GetGlobalAccessEmployerList` is unused on this screen until that flag is enabled.
- Sibling `Areas/ManageReferenceData/` is not routed for this URL. `Components/ratingScale.js` is not imported by `TrainingOptionSetup`. The live evaluation tab is `SelectRatingLevel`.
- Lookup reads resolve `RootEmployerId` through `TEmployerDetails`. Lookup writes store `@pEmployerid` directly as `RootEmployerid`. The UI passes `rootEmployerId`, so they match while the organisation picker stays off.
- Rating scales and evaluation duration use `employerId`. Lookups use `rootEmployerId`. A child employer and its root can therefore hold different scales than the lookup lists.
- `SP_InsertTEvaluationConfiguration` always inserts `IsActive = 1` and never deactivates older rows. The list returns every active row.
- `sp_tr_delete_rating_scale` hard-deletes the type and its levels. The in-use guard is only in the UI (`TrainingRatingCount`).
- In `SP_TR_GetMasterDataIsInUse`, the Training Topics branch selects from `TExternalTrainings` without inserting that count into `#DataIsInUse`, so that result is a separate result set and is not part of the final flag. Question Category probes `TQuestion.QuesTypeCD`. Question Topic probes `TQuestion.QuesCategoryCD`. Set Cooling Period compares `TTrainingEvaluation.CoolingPeriod` to lookup text, not to `Lookup_ID`.
- DAL `SaveLookupData` sends `LookupText` as `NVarChar(50)`. The `TLOOKUP` column is `nvarchar(100)`.
- SystemModel-2 has no workflow page for this screen. No llm-wiki domain ER page covers Training Options Setup. Synonym scripts in source name `[HRM-CL-Prod]` as the target database.

## Reference

Confidence is medium. The React → V1 Training WebAPI → procedure chain is clear in source for both tabs. Express path casing, the commented V2/V3 constant blocks, and the in-use procedure's extra result set leave some runtime ambiguity.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Training/ManageReferenceData.aspx`
- `HRMS.Web/HRMS.Web/HRM/Training/ManageReferenceData.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TrainingOptionSetup/Containers/trainingOptionSetup.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TrainingOptionSetup/Components/manageReferenceData.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TrainingOptionSetup/Components/refDataAddEdit.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TrainingOptionSetup/Components/SelectRatingLevel.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Common/claimConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Common/AppConstants.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Routes/commonRoutes.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Routes/trainingRoutes.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Controllers/commonController.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Controllers/trainingController.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/BusinessLogicLayer/trainingBLL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/DataAccessLayer/commonDAL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/DataAccessLayer/trainingDAL.js`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetAllLookupDetails.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_INS_UPD_Lookup_Data.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_Delete_Lookup.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/SP_TR_GetMasterDataIsInUse.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_list_rating_scales.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_list_rating_scale_details.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_ins_rating_scale_type.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_ins_rating_scale.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_update_rating_name.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_update_rating_scale.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/sp_tr_delete_rating_scale.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/SP_InsertTEvaluationConfiguration.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/SP_GetEvaluationConfiguration.sql`
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TLOOKUP.sql`
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TRatingScaleTypes.sql`
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TRatingScales.sql`
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TEvaluationConfiguration.sql`
- `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployerDetails.sql`
- `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployeeInfo.sql`
- `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/Fn_GetEmployeeName.sql`
- `content/llm-wiki/reference/tables/training.md`
