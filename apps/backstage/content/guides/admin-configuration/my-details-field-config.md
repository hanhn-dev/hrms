---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: My Details Field Config
---

# My Details Field Config

## Overview

An HR administrator opens **Admin Configuration → My Details Field Config** (menu id 1154, parent menu 3) to decide, for each organisation, which My Details fields are mandatory, which are hidden, and from which date those flags apply. The menu row is named `My Details Field Config`. The WebForms host is `FieldConfiguration.aspx` under `HRM/PreOnBoarding`. On load the page logs activity `MyDetailsFieldConfig` (enum value 345), copies the signed-in employee into hidden inputs, and loads the Pre-Onboarding React bundle. That bundle reads the hidden inputs into Redux (`ActiveUsersReducer`) and mounts `FieldConfigurationPage`, whose title is **My Details Field Config**.

The page then loads four lists together: organisations under the employee's root employer, a configuration grid for every employer that shares that root, the lookup-item catalogue, and the section names that already have a mapping row for the signed-in employer where `POBLookupMaster.TCategoryID = 3`. When only one organisation comes back, it is selected and the organisation dropdown stays hidden. The administrator picks organisation(s) and section(s), sets **Effective From**, and toggles hide and mandatory on each field. Fields marked `IsDefault` stay visible and their mandatory flag stays locked. A hidden field also locks its mandatory checkbox. Submit posts every field currently shown for that section. View and Edit reload the employer-specific rows for that section and lock the organisation and section pickers. View History opens a modal of mandatory-flag changes for that organisation and section.

Employees fill My Details later; this screen is the administrator's configuration of those fields. SystemModel-2 has no workflow page for this menu. No `llm-wiki/domain` page covers these tables. The lookup catalogue entries are in `llm-wiki/reference/tables/hrms.md`.

**Who's involved:**

- **HR administrator** — sets mandatory and hide flags per organisation and section, with an Effective From date.
- **Employee** — uses My Details afterwards. The mapping rows written here are what those forms read.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to My Details Field Config"] --> Host["FieldConfiguration.aspx"]
  Host --> Redux["Hidden fields into ActiveUsersReducer"]
  Redux --> React["FieldConfigurationPage"]
  React --> Init["getFieldConfigurationData"]
  Init --> Orgs["GET GetEmployerList"]
  Init --> Cfg["GET GetMyDetailsConfiguration"]
  Init --> Items["GET GetLookUpItemsForMyDetails"]
  Init --> Master["GET GetLookUpMaster"]
  Orgs --> SpOrgs["SP_GetEmployerList"]
  Cfg --> SpCfg["USP_GetMyDetailsFieldsConfig"]
  Items --> SpItems["SP_GetLookUpItems_MyDetails"]
  Master --> SqlMaster["inline SQL POBLookupMaster"]
  React --> Edit["View or Edit a grid row"]
  Edit --> ByEmp["GET GetLookupItemsByEmployer"]
  ByEmp --> SpByEmp["SP_Get_EmployerMyDetails"]
  React --> Hist["View History"]
  Hist --> SpHist["USP_GetMyDetailsFieldsConfig_History"]
  React --> Save["Submit section fields"]
  Save --> Upd["POST UpdateLookupItems"]
  Upd --> SpUpd["USP_UpdateMyDetailsFieldsConfig"]
  SpUpd --> Map["POBLookupEmployerMapping"]
```

`GetLookUpMaster` runs inline SQL in `preOnBoardingDAL.js`. It keeps `TCategoryID = 3` and only sections that already have a `POBLookupEmployerMapping` row for the signed-in employer. The configuration grid procedure expands `@EmployerId` to every employer that shares that root employer.

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as FieldConfiguration React
  participant App as Core API preonboarding
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator submits hide and mandatory flags
  Admin->>UI: Choose organisations, section, Effective From, then Submit
  UI->>App: POST /preonboarding/UpdateLookupItems
  App->>SP: execute once per employerId inside one transaction
  SP->>DB: insert history for existing rows, then update or insert POBLookupEmployerMapping
  alt every employer call succeeds
    App-->>UI: JSON true
    UI->>App: GET /preonboarding/GetMyDetailsConfiguration
    App->>SP: USP_GetMyDetailsFieldsConfig
    SP->>DB: read active mapping counts for the root employer
    Note over Admin,DB: End - success toast and the configuration grid reloads
  else any employer call throws
    App-->>UI: error passed to next
    Note over Admin,DB: End - API transaction rolls back and the error toast shows
  end
```

