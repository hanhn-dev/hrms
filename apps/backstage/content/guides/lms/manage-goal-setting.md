---
confidence: medium
last-analyzed: 2026-12-16
menu: LMS
submenu: Manage Goal Setting
---

# Manage Goal Setting

## Overview

An LMS coordinator needs every in-scope employee to complete a set number of training hours in a window — technical, non-technical, or a combined “Both / All” bucket they can fill with either. They open **LMS → TNI Setup → Manage Goal Setting** (left-nav `TMenuDetails` value 118 under LMS value 110 and TNI Setup value 117). The grid is one row per employee who already has a goal. **Training Goal Setup** opens a form: start and end dates (at most 365 days), an organisation, an audience of business units and/or roles and/or named employees, and one or more hour lines (category, optional sub-category, skill level, `HH:MM`). Save expands that audience to employees and writes a goal row plus hour rows for each of them. There is no edit and no publish step. Trash removes that employee’s goal and its hour lines. The Excel icon exports the current grid.

**Who's involved:**

- **LMS coordinator / training admin** — creates and deletes hour targets. Claim `TR017` is the Manage Goal Setting claim constant; the React route is **not** wrapped in `Authorization([TR017])` (page reachability is the HRMS left-nav). Organisation pickers on the list appear when claim `TR022` (global access) is present. The setup form always shows an organisation dropdown (see Known gaps).
- **Employee** — not a user of this screen. The hours later feed My Trainings’ goal chart and Assign Training. They do not submit or acknowledge anything here.
- **Manager** — not a user of this screen.

This is **not** PMS **Goal Setting** (`TPMSEmployeeGoalSetting` / Self-Goal Setting). It is **not** employer-wide defaults on `TConfiguration` / `TTrainingConfiguration`. Sibling **Manage TNI** is the TNI *cycle* (who may propose topics and until when), not hour targets.

There is **no** `llm-wiki/domain` lifecycle page for LMS. Table names come from the Backstage mirror of `llm-wiki/reference/tables/training.md` and `llm-wiki/architecture/module-catalog.md` (the `Training` satellite database). `TTNI_TrainingHourInfo` declares an FK to `TTNI_EmployeeGoalSetup`; the setup table itself declares **no** FKs. This page is the application call chain those catalogs do not cover. The `llm-wiki` tree is not present under the TDG HRMS DB repo; the citations below are the Backstage mirror.

Sibling left-nav items **Trainings**, **Reports**, **Survey**, and **Calendar** share the same React bundle but are separate menu pages. **Manage TNI** is the other child under **TNI Setup**.

## Workflow

```mermaid
flowchart TD
  Nav["LMS TNI Setup Manage Goal Setting"] --> Page["ManageGoalSetting.aspx"]
  Page --> Boot["setupUser GET /Employee/getUserSetupDetails"]
  Boot --> BootDAL["employeeDAL.GetUserSetupDetails"]
  BootDAL --> BootSP["Sp_TR_GetUserSetupDetails"]
  BootSP --> Claims[("TCLAIM and TCLAIM_ASSIGNMENT")]
  BootSP --> Lookups[("TLOOKUP")]
  Page --> List["trainingGoalList"]
  List -->|"TR022 org picker"| Orgs["GET /Employee/GetGlobalAccessEmployerList"]
  Orgs --> OrgDAL["employeeDAL.GetGlobalAccessEmployerList"]
  OrgDAL --> OrgSP["SP_GetGlobalAccessEmployerList"]
  List -->|"employer ids selected"| Grid["GET /TNI/getGoalSetupList"]
  Grid --> ListDAL["TNI_DAL.GetGoalSetupList"]
  ListDAL --> ListSP["Sp_TR_GetGoalSetupList"]
  ListSP --> Setup[("TTNI_EmployeeGoalSetup")]
  ListSP --> Hours[("TTNI_TrainingHourInfo")]
  List -->|"Training Goal Setup"| Form["trainingGoalSetup / AddGoalSetting"]
  Form -->|"Save"| Save["POST /TNI/insertTNIGoalSetUpDetails"]
  Save --> BLL["TNI_BLL.InsertTNIGoalSetUpDetails"]
  BLL --> InsGoal["TNI_DAL.InsertEmployeeGoalSetup"]
  InsGoal --> InsGoalSP["Sp_TR_InsertEmployeeGoalSetup"]
  InsGoalSP --> EmpRows[("TTNI_EmployeeGoalSetup one row per employee")]
  BLL --> InsHour["TNI_DAL.InsertTrainingHourInfo"]
  InsHour --> InsHourSP["Sp_TR_InsertTrainingHourInfo"]
  InsHourSP --> HourRows[("TTNI_TrainingHourInfo minutes per EmpGoalId")]
  List -->|"trash then confirm"| Del["DELETE /TNI/deleteEmpTrainingGoalSetting"]
  Del --> DelDAL["TNI_DAL.DeleteEmpTrainingGoalSetting"]
  DelDAL --> DelSP["Sp_TR_DeleteEmpTrainingGoalSetting"]
  DelSP --> HoursGone[("TTNI_TrainingHourInfo removed")]
  DelSP --> SetupGone[("TTNI_EmployeeGoalSetup row removed")]
```

