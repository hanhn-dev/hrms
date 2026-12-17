---
confidence: high
last-analyzed: 2026-12-16
menu: Performance Assessment
submenu: Create Goal Period
---

# Create Goal Period

## Overview

An HR performance administrator opens **Performance Assessment → Create Goal Period** (menu id **622**, `NavigateURL` `~/HRM/PMS_React/CreateGoalPeriod.aspx`). On DEV, `TMenuDetails` for employer **0** (the product template) and **172** employer rows use that name. **46** employer rows still store the older label **Create Goal Setting** for the same menu id and the same URL. The page hosts the PMS React bundle and mounts the `CreateGoalPeriod` SPA: a status filter, a grid titled **List of Goal Setting**, and a five-step wizard (Goal Setting → Form Mapping → Additional Components → Employee Mapping → Initiate Goal).

They filter the grid by Pending, Initiated, Closed, Freezed, or Unfreezed, open **Mapped Employees**, edit a wizard step (blocked once Closed), **Reassign** a manager, run **Form Closure**, or **Delete** (blocked once Initiated or Closed). **Create Goal Period** starts the wizard. Step 1 saves the period name, dates, reviewer levels, and review-frequency grid into `TPMSEmployeeGoalSetting` and related rows. Later steps map a form by category, designation, role, or business unit, add optional form components, assign employees, and **Initiate** so those people get live goal forms, homepage notifications, workflow routing, and email park rows. The grid status moves from Pending toward Initiated, and Form Closure can close a frequency.

**Who is involved:**

- **PMS / HR admin** — creates and manages goal periods on this menu leaf. The same wizard step components are also embedded under **Admin Configuration → Performance Management** (Goal Settings tab). That host is a different menu page.
- **Employee / manager** — not users of this screen. After initiate they work forms under Goal Setting / Employee Assessments.
- **Legacy WebForms** — `HRM/PerformanceAssessment/CreateGoalPeriod.aspx` and `ucCreateGoalPeriod` are still in SourceCode. The live menu URL is the React aspx.

There is no SystemModel-2 workflow page and no llm-wiki domain lifecycle for this leaf. Table blurbs for `TPMS*` objects are in `llm-wiki/reference/tables/hrms.md`. Sibling menu items (Create Assessment Cycle, Goal Setting, Employee Assessments) share Core API `/performanceAssessment` but are separate guides.

## Workflow

```mermaid
flowchart TD
  Nav["Performance Assessment / Create Goal Period"] --> Page["CreateGoalPeriod.aspx"]
  Page --> SPA["CreateGoalPeriod SPA"]
  SPA --> List["GET GetGoalSettingList"]
  List --> ListSP["SP_AdminPMS_GetAllGoalSettingDetails"]
  ListSP --> GS[("TPMSEmployeeGoalSetting")]
  SPA -->|"Create / Edit wizard"| W1["GoalSettingStep"]
  W1 -->|"Save"| InsAPI["POST InsertGoalSetting"]
  InsAPI --> InsSP["Sp_AdminPMS_InsEmployeeGoalSetting"]
  InsSP --> GS
  InsSP --> RF[("TPMS_GoalSettingReviewFrequency")]
  InsSP --> RL[("TPMSEmployeeGoalSettingReviewLevel")]
  InsSP --> NJ[("TPMSGoalSettingIncludeNewJoinees")]
  W1 --> W2["FormMappingStep"]
  W2 -->|"Save category mapping"| MapAPI["POST SaveCategoryDesgMapping"]
  MapAPI --> MapSP["Sp_AdminPMS_InsCategoryDesMapping"]
  MapSP --> Cat[("TPMSCategoryDesignationMapping")]
  W2 --> W3["AdditionalComponentsStep"]
  W3 -->|"Save component"| CompAPI["POST SaveGoalSettingComponent"]
  CompAPI --> CompSP["SP_AdminPMS_InsEmployeeGoalFormComponents"]
  CompSP --> Comp[("TPMSEmployeeGoalFormComponents")]
  W3 --> W4["EmployeeMappingStep"]
  W4 -->|"Assign"| EmpAPI["POST AssignEmployeeToGoalPeriod"]
  EmpAPI --> EmpSP["SP_AdminPMS_InsEmpGoalSettingMapping"]
  EmpSP --> MapTbl[("TPMSEmployeeGoalMapping")]
  W4 --> W5["InitiateGoalStep"]
  W5 -->|"Submit"| InitAPI["POST InitiateGoalPeriod"]
  InitAPI --> InitSP["SP_AdminPMS_UpdGoalInitiate"]
  InitSP --> MapTbl
  InitSP --> RF
  SPA -->|"Delete"| DelAPI["POST DeleteGoalSetting"]
  DelAPI --> DelSP["Sp_AdminPMS_DelGoalSettingDetails"]
  SPA -->|"Reassign"| ReAPI["POST AddReassignGoal"]
  ReAPI --> ReSP["SP_AdminPMS_UpdReassignGoalManager"]
  SPA -->|"Form Closure"| CloseAPI["POST CloseEmployeeCycleForm / ForceCloseEmployeeCycleList"]
  CloseAPI --> CloseSP["SP_AdminPMS_CloseAppraisalCycle / SP_AdminPMS_ForceClosedAppStatus"]
```