Submit stays disabled while the date check in `Helper.isFuture` fails or no organisation is selected. The success toast text is `Saving fields configuration sucessfully.`

## Entry points

`docs/SystemModels/SystemModel-2` has no page for this menu. The live host is the Pre-Onboarding React route. Hooks under `Areas/FieldConfiguration/hooks/` (`useOrganizations`, `useSections`, `useMyDetailsConfiguration`, `useLookupItems`) are not imported by the page. `useLookupItems` would call `GetLookUpItems` with category `IsMyDetails`, which this screen does not use.

| Entry | Purpose |
|---|---|
| `~/HRM/PreOnBoarding/FieldConfiguration.aspx` | Left-nav host. `Page_Load` logs `MyDetailsFieldConfig` and writes employee, employer, role, and user id into hidden inputs. |
| `Store/Reducers/authReducer.js` registered as `ActiveUsersReducer` | Reads `hdnEmpId` and `hdnEmployerId` at module load. |
| `Areas/routes.js` → `FieldConfigurationPage` | React route for `/HRM/PreOnBoarding/FieldConfiguration.aspx`. |
| `Areas/FieldConfiguration/Container/FieldConfiguration.js` | Organisation, section, Effective From, field tables, configuration grid, history modal. |

There is no WebForms postback for load or save. Data goes through Core API `/preonboarding/*`.

## Code → database call chain

`Routes/routeIndex.js` mounts `PreOnBoardingRoutes` at `/preonboarding`. The React constants use those Version-1 paths. `PreOnBoardingRoutes_V2.js` and `preOnBoardingDAL_V2.js` repeat the same method names and are not mounted from `routeIndex.js`.

| Entry | Method | Stored procedure / SQL |
|---|---|---|
| Page load identity | `Page_Load` (`FieldConfiguration.aspx.cs:19`) writes hidden fields; `authReducer.js:5` reads them; `FieldConfigurationPage.js:15` passes `employerId` and `employeeId` | none |
| Page load organisations | `getOrganizations` (`PreOnboardingHttpClient.js:13`) → `GetEmployerList` (`preOnBoardingController.js:429`) → `GetEmployerList` (`preOnBoardingDAL.js:717`) | `SP_GetEmployerList` (`@EmployeeId` = `req.EID`; `@GridId` left null) |
| Page load configuration grid | `getMyDetailsConfiguration` (`PreOnboardingHttpClient.js:24`) → `GetMyDetailsConfiguration` (`preOnBoardingController.js:516`) → `GetMyDetailsConfiguration` (`preOnBoardingDAL.js:974`) | `USP_GetMyDetailsFieldsConfig` |
| Page load catalogue | `getLookupItemsForMyDetails` (`PreOnboardingHttpClient.js:35`) → `GetLookUpItemsForMyDetails` (`preOnBoardingController.js:535`) → `GetLookupItemsForMyDetails` (`preOnBoardingDAL.js:1015`) | `SP_GetLookUpItems_MyDetails` |
| Page load sections | `getLookupMaster` (`PreOnboardingHttpClient.js:46`) → `GetLookUpMaster` (`preOnBoardingController.js:507`) → `GetLookUpMaster` (`preOnBoardingDAL.js:943`) | Inline SQL on `POBLookupMaster` joined to `POBLookupEmployerMapping` |
| View / Edit row | `handleActionConfiguration` (`FieldConfiguration.js:101`) → `getLookupItemsByEmployer` (`PreOnboardingHttpClient.js:58`) → `GetLookupItemsByEmployer` (`preOnBoardingController.js:546`) → `GetLookupItemsByEmployer` (`preOnBoardingDAL.js:1036`) | `SP_Get_EmployerMyDetails` |
| View History | `viewConfigurationHistory` (`FieldConfiguration.js:141`) → `GetMyDetailsConfigurationHistory` (`preOnBoardingController.js:525`) → `GetMyDetailsConfigurationHistory` (`preOnBoardingDAL.js:994`) | `USP_GetMyDetailsFieldsConfig_History` (calls `Fn_GetEmployeeName`) |
| Submit | `submit` (`Section.js:40`) sends the full `fields` array → `handleSubmit` (`FieldConfiguration.js:62`) → `UpdateLookupItems` (`preOnBoardingController.js:557`) → `UpdateLookupItems` / `_UpdateLookupItems` (`preOnBoardingDAL.js:1059`, `:1086`) | `USP_UpdateMyDetailsFieldsConfig` via UDT `UDT_POBLookUp_FieldItems` |
| After a successful save | `reloadConfigurations` (`FieldConfigurationContext.js:87`) | `USP_GetMyDetailsFieldsConfig` |

