---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Setup Compensation
---

# Setup Compensation

## Overview

An HR administrator opens **Admin Configuration → Setup Compensation** to decide how salaries are built for one organisation. The page is a WebForms host that only logs the visit and loads the dashboard React bundle. The React screen then shows an organisation picker and up to four permission-gated tabs on menu `407`: **Component Directory** (tab `308`), **Create Structure** (tab `309`), **Manage Reference Data** (tab `433`), and **Map Payroll Components** (tab `549`).

On **Component Directory** the administrator names a compensation structure, picks a currency, and maintains earning components for that structure (flat amounts, percentages, and custom formulas). **Create Structure** turns a structure into a named salary annexure with an effective date and assignments to business units, locations, designations, and employment types. Employees and candidates do not open this screen; later compensation entry and offer letters read these annexures. **Manage Reference Data** keeps the short list of compensation-type labels used when someone records an employee salary. **Map Payroll Components** appears only when the role has tab `549`. If the selected customer has external payroll sync turned on, the administrator maps each internal earning component to a Hive payroll component code. Unsaved mappings block leaving the page.

A fifth tab, **Annexure Template Designer** (tab `625`), is registered in the database and granted to Administrator and HR roles, but the React shell never checks tab `625` and SourceCode has no screen or API for it.

SystemModel-2 has no workflow page for this screen. `llm-wiki/domain/` has no compensation lifecycle page. Table one-liners for the structures, annexures, earnings, formulas, and external-payroll config live in `llm-wiki/reference/tables/hrms.md`.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Setup Compensation"] --> Host["CompensationSetup.aspx"]
  Host --> Spa["CompensationSetup.js"]
  Spa --> RoleTabs["GetPermissionRoleTabDetails"]
  Spa --> UserTabs["GetPermissionUserTabDetailsByuserId"]
  RoleTabs --> Visible["Union of tabs on menu 407"]
  UserTabs --> Visible
  Spa --> Org["GetGlobalAccessEmployerList"]
  Spa --> PayCfg["GetExternalPayrollConfigDetails"]

  Visible --> Dir["Component Directory tab 308"]
  Visible --> Annex["Create Structure tab 309"]
  Visible --> Ref["Manage Reference Data tab 433"]
  Visible --> Map["Map Payroll Components tab 549"]

  Dir --> StructGet["GetAllCompensationStructure"]
  StructGet --> SPStructGet["SP_GetAllCompensationStructure"]
  SPStructGet --> TStruct["TCompensationStructure"]
  Dir --> StructSave["InsertUpdateCompensationStructure"]
  StructSave --> SPStructSave["SP_InsertUpdateCompensationStructure"]
  SPStructSave --> TStruct
  SPStructSave --> TEarn["TEarningSalaryComponents"]
  Dir --> EarnSave["InsertUpdateEarningSalaryComponent"]
  EarnSave --> SPEarn["SP_InsertUpdateEarningSalaryComponent"]
  SPEarn --> TEarn
  Dir --> Formula["InsertUpdateCustomFormula"]
  Formula --> SPFormula["SP_InsertUpdateCustomFormula"]
  SPFormula --> TFormula["TCustomFormulas"]

  Annex --> AnnexSave["InsertCompensationAnnexure"]
  AnnexSave --> SPAnnex["SP_InsertUpdateCompensationAnnexure"]
  SPAnnex --> TAnnex["CompensationAnnexure"]

  Ref --> RefSave["Insert or Update or DeleteCompensationReferenceData"]
  RefSave --> SPRef["SP_Insert or Update or DeleteCompensationReferenceData"]
  SPRef --> TRef["TCompensationReferenceData"]

  Map --> MapSave["InsertUpdateCompensationComponentMapping"]
  MapSave --> SPMap["SP_InsertCompensationComponentMapping"]
  SPMap --> TMap["tCompensationComponentMapping"]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Create Structure tab
  participant App as dashboard API
  participant SP as SP_InsertUpdateCompensationAnnexure
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a salary annexure
  Admin->>UI: Enter name, effective date, assignments, and components, then Submit
  UI->>App: POST /dashboard/InsertCompensationAnnexure
  App->>SP: employer, structure, components, assignments
  alt AnnexureId is 0 or null
    SP->>DB: insert CompensationAnnexure
  else existing AnnexureId
    SP->>DB: update CompensationAnnexure
    opt UpdateFlag is 1
      SP->>DB: mark TAnnexureSalaryStructure updated
    end
  end
  App-->>UI: success and the annexure grid reloads
  Note over Admin,DB: End - the annexure is on the Create Structure grid