Save expands the audience inside `Sp_TR_InsertEmployeeGoalSetup`. A non-empty `@pEmployerId` expands to every active employee in those organisations. A non-empty `@pBusUnitId` expands to active employees in those units whose employer is in `@pSelectedEmployers`. A non-empty `@pRoleId` expands to employees whose `TUsers` row is active, whose role matches, and whose `TEmployeeInfo.Employerid` is in `@pSelectedEmployers` — that branch does **not** check `TEMPLOYEE.IsActive`. Named `@pEmployeeId` values are inserted as given, with no active-flag or employer filter. This form’s validation requires at least one business unit, role, or employee, and then posts `SelectedOrganizationIds` as `[]`, so the whole-organisation `@pEmployerId` branch is unused here. Hours are posted as `HH:MM` and stored as total minutes in `TrainingHours`. The list concatenates those rows as `AssignedHours` (`hours:MM`). Overlapping date ranges for the same employee fail check `CK_EmployeeGoal_ValidateDates` (`ValidateEmpGoalBetweenDates`); the BLL catch returns `false` and the SPA shows “Goal already exists for selected date range.”

## Request journey

The coordinator request that creates the targets is **Save** on Training Goal Setup. **Delete** is a second request on the list: same actor, different terminal state (row gone).

```mermaid
sequenceDiagram
  autonumber
  actor Coordinator
  participant UI as ManageGoalSetting.aspx
  participant App as Training API v1
  participant SP as Stored procedure
  participant DB as Training database

  Note over Coordinator,DB: Start - coordinator opens Manage Goal Setting
  Coordinator->>UI: open LMS TNI Setup Manage Goal Setting
  UI->>App: GET /Employee/getUserSetupDetails
  App->>SP: Sp_TR_GetUserSetupDetails
  SP->>DB: claims and TLOOKUP for the SPA
  opt claim TR022 global access
    UI->>App: GET /Employee/GetGlobalAccessEmployerList
    App->>SP: SP_GetGlobalAccessEmployerList
    SP->>DB: organisations the coordinator may pick
    Coordinator->>UI: organisation multi-select (current employer pre-selected)
  end
  UI->>App: GET /TNI/getGoalSetupList
  App->>SP: Sp_TR_GetGoalSetupList
  SP->>DB: SELECT TTNI_EmployeeGoalSetup plus hour text and names
  DB-->>UI: Training Goal setup List grid
  alt coordinator saves a new goal
    Coordinator->>UI: Training Goal Setup then dates audience hours then Save
    UI->>App: POST /TNI/insertTNIGoalSetUpDetails
    App->>SP: Sp_TR_InsertEmployeeGoalSetup
    SP->>DB: INSERT TTNI_EmployeeGoalSetup per expanded employee
    App->>SP: Sp_TR_InsertTrainingHourInfo
    SP->>DB: INSERT TTNI_TrainingHourInfo minutes per new EmpGoalId
    Note over Coordinator,DB: End - employee rows on the grid with AssignedHours
  else coordinator deletes a row
    Coordinator->>UI: trash then confirm
    UI->>App: DELETE /TNI/deleteEmpTrainingGoalSetting
    App->>SP: Sp_TR_DeleteEmpTrainingGoalSetting
    SP->>DB: DELETE TTNI_TrainingHourInfo then TTNI_EmployeeGoalSetup
    Note over Coordinator,DB: End - that employee goal gone from the grid
  end
```