Init orchestration is `getFieldConfigurationData` in `FieldConfigurationContext.js:28`. `Promise.allSettled` still reads `.value` from each result, including a rejected call.

## API endpoints

No WebForms postback. The React page calls Core API. Every route below uses the `Authorize` middleware. Controllers return `200` with `res.json` of the recordset, or `true` after a successful save. They do not validate the query or body before calling the DAL.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/preonboarding/GetEmployerList` | query `employeeId` (string, sent by the client, unused); DAL uses auth `req.EID` (`sql.Int`, required) | Organisations under the employee's root employer | `preOnBoardingController.js:429` |
| GET | `/preonboarding/GetMyDetailsConfiguration` | query `employerId` (string, required by the client URL) bound to `@EmployerId VARCHAR(100)` | Configuration grid | `preOnBoardingController.js:516` |
| GET | `/preonboarding/GetLookUpItemsForMyDetails` | query `employerId` (string) bound to `@EmployerIds VARCHAR(100)` | Catalogue rows for a new section selection | `preOnBoardingController.js:535` |
| GET | `/preonboarding/GetLookUpMaster` | query `employerid` (string) | Section list | `preOnBoardingController.js:507` |
| GET | `/preonboarding/GetLookupItemsByEmployer` | query `employerId` (string), `pobLookupId` (string), both bound as `sql.Int` | Employer-scoped fields for View and Edit | `preOnBoardingController.js:546` |
| GET | `/preonboarding/GetMyDetailsConfigurationHistory` | query `employerId` (string), `pobLookupID` (string) | History modal rows | `preOnBoardingController.js:525` |
| POST | `/preonboarding/UpdateLookupItems` | JSON body `employeeId` (number), `employerIds` (number array), `effectiveFrom` (date or null), `lookupItems` (array). Each item must supply `POBLookupID`, `POBLookupItemsID`, `IsMandatory`, `IsHide` | Save flags for each selected organisation | `preOnBoardingController.js:557` |

`Features/FieldConfiguration/router.js` is the Employee Information Configuration API (`/GetSectionsEmployeeInfo`, country-wise fields, custom fields). It is a different menu.

## Stored procedures & tables involved

The live save and load procedures are the ones in the call chain above, executed from `preOnBoardingDAL.js`. `TDG HRMS DB` has no `llm-wiki` tree. The Backstage mirror's domain pages do not describe these tables. Catalogue blurbs for three of them are in `llm-wiki/reference/tables/hrms.md`.

| Object | File | Purpose |
|---|---|---|
| `SP_GetEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerList.sql` | Active employers sharing the employee's `rootemployerid`, plus `ParentEmployerid` and a `TRRS_GRID_CONFIG` dropdown blob when `@GridId` matches |
| `USP_GetMyDetailsFieldsConfig` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetMyDetailsFieldsConfig.sql` | One grid row per employer and section (`TCategoryID = 3`, `IsActive = 1`) with `MAX(EffectiveFrom)` and mandatory counts |
| `SP_GetLookUpItems_MyDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetLookUpItems_MyDetails.sql` | Catalogue items for the first employer id in the string. `IsHide` is returned as 0. Display text prefers `POBCandidateCountryFields` |
| `SP_Get_EmployerMyDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_EmployerMyDetails.sql` | Active mapping rows for one section and employer, with the section's max `EffectiveFrom` |
| `USP_GetMyDetailsFieldsConfig_History` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetMyDetailsFieldsConfig_History.sql` | History rows for one employer and section, newest first |
| `Fn_GetEmployeeName` | `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName.sql` | Display name for `HistoryCreatedBy` |
| `USP_UpdateMyDetailsFieldsConfig` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_UpdateMyDetailsFieldsConfig.sql` | History insert for existing rows, then update those rows, then insert missing mapping rows |
| `UDT_POBLookUp_FieldItems` | `HRMS-DATABASE/HRMS/UDT/UDT_POBLookUp_FieldItems.sql` | Table type of employer, lookup, item, `IsMandatory`, `IsHide` |
| Inline `GetLookUpMaster` | `preOnBoardingDAL.js` | Section list. Same tables as the grid, limited to the signed-in employer |

`USP_UpdateMyDetailsFieldsConfig` writes a history row only when a mapping row already exists for that employer, section, and item. The following insert sets `IsActive = 1`, `IsPreOnboarding = 1`, `IsMyDetails = 1`, and `IsEmployeeCreation = NULL`, and does not write history for that new row. The history modal (`ConfigurationHistoryModal.js`) shows `IsMandatory` as Mandatory or Non Mandatory. The procedure also returns `IsHide` and `IsHide_NewValue`, which the modal leaves unused.

