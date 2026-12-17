---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Policy Setup
---

# Policy Setup

## Overview

An HR or Travel & Expense administrator opens **Admin Configuration → Travel and Expense → Policy Setup** to decide which expense or advance types people may use, and how much they may claim. The live host is `ExpensePolicySetup.aspx` (page title **Policy Setup**, menu id **1199**, parent menu **95**). The page stamps an activity log, loads the Travel & Expense webpack bundles into `#root`, and writes the signed-in employee and employer into hidden fields. It does not post a policy back through WebForms.

A policy is one named rule for one employer, one module key (`expense`, `advance`, and the table comment also allows leave and travel), and one policy type (`eligibility`, `limit`, or `accrual` on the engine-config check). Eligibility policies turn types on or off for people who match. Limit policies set an amount, period, and unit, and can mark the rule strict. Matching uses condition keys `employeeId`, `businessUnitId`, `designationId`, `gradeId`, `locationId`, `worklocation`, `employmentTypeId`, and `roleId`. Engine Settings store the resolution strategy (`UNION`, `DENY_OVERRIDES`, `LATEST_WINS`, `MOST_SPECIFIC`) and the specificity weights that decide which matching policy wins.

Employees never open this screen. Expense and advance requests evaluate the saved rules later, through other Policy Engine endpoints.

`docs/SystemModels/SystemModel-2` has no workflow or context page for this screen. `llm-wiki` has no domain page for the Policy Engine. `TDataCatalog` names `Policies`, `PolicyConditions`, `PolicyPayloads`, and `PolicyEngineConfig` for **Admin Configuration > Travel and Expense > Policy Setup**, including Eligibility Policy Setting, Limit Policy Setting, and Engine Settings.

## Workflow

```mermaid
flowchart TD
  Open["Admin opens Policy Setup"] --> Log["Sp_InsertActivityLog"]
  Log --> Shell["ExpensePolicySetup.aspx React host"]
  Shell --> Api["api/PolicyEngine"]
  Api --> List["ListPolicies to SP_TNE_PE_Policies_List"]
  Api --> Engine["Get or update resolution strategy and specificity weights"]
  Api --> CRUD{"Policy action"}
  CRUD -->|"Validate"| Val["SP_TNE_PE_ValidatePolicy"]
  CRUD -->|"Create"| Create["SP_TNE_PE_CreatePolicy"]
  CRUD -->|"Update"| Update["SP_TNE_PE_UpdatePolicy"]
  CRUD -->|"Open"| GetOne["SP_TNE_PE_GetPolicyById"]
  CRUD -->|"Delete"| Del["SP_TNE_PE_DeletePolicy"]
  CRUD -->|"History"| Hist["SP_TNE_PE_GetPolicyHistory plus payload history"]
  CRUD -->|"Who is covered"| Emp["SP_TNE_PE_GetPolicyEmployees"]
  Create --> NestedGet["SP_TNE_PE_GetPolicyById"]
  Update --> NestedGet
  Create --> HistRow["Insert TNE_PolicyHistory"]
  Update --> HistRow
  Create --> Bump["SP_TNE_PE_BumpPolicyChangeLog"]
  Update --> Bump
  Del --> Bump
  Engine --> Bump
  Emp --> EmpDet["SP_TNE_GetEmployeesDetailedBasedOnMultipleBU"]
  List --> Names["Fn_GetEmployeeName synonym"]
```

Create, update, delete, a resolution-strategy change, and a specificity-weight change call `SP_TNE_PE_BumpPolicyChangeLog`. That MERGE touches one `TNE_PE_PolicyChangeLog` row so `TNE_PE_PolicyEvalCache` rows for the same employer, module, and policy type fail the `CachedAt` check on the next employee read. Evaluation, audit, and type-registry actions on the same controller are outside this setup page.

## Request journey