Employees seeing remaining hours on My Trainings (`trainingGoal.js`) is a dashboard chart, not this menu item. Assign Training also calls `getGoalSetupList`; that page is not documented here.

## Entry points

> `ManageGoalSetting.aspx` is the live **LMS → TNI Setup → Manage Goal Setting** shell. It loads the same Training React bundle as Trainings / Reports / Calendar / Manage TNI (`TrainingBuildAssets`). `RouteConstants.MANAGE_GOAL_SETTING` (`routeConstants.js:31`) is `/HRM/Training/ManageGoalSetting.aspx` and maps to `trainingGoalList` (`routes.js:91`). `RouteConstants.ADD_GOAL_SETTING` (`routeConstants.js:36`) is `/HRM/Training/AddGoalSetting` and maps to `trainingGoalSetup` (`routes.js:92`). There is **no** `AddGoalSetting.aspx`; that URL is a client-side React route after the list SPA is loaded. Neither route is wrapped in `Authorization([...])`. `TR017` is the claim constant for this feature; `TR022` gates the list’s organisation multi-select. Category (parent `3500`) and skill level (parent `4500`) come from Redux `lstLookup`, the second recordset of `Sp_TR_GetUserSetupDetails`, stored at SPA boot (`setupUser.js`). PMS Goal Setting pages are a different module. No SystemModel-2 page names this entry point.

| UI page / route | Purpose |
|---|---|
| `/HRM/Training/ManageGoalSetting.aspx` | LMS → TNI Setup → Manage Goal Setting. Hidden fields stamp employee/employer/role for the SPA. Hosts the grid and (via client navigation) Training Goal Setup. Logs activity `ManageGoalSetting`. |
| `/HRM/Training/AddGoalSetting` | Training Goal Setup form. No aspx; `navigate` from the list’s **Training Goal Setup** button. Refresh/bookmark has no WebForms host. |

## Code → database call chain

Live SPA constants are **v1** (`/TNI/…`, `/Employee/…`, `/employee/…`). The v3 twins in `apiURLConstants.js` sit inside a block comment (`/*` at line 504 through `*/` at line 750).

Save is the only write that goes through **BLL** (`InsertTNIGoalSetUpDetails` starts a transaction, inserts goal rows, then hour rows). List and delete call `TNI_DAL` from the controller. Audience searches and the org picker call `employeeDAL`.