```

Saving a structure on Component Directory follows the same UI to API to procedure path through `SP_InsertUpdateCompensationStructure`, which writes `TCompensationStructure` and, on copy or first seed, `TEarningSalaryComponents` and `TCustomFormulas`. Mapping payroll components posts only rows that are not already mapped. The Node DAL runs `SP_InsertCompensationComponentMapping` once per row inside one transaction.

## Entry points

SystemModel-2 does not name this screen. The compiled host is `CompensationSetup.aspx`. Sibling copies `dashBoardDAL_V2.js`, `dashBoardDAL_V3.js`, and their controllers are not the live path: `routeIndex.js` mounts `DashBoardRoutes.js` at `/dashBoard` and does not mount the V3 dashboard router.

| Entry | Purpose |
|---|---|
| `~/HRM/DashBoard_React/CompensationSetup.aspx` | Host page. Logs activity `CompensationSetup` (`ActivityDescription` value `342`), binds session fields, loads `dashboard_react.*.min.js`. |
| `Areas/routes.js` | Lazy-loads `CompensationSetup` at `RouteConstants.COMPENSATION_SETUP` (`/HRM/Dashboard_React/CompensationSetup.aspx`). |
| `CompensationSetup.js` | Organisation picker, tab visibility for menu `407`, unsaved-mapping leave guard. |
| `CompensationStructure.js` then `SalaryComponent.js` then `EarningSalaryComponents.js` | Component Directory list and earning components. |
| `SalaryAnnexure.js` | Create Structure tab. |
| `ManageReferenceData.js` | Manage Reference Data tab. |
| `MapPayrollComponents.js` | Map Payroll Components tab. Hidden content when external payroll sync is off. |

There is no WebForms postback for setup actions. Business calls go to Core API `/dashboard/*` and one recruitment earnings list.

## Code → database call chain

| UI | API | DAL (`file:line`) | Stored procedure |
|---|---|---|---|
| Org list (`CompensationSetup.js:291`) | `GET /dashBoard/GetGlobalAccessEmployerList` | `GetGlobalAccessEmployerList` (`dashBoardDAL.js:827`) | `SP_GetGlobalAccessEmployerList` |
| Role tabs (`CompensationSetup.js:137`) | `GET /dashboard/GetPermissionRoleTabDetails` | `GetPermissionRoleTabDetails` (`dashBoardDAL.js:856`) | `Sp_AdminRoleM_GetTabRoleDet` |
| User tabs (`CompensationSetup.js:155`) | `GET /dashboard/GetPermissionUserTabDetailsByuserId` | `GetPermissionUserTabDetailsByuserId` (`dashBoardDAL.js:841`) | `Sp_GetTabUserDetails` |
| External payroll flag (`CompensationSetup.js:121`) | `GET /dashboard/getExternalPayrollConfigDetails` | `GetExternalPayrollConfigDetails` (`dashBoardDAL.js:4089`) | `SP_GetPayrollSubmitDetails` |
| Structure grid (`CompensationStructure.js:67`) | `POST /dashboard/GetAllCompensationStructure` | `GetAllCompensationStructure` (`dashBoardDAL.js:2733`) | `SP_GetAllCompensationStructure` |
| Default structure (`CompensationStructure.js:245`) | `GET /dashboard/GetCompensationStructureByName` | `GetCompensationStructureByName` (`dashBoardDAL.js:5302`) | `SP_GetCompensationStructureByName`, which may exec `SP_InsertDefaultUpdateCompensationStructureComponents` |
| Save structure (`CompensationStructure.js:393`) | `POST /dashboard/InsertUpdateCompensationStructure` | `InsertUpdateCompensationStructure` (`dashBoardDAL.js:2688`) | `SP_InsertUpdateCompensationStructure` |
| Delete structure (`CompensationStructure.js:151`) | `POST /dashboard/DeleteCompensationStructure` | `DeleteCompensationStructure` (`dashBoardDAL.js:2716`) | `SP_DeleteCompensationStructure` |
| Currency list (`CompensationStructure.js:80`) | `GET /dashboard/GetAllCurrency` | `GetAllCurrency` (`dashBoardDAL.js:2936`) | `SP_CM_GetCurrency` |
| Employer country (`CompensationStructure.js:75`) | `POST /dashboard/GetCountryId` | `GetCountryId` (`dashBoardDAL.js:2948`) | `SP_CM_GetCountryID` |
| Annexures using a component (`CompensationStructure.js:211`) | `POST /dashboard/GetAllAnnexureForSpecificComponentOrCompensationStructure` | `GetAllAnnexureForSpecificComponentOrCompensationStructure` (`dashBoardDAL.js:2867`) | `SP_GetAllAnnexureForSpecificComponentOrCompensationStructure` |
| Earnings list (`EarningSalaryComponents.js:116`) | `POST /recruitment/compensationGetAllEarningSalaryComponent` | `CompensationGetAllEarningSalaryComponent` (`recruitmentDAL.js:11392`) | `SP_CompensationGetAllEarningSalaryComponent` |
| Save earning (`EarningSalaryComponents.js:717`) | `POST /dashboard/InsertUpdateEarningSalaryComponent` | `InsertUpdateEarningSalaryComponent` (`dashBoardDAL.js:2807`) | `SP_InsertUpdateEarningSalaryComponent` |
| Delete earning (`EarningSalaryComponents.js:382`) | `POST /dashboard/DeleteEarningSalaryComponent` | `DeleteEarningSalaryComponent` (`dashBoardDAL.js:2853`) | `SP_DeleteEarningSalaryComponent` |
| Custom formula (`EarningSalaryComponents.js:750`) | `POST /dashboard/InsertUpdateCustomFormula` | `InsertUpdateCustomFormula` (`dashBoardDAL.js:3031`) | `SP_InsertUpdateCustomFormula` |
| Annexure list (`SalaryAnnexure.js:276`) | `POST /dashboard/GetAllCompensationAnnexure` | `GetAllCompensationAnnexure` (`dashBoardDAL.js:2747`) | `SP_GetAllCompensationAnnexure` |
| Annexure pivot (`SalaryAnnexure.js:298`) | `POST /dashboard/GetAllCompensationAnnexureTest` | `GetAllCompensationAnnexureTest` (`dashBoardDAL.js:2962`) | `SP_GetUniqueCompensationAnnexure` |
| Save annexure (`SalaryAnnexure.js:411`) | `POST /dashboard/InsertCompensationAnnexure` | `InsertCompensationAnnexure` (`dashBoardDAL.js:2760`) | `SP_InsertUpdateCompensationAnnexure` |
| Delete annexure (`SalaryAnnexure.js:834`) | `POST /dashboard/DeleteCompensationAnnexure` | `DeleteCompensationAnnexure` (`dashBoardDAL.js:2792`) | `SP_DeleteCompensationAnnexure` |
| Employees on annexure (`SalaryAnnexure.js:1154`) | `POST /dashboard/GetEmployeesAccToSalaryStructure` | `GetEmployeesAccToSalaryStructure` (`dashBoardDAL.js:5612`) | `SP_GetEmployeesAccToSalaryStructure` |
| Candidates on annexure (`SalaryAnnexure.js:1155`) | `POST /dashboard/GetCandidatesFromSalaryStructure` | `GetCandidatesFromSalaryStructure` (`dashBoardDAL.js:2988`) | `SP_GetCandidatesAccToSalaryStructure` |
| Business units (`SalaryAnnexure.js:215`) | `GET /recruitment/getBusinessUnits` | `GetBusinessUnits` (`recruitmentDAL.js:126`) | `SP_TS_GetAllBusinessUnit` |
| Designations (`SalaryAnnexure.js:225`) | `GET /dashboard/GetDesignationList` | `GetDesignationList` (`dashBoardDAL.js:2235`) | `SP_CM_GetTitle` |
| Employment types (`SalaryAnnexure.js:236`) | `GET /dashboard/GetEmploymentTypeList` | `GetEmploymentTypeList` (`dashBoardDAL.js:2249`) | `SP_CM_GetEmploymentTypeList` |
| Locations (`SalaryAnnexure.js:1468`) | `GET /dashboard/GetLocationsByEmployer` | `GetLocationsByEmployer` (`dashBoardDAL.js:5628`) | `SP_Admin_GetLocations` |
| Reference grid (`ManageReferenceData.js:66`) | `GET /dashboard/GetCompensationReferencedata` | `GetCompensationReferenceData` (`dashBoardDAL.js:5182`) | `SP_GetCompensationReferenceData` |
| Insert reference (`ManageReferenceData.js:447`) | `POST /dashboard/InsertCompensationReferenceData` | `InsertCompensationReferenceData` (`dashBoardDAL.js:5217`) | `SP_InsertCompensationReferenceData` |
| Update reference (`ManageReferenceData.js:449`) | `POST /dashboard/UpdateCompensationReferenceData` | `UpdateCompensationReferenceData` (`dashBoardDAL.js:5240`) | `SP_UpdateCompensationReferenceData` |
| Delete reference (`ManageReferenceData.js:392`) | `POST /dashboard/DeleteCompensationReferenceData` | `DeleteCompensationReferenceData` (`dashBoardDAL.js:5264`) | `SP_DeleteCompensationReferenceData` |
| Mapping list (`MapPayrollComponents.js:163`) | `GET /dashboard/GetCompensationComponentMapping` | `GetCompensationComponentMapping` (`dashBoardDAL.js:5642`) | `SP_GetCompensationComponentMapping` |
| Save mappings (`MapPayrollComponents.js:329`) | `POST /dashboard/InsertUpdateCompensationComponentMapping` | `InsertUpdateCompensationComponentMapping` (`dashBoardDAL.js:5656`) | `SP_InsertCompensationComponentMapping` once per new row |
| External components (`MapPayrollComponents.js:164`) | `GET /dashboard/GetExternalPayrollComponents` | `GetExternalPayrollComponents` (`dashBoardDAL.js:6072`) | `SP_GetPayrollSubmitDetails`, then Hive HTTP. No procedure lists external components. |
| Sync history (`MapPayrollComponents.js:319`) | `GET /dashboard/GetPayrollSyncHistory` | `GetPayrollSyncHistory` (`dashBoardDAL.js:6108`) | `SP_GetPayrollSyncHistory` |

## API endpoints

No WebForms postback. Live routers are `DashBoardRoutes.js` (mounted at `/dashBoard` in `routeIndex.js:22`) and `RecruitmentRoutes.js` (mounted at `/recruitment`). Express routing is case-insensitive, so the client paths `/dashboard/...` hit those routes. Most routes use `Authorize`. Body fields below are the ones the live DAL binds.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/dashBoard/getGlobalAccessEmployerList` | `employeeId` int, query, required | Organisation dropdown | `DashBoardRoutes.js:60` |
| GET | `/dashboard/GetPermissionRoleTabDetails` | `EmployerId` int required, `RoleId` int required | Role tab rights for menu 407 | `DashBoardRoutes.js:62` |
| GET | `/dashboard/GetPermissionUserTabDetailsByuserId` | `EmployerId` int required, `UserId` int required | User tab rights | `DashBoardRoutes.js:61` |
| GET | `/dashboard/getExternalPayrollConfigDetails` | `customerId` query, required | External payroll flag, base URL, provider | `DashBoardRoutes.js:243` |
| POST | `/dashboard/GetAllCompensationStructure` | body `employerId` int required | Structure grid | `DashBoardRoutes.js:125` |
| POST | `/dashboard/InsertUpdateCompensationStructure` | `CompensationStructureId` int, `CompensationStructureName` varchar, `employerId` int, `employeeId` int, `ComponentIds` varchar, `IsCopy` bit, `CopyFromCompensationStructureId` int, `Currency` int | Create, update, or copy a structure | `DashBoardRoutes.js:124` |
| POST | `/dashboard/DeleteCompensationStructure` | `employerId` int required, `CompensationStructureId` int required | Hard-delete a structure | `DashBoardRoutes.js:126` |
| GET | `/dashboard/GetCompensationStructureByName` | `employerId` query required, `compensationStructureName` query required | Load or seed `DefaultCompensationStructure` | `DashBoardRoutes.js:334` |
| GET | `/dashboard/GetAllCurrency` | none | Currency dropdown | `DashBoardRoutes.js:142` |
| POST | `/dashboard/GetCountryId` | body `employerId` int required | Employer country | `DashBoardRoutes.js:143` |
| POST | `/dashboard/GetAllAnnexureForSpecificComponentOrCompensationStructure` | `ComponentId` int, `CompensationStructureId` int | Annexures that still use a component or structure | `DashBoardRoutes.js:130` |
| POST | `/recruitment/compensationGetAllEarningSalaryComponent` | `employerId` int required, `CompensationStructureId` int, `ExcludeFixedComponents` int, `AnnexureId` int optional | Earnings grid | `RecruitmentRoutes.js:409` |
| POST | `/dashboard/InsertUpdateEarningSalaryComponent` | `ComponentId` int, `ComponentName`, `employerId`, `employeeId`, `ComponentType`, `CalculationType`, `DisplayName`, `SalaryMethod`, `SalaryValuePercentage` decimal, `SalaryComponentId`, `SubtractComponentFromId` int, `FlatAmount` int, `FlatAmountFrequency`, `IsActive` bit, `CompensationStructureId` int | Save an earning component | `DashBoardRoutes.js:127` |
| POST | `/dashboard/DeleteEarningSalaryComponent` | `employerId` int required, `ComponentId` int required | Hard-delete an earning | `DashBoardRoutes.js:129` |
| POST | `/dashboard/InsertUpdateCustomFormula` | `employerId` int, `ComponentId` int, `CustomAmount` float, `SecondCustomAmount` float, `CustomConditionId` int, component and operator strings, `CustomPercentageValue` float, `CustomFlatAmount` float, `isDelete` bit | Save or delete a custom formula | `DashBoardRoutes.js:160` |
| POST | `/dashboard/GetAllCompensationAnnexure` | body `employerId` int required | Annexure grid | `DashBoardRoutes.js:146` |
| POST | `/dashboard/GetAllCompensationAnnexureTest` | body `employerId` int required | Annexure component pivot | `DashBoardRoutes.js:147` |
| POST | `/dashboard/InsertCompensationAnnexure` | `employerId` int, `employeeId` int, `CompensationStructureId` int, `AnnexureName`, `AnnexureId` int (0 or null inserts), `EffectiveFrom` date, `AnnexureStatus` bit, `AnnexureDesc`, `AssignedBUs`, `ComponentId`, `ColouredComponentId`, `Notes`, `NotesToggle` bit, `AssignedLocations`, `UpdateFlag` bit, `ValidateComponentId`, `AssignedDesignations`, `Currency` int, `AssignedEmploymentTypes`. `AssignedGrades` is not bound. | Insert or update an annexure | `DashBoardRoutes.js:145` |
| POST | `/dashboard/DeleteCompensationAnnexure` | `employerId` int required, `AnnexureId` int required | Hard-delete an annexure | `DashBoardRoutes.js:148` |
| POST | `/dashboard/GetEmployeesAccToSalaryStructure` | query `employerId` int, `annexureId` int | Employees the procedure treats as using the annexure | `DashBoardRoutes.js:348` |
| POST | `/dashboard/GetCandidatesFromSalaryStructure` | body `employerId` int, `annexureId` int | Candidates linked to the annexure | `DashBoardRoutes.js:152` |
| GET | `/recruitment/getBusinessUnits` | `employerid` int required | Business unit multi-select | `RecruitmentRoutes.js:17` |
| GET | `/dashboard/GetDesignationList` | `employerId` int required | Designation multi-select | `DashBoardRoutes.js:116` |
| GET | `/dashboard/GetEmploymentTypeList` | `employerId` int required | Employment type multi-select | `DashBoardRoutes.js:117` |
| GET | `/dashboard/GetLocationsByEmployer` | `employerId` int required | Location multi-select | `DashBoardRoutes.js:323` |
| GET | `/dashboard/GetCompensationReferenceData` | `employerId` int required. DAL also accepts optional `ReferenceId`. | Reference grid | `DashBoardRoutes.js:327` |
| POST | `/dashboard/InsertCompensationReferenceData` | `referenceText` varchar(200), `referenceType` varchar(50), `createdBy` int, `employerId` int | Insert a compensation type | `DashBoardRoutes.js:328` |
| POST | `/dashboard/UpdateCompensationReferenceData` | `referenceId` int, `referenceText`, `referenceType`, `lastModifiedBy` int | Update a compensation type | `DashBoardRoutes.js:329` |
| POST | `/dashboard/DeleteCompensationReferenceData` | `referenceId` int required | Delete a compensation type | `DashBoardRoutes.js:330` |
| GET | `/dashboard/GetCompensationComponentMapping` | `employerId` int required | Mapping grid | `DashBoardRoutes.js:352` |
| POST | `/dashboard/InsertUpdateCompensationComponentMapping` | body `EmployerId` int, `EmployeeId` int, `components[]` with `ComponentId`, `ComponentName`, `ExternalComponentId`, `ExternalComponentName`, `ExternalComponentCode` | Insert new mappings | `DashBoardRoutes.js:353` |
| GET | `/dashboard/GetExternalPayrollComponents` | `custid` query required | Hive salary component list | `DashBoardRoutes.js:355` |
| GET | `/dashboard/GetPayrollSyncHistory` | `employerId` query required | Latest sync rows, used to block a save while status is Pending | `DashBoardRoutes.js:356` |

## Stored procedures & tables involved

`TDG HRMS DB` has no `llm-wiki` folder. The Backstage mirror `llm-wiki/reference/tables/hrms.md` catalogs several of these tables and has no domain page for this flow, so the relationships below come from the table scripts.

| Object | Script | Role on this screen |
|---|---|---|
| `SP_GetGlobalAccessEmployerList` | `HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Organisation dropdown |
| `Sp_AdminRoleM_GetTabRoleDet` | matching script | Role tab visibility |
| `Sp_GetTabUserDetails` | matching script | User tab visibility |
| `SP_GetPayrollSubmitDetails` | `STOREPROCEDURE/SP_GetPayrollSubmitDetails.sql` | Reads `TExternal_Payroll_Configuration`. Nested `Fn_DecryptData` only when credentials are requested |
| `SP_GetAllCompensationStructure` | `STOREPROCEDURE/SP_GetAllCompensationStructure.sql` | Structure grid from `TCompensationStructure` |
| `SP_InsertUpdateCompensationStructure` | `STOREPROCEDURE/SP_InsertUpdateCompensationStructure.sql` | Insert or update `TCompensationStructure`. Copy and default seed also write `TEarningSalaryComponents` and `TCustomFormulas`, reading `TComponentsMaster` |
| `SP_DeleteCompensationStructure` | `STOREPROCEDURE/SP_DeleteCompensationStructure.sql` | `DELETE` from `TCompensationStructure` |
| `SP_GetCompensationStructureByName` | `STOREPROCEDURE/SP_GetCompensationStructureByName.sql` | Select structure. If the name is missing, exec `SP_InsertDefaultUpdateCompensationStructureComponents` for `DefaultCompensationStructure` |
| `SP_InsertDefaultUpdateCompensationStructureComponents` | nested from the by-name get | Seeds the default structure and its components |
| `SP_CM_GetCurrency` | `STOREPROCEDURE/SP_CM_GetCurrency.sql` | Currency list |
| `SP_CM_GetCountryID` | `STOREPROCEDURE/SP_CM_GetCountryID.sql` | Employer country |
| `SP_GetAllAnnexureForSpecificComponentOrCompensationStructure` | matching script | Dependency check before delete |
| `SP_CompensationGetAllEarningSalaryComponent` | matching script | Earnings grid |
| `SP_InsertUpdateEarningSalaryComponent` | matching script | Insert or update `TEarningSalaryComponents` |
| `SP_DeleteEarningSalaryComponent` | matching script | `DELETE` from `TEarningSalaryComponents` |
| `SP_InsertUpdateCustomFormula` | matching script | Insert or update `TCustomFormulas` |
| `SP_GetAllCompensationAnnexure` | matching script | Annexure grid. Joins `TEarningSalaryComponents`, `TOrgHierarchyDetails`, `TLocation`, `TTitle`, `TGrade`, `TMEmploymentTypes` |
| `SP_GetUniqueCompensationAnnexure` | matching script | Annexure and component pivot |
| `SP_InsertUpdateCompensationAnnexure` | matching script | Insert or update `CompensationAnnexure`. When `UpdateFlag` is 1, also updates `TAnnexureSalaryStructure` |
| `SP_DeleteCompensationAnnexure` | matching script | `DELETE` from `CompensationAnnexure` |
| `SP_GetEmployeesAccToSalaryStructure` | matching script | Reads `TEmployeeSalaryStructure`. Uses `Fn_GetEmployeeName` |
| `SP_GetCandidatesAccToSalaryStructure` | matching script | Candidates using an annexure |
| `SP_TS_GetAllBusinessUnit` | matching script | Business unit list |
| `SP_CM_GetTitle` | matching script | Designation list |
| `SP_CM_GetEmploymentTypeList` | matching script | Employment types |
| `SP_Admin_GetLocations` | matching script | Locations |
| `SP_GetCompensationReferenceData` | matching script | Reference grid from `TCompensationReferenceData` |
| `SP_InsertCompensationReferenceData` | matching script | Insert reference |
| `SP_UpdateCompensationReferenceData` | matching script | Update reference |
| `SP_DeleteCompensationReferenceData` | matching script | Delete reference |
| `SP_GetCompensationComponentMapping` | matching script | Mapping grid from `tCompensationComponentMapping`. Uses `FN_GetEmployeeOrgName_Category` |
| `SP_InsertCompensationComponentMapping` | matching script | Insert one mapping row. No update or delete |
| `SP_GetPayrollSyncHistory` | matching script | Sync history from `TPayrollSyncHistory`. Uses `Fn_GetEmployeeName_ConfigurationBased` |
| `TCompensationStructure` | `TABLES/TCompensationStructure.sql` | Named structure. `ComponentIds` is a comma-separated list. Catalogued in `llm-wiki/reference/tables/hrms.md` |
| `CompensationAnnexure` | `TABLES/CompensationAnnexure.sql` plus `DDL/80748/80748-AlterTable.sql` | Annexure header. Later columns include `DesignationId`, `GradeId`, `EmploymentType`, `Currency`. Catalogued in `llm-wiki/reference/tables/hrms.md` |
| `TEarningSalaryComponents` | `TABLES/TEarningSalaryComponents.sql` | Earning components. Catalogued in `llm-wiki/reference/tables/hrms.md` |
| `TCustomFormulas` | `TABLES/TCustomFormulas.sql` | Formula rows keyed by `ComponentId` with no declared key to earnings. Catalogued in `llm-wiki/reference/tables/hrms.md` |
| `TCompensationReferenceData` | `DDL/80748/80748-AlterTable.sql` | Compensation-type text. Primary key `ReferenceId` only |
| `tCompensationComponentMapping` | `DDL/143334/143334-ddl.sql` | Internal component to Hive code. Primary key `MappingId` only |
| `TPayrollSyncHistory` | `DDL/143334/143334-ddl.sql` | Sync runs. `EmployerId` has no declared foreign key |
| `TExternal_Payroll_Configuration` | `TABLES/TExternal_payroll_configuration.sql` | Customer payroll API settings. Unique `CustomerId`, no foreign key. Catalogued in `llm-wiki/reference/tables/hrms.md` |
| `TEmployeeSalaryStructure` | `DDL/80748/80748-AlterTable.sql` | Employee salary rows the usage checks read. Primary key only |
| `TAnnexureSalaryStructure` | `TABLES/TAnnexureSalaryStructure.sql` | Candidate annexure amounts. `AnnexureId` has no declared foreign key. Catalogued in `llm-wiki/reference/tables/hrms.md` |

## Table relationships

None of the tables this screen writes declare a foreign key to each other. The lines below are the shared columns the setup procedures read or write. Cardinality is the shape of those columns, not a constraint.

```mermaid
erDiagram
  TEmployerDetails ||--o{ TCompensationStructure : "Employerid (no FK declared)"
  TCompensationStructure ||--o{ CompensationAnnexure : "CompensationStructureId (no FK declared)"
  TCompensationStructure ||--o{ TEarningSalaryComponents : "ComponentIds CSV (no FK declared)"
  TEarningSalaryComponents ||--o{ TCustomFormulas : "ComponentId (no FK declared)"
  TEarningSalaryComponents ||--o{ tCompensationComponentMapping : "ComponentId (no FK declared)"
  TEmployerDetails ||--o{ TCompensationReferenceData : "EmployerId (no FK declared)"
  TEmployerDetails ||--o{ TPayrollSyncHistory : "EmployerId (no FK declared)"
  CompensationAnnexure ||--o{ TEmployeeSalaryStructure : "AnnexureId (no FK declared)"
  CompensationAnnexure ||--o{ TAnnexureSalaryStructure : "AnnexureId (no FK declared)"
  TExternal_Payroll_Configuration {
    varchar CustomerId "unique, no FK declared"
  }
```

`CompensationAnnexure.CompensationStructureId` is `VARCHAR(MAX)` in `TABLES/CompensationAnnexure.sql`. The live DAL and `SP_InsertUpdateCompensationAnnexure` pass it as `INT`. Component membership on structures and annexures is a comma-separated id list, not a child table. `TExternal_Payroll_Configuration.CustomerId` is a unique `VARCHAR` matched to the organisation's customer number, not to `TEmployerDetails.Employerid`.

Annexure template tables in `DDL/140206.sql` do declare foreign keys (`TAnnexureTemplate` to sections, columns, rows, cell text, history, and usage log, plus `TDocumentTemplates.AnnexureTemplateId`). This screen never calls those procedures, so they are not on the diagram above.

## Known gaps

- Tab `625` **Annexure Template Designer** is inserted by `DML/140206.sql` under menu `407`, mapped to module `18`, and granted to Administrator and HR. `CompensationSetup.js` only tests tabs `308`, `309`, `433`, and `549`. SourceCode has no annexure-template component or API. `SP_EnsureDefaultAnnexureTemplate` is called from that DML, not from this screen.
- `SP_GetEmployeesAccToSalaryStructure` filters `TA.EmployeeId = @Employerid` while the DAL passes the organisation id as `@EmployerId`. `SP_GetAllCompensationAnnexure` uses the same comparison (`ESS.EmployeeId = TCS.Employerid`) to decide `IsEditAllowed` and `IsDeleteAllowed`.
- `SP_GetCompensationComponentMapping` loads `IsCrossReportingApplicable` by selecting `TEmployee` where `employeeid = @EmployerId`, so the employer id is treated as an employee id.
- `GetExternalPayrollComponents` calls Hive after `SP_GetPayrollSubmitDetails`. There is no procedure that lists external components.
- Structure, annexure, and earning deletes are hard `DELETE`. The delete scripts are still `CREATE PROCEDURE`, not `CREATE OR ALTER`.
- Grade assignment is commented out in `SalaryAnnexure.js` and the DAL does not bind `AssignedGrades`, while `SP_InsertUpdateCompensationAnnexure` still accepts `@AssignedGrades` and writes `GradeId`.
- `CompensationAnnexure.CompensationStructureId` is `VARCHAR(MAX)` in the table script and `INT` in the procedure and DAL.
- When an earlier tab is hidden, later tabs reuse `eventKey={1}`, so two visible tabs can share one key.
- `dashBoardDAL_V2.js`, `dashBoardDAL_V3.js`, and `DashBoardRoutes_V2.js` / `DashBoardRoutes_V3.js` repeat these methods. They are not mounted for this screen.
- SystemModel-2 has no page for this screen.

## Reference

Confidence is medium. The four live tabs, their Core API routes, and the procedures they execute were read from the current files. Confidence stays medium because tab `625` and its tables exist in the database with no UI caller, and because two procedures compare `EmployeeId` to the organisation id.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/CompensationSetup.aspx` and `CompensationSetup.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Components/CompensationSetup.js`
- `CompensationStructure.js`, `SalaryComponent.js`, `EarningSalaryComponents.js`, `SalaryAnnexure.js`, `ManageReferenceData.js`, `MapPayrollComponents.js`, `CompensationConstantsClient.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`, `DashBoardRoutes.js`, `RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`, `recruitmentDAL.js`
- `docs/SystemModels/SystemModel-2/` has no page for this screen

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/` scripts named in the procedure table
- `HRMS-DATABASE/HRMS/TABLES/TCompensationStructure.sql`, `CompensationAnnexure.sql`, `TEarningSalaryComponents.sql`, `TCustomFormulas.sql`, `TAnnexureSalaryStructure.sql`, `TExternal_payroll_configuration.sql`
- `HRMS-DATABASE/HRMS/DDL/80748/80748-AlterTable.sql` (`TCompensationReferenceData`, `TEmployeeSalaryStructure`, annexure assignment columns)
- `HRMS-DATABASE/HRMS/DDL/143334/143334-ddl.sql` (`tCompensationComponentMapping`, `TPayrollSyncHistory`)
- `HRMS-DATABASE/HRMS/DDL/140206.sql` and `DML/140206.sql` (Annexure Template Designer tables, tab `625`). Not called by this screen
- No `llm-wiki` tree in the database repo. Table blurbs for the catalogued objects are in the Backstage mirror `llm-wiki/reference/tables/hrms.md`. No domain page covers this flow