Primary tables: `POBLookupMaster`, `POBLookupItems`, `POBLookupEmployerMapping`, `POBLookupEmployerMapping_History`, `POBCandidateCountryFields`, `TEmployerDetails`, `TEmployee` (employer list only), `TRRS_GRID_CONFIG` (employer list only, and only when `GridId` is null on this call).

## Table relationships

No `llm-wiki/domain` diagram covers these tables. `llm-wiki/reference/tables/hrms.md` lists `POBLookupMaster`, `POBLookupItems`, and `POBLookupEmployerMapping` with no declared foreign-key target. The `CREATE TABLE` scripts for those three tables, and `DDL/65852` for `POBCandidateCountryFields`, declare primary keys and no `FOREIGN KEY`. Edges below are the join columns the procedures use.

Baseline `TABLES/` scripts omit columns the procedures read and write. `TCategoryID` is added on `POBLookupMaster` in `DDL/65034/Alter Table.sql`. `IsDefault` is added on `POBLookupItems` in `DML/65746/DML - POBLookupItems.sql`. `EffectiveFrom` and `IsHide` are added on `POBLookupEmployerMapping` in `DDL/68542/POBLookupEmployerMappingAlterTable.sql`. `IsMyDetails`, `IsPreOnboarding`, and `IsEmployeeCreation` are added in `DDL/68542/alter POBLookupiteams-mapping table.sql`. History shape is `DDL/68542/POBLookupEmployerMapping_HistoryTable.sql`. `USP_UpdateMyDetailsFieldsConfig` also sets `UpdatedBy` and `UpdatedDtm` on the mapping table; a script that adds those two columns was not found in this repo.

```mermaid
erDiagram
  POBLookupMaster {
    int POBLookupID PK
    varchar LookupCategory
    varchar DisplayText
    int TCategoryID "no FK declared"
  }
  POBLookupItems {
    int POBLookupItemsID PK
    int POBLookupID "no FK declared"
    varchar ColumnName
    varchar DisplayText
    bit IsMandatory
    bit IsDefault
  }
  POBLookupEmployerMapping {
    int POBLookupEmployerMappingID PK
    int EmployerID "no FK declared"
    int POBLookupID "no FK declared"
    int POBLookupItemsID "no FK declared"
    bit IsMandatory
    bit IsHide
    date EffectiveFrom
    bit IsActive
    bit IsMyDetails
  }
  POBLookupEmployerMapping_History {
    int POBLookupEmployerHistoryID PK
    int POBLookupEmployerMappingID "no FK declared"
    int EmployerID "no FK declared"
    bit IsMandatory
    bit IsMandatory_NewValue
    bit IsHide
    bit IsHide_NewValue
  }
  POBCandidateCountryFields {
    int POBCandidateCountryFieldID PK
    int EmployerID "no FK declared"
    int POBLookupID "no FK declared"
    int POBLookupItemsID "no FK declared"
    varchar DisplayText
  }
  TEmployerDetails {
    int Employerid PK
    varchar EmployerName
    int rootemployerid "no FK declared"
    int ParentEmployerid "no FK declared"
  }
  POBLookupMaster ||--o{ POBLookupItems : "POBLookupID (no FK declared)"
  POBLookupMaster ||--o{ POBLookupEmployerMapping : "POBLookupID (no FK declared)"
  POBLookupItems ||--o{ POBLookupEmployerMapping : "POBLookupItemsID (no FK declared)"
  TEmployerDetails ||--o{ POBLookupEmployerMapping : "EmployerID (no FK declared)"
  POBLookupEmployerMapping ||--o{ POBLookupEmployerMapping_History : "mapping id copy (no FK declared)"
  POBLookupItems ||--o{ POBCandidateCountryFields : "POBLookupItemsID (no FK declared)"
  TEmployerDetails ||--o{ POBCandidateCountryFields : "EmployerID (no FK declared)"
```

## Known gaps