| Entry point | DAL / BLL method (`file:line`) | Stored procedure |
|---|---|---|
| SPA boot (claims + lookups, before the grid) | `GetUserSetupDetails` (`employeeDAL.js:15`) via `employeeController.js:8` | `Sp_TR_GetUserSetupDetails` |
| Page load (grid, after org ids) | `GetGoalSetupList` (`TNI_DAL.js:280`) via `TNIController.js:149` | `Sp_TR_GetGoalSetupList` |
| Save on Training Goal Setup | `InsertTNIGoalSetUpDetails` (`TNI_BLL.js:69`) → `InsertEmployeeGoalSetup` (`TNI_DAL.js:241`) then `InsertTrainingHourInfo` (`TNI_DAL.js:262`) via `TNIController.js:137` | `Sp_TR_InsertEmployeeGoalSetup` then `Sp_TR_InsertTrainingHourInfo` |
| Delete confirm | `DeleteEmpTrainingGoalSetting` (`TNI_DAL.js:294`) via `TNIController.js:160` | `Sp_TR_DeleteEmpTrainingGoalSetting` |
| Org picker (list when `TR022`; setup form always) | `GetGlobalAccessEmployerList` (`employeeDAL.js:194`) via `employeeController.js:105` | `SP_GetGlobalAccessEmployerList` (Training synonym → core HRMS) |
| Employee search on the form (`MyRoleId` hardcoded `'1'` → search type `A`) | `GetEmployeeDetails` (`employeeDAL.js:49`) via `employeeController.js:19` | `Sp_TR_AllSearchEmployee` |
| Business-unit search on the form | `ViewCostCenterDetails` (`employeeDAL.js:33`) via `employeeController.js:29` | `Sp_TR_GetUnitNames` |
| Role search on the form | `GetAllRoles` (`employeeDAL.js:87`) via `employeeController.js:52` | `Sp_TR_GetAllRoles` |

v3 `TNIController_v3.js` still exposes the same three goal endpoints (`InsertTNIGoalSetUpDetails` at line 162, `GetGoalSetupList` at line 174, `DeleteEmpTrainingGoalSetting` at line 185). Those three do **not** call `GetIsEmployer_CustNoisValidAccess` (other v3 TNI reads in the same file do). This page does not call v3 while the v3 constants remain commented.

## API endpoints