## Request journey

The request that **creates** the period is **Save** on wizard step Goal Setting. **Initiate Goal** is a second write that flips mapped employees live. Delete is a separate list action by the same admin.

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as CreateGoalPeriod.aspx
  participant App as Core API performanceAssessment
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin opens Create Goal Period and creates a period
  Admin->>UI: open Performance Assessment Create Goal Period
  UI->>App: GET /performanceAssessment/GetGoalSettingList
  App->>SP: SP_AdminPMS_GetAllGoalSettingDetails
  SP->>DB: SELECT goal periods for employer
  DB-->>UI: List of Goal Setting
  alt admin saves Goal Setting step
    Admin->>UI: Create Goal Period then dates reviewers frequencies then Save
    UI->>App: POST /performanceAssessment/InsertGoalSetting
    App->>SP: Sp_AdminPMS_InsEmployeeGoalSetting
    SP->>DB: INSERT or UPDATE TPMSEmployeeGoalSetting and related rows
    Note over Admin,DB: End - period on the list as Pending with review frequencies
  else admin initiates mapped employees
    Admin->>UI: Initiate Goal then Submit
    UI->>App: POST /performanceAssessment/InitiateGoalPeriod
    App->>SP: SP_AdminPMS_UpdGoalInitiate
    SP->>DB: UPDATE mapping GoalStatus and review-frequency status
    SP->>DB: notifications workflow email park rows
    Note over Admin,DB: End - Goal Status Initiated for that period
  else admin deletes a non-initiated period
    Admin->>UI: Delete then confirm
    UI->>App: POST /performanceAssessment/DeleteGoalSetting
    App->>SP: Sp_AdminPMS_DelGoalSettingDetails
    SP->>DB: remove goal-setting details for that id
    Note over Admin,DB: End - period gone from the grid
  end
