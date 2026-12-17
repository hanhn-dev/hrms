---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Setup Violations & Occurrence
---

# Setup Violations & Occurrence

## Overview

An HR administrator decides how the organisation scores employee violations and occurrences — missing personal data, late marks, paid leave, absenteeism, separation, confirmation, and similar cards that later appear on the employee Violations & Occurrence dashboard. They open **Admin Configuration → Setup Violations & Occurrence** (menu value 415, `SetupViolationsOccurrences.aspx`). The WebForms page only logs the visit, copies the logged-in user into the React shell, and loads `dashboard_react.*.min.js`. React Router then mounts `OccurrenceAndViolationSetting`, which shows an organisation dropdown and three tabs.

On **Setup Category**, the administrator maps a licensed HRMS module to a category master (and, for Employee Missing Data, a field template that lists which personal-data tabs and fields the rule cares about). On **Setup Condition**, they map a module to condition names and the operators those conditions may use. On **Setup Violation Activity**, they create the activity itself — name, description, category, effective date, and active flag — plus one or more condition rows with ranges, points, and card colours. Saves go through Core API `/violationsOccurrence` into `OV_*` procedures that write `OccuranceVialoation*` tables (spelling as in the database). Deletes set `IsActive` or `Active` to 0.

Employees do not open this screen. Card scores are produced later by rule procedures such as `OV_Rule_MasterSP`, which this setup page does not call. SystemModel-2 does not document the feature. The database repo has no `llm-wiki` domain page. The Backstage wiki mirror lists one-line blurbs for the `OccuranceVialoation*` tables in `content/llm-wiki/reference/tables/hrms.md` and does not include an ER diagram, so the relationships below come from table DDL and the join columns in the `OV_*` scripts.

**Who's involved:**

- **HR administrator** — configures categories, conditions, field templates, and violation activities for an organisation.
- **Employee / manager** — does not use this page; they later see scored cards on Violations & Occurrence.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration - Setup Violations and Occurrence"] --> Host["SetupViolationsOccurrences.aspx"]
  Host --> React["OccurrenceAndViolationSetting"]
  React --> Org["SP_GetEmployerList"]
  React --> Tab1["Setup Category"]
  React --> Tab2["Setup Condition"]
  React --> Tab3["Setup Violation Activity"]
  Tab1 --> CatSave["OV_CategorySP_SaveUpdate"]
  CatSave --> CatTbl["OccuranceVialoationSPCategory"]
  Tab1 --> Tpl["ViolationTemplateMaster"]
  Tpl --> TplSave["OV_Template_SaveUpdate"]
  TplSave --> TplTbl["OccuranceVialoationFieldTemplate"]
  TplSave --> TplDet["OccuranceVialoationFieldTemplateDetail"]
  Tab2 --> CondSave["OV_ModuleCondition_SaveUpdate"]
  CondSave --> CondTbl["OccuranceVialoationModuleCondition"]
  CondSave --> CondDet["OccuranceVialoationModuleConditionDetail"]
  Tab3 --> ActSave["OV_Activity_SaveUpdate"]
  ActSave --> ActM["OccuranceVialoationActivityMaster"]
  ActSave --> ActD["OccuranceVialoationActivityDetail"]
```

## Request journey

### HR administrator — save a violation activity

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Setup Violation Activity
  participant App as Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator saves a violation activity
  Admin->>UI: fill module category conditions and click Save
  UI->>App: POST InsUpdViolationOccurrenceDetails
  App->>SP: OV_Activity_SaveUpdate with TVP detail rows
  alt master id is 0
    SP->>DB: insert OccuranceVialoationActivityMaster
  else existing master id
    SP->>DB: update OccuranceVialoationActivityMaster
  end
  SP->>DB: delete then insert OccuranceVialoationActivityDetail
  UI->>App: GET GetViolationUserDetails
  App->>SP: OV_Activity_Sel
  SP->>DB: read activity master and detail
  Note over Admin,DB: End - activity grid shows the saved activity
```

Category and condition saves follow the same shape. `OV_CategorySP_SaveUpdate` inserts or updates `OccuranceVialoationSPCategory`. `OV_ModuleCondition_SaveUpdate` inserts or updates `OccuranceVialoationModuleCondition`, sets existing operator rows inactive, and inserts new `OccuranceVialoationModuleConditionDetail` rows from a comma-separated operator id list.

## Entry points