- Menu DML `DML/68542/2. Menu Items Script.sql` stores NavigateURL `/HRM/PreOnboarding/FieldConfiguration.aspx`. The page folder and React route use `PreOnBoarding`. On Windows/IIS those paths resolve to the same file.
- `GetLookUpMaster` is inline SQL. A section appears only when the signed-in employer already has a mapping row and `TCategoryID = 3`.
- The organisation request sends `employeeId` on the query string. The controller executes `SP_GetEmployerList` with `req.EID`. The procedure returns `ParentEmployerid` and `SelectedOrgs`. `OrganizationSelect` uses `Employerid` and `EmployerName` only. The DAL does not pass `@GridId`.
- `Helper.isFuture` (`helper.js:222`) treats a date as allowable when its UTC day-of-month is greater than or equal to today's UTC day-of-month. Empty is rejected. The comparison is the day number, so a date in another month can pass or fail independently of the calendar month. Today is allowed.
- `Section.submit` posts the full current field list. The `updatedFields` ref is not what gets saved.
- The history modal renders mandatory old and new values. Hide old and new values come back from `USP_GetMyDetailsFieldsConfig_History` and are not shown.
- A brand-new mapping row is inserted without a history row in the same procedure call.
- `SP_GetLookUpItems_MyDetails` keeps the first id from `@EmployerIds`, does not filter `TCategoryID`, and returns `IsHide` as 0.
- Baseline `TABLES/POBLookup*.sql` omit columns the procedures use. An `ADD` script for mapping `UpdatedBy` and `UpdatedDtm` was not found, though the update procedure sets both.
- `Areas/FieldConfiguration/hooks/*` are unused by this page. `preOnBoardingDAL_V2.js` duplicates the DAL methods and is not the mounted route.
- `HRMS.CoreAPI/.../Features/FieldConfiguration/` is Employee Information Configuration, a separate menu that shares the words "field config".
- A second `SP_GetEmployerList.sql` exists under `HRMS-DATABASE/HRM-TIMEPORT/STOREPROCEDURE/`. This screen calls the procedure through `preOnBoardingDAL.js`.
- SystemModel-2 has no page for this menu. Employee My Details screens that later read these mapping rows are outside this call chain.
- The success toast spells the word as `sucessfully`.
- `getFieldConfigurationData` uses `Promise.allSettled` and then reads every `.value`, so a failed init call can put `undefined` into state.

## Reference

Confidence is high for this menu's page, Core API routes, and the HRMS procedures those routes execute. Employee My Details consumers of the mapping rows were left out of the call chain on purpose.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/FieldConfiguration.aspx`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/FieldConfiguration.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Store/Reducers/authReducer.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Store/Reducers/allreducer.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Common/helper.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Areas/FieldConfiguration/FieldConfigurationPage.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Areas/FieldConfiguration/FieldConfigurationContext.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Areas/FieldConfiguration/Container/FieldConfiguration.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Areas/FieldConfiguration/Components/Section.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Areas/FieldConfiguration/Components/FieldTable.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Areas/FieldConfiguration/Components/ConfigurationHistoryModal.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Common/HttpClients/PreOnboardingHttpClient.js`
- `HRMS.Web/HRMS.Web/HRM/PreOnBoarding/Common/apiURLConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/PreOnBoardingRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/preOnBoardingController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/preOnBoardingDAL.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`MyDetailsFieldConfig = 345`)

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/DML/68542/2. Menu Items Script.sql` (menu name and NavigateURL; hierarchy XML also lists menu 1154 under Admin Configuration)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetMyDetailsFieldsConfig.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetLookUpItems_MyDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_EmployerMyDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetMyDetailsFieldsConfig_History.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_UpdateMyDetailsFieldsConfig.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName.sql`
- `HRMS-DATABASE/HRMS/UDT/UDT_POBLookUp_FieldItems.sql`
- `HRMS-DATABASE/HRMS/TABLES/POBLookupMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/POBLookupItems.sql`
- `HRMS-DATABASE/HRMS/TABLES/POBLookupEmployerMapping.sql`
- `HRMS-DATABASE/HRMS/DDL/65034/Alter Table.sql`
- `HRMS-DATABASE/HRMS/DML/65746/DML - POBLookupItems.sql`
- `HRMS-DATABASE/HRMS/DDL/65852/DDL -  POBCandidateCountryFields.sql`
- `HRMS-DATABASE/HRMS/DDL/68542/POBLookupEmployerMappingAlterTable.sql`
- `HRMS-DATABASE/HRMS/DDL/68542/POBLookupEmployerMapping_HistoryTable.sql`
- `HRMS-DATABASE/HRMS/DDL/68542/alter POBLookupiteams-mapping table.sql`
- `llm-wiki/reference/tables/hrms.md` (Backstage mirror; no domain page for this feature). `POBLookupMaster`, `POBLookupItems`, and `POBLookupEmployerMapping` are listed there with no foreign-key target.