```

## Entry points

> Live shell is `HRM/PMS_React/CreateGoalPeriod.aspx` (`CreateGoalPeriod_React`). `Page_Load` only logs activity `PMSCreateGoalPeriod` (487) and stamps `hdnCreateGoalPeriodEmpId` / `hdnCreateGoalPeriodEmployerId` from session. Client route `RouteConstants.CREATE_GOAL_PERIOD` maps to `Areas/CreateGoalPeriod/Containers/CreateGoalPeriod`. Product menu name on `TMenuDetails` employer 0 is **Create Goal Period**. Legacy WebForms `HRM/PerformanceAssessment/CreateGoalPeriod.aspx` remains in SourceCode and is not the menu URL. The same wizard steps are reused inside Performance Master Setup — document that host under Admin Configuration → Performance Management, not here. `docs/SystemModels/SystemModel-2` has no workflow page for this leaf (only a 360 Feedback ADR).

| UI page / route | Purpose |
|---|---|
| `/HRM/PMS_React/CreateGoalPeriod.aspx` | Live **Performance Assessment → Create Goal Period** shell. List, wizard, mapped-employees / reassign / form-closure dialogs. |
| `/HRM/PerformanceAssessment/CreateGoalPeriod.aspx` | Legacy WebForms host + `ucCreateGoalPeriod`. Not the current menu URL. |

## Code → database call chain

No WebForms postback DAL on the React page. All data goes through Core Node `/performanceAssessment` (`routeIndex.js` mounts `performanceAssessmentRoutes.js`, `Authorize` on each route) → `performanceAssessmentDAL.js` (`mssql` `.execute`). Where the controller or DAL class defines the same method twice, the **later** definition is the one Node runs. Citations below are those live definitions.

| Entry point | DAL method (`file:line`) | Stored procedure |
|---|---|---|
| List load / refresh | `GetGoalSettingList` (`performanceAssessmentDAL.js:3804`) via `performanceAssessmentController.js:2394` | `SP_AdminPMS_GetAllGoalSettingDetails` |
| Delete Goal Period | `DeleteGoalSetting` (`performanceAssessmentDAL.js:3835`) via controller `:2414` | `Sp_AdminPMS_DelGoalSettingDetails` |
| Mapped Employees popup | `GetGoalPeriodMappedEmployees` (`performanceAssessmentDAL.js:3849`) via `:2424` | `Sp_ADMINPMS_GetEmployeeDetailsByGoalID` |
| Remove mapped employee | `DeleteEmployeeFromGoalSetting` (`performanceAssessmentDAL.js:3882`) via `:2458` | `Sp_AdminPMS_DelEmployeeGoalMapping` |
| Wizard step 1 Save | `InsertGoalSetting` (`performanceAssessmentDAL.js:4385`) via `:2469` | Inline `SELECT COUNT` on `TPMSEmployeeGoalSetting` for a duplicate name, then `Sp_AdminPMS_InsEmployeeGoalSetting` |
| Goal Setting config / reviewers | `GetPMSConfiguration` (`:2147` / controller `:1711`), `GetReviewerTypesForGoal` (`:2479` / `:1863`), `GetReviewFrequenciesPerCycleId` (`:5976` / `:2811`) | `Sp_AdminPMS_GetConfigurationValues`, `Sp_AdminPMS_GetGoalSettingReviewLevel`, `SP_AdminPMS_GetReviewFrequenciesPerCycleId` |
| Form Mapping dropdowns / templates | `GetGoalPeriodListForMapping` (`:4466` / `:2479`), `GetGoalFormTemplates` (`:4477` / `:2482`), `GetDesignationsForFormMapping` (`:6347` / `:2921`), `GetAssignedEmpRoles` (`:6359` / `:2930`), `GetBusinessUnitByOrgEmployeeId` (`:1876` / `:1567`), `GetAllCategoryDesgMappings` (`:6335` / `:2488`) | `Sp_AdminPMS_GetEmployeeGoals`, `SP_PMS_GetGoalFormTemplates`, `Sp_AdminPMS_GetAllDesignationsForMapping`, `SP_GetAssignedEmployeeRoles`, `SP_PMS_GetBusinessUnitByOrg_EmployeeId`, `Sp_AdminPMS_GetAllCategoryDesMapping` |
| Form Mapping save / update / delete / exists | `SaveCategoryDesgMapping` (`:6416` / controller `:2972`), `UpdateCategoryDesgMapping` (`:6441` / `:2982`), `DeleteCategoryDesignationMapping` (`:6468` / `:2992`), `IsDesignationMappingExists` (`:6484` / `:3003`), category get helpers (`:6371`, `:6386`, `:6401`) | `Sp_AdminPMS_InsCategoryDesMapping`, `Sp_AdminPMS_UpdCategoryDesMapping`, `Sp_AdminPMS_DelCategoryDesMapping`, `Sp_PMS_GetGoalFormMappingExists` when appraisal cycle id is 0 (otherwise `Sp_AdminPMS_GetDesignationMappingExists`), `Sp_AdminPMS_GetCategoryDesMapping` / `GetCategoryRoleMapping` / `GetCategoryBUMapping` |
| Additional Components | `GetReviewFrequenciesForGoal` (`:4559` / `:2496`), `GetGoalSettingComponents` (`:4585` / `:2502`), `SaveGoalSettingComponent` (`:4598`) / `UpdateGoalSettingComponent` (`:3739`) via controller `:2505`, `DeleteGoalSettingComponent` (`:4628` / `:2530`) | `Sp_AdminPMS_GetReviewFrequencies`, `SP_AdminPMS_GetEmployeeGoalFormComponents`, `SP_AdminPMS_InsEmployeeGoalFormComponents` / `SP_AdminPMS_UpdEmployeeGoalFormComponents`, `SP_AdminPMS_DelEmployeeGoalFormComponents` |
| Employee Mapping search / assign | `EmployeeSearch` (`:5994` / `:2838`), `GetEmploymentTypeListForMapping` (`:4490` / `:2822`), `GetLocationListByEmployee` (`:4501` / `:2830`), `GetAllDesignationsForMapping` (`:4513` / `:2485`), `AssignEmployeeToGoalPeriod` (`:3865` / `:2435`) | `SP_AdminPMS_EmployeeSearch`, `SP_CM_GetEmploymentTypeList`, `SP_AdminWM_GetLocationByOrg_EmployeeId`, `Sp_AdminPMS_GetAllDesignationsForMapping`, `SP_AdminPMS_InsEmpGoalSettingMapping` |
| Initiate Goal | `GetEmpAssignedGoalMappingInit` (`:4654` / `:2535`), `GetGoalPeriodAssignedEmployees` (`:4665` / `:2549`), `InitiateGoalPeriod` (`:4681` / `:2541`) | `Sp_AdminPMS_GetEmpAssignedGoalMappingInit`, `Sp_AdminPMS_GetEmployeeGoalMapping`, `SP_AdminPMS_UpdGoalInitiate` |
| Reassign dialog | `GetReviewFrequencies` (`:2523` / `:1890`), `GetEmployeeListByOrganization` (`:4203` / `:2661`), `SearchEmpByGoalPeriod` (`:4265` / `:2706`), `AddReassignGoal` (`:4280` / `:2717`) | `Sp_AdminPMS_GetReviewFrequencies`, `SP_AdminEMP_GetEmpListByOrg`, `SP_AdminPMS_SrchEmpByGoalPeriod`, `SP_AdminPMS_UpdReassignGoalManager` |
| Form Closure dialog | `GetInitiateAppraisalCycleDetails` (`:4299` / `:2729`), `GetPendingCycleEmpDetails` (`:4315` / `:2740`), `CloseEmployeeCycleForm` (`:4332` / `:2758`), `ForceCloseEmployeeCycleList` (`:4348` / `:2792`) | `Sp_AdminPMS_GetAppraisalCycleDet`, `Sp_AdminPMS_GetPendingAppList`, `SP_AdminPMS_CloseAppraisalCycle`, `SP_AdminPMS_ForceClosedAppStatus` |

Nested (one level) from the main write procedures: `SP_AdminPMS_InsEmpGoalSettingMapping`, `SP_AdminPMS_UpdGoalInitiate`, and `SP_AdminPMS_UpdReassignGoalManager` call `Sp_InsHomePageNotificationCnts` and `USP_WorkFlow_Routing_Levels`. Mapping also calls `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle`. `SP_AdminPMS_ForceClosedAppStatus` calls `Sp_InsHomePageNotificationCnts`.

`Sp_AdminPMS_InsEmployeeGoalSetting` inserts or updates `TPMSEmployeeGoalSetting`, replaces `TPMSEmployeeGoalSettingReviewLevel`, and writes `TPMS_GoalSettingReviewFrequency` and `TPMSGoalSettingIncludeNewJoinees`. `Sp_AdminPMS_InsCategoryDesMapping` inserts `TPMSCategoryDesignationMapping` plus `TPMSDesignationMappingForDesignation`, `TPMSDesignationMappingForRole`, `TPMSDesignationMappingForBU`, `TPMSEmployeeGoalSettingTemplate`, and `TPMSEmployeeGoalSettingDetails`. `SP_AdminPMS_UpdGoalInitiate` sets `TPMSEmployeeGoalMapping.IsInitiated` / `GoalStatus = 'Initiated'` and `TPMS_GoalSettingReviewFrequency.status = 'Initiated'`, and inserts `TEmailNotification`, `TRequestWorkflows`, and `TPMS_ParkWhatsAppAssessmentMapping`.

## API endpoints

React calls Core API under `/performanceAssessment`. Routes use `Authorize`. There is no aspx postback for list or wizard data on the React host. Responses are `res.status(200).json(...)` of the DAL recordset (or a small wrapper such as `{ isDeleted }`). They are not wrapped in `ActionResult`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/performanceAssessment/GetGoalSettingList` | query `employerId` (required), `goalSettingId` (optional, 0 = all) | List / single period | controller `:2394` |
| `POST` | `/performanceAssessment/DeleteGoalSetting` | body `goalSettingId` | Delete period | `:2414` |
| `GET` | `/performanceAssessment/GetGoalPeriodMappedEmployees` | query `goalSettingId`, `employerId`, `employeeId` | Mapped Employees popup | `:2424` |
| `POST` | `/performanceAssessment/DeleteEmployeeFromGoalSetting` | body `goalSettingId`, `employeeIds` (comma list) | Unmap employees | `:2458` |
| `POST` | `/performanceAssessment/InsertGoalSetting` | body `goalSettingId`, `goalPeriodName`, `startDate`, `endDate`, `validTillDate`, `employerId`, `createdBy`, `reviewerLevel`, `goalType`, `reviewFrequencyType`, `reviewers`, `dtReviewers`, `reviewFrequencies`, new-joinee day counts and exclude flags | Create / update period | `:2469`; payload built in `GoalSettingStep.js` |
| `POST` | `/performanceAssessment/AssignEmployeeToGoalPeriod` | body `goalSettingId`, `employerId`, `employeeIds`, `createdBy`; optional `includeFollowUp`, `cycleName` | Employee Mapping assign | `:2435` |
| `POST` | `/performanceAssessment/InitiateGoalPeriod` | body `goalSettingId` (or `GoalSettingId`), `employeeList` (or `EmployeeList` / `EmployeeId`) | Initiate | `:2541` |
| `POST` | `/performanceAssessment/SaveGoalSettingComponent` | body component (or nested `component`); `transId` > 0 updates | Additional Components save | `:2505` (later export; earlier `:2327` is overwritten) |
| `POST` | `/performanceAssessment/DeleteGoalSettingComponent` | body `goalSettingId`, `employerId`, `transId`, `modifiedBy` | Delete component | `:2530` |
| `POST` | `/performanceAssessment/SaveCategoryDesgMapping` | body mapping fields or nested `mapping`, plus `formType` | Form Mapping insert | `:2972` (later export) |
| `POST` | `/performanceAssessment/UpdateCategoryDesgMapping` | body mapping fields or nested `mapping`, plus `formType` | Form Mapping update | `:2982` |
| `POST` | `/performanceAssessment/DeleteCategoryDesignationMapping` | body `categoryId`, `employerId`, `appraisalCycleId`, `goalSettingId` | Form Mapping delete | `:2992` |
| `GET` or `POST` | `/performanceAssessment/IsDesignationMappingExists` | `categoryId`, `employerId`, `appraisalCycleId`, `designationIds`, `roleIds`, `businessUnitIds`, `goalSettingId`, `employeeId` | Duplicate mapping check. SPA posts. Goal path (cycle id 0) calls `Sp_PMS_GetGoalFormMappingExists` | `:3003` |
| `POST` | `/performanceAssessment/AddReassignGoal` | body `mappingDetailsDetails`, `newManagerId`, `createdBy` | Reassign | `:2717` |
| `POST` | `/performanceAssessment/CloseEmployeeCycleForm` | body `cycleId`, `employeeId`, `isAppraisalType` (defaults true if omitted), `reviewFrequencyId` | Soft close | `:2758` |
| `POST` | `/performanceAssessment/ForceCloseEmployeeCycleList` | body `employeeIds` (array or string), cycle, comments, updatedBy, `isAppraisalType`, `reviewFrequencyId` | Force close | `:2792` |
| `GET` | supporting lookups | query ids as in `apiURLConstants.js` | Config, frequencies, templates, search, BU, roles, designations, pending list | controllers listed in the call-chain table |