`~/HRM/DashBoard_React/SetupViolationsOccurrences.aspx` is the left-nav host. `Page_Load` logs activity `SetupViolationsOccurrences` (343), copies the logged-in user into page fields, and resolves `dashboard_react.*.min.js`. There is no WebForms postback business logic on this page. React route `SETUP_VIOLATIONS_OCCURRENCES` in `Areas/routes.js` mounts `OccurrenceAndViolationSetting`. Imports of `ViolationConditionMaster` and `ViolationConditionOperatorMaster` are commented out, so those screens are not on the live setup page. The sibling page `ViolationsOccurrences.aspx` → `ViolationDetails` is the employee and team view and is outside this guide.

| UI page | Purpose |
|---|---|
| `HRM/DashBoard_React/SetupViolationsOccurrences.aspx` | Host, session fields, React shell |
| `OccurrenceAndViolationSetting` | Organisation dropdown and three setup tabs |
| `ViolationMasterCategoryCreation` | Setup Category grid, save, and delete |
| `ViolationTemplateMaster` | Field-template modal opened from Setup Category |
| `ViolationConditionConditionOperatorMaster` | Setup Condition grid, save, and delete |
| `CreateViolationsActivity` | Setup Violation Activity form and grid |

## Code → database call chain

Core API mounts these routes at `/violationsOccurrence` (`routeIndex.js`). The DAL uses `mssql` `.execute`.

| Entry | Method | Stored procedure |
|---|---|---|
| Org dropdown | `getOrganizationData` (`OccurrenceAndViolationSetting.js:43`) → `GetEmployerList` (`ViolationsOccurrenceDAL.js:133`) | `SP_GetEmployerList` |
| Setup Category modules | `getModuleList` (`ViolationMasterCategoryCreation.js:90`) → `GetMasterModuleList` (`ViolationsOccurrenceDAL.js:563`) | `OV_ModuleMasterList` |
| Setup Category dropdown | `getMaterCategoryDropdown` (`ViolationMasterCategoryCreation.js:124`) → `GetMaterCategoryDropdown` (`ViolationsOccurrenceDAL.js:711`) | `OV_SPsCategoryMasterList` |
| Setup Category grid | `getMaterCategoryGridData` (`ViolationMasterCategoryCreation.js:136`) → `GetMaterCategoryGridData` (`ViolationsOccurrenceDAL.js:588`) | `OV_CategorySP_List` |
| Setup Category save | `saveCategoryName` (`ViolationMasterCategoryCreation.js:204`) → `SaveUpdateCategoryMaster` (`ViolationsOccurrenceDAL.js:602`) | `OV_CategorySP_SaveUpdate` |
| Setup Category delete | `deleteCategory` (`ViolationMasterCategoryCreation.js:318`) → `DeleteCategory` (`ViolationsOccurrenceDAL.js:626`) | `OV_CategorySP_Delete` |
| Template tabs | `getTabsList` (`ViolationTemplateMaster.js:148`) → `GetTabsList` (`ViolationsOccurrenceDAL.js:794`) | `OV_Template_CategoryMasterList` |
| Template fields | fields fetch (`ViolationTemplateMaster.js:77`) → `GetTabsWiseFieldsList` (`ViolationsOccurrenceDAL.js:807`) | `OV_Template_FieldsByCategory` |
| Template grid / detail | `getTemplateGridData` (`ViolationTemplateMaster.js:260`) → `GetTemplateGridData` (`ViolationsOccurrenceDAL.js:858`) | `OV_Template_List` |
| Template save | `saveTemplateFields` (`ViolationTemplateMaster.js:464`) → `SaveUpdateTemplateFieldsData` (`ViolationsOccurrenceDAL.js:821`) | `OV_Template_SaveUpdate` |
| Template delete | `deleteTemplateField` (`ViolationTemplateMaster.js:310`) → `DeleteTemplateField` (`ViolationsOccurrenceDAL.js:873`) | `OV_Template_Delete` |
| Setup Condition modules | `getModuleList` (`ViolationConditionConditionOperatorMaster.js:85`) → `GetMasterModuleList` | `OV_ModuleMasterList` |
| Setup Condition grid | `getMasterConditionGridData` (`ViolationConditionConditionOperatorMaster.js:97`) → `GetMasterConditionGridData` (`ViolationsOccurrenceDAL.js:680`) | `OV_ModuleCondition_List` |
| Setup Condition save | `saveCondition` (`ViolationConditionConditionOperatorMaster.js:248`) → `SaveUpdateConditionMaster` (`ViolationsOccurrenceDAL.js:656`) | `OV_ModuleCondition_SaveUpdate` |
| Setup Condition delete | `deleteCategory` (`ViolationConditionConditionOperatorMaster.js:357`) → `DeleteCondition` (`ViolationsOccurrenceDAL.js:694`) | `OV_ModuleCondition_Delete` |
| Condition row dropdowns | `getMaterConditionList` / `getMaterConditionOperatorList` (`ViolationAddRowConditionOperator.js:50` / `:63`) → `GetMasterConditionList` / `GetMaterConditionOperatorList` | `OV_ModuleCondtionMasterList` / `OV_ModuleOperatorMasterList` |
| Activity modules | `getModuleList` (`CreateViolationsActivity.js:132`) → `GetModuleList` (`ViolationsOccurrenceDAL.js:146`) | `OV_ModuleMasterList` |
| Activity categories | `getSpList` (`CreateViolationsActivity.js:159`) → `GetSpList` (`ViolationsOccurrenceDAL.js:160`) | `OV_GetSPsCategory` |
| Activity conditions | `getModuleWiseConditions` (`CreateViolationsActivity.js:102`) → `GetModuleConditions` (`ViolationsOccurrenceDAL.js:174`) | `OV_GetConditionNames` |
| Activity operators | `getConditions` (`RowConditionItem.js:58`) → `GetBasicConditions` (`ViolationsOccurrenceDAL.js:189`) | `OV_GetConditionDetail` |
| Activity grid | `getVODetails` (`CreateViolationsActivity.js:400`) → `GetViolationUserDetails` (`ViolationsOccurrenceDAL.js:424`) | `OV_Activity_Sel` |
| Activity save | save post (`CreateViolationsActivity.js:379`) → `InsUpdViolationOccurrenceDetails` (`ViolationsOccurrenceDAL.js:370`) | `OV_Activity_SaveUpdate` |
| Activity delete | `afterDeleteConfirm` (`CreateViolationsActivity.js:439`) → `DeleteViolationOccurrenceDetails` (`ViolationsOccurrenceDAL.js:405`) | `OV_Activity_Delete` |