The Training Node app mounts three generations (`/api/TNI`, `/api/v2/TNI`, `/api/v3/TNI`) from `app.js` → `routeIndex.js`. This feature's live constants are **v1**. There is no WebForms postback DAL — `ManageGoalSetting.aspx.cs` only stamps session and logs activity. v1 `authMiddleware.js` does **not** currently verify JWT (the `jwt.verify` block is commented; it always `next()`).

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/Employee/getUserSetupDetails` | query `roleId` (int), `EId` (employer id), `EmpId` (employee id). SPA boot, not a button on this page. | Claims (`TCLAIM` / `TCLAIM_ASSIGNMENT`) and full `TLOOKUP` set for the employer | `employeeController.js:8` |
| `GET` | `/TNI/getGoalSetupList` | query `EmployerIds` (comma list, required for a non-empty grid). The SPA also passes a second `employeeId` argument into the URL helper; that helper ignores it. | Grid rows | `TNIController.js:149` |
| `POST` | `/TNI/insertTNIGoalSetUpDetails` | body `DurationStartDate` (datetime, required), `DurationEndDate` (datetime, required), `SelectedOrganizationIds` (`[]` when BU/role/employee is set; the whole-org branch is not used by current validation), `SelectedEmployers` (organisation id string from the dropdown), `SelectedBUIds` (comma list or empty), `SelectedEmployeeIds` (comma list or empty), `SelectedRoleIds` (comma list or empty), `trainingHourInfo` (array of `{ TrainingType, TrainingSubCategory, SkillLevel, Hours }` with `Hours` as `HH:MM`), `SubmittedBy` (int, logged-in employee) | Expand audience; insert goals and hour lines in one transaction | `TNIController.js:137` |
| `DELETE` | `/TNI/deleteEmpTrainingGoalSetting` | query `EmpGoalId` (int, required). SPA path is this lowercase `delete…` URL; the Express route is registered as `/DeleteEmpTrainingGoalSetting` (see Known gaps). | Hard-delete hour lines then the goal row | `TNIController.js:160` |
| `GET` | `/Employee/GetGlobalAccessEmployerList` | query `employeeId` (int, required) | Organisations for the list multi-select and the setup dropdown | `employeeController.js:105` |
| `GET` | `/Employee/GetEmployeeDetails` | query `EmployeeId`, `EmployerId`, `SearchKey` (empty string here), `SearchType` (`A` when `MyRoleId` is `1`), `CountryId` (`-1` in the SPA URL). The controller reads `countryId`, not `CountryId` (see Known gaps). | Named-employee audience | `employeeController.js:19` |
| `GET` | `/Employee/ViewCostCenterDetails` | query `employerId`, `employeeId`, `viewType` (hardcoded `''` in `businessUnitSearch.js`; the `IsAdmin` prop is unused) | Business-unit audience | `employeeController.js:29` |
| `GET` | `/employee/GetAllRoles` | query `employerId` (int) | Role audience | `employeeController.js:52` |

Required on Save in the SPA: start date, end date after start and not more than 365 days later, at least one of BU / role / employee, and each hour line with category, skill level, and `HH:MM` not longer than the date window (computed as days × 24 hours, plus 24). Sub-category is optional. The hour-line validator sets `isFormValid = true` whenever the time pattern matches, which clears an earlier category or skill failure on that row or a previous row (see Known gaps).

## Stored procedures & tables involved

> Live goal data is **`TTNI_EmployeeGoalSetup`** plus **`TTNI_TrainingHourInfo`** in the Training database. List/insert also read core-HRMS employee, org, and user synonyms. **`EmpGoal`** and **`TTNI_EmployeeGoalSetup_DP`** are catalogued leftovers and are not on this call chain. **`TConfiguration` / `TTrainingConfiguration`** are employer defaults, not this page. There is no domain page that names which of these procedures is live; the live path is the v1 DAL `execute` names above.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TTNI_EmployeeGoalSetup` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/TTNI_EmployeeGoalSetup.sql` | One hour-target period per employee. `EmpGoalId` IDENTITY PK. Check `CK_EmployeeGoal_ValidateDates` calls `ValidateEmpGoalBetweenDates`. No FK to employee/org. | `llm-wiki/reference/tables/training.md` |
| `TTNI_TrainingHourInfo` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/TTNI_TrainingHourInfo.sql` | Hour lines per goal. `TrainingHours` is `varchar` storing **minutes**. `FK_TrainingHourInfo_EmpGoalId` → `TTNI_EmployeeGoalSetup`. `TrainingType` / `SkillLevel` / `TrainingSubCategory` have no FK (lookups). | same |
| `TLOOKUP` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/TLOOKUP.sql` | Boot returns the employer’s lookups. The form filters category parent `3500` and skill parent `4500`. The list joins the same parents and shows `All` when the type does not match. No FK declared. | same |
| `TEmployerDetails` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployerDetails.sql` | Organisation name on the grid; root employer for lookup scope. Synonym to core HRMS. | core employer in `llm-wiki/reference/tables/hrms.md` |
| `TEMPLOYEE` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEMPLOYEE.sql` | Active flag on the org and BU expand branches; email (opened with `Sp_OpenEncryptionKeys`) on the list payload. | same |
| `TEmployeeInfo` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployeeInfo.sql` | Names, employment number, business-unit id used when expanding the audience. | same |
| `TOrgHierarchyDetails` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TOrgHierarchyDetails.sql` | `BUName` on the grid (`UnitID` = goal `BusUnitId`). | same |
| `TUsers` / `TUserEmployee` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TUsers.sql`, `TUserEmployee.sql` | Role expansion in insert (`TUsers.IsActive = 'Y'`). | core user tables in `llm-wiki/reference/tables/hrms.md` |
| `TCLAIM` / `TCLAIM_ASSIGNMENT` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/` | Claims returned at SPA boot. `TR017` is the constant this page’s unused helper checks; `TR022` is global org access. | `llm-wiki/reference/tables/training.md` |
| `EmpGoal` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/EmpGoal.sql` | Import-style leftover (planned/trained hours). Not read or written here. | same |
| `TTNI_EmployeeGoalSetup_DP` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/TTNI_EmployeeGoalSetup_DP.sql` | `_DP` staging copy. Not on this path. | same |
| `Sp_TR_GetUserSetupDetails` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetUserSetupDetails.sql` | First recordset is claims; second is `TLOOKUP`. | — |
| `Sp_TR_GetGoalSetupList` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetGoalSetupList.sql` | Admin grid, including concatenated `AssignedHours` as `H:MM`. Opens encryption keys before reading `TEMPLOYEE.EmailID`. | — |
| `Sp_TR_InsertEmployeeGoalSetup` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_InsertEmployeeGoalSetup.sql` | Expand audience; delete same-employee same-date goal rows; insert; return new `EmpGoalId`s. | — |
| `Sp_TR_InsertTrainingHourInfo` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_InsertTrainingHourInfo.sql` | Parse `HH:MM` to minutes; insert one hour row per new `EmpGoalId`. | — |
| `Sp_TR_DeleteEmpTrainingGoalSetting` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_DeleteEmpTrainingGoalSetting.sql` | Delete hour rows then the goal row. | — |
| `ValidateEmpGoalBetweenDates` | `HRMS-DATABASE/HRMS-TRAINING/FUNCTIONS/ValidateEmpGoalBetweenDates.sql` | Overlap check used by the table CHECK (count of overlapping rows for that employee must not exceed 1). | — |
| `SP_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/SP_GetGlobalAccessEmployerList.sql` → `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Org dropdown. The Training synonym script points at `[HRM-CL-Prod]`. | — |
| `Sp_TR_GetAllRoles` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetAllRoles.sql` | Role search. | — |
| `Sp_TR_GetUnitNames` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetUnitNames.sql` | BU search. | — |
| `Sp_TR_AllSearchEmployee` | Called from `employeeDAL.js`; **no** matching script under `HRMS-DATABASE` | Employee search. | — |

## Table relationships

Declared FKs are taken from each table's `CREATE TABLE`. `TTNI_EmployeeGoalSetup` has none to employee or organisation. The only declared FK on this feature is `TTNI_TrainingHourInfo.EmpGoalId`. The other edges are the joins the live procedures use, labelled the same way domain docs label an undeclared key. Cardinality follows those joins (many goal rows per employee and per organisation).

```mermaid
erDiagram
  TTNI_EmployeeGoalSetup ||--o{ TTNI_TrainingHourInfo : "EmpGoalId (FK_TrainingHourInfo_EmpGoalId)"
  TEmployerDetails ||--o{ TTNI_EmployeeGoalSetup : "EmployerId via synonym (no FK declared)"
  TEMPLOYEE ||--o{ TTNI_EmployeeGoalSetup : "EmployeeId via synonym (no FK declared)"
  TEmployeeInfo ||--o{ TTNI_EmployeeGoalSetup : "EmployeeId via synonym (no FK declared)"
  TOrgHierarchyDetails ||--o{ TTNI_EmployeeGoalSetup : "UnitID to BusUnitId via synonym (no FK declared)"
  TEMPLOYEE ||--o{ TEmployeeInfo : "EmployeeId and EmployerId via synonym (no FK declared)"
  TLOOKUP ||--o{ TTNI_TrainingHourInfo : "Lookup_ID to TrainingType and SkillLevel (no FK declared)"
  TUsers ||--o{ TUserEmployee : "UserID via synonym (role expand, no FK declared)"
  TUserEmployee }o--|| TEmployeeInfo : "EmployeeID via synonym (no FK declared)"
```

## Known gaps

- **No SystemModel-2 page** for Manage Goal Setting, and **no** `llm-wiki/domain` lifecycle page. The `llm-wiki` folder is absent from the TDG HRMS DB repo; citations are the Backstage mirror (`content/llm-wiki`). Behaviour above is from SourceCode + procedure scripts.
- **Left-nav name is Manage Goal Setting.** `TR022` is the separate **global access** claim for the organisation picker. PMS Goal Setting is a different product area.
- **SPA talks v1, not v3.** Goal URLs in the v3 block of `apiURLConstants.js` are commented out (lines 504–750). v1 `authMiddleware.js` has JWT verification commented out. v3 goal insert/list/delete still skip `GetIsEmployer_CustNoisValidAccess`.
- **Grid does not load without `TR022`.** `loadGoalSetupList` runs only when `selectedEmployerIds` is non-empty, and that state is set only by `OrganizationMultiSelectDropDown`, which mounts only when `hasGlobalAccess`. A direct `loadGoalSetupList(userInfo.employerId)` call is commented out. Without `TR022` the grid stays on its initial `showLoading: true`. With `TR022`, the dropdown pre-selects the current employer and then loads.
- **`canIManageGoalSetting` is never called.** `trainingGoalSetup.js` tests `if (canIManageGoalSetting)` (the function object, always truthy), so `showOrganization` is always true and the org dropdown always appears. `TR017` does not gate the form.
- **No whole-organisation assign from this form.** Validation requires BU, role, or employee. `prepareFormObjectToPost` then sends `SelectedOrganizationIds: []`, so `Sp_TR_InsertEmployeeGoalSetup`’s `@pEmployerId` branch is unused here. The else branch that would send the organisation id is unreachable while that validation holds.
- **Role and named-employee expansion skip `IsActive`.** Only the organisation and business-unit branches require `TEMPLOYEE.IsActive = 'Y'`. The role branch requires `TUsers.IsActive = 'Y'` and an employer in `@pSelectedEmployers`. Named employees are inserted with no active or employer filter.
- **Insert “replace same dates” can fail the hour FK.** The delete inside `Sp_TR_InsertEmployeeGoalSetup` targets `TTNI_EmployeeGoalSetup` for employees in the expanded set whose existing row has the same start and end. `@EmployeeID` has no date columns, so `StartDate` / `EndDate` in that subquery bind to the goal row being deleted. The delete does **not** remove `TTNI_TrainingHourInfo` first. `FK_TrainingHourInfo_EmpGoalId` has no `ON DELETE CASCADE`. Coordinators who need to change hours delete from the grid (which does remove hour rows) and save again. Overlapping *different* dates fail `CK_EmployeeGoal_ValidateDates`; BLL catch returns `false` and the SPA always shows “Goal already exists for selected date range.”
- **Empty audience still looks like success.** If expand matches nobody, insert returns no `EmpGoalId`s, BLL skips hours, commits, and returns `true` → “Employee goal settings are added successfully.”
- **Hour-line `validateForm` can clear earlier failures.** When `HH:MM` matches, it sets `isFormValid = true`, which undoes a missing category or skill on that row or an earlier row. A later row, or the “hours longer than the window” check on the same row, can set it false again. Sub-category is not required.
- **URL case.** SPA calls `/TNI/deleteEmpTrainingGoalSetting`; Express registers `/DeleteEmpTrainingGoalSetting`. Employee helpers use `/Employee/GetEmployeeDetails`, `/Employee/ViewCostCenterDetails`, and `/Employee/GetGlobalAccessEmployerList`, while `routeIndex.js` mounts the router at `/employee` and the route file registers `getEmployeeDetails`, `viewCostCenterDetails`, and `GetGlobalAccessEmployerList`. Role search uses `/employee/GetAllRoles` against registered `/getAllRoles`. Express matching is case-sensitive; Windows IIS often still matches.
- **Employee search `CountryId`.** The SPA query key is `CountryId`. `employeeController.js` reads `req.query.countryId`, so the DAL `CountryId` input is undefined unless the host folds query-key case. `Sp_TR_AllSearchEmployee` has no script in `HRMS-DATABASE`, so the effect of a null country is not visible in this repo.
- **`AddGoalSetting` has no aspx.** Client-side `navigate` from the list works; a full refresh of `/HRM/Training/AddGoalSetting` has no WebForms host.
- **No edit.** The grid has delete and export only. `clearSelectedEmployeeDetails` is passed into `EmployeeSearch` but is not defined on the setup page.
- **`EmpGoal`**, **`TTNI_EmployeeGoalSetup_DP`**, and **`TConfiguration` / `TTrainingConfiguration`** are unused by this menu item. **Assign Training** and the My Trainings **trainingGoal** chart consume goal hours elsewhere.

## Reference

Confidence is **medium**: Manage Goal Setting was traced to v1 `TNI_DAL` / `TNI_BLL` / `employeeDAL` `file:line` and the goal procedures, whose table lists come from the procedure scripts. There is no domain `erDiagram` to reuse. The hour-info FK is from DDL and `llm-wiki/reference/tables/training.md`; the other edges are the joins those scripts use. The v1-vs-v3 live-path finding is from the current `apiURLConstants.js` comment fence. `Sp_TR_AllSearchEmployee` is executed by the DAL and has no script in the database repo.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Training/ManageGoalSetting.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TNI/Containers/trainingGoalList.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TNI/Containers/trainingGoalSetup.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TNI/Components/TrainingGoalSetup/HoursSelector/trainingHoursSelector.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TNI/Components/TrainingGoalSetup/HoursSelector/trainingHoursSelectorItem.js`
- `HRMS.Web/HRMS.Web/HRM/Training/setupUser.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Common/apiURLConstants.js`, `routeConstants.js`, `claimConstants.js`, `AppConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Training/SharedComponent/UI/OrganizationMultiSelectDropDown/organizationMultiSelectDropDown.js`
- `HRMS.Web/HRMS.Web/HRM/Training/SharedComponent/UI/EmployeeSearch/employeeSearch.js`
- `HRMS.Web/HRMS.Web/HRM/Training/SharedComponent/UI/BusinessUnitSearch/businessUnitSearch.js`
- `HRMS.Web/HRMS.Web/HRM/Training/SharedComponent/UI/RoleSearch/roleSearch.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/app.js`, `Routes/routeIndex.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Routes/TNIRoutes.js`, `employeeRoutes.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Controllers/TNIController.js`, `employeeController.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/BusinessLogicLayer/TNI_BLL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/DataAccessLayer/TNI_DAL.js`, `employeeDAL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Middlewares/authMiddleware.js`
- v3 twins (not the live SPA path): `TNIRoutes_v3.js`, `TNIController_v3.js`, `TNI_DAL_v3.js`, `TNI_BLL_v3.js`

### TDG HRMS DB

- Backstage mirror `content/llm-wiki/architecture/module-catalog.md` — `HRMS-TRAINING` / database `Training` (no `llm-wiki` tree in the DB repo)
- Backstage mirror `content/llm-wiki/reference/tables/training.md` — `TTNI_EmployeeGoalSetup`, `TTNI_TrainingHourInfo`, `TLOOKUP`, `EmpGoal`, `TCLAIM` (no domain lifecycle page; hour-info Depends on `TTNI_EmployeeGoalSetup`)
- Backstage mirror `content/llm-wiki/glossary/acronyms.md` — TNI = Training Needs Identification
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` — left-nav **Manage Goal Setting** value 118 under LMS / TNI Setup
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TTNI_EmployeeGoalSetup.sql`, `TTNI_TrainingHourInfo.sql`, `TLOOKUP.sql`, `EmpGoal.sql`
- `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployerDetails.sql`, `TEMPLOYEE.sql`, `TEmployeeInfo.sql`, `TOrgHierarchyDetails.sql`, `TUsers.sql`, `TUserEmployee.sql`, `SP_GetGlobalAccessEmployerList.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetGoalSetupList.sql`, `Sp_TR_InsertEmployeeGoalSetup.sql`, `Sp_TR_InsertTrainingHourInfo.sql`, `Sp_TR_DeleteEmpTrainingGoalSetting.sql`, `Sp_TR_GetAllRoles.sql`, `Sp_TR_GetUnitNames.sql`, `Sp_TR_GetUserSetupDetails.sql`
- `HRMS-DATABASE/HRMS-TRAINING/FUNCTIONS/ValidateEmpGoalBetweenDates.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql`