`POST /performanceAssessment/UpdateGoalSettingFreeze` (`goalSettingId`, `reviewFrequencyId` → `SP_AdminPMS_UpdGoalFreeze`) is registered. The Create Goal Period SPA does not call it. The grid only filters statuses named Freezed and Unfreezed.

## Stored procedures & tables involved

> Primary tables are **`TPMSEmployeeGoalSetting`**, **`TPMS_GoalSettingReviewFrequency`**, **`TPMSEmployeeGoalSettingReviewLevel`**, **`TPMSGoalSettingIncludeNewJoinees`**, **`TPMSEmployeeGoalMapping`**, form-mapping **`TPMSCategoryDesignationMapping`** (plus designation / role / BU satellites, template, and details), and **`TPMSEmployeeGoalFormComponents`**. DDL for the goal header, mapping, and review-frequency tables declares **no FKs** between them. `TPMSEmployeeGoalFormComponents.Employerid` is a declared FK to `TEmployerDetails`. Initiate and mapping also touch notification, workflow, and email park tables via nested procedures. No llm-wiki domain page covers this leaf. Table one-liners are in `llm-wiki/reference/tables/hrms.md`.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TPMSEmployeeGoalSetting` | `HRMS-DATABASE/HRMS/TABLES/TPMSEmployeeGoalSetting.sql` | Goal period header (`GoalSettingId`, name, dates, freeze, `GoalType`) | `llm-wiki/reference/tables/hrms.md` |
| `TPMS_GoalSettingReviewFrequency` | `HRMS-DATABASE/HRMS/TABLES/TPMS_GoalSettingReviewFrequency.sql` | Per-period frequency rows and `status` (Pending / Initiated) | `llm-wiki/reference/tables/hrms.md` |
| `TPMSEmployeeGoalSettingReviewLevel` | `HRMS-DATABASE/HRMS/TABLES/TPMSEmployeeGoalSettingReviewLevel.sql` | Reviewer-type labels L1–L5 for the period | `llm-wiki/reference/tables/hrms.md` |
| `TPMSGoalSettingIncludeNewJoinees` | `HRMS-DATABASE/HRMS/TABLES/` (written by `Sp_AdminPMS_InsEmployeeGoalSetting`) | New-joinee day offsets for the period | `llm-wiki/reference/tables/hrms.md` |
| `TPMSEmployeeGoalMapping` | `HRMS-DATABASE/HRMS/TABLES/TPMSEmployeeGoalMapping.sql` | Employee ↔ period mapping, initiate flags, `GoalStatus` | `llm-wiki/reference/tables/hrms.md` |
| `TPMSCategoryDesignationMapping` | `HRMS-DATABASE/HRMS/TABLES/TPMSCategoryDesignationMapping.sql` | Form Mapping category header | `llm-wiki/reference/tables/hrms.md` |
| `TPMSDesignationMappingForDesignation` / `ForRole` / `ForBU` | `HRMS-DATABASE/HRMS/TABLES/` | Form Mapping satellites | `llm-wiki/reference/tables/hrms.md` |
| `TPMSEmployeeGoalSettingTemplate` / `TPMSEmployeeGoalSettingDetails` | `HRMS-DATABASE/HRMS/TABLES/` | Form template and optional fields written with category mapping | `llm-wiki/reference/tables/hrms.md` |
| `TPMSEmployeeGoalFormComponents` | `HRMS-DATABASE/HRMS/TABLES/TPMSEmployeeGoalFormComponents.sql` | Additional Components; FK to `TEmployerDetails` | `llm-wiki/reference/tables/hrms.md` |
| `SP_AdminPMS_GetAllGoalSettingDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | List grid | `llm-wiki/reference/tables/hrms.md` |
| `Sp_AdminPMS_InsEmployeeGoalSetting` | same | Insert / update period | `llm-wiki/reference/tables/hrms.md` |
| `Sp_AdminPMS_DelGoalSettingDetails` | same | Delete period | `llm-wiki/reference/tables/hrms.md` |
| `SP_AdminPMS_InsEmpGoalSettingMapping` | same | Assign employees (nested notify / workflow) | `llm-wiki/reference/tables/hrms.md` |
| `SP_AdminPMS_UpdGoalInitiate` | same | Initiate period | `llm-wiki/reference/tables/hrms.md` |
| `Sp_AdminPMS_InsCategoryDesMapping` / Upd / Del | same | Form Mapping writes | `llm-wiki/reference/tables/hrms.md` |
| `Sp_PMS_GetGoalFormMappingExists` | same | Goal-path duplicate mapping check | `llm-wiki/reference/tables/hrms.md` |
| `SP_AdminPMS_InsEmployeeGoalFormComponents` / Upd / Del | same | Additional Components | `llm-wiki/reference/tables/hrms.md` |
| `SP_AdminPMS_UpdReassignGoalManager` | same | Reassign | `llm-wiki/reference/tables/hrms.md` |
| `SP_AdminPMS_CloseAppraisalCycle` / `SP_AdminPMS_ForceClosedAppStatus` | same | Form Closure (goal uses `reviewFrequencyId` / `IsAppraisalType`) | `llm-wiki/reference/tables/hrms.md` |
| Nested `Sp_InsHomePageNotificationCnts`, `USP_WorkFlow_Routing_Levels`, `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` | `STOREPROCEDURE` | Notify / route after map, initiate, reassign, force-close | `llm-wiki/reference/tables/hrms.md` |