## API endpoints

All routes are under Core API `/violationsOccurrence` (`ViolationsOccurrenceRoutes.js`). Controllers pass query or body through to the DAL. There is no WebForms postback for this feature. Types below are the DAL `sql` types, not a validated request model.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/violationsOccurrence/GetEmployerList` | `employeeId` (query, int, required). `@GridId` is not sent | Organisation dropdown | `ViolationsOccurrenceController.js:7` |
| GET | `/violationsOccurrence/GetMasterModuleList` | `employerId` (query, int, required) | Module list for Setup Category and Setup Condition | `:219` |
| GET | `/violationsOccurrence/GetModuleList` | `employeeId` (query, unused by DAL), `employerId` (query, int, required) | Module list for Setup Violation Activity | `:17` |
| GET | `/violationsOccurrence/GetMaterCategoryDropdown` | `employerId`, `moduleId` (query, int, required) | Category master dropdown | `:315` |
| GET | `/violationsOccurrence/GetMaterCategoryGridData` | `employerId` (query, int, required) | Category mapping grid | `:242` |
| POST | `/violationsOccurrence/SaveUpdateCategoryMaster` | body: `OccuranceVialoationSPCategoryID` int, `ModuleID` int, `CategoryId` int, `OccuranceVialoationFieldTemplateID` int, `EmployerID` int, `IsActive` bit, `CreatedBy` int, `UpdatedBy` int | Insert or update a category mapping | `:253` |
| POST | `/violationsOccurrence/DeleteCategory` | body: `OccuranceVialoationSPCategoryID` int, `UpdatedBy` int | Soft-delete a category mapping | `:264` |
| GET | `/violationsOccurrence/GetTabsList` | `employerId` (query, unused by the procedure) | Template tab categories | `:368` |
| GET | `/violationsOccurrence/GetTabsWiseFieldsList` | `tabCategoryID` (query, int, required) | Fields for one tab | `:378` |
| POST | `/violationsOccurrence/GetTemplateGridData` | body: `employerId` int, `OccuranceVialoationFieldTemplateID` int, `Type` varchar | Template list or detail | `:399` |
| POST | `/violationsOccurrence/SaveUpdateTemplateFieldsData` | body: template id int, `TemplateName` varchar, `EmployerID` int, `IsActive` bit, `CreatedBy` int, `UpdatedBy` int, plus TVP `OccuranceVialoationFieldTemplateDetail` (`CategoryID`, `FieldID`) | Save a field template | `:388` |
| POST | `/violationsOccurrence/DeleteTemplateField` | body: `OccuranceVialoationFieldTemplateID` int, `UpdatedBy` int | Soft-delete a template | `:409` |
| GET | `/violationsOccurrence/GetMasterConditionGridData` | `employerId` (query, int, required) | Condition grid | `:295` |
| POST | `/violationsOccurrence/SaveUpdateConditionMaster` | body: `ModuleConditionId` int, `ModuleID` int, `ConditionID` int, `ConditionOperatorIDs` varchar, `EmployerID` int, `IsActive` bit, `CreatedBy` int, `UpdatedBy` int | Save a module condition and its operators | `:284` |
| POST | `/violationsOccurrence/DeleteCondition` | body: `ModuleConditionId` int, `UpdatedBy` int (bound as `ModifiedBy`) | Soft-delete a condition and its operator rows | `:305` |
| GET | `/violationsOccurrence/GetMasterConditionList` | `employerId` (query, unused by the procedure) | Condition name master | `:274` |
| GET | `/violationsOccurrence/GetMaterConditionOperatorList` | `employerId` (query, unused by the procedure) | Operator name master | `:327` |
| GET | `/violationsOccurrence/GetSpList` | `moduleId`, `employerId` (query, int, required) | Activity category dropdown | `:28` |
| GET | `/violationsOccurrence/GetModuleConditions` | `moduleId`, `employerId` (query, int, required) | Activity condition names | `:38` |
| GET | `/violationsOccurrence/GetBasicConditions` | `moduleConditionId` (query, int, required) | Operators for one condition | `:48` |
| GET | `/violationsOccurrence/GetViolationUserDetails` | `employerId` (query, int, required) | Activity grid | `:164` |
| POST | `/violationsOccurrence/InsUpdViolationOccurrenceDetails` | body: `VOActivityId` int, `VOModuleId` int, `ActivityName` varchar, `ActivityDescription` varchar, `SPId` int, `EffectiveDate` datetime, `EmployerId` int, `CreatedBy` int, `ModifiedBy` int, `ActivityEnable` bit, plus TVP `ModuleConditions` | Save an activity. `IsActivityActive` is sent by the UI and is not bound | `:144` |
| POST | `/violationsOccurrence/DeleteViolationOccurrenceDetails` | body: `VOActivityId` int, `EmployerId` int, `ModifiedBy` int | Soft-delete an activity master | `:154` |

`InsUpdViolationOccurrenceDetails` and `DeleteViolationOccurrenceDetails` are registered without the `Authorize` middleware used by the other routes on this router.

## Stored procedures & tables involved

`OV_Tab_List` exists in the database and is not called by `ViolationsOccurrenceDAL`. `OV_GetAllSPs` and `OV_ModuleConditionDetail_List` / `_SaveUpdate` / `_Delete` are called only from code that the setup host does not mount. None of the procedures in the table below call another procedure.

| Object | File | Purpose |
|---|---|---|
| `SP_GetEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerList.sql` | Employers under the employee’s root employer. Also reads `TEmployee` and, when `@GridId` is supplied, `TRRS_GRID_CONFIG` |
| `OV_ModuleMasterList` | `…/OV_ModuleMasterList.sql` | Licensed modules that have a category master |
| `OV_SPsCategoryMasterList` | `…/OV_SPsCategoryMasterList.sql` | Category master dropdown |
| `OV_CategorySP_List` | `…/OV_CategorySP_List.sql` | Employer category mappings and `CanDelete` |
| `OV_CategorySP_SaveUpdate` | `…/OV_CategorySP_SaveUpdate.sql` | Insert or update a category mapping |
| `OV_CategorySP_Delete` | `…/OV_CategorySP_Delete.sql` | Set `OccuranceVialoationSPCategory.IsActive` to 0 |
| `OV_Template_CategoryMasterList` | `…/OV_Template_CategoryMasterList.sql` | Template tab list from `OccuranceVialoationCategory` |
| `OV_Template_FieldsByCategory` | `…/OV_Template_FieldsByCategory.sql` | Fields for a tab from `OccuranceVialoationCategoryFields` |
| `OV_Template_List` | `…/OV_Template_List.sql` | Template list or detail |
| `OV_Template_SaveUpdate` | `…/OV_Template_SaveUpdate.sql` | Insert or update a template and replace field details from `UDT_OccuranceVialoationFieldTemplateDetail` |
| `OV_Template_Delete` | `…/OV_Template_Delete.sql` | Set `OccuranceVialoationFieldTemplate.Active` to 0 |
| `OV_ModuleCondition_List` | `…/OV_ModuleCondition_List.sql` | Condition grid with operators and `CanDelete` |
| `OV_ModuleCondition_SaveUpdate` | `…/OV_ModuleCondition_SaveUpdate.sql` | Insert or update a condition, deactivate prior operator rows, insert operators from a CSV |
| `OV_ModuleCondition_Delete` | `…/OV_ModuleCondition_Delete.sql` | Set the condition and its detail rows inactive |
| `OV_ModuleCondtionMasterList` | `…/OV_ModuleCondtionMasterList.sql` | Condition name master (spelling `Condtion`) |
| `OV_ModuleOperatorMasterList` | `…/OV_ModuleOperatorMasterList.sql` | Operator name master |
| `OV_GetSPsCategory` | `…/OV_GetSPsCategory.sql` | Active categories for a module and employer |
| `OV_GetConditionNames` | `…/OV_GetConditionNames.sql` | Active conditions for a module and employer |
| `OV_GetConditionDetail` | `…/OV_GetConditionDetail.sql` | Operators for one module condition |
| `OV_Activity_Sel` | `…/OV_Activity_Sel.sql` | Flat activity and detail rows for the grid |
| `OV_Activity_SaveUpdate` | `…/OV_Activity_SaveUpdate.sql` | Insert or update the activity master, then delete and reinsert details from `UDT_OccuranceVialoationActivityDetail` |
| `OV_Activity_Delete` | `…/OV_Activity_Delete.sql` | Set `OccuranceVialoationActivityMaster.IsActive` to 0. Detail rows are left as they are |

Main tables: `OccuranceVialoationSPCategory`, `OccuranceVialoationSPsCategoryMaster`, `OccuranceVialoationFieldTemplate`, `OccuranceVialoationFieldTemplateDetail`, `OccuranceVialoationCategory`, `OccuranceVialoationCategoryFields`, `OccuranceVialoationModuleCondition`, `OccuranceVialoationModuleConditionDetail`, `OccuranceVialoationConditionMaster`, `OccuranceVialoationConditionOperatorMaster`, `OccuranceVialoationActivityMaster`, `OccuranceVialoationActivityDetail`, plus `TEmployerDetails`, `TEmployee`, `THrmsModules`, `TEmployerModule`, and `TRRS_GRID_CONFIG`.

Table blurbs: `content/llm-wiki/reference/tables/hrms.md` (Backstage mirror). No domain page covers the procedures.

## Table relationships

`HRMS-DATABASE/HRMS/TABLES/OccuranceVialoation*.sql` declares primary keys on several of these tables and no `FOREIGN KEY` constraints. The lines below are the join columns used by the setup procedures.

```mermaid
erDiagram
  TEmployerDetails ||--o{ TEmployee : "Employerid (no FK declared)"
  TEmployerDetails ||--o{ OccuranceVialoationSPCategory : "EmployerID (no FK declared)"
  THrmsModules ||--o{ TEmployerModule : "ModuleId (no FK declared)"
  THrmsModules ||--o{ OccuranceVialoationSPsCategoryMaster : "ModuleId (no FK declared)"
  THrmsModules ||--o{ OccuranceVialoationSPCategory : "ModuleID (no FK declared)"
  OccuranceVialoationSPsCategoryMaster ||--o{ OccuranceVialoationSPCategory : "OccuranceVialoationSPsCategoryMasterID (no FK declared)"
  OccuranceVialoationFieldTemplate ||--o{ OccuranceVialoationSPCategory : "OccuranceVialoationFieldTemplateID (no FK declared)"
  OccuranceVialoationFieldTemplate ||--o{ OccuranceVialoationFieldTemplateDetail : "OccuranceVialoationFieldTemplateID (no FK declared)"
  OccuranceVialoationCategory ||--o{ OccuranceVialoationFieldTemplateDetail : "CategoryID (no FK declared)"
  OccuranceVialoationCategory ||--o{ OccuranceVialoationCategoryFields : "CategoryID (no FK declared)"
  THrmsModules ||--o{ OccuranceVialoationModuleCondition : "ModuleId (no FK declared)"
  OccuranceVialoationConditionMaster ||--o{ OccuranceVialoationModuleCondition : "ConditionID (no FK declared)"
  OccuranceVialoationModuleCondition ||--o{ OccuranceVialoationModuleConditionDetail : "ModuleConditionId (no FK declared)"
  OccuranceVialoationConditionOperatorMaster ||--o{ OccuranceVialoationModuleConditionDetail : "ConditionOperatorID (no FK declared)"
  OccuranceVialoationSPCategory ||--o{ OccuranceVialoationActivityMaster : "OccuranceVialoationSPCategoryID (no FK declared)"
  OccuranceVialoationActivityMaster ||--o{ OccuranceVialoationActivityDetail : "OccuranceVialoationActivityMasterID (no FK declared)"
  OccuranceVialoationModuleCondition ||--o{ OccuranceVialoationActivityDetail : "ConditionID (no FK declared)"
```

## Known gaps

- No SystemModel-2 workflow page. `d:\TDG HRMS DB` has no `llm-wiki` folder. The Backstage table catalog has blurbs only.
- Table and column names use the misspelling `OccuranceVialoation` in the database and the API.
- `OccurrenceAndViolationSetting.getOrganizationData` calls `setOrganizations(data)` and then `setOrganizations(tempData)`. `tempData` is not defined in that function.
- `POST /InsUpdViolationOccurrenceDetails` and `POST /DeleteViolationOccurrenceDetails` omit `Authorize`.
- Both Delete columns in `CreateViolationsActivity.js` are commented out, so `OV_Activity_Delete` is reachable from `afterDeleteConfirm` and is not shown as a grid action. `OV_Activity_Delete` does not update `OccuranceVialoationActivityDetail`.
- The activity save payload includes `IsActivityActive`. The DAL binds `@IsActive` from `ActivityEnable` only.
- Template save sets `CreatedBy` and `UpdatedBy` from `employerId` (`ViolationTemplateMaster.js:481`).
- `ViolationConditionMaster.js` and `ViolationConditionOperatorMaster.js` are not imported by the setup host. They target `OV_ModuleConditionDetail_List`, `OV_ModuleConditionDetail_SaveUpdate`, and `OV_ModuleConditionDetail_Delete`, and those three scripts are not in `HRMS-DATABASE`.
- Commented `getMaterSpList` would call `OV_GetAllSPs`. That path is not live on Setup Category.
- `GetModuleList` receives `employeeId`, and the DAL `UserId` input is commented out.
- `OV_Tab_List` returns the setup tab names and is not called by the DAL.
- Category and condition delete run only when `CanDelete` is truthy. Otherwise the UI toasts that the row is active. The grid maps `CanDelete == 0` to status Active.
- `TDataCatalog` maps `OccuranceVialoationFieldTemplateDetail.CategoryID` to `TPMSCategoryMaster.CategoryId`. `OV_Template_List` joins `OccuranceVialoationCategory`.
- Employee-facing scoring (`OV_Rule_MasterSP`, the card procedures, and the mock `GetMyViolationData`) is outside this setup page.
- `OV_ModuleMasterList.sql` begins with `USE [HRM-CL-Prod]`.

## Reference

Confidence is medium. The React → Core API → `OV_*` chain for the three live tabs is verified in source. There is no canonical domain wiki, the organisation dropdown overwrites its result with an undefined variable, and several DAL methods point at procedures the setup host does not mount.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/SetupViolationsOccurrences.aspx`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/SetupViolationsOccurrences.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Violations&Occurrence/OccurrenceAndViolationSetting.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Violations&Occurrence/ViolationMasterCategoryCreation.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Violations&Occurrence/ViolationTemplateMaster.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Violations&Occurrence/ViolationConditionConditionOperatorMaster.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Violations&Occurrence/ViolationAddRowConditionOperator.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Violations&Occurrence/CreateViolationsActivity.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Violations&Occurrence/RowConditionItem.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/ViolationsOccurrenceRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/ViolationsOccurrenceController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/ViolationsOccurrenceDAL.js`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (menu node `Setup Violations & Occurrence`, value 415, under Admin Configuration)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/OV_*.sql` for the category, condition, template, activity, and lookup procedures listed above
- `HRMS-DATABASE/HRMS/TABLES/OccuranceVialoation*.sql`
- `HRMS-DATABASE/HRMS/UDT/UDT_OccuranceVialoationActivityDetail.sql`
- `HRMS-DATABASE/HRMS/UDT/UDT_OccuranceVialoationFieldTemplateDetail.sql`
- No `llm-wiki` domain page in the database repo. Table blurbs only: `apps/backstage/content/llm-wiki/reference/tables/hrms.md`