The React feature that would call these endpoints is not in the checked-in Travel & Expense routes. The arrows below follow the WebForms host and the Policy Engine controller methods in the call-chain table.

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Policy Setup
  participant App as PolicyEngine API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin opens Policy Setup or saves a policy
  Admin->>UI: Open ExpensePolicySetup.aspx
  UI->>App: WebForms Page_Load
  App->>SP: Sp_InsertActivityLog
  SP->>DB: Insert TActivityLog
  UI->>App: POST api/PolicyEngine/ListPolicies
  App->>SP: SP_TNE_PE_Policies_List
  SP->>DB: Read Policies, conditions, payloads, weights
  alt Create a policy
    Admin->>UI: Submit a new eligibility or limit policy
    UI->>App: POST api/PolicyEngine/ValidatePolicy
    App->>SP: SP_TNE_PE_ValidatePolicy
    SP->>DB: Check name and overlapping payloads
    UI->>App: POST api/PolicyEngine/CreatePolicy
    App->>SP: SP_TNE_PE_CreatePolicy
    SP->>DB: Insert Policies, payloads, conditions, TNE_PolicyHistory
    SP->>SP: SP_TNE_PE_GetPolicyById
    SP->>SP: SP_TNE_PE_BumpPolicyChangeLog
  else Update an existing policy
    Admin->>UI: Save changes
    UI->>App: POST api/PolicyEngine/UpdatePolicy
    App->>SP: SP_TNE_PE_UpdatePolicy
    SP->>DB: Replace policy rows and insert history
    SP->>SP: SP_TNE_PE_BumpPolicyChangeLog
  else Delete
    Admin->>UI: Delete policy
    UI->>App: POST api/PolicyEngine/DeletePolicy
    App->>SP: SP_TNE_PE_DeletePolicy
    SP->>DB: Soft-delete rows or hard-delete the graph
    SP->>SP: SP_TNE_PE_BumpPolicyChangeLog
  else Engine Settings
    Admin->>UI: Change resolution strategy or specificity weights
    UI->>App: POST UpdateResolutionStrategy or UpdateSpecificityWeights
    App->>SP: matching update procedure
    SP->>DB: Upsert PolicyEngineConfig or SpecificityWeights
    SP->>SP: SP_TNE_PE_BumpPolicyChangeLog
  end
  Note over Admin,DB: End - saved policy is stored and the change log for that scope is bumped
```

## Entry points

Menu insert `ExpensePolicySetupNewMenuOption_DML.sql` created menu id **1199** as **Expense Policy Setup**, URL `~/HRM/TravelAndExpense/ExpensePolicySetup.aspx`, under Travel and Expense parent **95**, mapped to module **Expense & Reimbursement**. `DML/PolicyEngine/DML_Rename_PolicySetup.sql` renames that row and the dynamic-menu XML text to **Policy Setup**. `Tmenudetails DML.sql` already stores the node text **Policy Setup**.

`Areas/routes.js` and `Common/routeConstants.js` have no route whose path is `ExpensePolicySetup.aspx`. `index.js` only mounts `App` on `#root`. A search of `HRMS.Web/HRMS.Web/HRM/TravelAndExpense` for `PolicyEngine`, `ListPolicies`, and `PolicyName` finds no setup screen.

| Entry | Purpose |
|---|---|
| `~/HRM/TravelAndExpense/ExpensePolicySetup.aspx` | Admin host. Activity log, session hidden fields, webpack bundle load. |
| `HRMS.TravelAndExpense.WebAPI` `PolicyEngineController` | JWT-authorized T&E API for list, CRUD, engine settings, employee preview, and history. |

## Code → database call chain

Travel & Expense data access uses Dapper `CommandType.StoredProcedure` on `DBSource.TravelAndExpense` (`TravelNExpenseConnectionString`). `ValidatePolicy` and the resolution-strategy and specificity-weight methods use `SqlCommand` / `SqlConnection` on the same connection string. The page activity log uses `ActivityHelper` against HRMS `Sp_InsertActivityLog`.