## Table relationships

Declared FKs on the goal header, mapping, and frequency tables are absent. Edges below are the join keys the live procedures use. `TPMSEmployeeGoalFormComponents.Employerid` is the one declared FK in this set.

```mermaid
erDiagram
  TPMSEmployeeGoalSetting ||--o{ TPMS_GoalSettingReviewFrequency : "GoalSettingId (no FK declared)"
  TPMSEmployeeGoalSetting ||--o{ TPMSEmployeeGoalSettingReviewLevel : "GoalSettingId (no FK declared)"
  TPMSEmployeeGoalSetting ||--o{ TPMSGoalSettingIncludeNewJoinees : "GoalSettingId (no FK declared)"
  TPMSEmployeeGoalSetting ||--o{ TPMSEmployeeGoalMapping : "GoalSettingId (no FK declared)"
  TPMSEmployeeGoalSetting ||--o{ TPMSCategoryDesignationMapping : "GoalSettingId (no FK declared)"
  TPMSCategoryDesignationMapping ||--o{ TPMSDesignationMappingForDesignation : "CategoryId (no FK declared)"
  TPMSCategoryDesignationMapping ||--o{ TPMSDesignationMappingForRole : "CategoryId (no FK declared)"
  TPMSCategoryDesignationMapping ||--o{ TPMSDesignationMappingForBU : "CategoryId (no FK declared)"
  TPMSEmployeeGoalSetting ||--o{ TPMSEmployeeGoalSettingTemplate : "GoalSettingId (no FK declared)"
  TPMSEmployeeGoalSetting ||--o{ TPMSEmployeeGoalSettingDetails : "GoalSettingId (no FK declared)"
  TPMS_GoalSettingReviewFrequency ||--o{ TPMSEmployeeGoalFormComponents : "ReviewFrequencyId slot (no FK declared)"
  TPMSEmployeeGoalMapping }o--|| TEmployee : "Employeeid (no FK declared)"
  TPMSEmployeeGoalSetting }o--|| TEmployerDetails : "Employerid (no FK declared)"
  TPMSEmployeeGoalFormComponents }o--|| TEmployerDetails : "Employerid FK_TPMSEmployeeGoalFormComponentsEmployerId"
```

## Known gaps

- **Per-employer menu label.** DEV `TMenuDetails` menu 622 is **Create Goal Period** for employer 0 and 172 rows, and **Create Goal Setting** for 46 rows. Same `NavigateURL`. Older hierarchy DML (`Tmenudetails DML.sql`, PMSRelease-P29+) and `TDataCatalog_DML.sql` FeaturePaths still say Create Goal Setting. This guide’s `submenu` follows employer 0 and `feature-menu.ts`.
- **Grid title vs menu.** The SPA section heading is still **List of Goal Setting** (`CreateGoalPeriod.js`).
- **No SystemModel-2 / llm-wiki domain page** for this leaf. Behaviour is from React, Core API, and `STOREPROCEDURE` scripts. Relationships are from DDL (almost no FKs) plus procedure joins.
- **Legacy WebForms host** `HRM/PerformanceAssessment/CreateGoalPeriod.aspx` is still in the tree.
- **Shared wizard with Performance Master Setup.** The Goal Settings tab embeds the same step components. Not every call is exclusive to menu 622.
- **Form Closure reuses appraisal-cycle procedures** (`SP_AdminPMS_CloseAppraisalCycle`, `SP_AdminPMS_ForceClosedAppStatus`) with goal `reviewFrequencyId` / `IsAppraisalType`.
- **Additional Components GET** passes the review-frequency id in the `GoalSettingId` parameter of `SP_AdminPMS_GetEmployeeGoalFormComponents` (comment on the DAL method).
- **Freeze.** `POST UpdateGoalSettingFreeze` → `SP_AdminPMS_UpdGoalFreeze` exists. This SPA does not call it. The status filter still offers Freezed and Unfreezed.
- **Duplicate class methods.** Earlier `SaveGoalSettingComponent`, `SaveCategoryDesgMapping`, and `GetAllCategoryDesgMappings` in the DAL, and the first controller exports of the save methods, are overwritten by later definitions in the same file.
- **Delete** is blocked in the SPA for Initiated and Closed. Residual rows after `Sp_AdminPMS_DelGoalSettingDetails` are defined only in that procedure.
- **Edit duplicate-name check** in `InsertGoalSetting` is an inline `SELECT`, not a stored procedure. The procedure itself rejects a duplicate name only when `@GoalSettingId = 0`.