| Entry | Method | Database |
|---|---|---|
| Every load, `ExpensePolicySetup.aspx.cs:35` | `CommonUtil.LogActivity` (`Common.cs:52`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` (HRMS). Activity type `ExpensePolicySetup` = 330 (`Enums.cs:273`). |
| List grid | `PolicyEngineController.ListPolicies` (`PolicyEngineController.cs:38`) → `PolicyEngineBLL.ListPolicies` (`PolicyEngineBLL.cs:104`) → `PolicyEngineDAL.ListPolicies` (`PolicyEngineDAL.cs:521`) | `SP_TNE_PE_Policies_List`. Reads `Policies`, `PolicyConditions`, `SpecificityWeights`, `PolicyPayloads`, `TNE_PE_PolicyLimitPayload`, `TNE_PE_PolicyEligibilityPayload`, `TNE_TypeRegistry`. Calls `Fn_GetEmployeeName`. Dynamic sort via `sp_executesql`. |
| Open one policy | `GetPolicyById` (`PolicyEngineController.cs:598`) → `PolicyEngineBLL.GetPolicyById` (`PolicyEngineBLL.cs:380`) → `PolicyEngineDAL.GetPolicyById` (`PolicyEngineDAL.cs:849`) | `SP_TNE_PE_GetPolicyById`. Three result sets from `Policies`, payload tables, and `PolicyConditions`. Joins `TCountry` and `TNE_TypeRegistry`. |
| Validate before save | `ValidatePolicy` (`PolicyEngineController.cs:747`) → `PolicyEngineBLL.ValidatePolicy` (`PolicyEngineBLL.cs:488`) → `PolicyEngineDAL.ValidatePolicy` (`PolicyEngineDAL.cs:1069`, command at `:1102`) | `SP_TNE_PE_ValidatePolicy`. Reads `Policies`, `PolicyConditions`, `PolicyPayloads`, `TNE_PE_PolicyLimitPayload`, `TNE_TypeRegistry`. |
| Create | `CreatePolicy` (`PolicyEngineController.cs:542`) → `PolicyEngineBLL.CreatePolicy` (`PolicyEngineBLL.cs:343`) → `PolicyEngineDAL.CreatePolicy` (`PolicyEngineDAL.cs:731`) | `SP_TNE_PE_CreatePolicy`. Inserts `Policies`, `PolicyPayloads`, `TNE_PE_PolicyLimitPayload` or `TNE_PE_PolicyEligibilityPayload`, `PolicyConditions`, `TNE_PolicyHistory`. Then `SP_TNE_PE_GetPolicyById` and `SP_TNE_PE_BumpPolicyChangeLog`. BLL rejects `EffectiveFrom` after `EffectiveTo`. |
| Update | `UpdatePolicy` (`PolicyEngineController.cs:570`) → `PolicyEngineBLL.UpdatePolicy` (`PolicyEngineBLL.cs:361`) → `PolicyEngineDAL.UpdatePolicy` (`PolicyEngineDAL.cs:792`) | `SP_TNE_PE_UpdatePolicy`. Updates `Policies`, replaces payloads and conditions when JSON is sent, inserts `TNE_PolicyHistory`, then the same nested get and bump. |
| Delete | `DeletePolicy` (`PolicyEngineController.cs:624`) → `PolicyEngineBLL.DeletePolicy` (`PolicyEngineBLL.cs:394`) → `PolicyEngineDAL.DeletePolicy` (`PolicyEngineDAL.cs:895`) | `SP_TNE_PE_DeletePolicy`. `HardDelete` 0 updates `IsDeleted` / `IsActive`. `HardDelete` 1 deletes `PolicyConditions`, `PolicyPayloads`, and `Policies`. Then bumps the change log. |
| Covered employees | `GetPolicyEmployees` (`PolicyEngineController.cs:717`) → `PolicyEngineBLL.GetPolicyEmployees` (`PolicyEngineBLL.cs:471`) → `PolicyEngineDAL.GetPolicyEmployees` (`PolicyEngineDAL.cs:1036`) | `SP_TNE_PE_GetPolicyEmployees` reads `Policies` and `PolicyConditions`, then `EXEC SP_TNE_GetEmployeesDetailedBasedOnMultipleBU`. |
| Employee picker | `GetEmployeesDetailedBasedOnMultipleBU` (`PolicyEngineController.cs:687`) → BLL (`PolicyEngineBLL.cs:437`) → DAL (`PolicyEngineDAL.cs:972`) | `SP_TNE_GetEmployeesDetailedBasedOnMultipleBU`. Reads `TEmployeeInfo` and calls `Fn_GetEmployeeName` and `USP_TFN_TUserEmployeeRole`. BLL requires at least one of business unit, designation, grade, location, work location, or employment type. |
| Employment types | `GetEmploymentTypeList` (`PolicyEngineController.cs:660`) → BLL (`PolicyEngineBLL.cs:420`) → DAL (`PolicyEngineDAL.cs:939`) | `SP_GetEmploymentTypeList`. The script lives under `HRMS-DATABASE/HRMS/STOREPROCEDURE/`. No TNE copy or synonym was found. |
| Resolution strategy | `GetResolutionStrategy` / `UpdateResolutionStrategy` (`PolicyEngineController.cs:123`, `:159`) → BLL (`PolicyEngineBLL.cs:30`, `:45`) → DAL (`PolicyEngineDAL.cs:182`, `:200`) | `SP_TNE_PE_GetResolutionStrategy`, `SP_TNE_PE_UpdateResolutionStrategy`. Update MERGEs `PolicyEngineConfig` and bumps the change log. |
| Specificity weights | `GetSpecificityWeights` / `UpdateSpecificityWeights` (`PolicyEngineController.cs:200`, `:227`) → BLL (`PolicyEngineBLL.cs:69`, `:82`) → DAL (`PolicyEngineDAL.cs:144`, `:160`) | `SP_TNE_PE_GetSpecificityWeights`, `SP_TNE_PE_UpdateSpecificityWeights`. Update MERGEs `SpecificityWeights`, bumps both `eligibility` and `limit`, then re-reads weights. |
| History | `GetPolicyHistory`, `GetEligibilityPolicyHistory`, `GetCombinedPolicyHistory` (`PolicyEngineController.cs:787`, `:817`, `:848`) → BLL (`PolicyEngineBLL.cs:548`, `:568`, `:589`) → DAL (`PolicyEngineDAL.cs:1142`, `:1204`, `:1308`) | `SP_TNE_PE_GetPolicyHistory`, `SP_TNE_PE_GetEligibilityPolicyHistory`. Combined history calls the core procedure, then eligibility history when `PolicyTypeKey` is `eligibility`, or `SP_TNE_PE_GetLimitPolicyHistory` (`PolicyEngineDAL.cs:1247`) when it is `limit`. All three read `TNE_PolicyHistory`. |

Create, update, delete, and both engine updates set the actor from `JwtEmployeeIdentity.TryGetEmployeeId`. A missing JWT employee id returns unauthorized.

## API endpoints

Route template is `api/PolicyEngine/{action}` with `[ClaimsAuthorize("TnE", "HRMS")]`. Bodies are the DTO classes in `PolicyEngineDTO.cs`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| POST | `api/PolicyEngine/ListPolicies` | body `ListPoliciesRequest`. Required `ModuleKey`, `PolicyTypeKey` (string). Optional `EmployerId` (int?), `Search` (string), `PageNumber` (int, default 1), `PageSize` (int, default 50), `SortBy` (string, default `Specificity`), `SortDir` (string, default `DESC`) | Paginated policy grid | `PolicyEngineController.cs:38` |
| GET | `api/PolicyEngine/GetPolicyById` | query `policyId` (int, required, must be greater than 0) | Header, payloads, conditions | `:598` |
| POST | `api/PolicyEngine/ValidatePolicy` | body `PolicyValidationRequest`. Required `ModuleKey`, `PolicyTypeKey`, `PolicyName`. Also `EffectiveFrom`, `EffectiveTo` (DateTime), optional `PolicyId` (int?, null on create), `EmployerId`, `EmployeeId`, `PayloadsJson`, `ConditionsJson` | Duplicate name and overlap check | `:747` |
| POST | `api/PolicyEngine/CreatePolicy` | body `PolicyCreateRequest`. `CreatedBy` is overwritten from the JWT. Fields include `ModuleKey`, `PolicyTypeKey`, `PolicyName`, dates, `PayloadsJson`, `Conditions`, `Strict`, `SubmissionRule`, `SubmissionRuleEnable` | Insert policy | `:542` |
| POST | `api/PolicyEngine/UpdatePolicy` | body `PolicyUpdateRequest`. Required body. `PolicyId` (int). `UpdatedBy` from JWT. Optional replacement `PayloadsJson` and `Conditions` | Update policy | `:570` |
| POST | `api/PolicyEngine/DeletePolicy` | body `PolicyDeleteRequest`. Required `PolicyId` (int). Optional `HardDelete` (bool, default false). `DeletedBy` from JWT | Soft or hard delete | `:624` |
| POST | `api/PolicyEngine/GetPolicyEmployees` | body `GetPolicyEmployeesRequest`. Required `PolicyId` (int) | Employees matching conditions | `:717` |
| POST | `api/PolicyEngine/GetEmployeesDetailedBasedOnMultipleBU` | body `GetEmployeesBasedOnMultipleBURequest`. Required `EmployerId` (int) and at least one of `BusinessUnitIds`, `DesignationIds`, `GradeIds`, `LocationIds`, `WorkLocationIds`, `EmploymentTypeIds` (`List<int>`). `RoleIds` is on the DTO | Employee picker | `:687` |
| POST | `api/PolicyEngine/GetEmploymentTypeList` | body `GetEmploymentTypeListRequest`. Required `EmployerId` (int) | Employment-type dropdown | `:660` |
| POST | `api/PolicyEngine/GetResolutionStrategy` | body `ResolutionStrategyDTO`. Required `ModuleKey`, `PolicyTypeKey`, `EmployerId` | Read engine strategy | `:123` |
| POST | `api/PolicyEngine/UpdateResolutionStrategy` | same body. Also required `ResolutionStrategy`. `UpdatedBy` from JWT | Write engine strategy | `:159` |
| POST | `api/PolicyEngine/GetSpecificityWeights` | body `GetSpecificityWeightsRequest`. Required `ModuleKey`, `EmployerId` | Read weights | `:200` |
| POST | `api/PolicyEngine/UpdateSpecificityWeights` | body `UpdateSpecificityWeightsRequest`. Required `ModuleKey`, `EmployerId`, `Weights` (`ConditionKey`, `WeightValue`, `IsActive`). `UpdatedBy` from JWT | Write weights | `:227` |
| POST | `api/PolicyEngine/GetPolicyHistory` | body `GetPolicyHistoryRequest`. Required `PolicyId` (int) | Core history | `:787` |
| POST | `api/PolicyEngine/GetEligibilityPolicyHistory` | body `GetEligibilityPolicyHistoryRequest`. Required `PolicyId` (int) | Eligibility payload history | `:817` |
| POST | `api/PolicyEngine/GetCombinedPolicyHistory` | body `GetPolicyHistoryRequest`. Required `PolicyId` (int) | Core plus eligibility or limit payload history | `:848` |

The same controller also exposes `EvaluatePolicy`, employee-limit and audit actions, `SyncTypeRegistry`, and `GetTypeMappings`. Those are not tied to a checked-in Policy Setup UI call.

## Stored procedures & tables involved

No `llm-wiki/domain` page covers these objects. Table relationships in the next section are taken from declared foreign keys in the TNE DDL. `TDataCatalog` rows for `Policies`, `PolicyConditions`, `PolicyPayloads`, and `PolicyEngineConfig` name this screen and `POST /api/PolicyEngine/ListPolicies`.

| Object | File | Purpose | Wiki / notes |
|---|---|---|---|
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-open activity row | HRMS `TActivityLog` |
| `SP_TNE_PE_Policies_List` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_PE_Policies_List.sql` | Active policies for one module and type, with condition text and payload labels | `TDataCatalog` `Policies` |
| `SP_TNE_PE_GetPolicyById` | `.../SP_TNE_PE_GetPolicyById.sql` | One non-deleted policy, active payloads, active conditions | same |
| `SP_TNE_PE_ValidatePolicy` | `.../SP_TNE_PE_ValidatePolicy.sql` | Duplicate name and overlapping payload or condition checks | same |
| `SP_TNE_PE_CreatePolicy` | `.../SP_TNE_PE_CreatePolicy.sql` | Insert the policy graph and a `CREATE` history row, then bump | same |
| `SP_TNE_PE_UpdatePolicy` | `.../SP_TNE_PE_UpdatePolicy.sql` | Update the graph, including `SubmissionRule`, and bump | same |
| `SP_TNE_PE_DeletePolicy` | `.../SP_TNE_PE_DeletePolicy.sql` | Soft-delete (`SOFT_DELETED`) or hard-delete (`HARD_DELETED`), then bump | same |
| `SP_TNE_PE_BumpPolicyChangeLog` | `.../SP_TNE_PE_BumpPolicyChangeLog.sql` | MERGE one `TNE_PE_PolicyChangeLog` row | `DDL_TNE_PE_PolicyCache.sql` |
| `SP_TNE_PE_GetPolicyEmployees` | `.../SP_TNE_PE_GetPolicyEmployees.sql` | Expand conditions, then list employees | Script starts with `USE [TravelNExpense_Prod]` and `CREATE PROCEDURE` |
| `SP_TNE_GetEmployeesDetailedBasedOnMultipleBU` | `.../SP_TNE_GetEmployeesDetailedBasedOnMultipleBU.sql` | Filtered employee detail list | Reads `TEmployeeInfo` |
| `SP_TNE_PE_GetResolutionStrategy` | `.../SP_TNE_PE_GetResolutionStrategy.sql` | Read `PolicyEngineConfig` | `TDataCatalog` `PolicyEngineConfig` |
| `SP_TNE_PE_UpdateResolutionStrategy` | `.../SP_TNE_PE_UpdateResolutionStrategy.sql` | Upsert strategy and bump | Allowed types include `accrual` |
| `SP_TNE_PE_GetSpecificityWeights` | `.../SP_TNE_PE_GetSpecificityWeights.sql` | Read `SpecificityWeights` | Engine Settings |
| `SP_TNE_PE_UpdateSpecificityWeights` | `.../SP_TNE_PE_UpdateSpecificityWeights.sql` | MERGE weights (0–1000), bump eligibility and limit, re-read | same |
| `SP_TNE_PE_GetPolicyHistory` | `.../SP_TNE_PE_GetPolicyHistory.sql` | Core history from `TNE_PolicyHistory` | no FK from history to `Policies` |
| `SP_TNE_PE_GetEligibilityPolicyHistory` | `.../SP_TNE_PE_GetEligibilityPolicyHistory.sql` | Eligibility payload snapshots | same |
| `SP_TNE_PE_GetLimitPolicyHistory` | `.../SP_TNE_PE_GetLimitPolicyHistory.sql` | Limit payload snapshots used by combined history | same |
| `Fn_GetEmployeeName` | `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/SYNONYMS/Fn_GetEmployeeName.sql` | Display names on the list and employee query | Synonym targets `[HRM-CL-Prod].[dbo].[Fn_GetEmployeeName]` |
| `Policies` | `DDL/DDL_TNE_Policies.sql`, `DML/PolicyEngine/DML_AddStrictColumnToPolcies.sql`, `DDL/DDL_Policies_Submission.sql` | Policy header. `Strict`, `SubmissionRule`, `SubmissionRuleEnable` are later columns | No FK to employer or employee |
| `PolicyConditions` | `DDL/DDL_TNE_PolicyConditions.sql` | Condition rows | FK `PolicyId` cascade |
| `PolicyPayloads` | `DDL/DDL_TNE_PolicyPayloads.sql` | Payload header rows | FK `PolicyId` cascade |
| `TNE_PE_PolicyLimitPayload` | `DDL/DDL_TNE_PE_PolicyLimitPayload.sql`, `DDL/DDL_TNE_PE_PolicyLimitPayload_AddCategories.sql` | Limit amount, period, unit, categories | FK `PayloadId` cascade. Category ids FK to `TNE_TypeRegistry` |
| `TNE_PE_PolicyEligibilityPayload` | `DDL/DDL_TNE_PE_PolicyEligibilityPayload.sql` | Eligibility leaf and category rows | FK `PayloadId` cascade. Category ids FK to `TNE_TypeRegistry` |
| `PolicyEngineConfig` | `DDL/DDL_TNE_PolicyEngineConfig.sql` | Resolution strategy per module, employer, type | Unique `(ModuleKey, EmployerId, PolicyTypeKey)`. No FK |
| `SpecificityWeights` | `DDL/DDL_TNE_SpecificityWeights.sql` | Weight per condition key | Unique `(ModuleKey, EmployerId, ConditionKey)`. No FK |
| `TNE_PolicyHistory` | `DDL/DDL_TNE_PolicyHistory.sql` plus submission columns | One row per create, update, or delete snapshot | `PolicyId` has no declared FK |
| `TNE_PE_PolicyChangeLog`, `TNE_PE_PolicyEvalCache` | `DDL/DDL_TNE_PE_PolicyCache.sql` | Invalidation clock and eval cache | No FK between them |
| `TNE_TypeRegistry` | TNE type registry | Expense and advance type ids on payloads | Category and leaf joins |

## Table relationships

Foreign keys below are declared in the TNE DDL. Joins from condition values to HRMS employee, business-unit, grade, and location masters are not foreign keys on `PolicyConditions`. `Policies.EmployerId` and `Policies.CreatedBy` have no declared FK.

```mermaid
erDiagram
  Policies ||--o{ PolicyConditions : "PolicyId FK CASCADE"
  Policies ||--o{ PolicyPayloads : "PolicyId FK CASCADE"
  PolicyPayloads ||--o{ TNE_PE_PolicyLimitPayload : "PayloadId FK CASCADE"
  PolicyPayloads ||--o{ TNE_PE_PolicyEligibilityPayload : "PayloadId FK CASCADE"
  TNE_PE_PolicyLimitPayload }o--o| TNE_TypeRegistry : "Category1Id Category2Id Category3Id FK"
  TNE_PE_PolicyEligibilityPayload }o--o| TNE_TypeRegistry : "Category1Id Category2Id Category3Id FK"
  Policies ||--o{ TNE_PolicyHistory : "PolicyId no FK declared"
  Policies }o--o| PolicyEngineConfig : "ModuleKey PolicyTypeKey EmployerId no FK"
  Policies }o--o| SpecificityWeights : "ModuleKey EmployerId no FK"
  Policies }o--o| TNE_PE_PolicyChangeLog : "EmployerId ModuleKey PolicyTypeKey no FK"
  TNE_PE_PolicyChangeLog ||--o{ TNE_PE_PolicyEvalCache : "LastChangedAt versus CachedAt no FK"
  PolicyPayloads }o--o| TNE_TypeRegistry : "ExpenseTypeId TypeId no FK declared"
  TNE_PE_PolicyLimitPayload }o--o| TCountry : "CurrencyId no FK declared"
```

## Known gaps

- **No React route for this ASPX.** `Areas/routes.js` and `Common/routeConstants.js` omit `ExpensePolicySetup.aspx`. The host loads the `travelandexpenses` bundle, and the checked-in Areas tree has no Policy Setup container. API rows above are the controller and `TDataCatalog`, not a traced JSX caller.
- **No SystemModel-2 page** for Policy Setup or the Policy Engine admin screens.
- **No llm-wiki domain page** for these tables. The ER diagram is from DDL only.
- **`SP_GetEmploymentTypeList` is an HRMS procedure** called on the TNE connection. No synonym or copy was found under `HRMS_TRAVELNEXPENSE`.
- **`SP_TNE_PE_GetPolicyEmployees.sql` hardcodes `USE [TravelNExpense_Prod]`** and uses `DROP` plus `CREATE PROCEDURE`. The `Fn_GetEmployeeName` synonym targets `[HRM-CL-Prod]`.
- **`RoleIds` does not satisfy the picker guard.** The DTO and the employee procedure accept `roleId`, but `PolicyEngineBLL.GetEmployeesDetailedBasedOnMultipleBU` returns a failure when the only filter is `RoleIds`.
- **`Policies.Strict` has no `ALTER` in `DDL/`.** It is added by `DML/PolicyEngine/DML_AddStrictColumnToPolcies.sql`. `SubmissionRule` and `SubmissionRuleEnable` are in `DDL/DDL_Policies_Submission.sql`.
- **`SP_TNE_PE_CreatePolicy` uses `sp_executesql`** for one limit-payload backfill. `SP_TNE_PE_Policies_List` uses `sp_executesql` for the sort.
- **Runtime evaluation procedures** (`SP_TNE_PE_EvaluatePolicy`, eligibility and limit employee APIs, audit reports, `SyncTypeRegistry`) live on the same controller and are outside the setup call chain.
- **Original menu title was Expense Policy Setup.** The rename script and later menu XML use **Policy Setup**. Older DML files still contain the old node text.

## Reference

Confidence is medium. The ASPX host, Policy Engine controller, BLL, DAL, and TNE procedure and DDL scripts were read. The Policy Setup React feature source is still missing from the Travel & Expense routes tree, so the UI-to-API arrows are the host plus the API contract.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/ExpensePolicySetup.aspx`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/ExpensePolicySetup.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/index.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/TravelAndExpense/Common/routeConstants.js`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.WebAPI/Controllers/PolicyEngineController.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.BLL/PolicyEngine/PolicyEngineBLL.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.DAL/PolicyEngine/PolicyEngineDAL.cs`
- `HRMS.TravelAndExpense/HRMS.TravelAndExpense.DAL/DTOs/PolicyEngine/PolicyEngineDTO.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `docs/SystemModels/SystemModel-2` has no page for this screen

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/DML/ExpensePolicySetupNewMenuOption_DML.sql`
- `HRMS-DATABASE/HRMS/DML/PolicyEngine/DML_Rename_PolicySetup.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmploymentTypeList.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_PE_*.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/STOREPROCEDURE/SP_TNE_GetEmployeesDetailedBasedOnMultipleBU.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_Policies.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PolicyConditions.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PolicyPayloads.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PolicyEngineConfig.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_SpecificityWeights.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PolicyHistory.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PE_PolicyLimitPayload.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PE_PolicyLimitPayload_AddCategories.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PE_PolicyEligibilityPayload.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_TNE_PE_PolicyCache.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DDL/DDL_Policies_Submission.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/DML/PolicyEngine/DML_AddStrictColumnToPolcies.sql`
- `HRMS-DATABASE/HRMS/DML/TDataCatalog_DML.sql` (`Policies`, `PolicyConditions`, `PolicyPayloads`, `PolicyEngineConfig`)
- No `llm-wiki/domain` page for this module