## Reference

Confidence is **high** for the React → `/performanceAssessment` → live `performanceAssessmentDAL` method → named procedure chain, and for the DEV menu split (employer 0 is Create Goal Period). Table relationships for the goal header family are join keys. Nested notify and workflow callees were read from the write procedure scripts.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/PMS_React/CreateGoalPeriod.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Areas/routes.js`, `Common/routeConstants.js`, `Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Areas/CreateGoalPeriod/Containers/CreateGoalPeriod.js`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Areas/CreateGoalPeriod/Components/CreateGoalPeriodWizard.js`, `GoalSettingStep.js`, `FormMappingStep.js`, `AdditionalComponentsStep.js`, `EmployeeMappingStep.js`, `InitiateGoalStep.js`, `MappedEmployeesDialog.js`, `ReassignGoalDialog.js`, `FormClosureGoalDialog.js`, `goalWizardConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`, `performanceAssessmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/performanceAssessmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/performanceAssessmentDAL.js`
- Legacy (not the live menu URL): `HRMS.Web/HRMS.Web/HRM/PerformanceAssessment/CreateGoalPeriod.aspx`, `ucCreateGoalPeriod.ascx`
- `docs/SystemModels/SystemModel-2` — no workflow for this leaf

### TDG HRMS DB

- DEV `dbo.TMenuDetails` menu 622 (read 2026-12-16): employer 0 and 172 rows **Create Goal Period**; 46 rows **Create Goal Setting**; `NavigateURL` `~/HRM/PMS_React/CreateGoalPeriod.aspx`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` and PMSRelease-P29 hierarchy XML — older **Create Goal Setting** node for value 622
- `HRMS-DATABASE/HRMS/TABLES/TPMSEmployeeGoalSetting.sql`, `TPMS_GoalSettingReviewFrequency.sql`, `TPMSEmployeeGoalSettingReviewLevel.sql`, `TPMSEmployeeGoalMapping.sql`, `TPMSCategoryDesignationMapping.sql`, `TPMSEmployeeGoalFormComponents.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPMS_InsEmployeeGoalSetting.sql`, `SP_AdminPMS_UpdGoalInitiate.sql`, `SP_AdminPMS_InsEmpGoalSettingMapping.sql`, `Sp_AdminPMS_InsCategoryDesMapping.sql`, `SP_AdminPMS_UpdReassignGoalManager.sql`, `SP_AdminPMS_ForceClosedAppStatus.sql`
- `llm-wiki/reference/tables/hrms.md` — table blurbs only. No domain lifecycle page for Create Goal Period
