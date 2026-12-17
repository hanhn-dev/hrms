---
confidence: medium
last-analyzed: 2026-12-16
menu: Employee Management
submenu: Compensation
---

# Compensation

## Overview

An HR user opens **Employee Management → Compensation** to maintain employee salary structures for an organisation they can access. Live DEV `TMenuDetails` MenuId **144** uses NavigateURL `~/HRM/Employee/Compensation.aspx` (`MenuName` Compensation / Compension). That ASPX stamps session fields and loads the DashBoard React bundle into `#root`. The React route `COMPENSATION_ENTRY` mounts `CompensationWrapper`, which shows permission-gated sub-tabs **Compensation Entry** (tab `622`) and **Compensation Report** (tab `623`).

On **Compensation Entry**, the user picks an organisation, loads the salary pivot grid, and either edits one employee’s structure (annexure, effective date, payout month, compensation type, currency, component amounts) or bulk-uploads a spreadsheet. Saving posts salary rows into `TEmployeeSalaryStructure` via `SP_InsertEmployeeSalaryStructure`, including optional **salary revision** fields (`AppraisalCycleId`, increment/correction amounts, fixed %, monthly CTC inputs). The grid shows an **Assessment Cycle Name** column; clicking a row with a PMS recommendation opens a read-only recommendation popup. Bulk templates include an Assessment Cycle dropdown. After a successful save, Node fire-and-forgets a Compa-Ratio snapshot batch. When customer flag `IsExternalPayrollDataSyncEnabled` is on, an accordion can sync Hive payroll data into the same salary tables. **Compensation Report** runs filtered Compa-Ratio group/employee result sets for grid view or Excel/PDF export.

`Compensation_New.aspx` is a React shell sibling; it is **not** the menu NavigateURL. Admin structure/annexure masters and the Annexure Template Designer (tab `625`) live under **Admin Configuration → Setup Compensation** (separate guide). SystemModel-2 documents the revision/annexure-template work under `docs/SystemModels/SystemModel-2/domain/contexts/payroll-core.md`. Table one-liners for related masters are sparse in `content/llm-wiki/reference/tables/hrms.md` (`CompensationAnnexure`, `TCompensationStructure`, `TExternal_Payroll_Configuration`); there is no dedicated domain lifecycle page for this screen.

**Who's involved:**

- **HR / compensation admin** — enters and edits employee compensation; may run payroll sync and the report.
- **Role / user tab grants** — decide whether Entry, Report, or both are visible and editable under menu 144.
- **Employee (subject)** — salary rows are written for them; they do not open this screen for self-service here.

## Workflow

```mermaid
flowchart TD
  Nav["Employee Management → Compensation menu 144"] --> Host["Compensation.aspx"]
  Host --> Spa["CompensationWrapper"]
  Spa --> Perm["Role/user tab rights"]
  Spa --> Org["GET global-access employers"]
  Perm --> Entry["Compensation Entry tab 622"]
  Perm --> Report["Compensation Report tab 623"]

  Entry --> Pivot["GET GetEmployeeSalaryStructurePivot"]
  Entry --> Lookups["Annexures / structure / currency / types / employees"]
  Entry --> Cycles["GET GetEmployerSalaryRevisionCycles"]
  Entry --> Edit["Single-employee form"]
  Entry --> Bulk["Bulk upload validate + insert"]
  Edit --> RevDet["GET GetEmployeeSalaryRevisionDetails"]
  Edit --> Save["POST InsertEmployeeSalaryStructure"]
  Bulk --> Save
  Save --> ESS[("TEmployeeSalaryStructure")]
  Save --> CR["SP_InsertUpdateEmployeeSalaryStructureCompaRatioBatch async"]
  Entry --> Pms["GET GetCompensationPMSRecommendation"]

  Entry --> Ext["ExternalPayrollCompensation"]
  Ext --> Sync["POST SyncExternalPayrollData"]
  Sync --> Batch["SP_InsertEmployeeSalaryStructureBatch"]
  Batch --> ESS

  Report --> Filters["GET GetCompaRatioFilterOptions"]
  Report --> Run["POST GetCompensationReport"]
  Run --> CRTables[("Compa-Ratio population + salary")]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor User as HR user
  participant UI as Compensation Entry
  participant App as dashboard API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user submits one employee compensation form
  User->>UI: Fill employee, annexure, dates, type, amounts, optional revision
  UI->>App: POST /dashboard/InsertEmployeeSalaryStructure
  App->>SP: SP_InsertEmployeeSalaryStructure with SalaryComponentTableType TVP
  SP->>DB: insert TEmployeeSalaryStructure rows for next SalaryId
  App-->>UI: success
  Note over User,DB: End - grid refreshes with new salary structure
```

Bulk upload follows the same insert API after `USP_ValidateCompensationBulkUploadEmployees`, resolving Assessment Cycle name → `AppraisalCycleId`. Node may then call `SP_InsertUpdateEmployeeSalaryStructureCompaRatioBatch` without awaiting it.

## Entry points

Menu NavigateURL confirmed in DEV `TMenuDetails` for MenuId **144**: `~/HRM/Employee/Compensation.aspx` (not `Compensation_New.aspx`).

| Entry | Purpose |
|---|---|
| `~/HRM/Employee/Compensation.aspx` | Live host. Session fields + `dashboard_react.*.min.js` into `#root`. |
| `Compensation_New.aspx` | Alternate React host; not registered as the menu URL. |
| `Areas/Dashboard/Components/CompensationWrapper.js` | Org picker, tabs 622/623, breadcrumb Employee Management / Compensation. |
| `EmployeeCompensation.js` → `CompensationEntry.js` | Entry grid, form, bulk upload, history, salary revision, external payroll panel. |
| `CompaRatio/CompaRatioReport.js` | Report tab filters, grid, export. |
| `routeConstants.COMPENSATION_ENTRY` | `/HRM/Employee/Compensation.aspx`. |

Legacy WebForms markup remains under a hidden `display:none` block on `Compensation.aspx`; runtime UI is the React mount. No business postback is used for Entry/Report actions.

## Code → database call chain

| UI | API | DAL (`file:line`) | Stored procedure |
|---|---|---|---|
| Org list (`CompensationWrapper.js:63`) | `GET /dashBoard/GetGlobalAccessEmployerList` | `GetGlobalAccessEmployerList` (`dashBoardDAL.js:827`) | `SP_GetGlobalAccessEmployerList` |
| Role tabs (`useTabPermission.js`) | `GET /dashboard/GetPermissionRoleTabDetails` | `GetPermissionRoleTabDetails` (`dashBoardDAL.js:856`) | `Sp_AdminRoleM_GetTabRoleDet` |
| User tabs (`useTabPermission.js`) | `GET /dashboard/GetPermissionUserTabDetailsByuserId` | `GetPermissionUserTabDetailsByuserId` (`dashBoardDAL.js:841`) | `Sp_GetTabUserDetails` |
| Annexure pivot (`CompensationEntry.js:492`) | `POST /dashboard/GetAllCompensationAnnexureTest` | `GetAllCompensationAnnexureTest` (`dashBoardDAL.js:2962`) | `SP_GetUniqueCompensationAnnexure` |
| Currency (`CompensationEntry.js:713`) | `GET /dashboard/GetAllCurrency` | `GetAllCurrency` (`dashBoardDAL.js:2936`) | `SP_CM_GetCurrency` |
| Compensation types (`CompensationEntry.js:729`) | `GET /dashboard/GetCompensationReferencedata` | `GetCompensationReferenceData` (`dashBoardDAL.js:5181`) | `SP_GetCompensationReferenceData` |
| External payroll flag (`CompensationEntry.js:745`) | `GET /dashboard/getExternalPayrollConfigDetails` | `GetExternalPayrollConfigDetails` (`dashBoardDAL.js:4089`) | `SP_GetPayrollSubmitDetails` |
| Annexure list (`CompensationEntry.js:785`) | `POST /dashboard/GetAllCompensationAnnexure` | `GetAllCompensationAnnexure` (`dashBoardDAL.js:2747`) | `SP_GetAllCompensationAnnexure` |
| Default structure (`CompensationEntry.js:786`) | `GET /dashboard/GetCompensationStructureByName` | `GetCompensationStructureByName` (`dashBoardDAL.js:5301`) | `SP_GetCompensationStructureByName` → nested `SP_InsertDefaultUpdateCompensationStructureComponents` |
| Earnings components | `POST /recruitment/compensationGetAllEarningSalaryComponent` | `CompensationGetAllEarningSalaryComponent` (`recruitmentDAL.js:11417`) | `SP_CompensationGetAllEarningSalaryComponent` |
| Salary grid (`CompensationEntry.js:837`) | `GET /dashboard/GetEmployeeSalaryStructurePivot` | `GetEmployeeSalaryStructurePivot` (`dashBoardDAL.js:6146`) | `SP_GetEmployeeSalaryStructure_Pivot` |
| Employee picker (`CompensationEntry.js:923`) | `GET /dashBoard/GetEmployeeListByOrgAndEmployeeId` | `GetEmployeeListByOrgAndEmployeeId` (`dashBoardDAL.js:4042`) | `Sp_employeeListByEmployerAndEmployee` |
| Grid column config (`CompensationEntry.js:967`) | `GET /leave/getGridConfig` | leave DAL | `SP_GetGridConfig` |
| Detail rows | `GET /dashboard/GetEmployeeSalaryStructure` | `GetEmployeeSalaryStructure` (`dashBoardDAL.js:5524`) | `SP_GetEmployeeSalaryStructure` |
| Candidate structure | `GET /dashboard/GetRecruitmentCandidateSalaryStructure` | `GetRecruitmentCandidateSalaryStructure` (`dashBoardDAL.js:5168`) | `Get_RecruitmentCandidate_SalaryStructure` |
| Employee header (`CompensationEntry.js:992`) | `GET /dashboard/GetEmployeeDetailsForCompensation` | `GetEmployeeDetailsForCompensation` (`dashBoardDAL.js:5154`) | `SP_GetEmployeeDetailsForCompensation` |
| Revision cycles (`CompensationEntry.js:1050`) | `GET /dashboard/GetEmployerSalaryRevisionCycles` | `GetEmployerSalaryRevisionCycles` (`dashBoardDAL.js:6669`) | `SP_GetEmployerSalaryRevisionCycles` |
| Revision details (`CompensationEntry.js:387`) | `GET /dashboard/GetEmployeeSalaryRevisionDetails` | `GetEmployeeSalaryRevisionDetails` (`dashBoardDAL.js:6572`) | `SP_GetEmployeeSalaryRevisionDetails` |
| PMS recommendation popup (`CompensationEntry.js:3158`) | `GET /dashboard/GetCompensationPMSRecommendation` | `GetCompensationPMSRecommendation` (`dashBoardDAL.js:6655`) | `SP_GetCompensationPMSRecommendation` |
| Bulk validate | `POST /dashboard/ValidateCompensationBulkUploadEmployees` | `ValidateCompensationBulkUploadEmployees` (`dashBoardDAL.js:5560`) | `USP_ValidateCompensationBulkUploadEmployees` |
| Save / bulk save (`CompensationEntry.js:1791`) | `POST /dashboard/InsertEmployeeSalaryStructure` | `InsertEmployeeSalaryStructure` (`dashBoardDAL.js:5321`) | `SP_InsertEmployeeSalaryStructure` (+ async `SP_InsertUpdateEmployeeSalaryStructureCompaRatioBatch`) |
| Annexure by employee (`CompensationEntry.js:2937`) | `GET /recruitment/getCompAnnexureAccBUIdLocEmpId` | `GetCompAnnexureAccBUIdLocEmpId` (`recruitmentDAL.js:11025`) | `SP_GetCompensationAnnexureAccBUIdLocationEmployeeid` |
| History | `POST /dashboard/GetCompensationHistory` | `GetCompensationHistory` (`dashBoardDAL.js:5592`) | `SP_GetEmployeeSalaryStructure_History` |
| Mapping check | `GET /dashboard/GetCompensationComponentMapping` | `GetCompensationComponentMapping` (`dashBoardDAL.js:5641`) | `SP_GetCompensationComponentMapping` |
| Sync history | `GET /dashboard/GetPayrollSyncHistory` | `GetPayrollSyncHistory` (`dashBoardDAL.js:6107`) | `SP_GetPayrollSyncHistory` |
| Start sync | `POST /dashboard/SyncExternalPayrollData` | `SyncExternalPayrollData` (`dashBoardDAL.js:5819`) | `USP_InsertPayrollSyncHistory`, `SP_InsertEmployeeSalaryStructureBatch`, `SP_UpdatePayrollSyncHistory` (+ Hive HTTP) |
| Report filters | `GET /dashboard/GetCompaRatioFilterOptions` | `GetCompaRatioFilterOptions` (`dashBoardDAL.js:6441`) | `SP_GetCompaRatioFilterOptions` |
| Report grid/export | `POST /dashboard/GetCompensationReport` | `GetCompensationReport` (`dashBoardDAL.js:6363`) | `SP_GetCompensationReport` |

Routes also exist for `ValidateEmployeeSalaryRevision` / `SaveEmployeeSalaryRevision` / `GetPMSRecommendationForSalaryRevision` (SystemModel-2 payroll-core). Compensation Entry today drives revision through revision-details GETs plus revision fields on `InsertEmployeeSalaryStructure`; the dedicated validate/save revision POSTs are not called from `CompensationEntry.js`.

## API endpoints

No WebForms postback for Entry/Report business actions. Live routers are `DashBoardRoutes.js`, `RecruitmentRoutes.js`, and leave grid-config under `/api`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/dashBoard/GetGlobalAccessEmployerList` | `employeeId` query | Organisation dropdown | `DashBoardRoutes.js` |
| GET | `/dashboard/GetPermissionRoleTabDetails` | `EmployerId`, `RoleId` | Role tab rights for menu 144 | `DashBoardRoutes.js:63` |
| GET | `/dashboard/GetPermissionUserTabDetailsByuserId` | `EmployerId`, `UserId` | User tab rights | `DashBoardRoutes.js` |
| POST | `/dashboard/GetAllCompensationAnnexureTest` | body `employerId` | Annexure/component pivot | `DashBoardRoutes.js:148` |
| GET | `/dashboard/GetAllCurrency` | none | Currency list | `DashBoardRoutes.js` |
| GET | `/dashboard/GetCompensationReferenceData` | `employerId` | Compensation types | `DashBoardRoutes.js` |
| GET | `/dashboard/getExternalPayrollConfigDetails` | `customerId` | External payroll enabled / URLs | `DashBoardRoutes.js:244` |
| POST | `/dashboard/GetAllCompensationAnnexure` | body `employerId` | Annexure dropdown | `DashBoardRoutes.js:147` |
| GET | `/dashboard/GetCompensationStructureByName` | `employerId`, `compensationStructureName` | Default structure bootstrap | `DashBoardRoutes.js` |
| POST | `/recruitment/compensationGetAllEarningSalaryComponent` | body employer/structure/annexure | Component definitions | `RecruitmentRoutes.js` |
| GET | `/dashboard/GetEmployeeSalaryStructurePivot` | `employerId`, `loggedInEmployeeId` | Entry grid | `DashBoardRoutes.js:411` |
| GET | `/dashBoard/GetEmployeeListByOrgAndEmployeeId` | `EmployerId`, `EmployeeId` | Employee picker | dashboard routes |
| GET | `/leave/getGridConfig` | `employeeId`, `PageName` | Column layout | leave routes |
| GET | `/dashboard/GetEmployeeSalaryStructure` | `employerId`, optional employee | Latest component rows | `DashBoardRoutes.js` |
| GET | `/dashboard/GetRecruitmentCandidateSalaryStructure` | `employeeId`, `employerId` | Candidate annexure rows | `DashBoardRoutes.js` |
| GET | `/dashboard/GetEmployeeDetailsForCompensation` | `employeeId` | Name, BU, designation | `DashBoardRoutes.js` |
| GET | `/dashboard/GetEmployerSalaryRevisionCycles` | `employerId` | PMS cycles for bulk/form | `DashBoardRoutes.js:439` |
| GET | `/dashboard/GetEmployeeSalaryRevisionDetails` | `employerId`, `employeeId`, optional `appraisalCycleId` | Current CTC + cycles + recommendations | `DashBoardRoutes.js:434` |
| GET | `/dashboard/GetCompensationPMSRecommendation` | `employerId`, `salaryId`, `loggedInEmployeeId` | Read-only PMS popup | `DashBoardRoutes.js:438` |
| POST | `/dashboard/ValidateCompensationBulkUploadEmployees` | body EmpIds, AnnexureId | Bulk eligibility | `DashBoardRoutes.js:398` |
| POST | `/dashboard/InsertEmployeeSalaryStructure` | body array of salary payloads (incl. revision fields) | Insert salary structure | `DashBoardRoutes.js:357` |
| GET | `/recruitment/getCompAnnexureAccBUIdLocEmpId` | employerId, employeeId, CompensationEffectiveDate | Eligible annexures | `RecruitmentRoutes.js` |
| POST | `/dashboard/GetCompensationHistory` | employerId, employeeId, LoggedInEmployeeId | History panel | `DashBoardRoutes.js:400` |
| GET | `/dashboard/GetCompensationComponentMapping` | `employerId` | Mapping prerequisite for sync | `DashBoardRoutes.js` |
| GET | `/dashboard/GetPayrollSyncHistory` | `employerId` | Sync history | `DashBoardRoutes.js` |
| POST | `/dashboard/SyncExternalPayrollData` | employerId, custid, loggedInEmployeeId, employeeIds, … | Start Hive sync (gated by `IsExternalPayrollDataSyncEnabled`) | `DashBoardRoutes.js:406` |
| GET | `/dashboard/GetSyncProcessDetails` | status, syncHistoryId | Success/fail file | `DashBoardRoutes.js` |
| POST | `/dashboard/UpdateSyncProcessStatus` | syncHistoryId, status, FailureSummary | Cancel sync | `DashBoardRoutes.js` |
| GET | `/dashboard/GetCompaRatioFilterOptions` | employerId, loggedInEmployeeId, screenCode | Report filters | `DashBoardRoutes.js:423` |
| POST | `/dashboard/GetCompensationReport` | employerId, filters, resultMode GRID/EXPORT | Report data | `DashBoardRoutes.js:420` |

## Stored procedures & tables involved

Direct procedures this screen executes, plus one nested level. Existing database pages are linked where present.

| Object | Script | Role on this screen |
|---|---|---|
| [SP_GetGlobalAccessEmployerList](/docs/database/hrms/SP_GetGlobalAccessEmployerList) | existing page | Organisation dropdown |
| [Sp_AdminRoleM_GetTabRoleDet](/docs/database/hrms/Sp_AdminRoleM_GetTabRoleDet) | existing page | Role tab visibility |
| [Sp_GetTabUserDetails](/docs/database/hrms/Sp_GetTabUserDetails) | existing page | User tab visibility |
| [SP_GetUniqueCompensationAnnexure](/docs/database/hrms/SP_GetUniqueCompensationAnnexure) | `STOREPROCEDURE/SP_GetUniqueCompensationAnnexure.sql` | Annexure/component pivot |
| [SP_CM_GetCurrency](/docs/database/hrms/SP_CM_GetCurrency) | `STOREPROCEDURE/SP_CM_GetCurrency.sql` | Currency list from `TCountry` |
| [SP_GetCompensationReferenceData](/docs/database/hrms/SP_GetCompensationReferenceData) | matching script | Compensation types |
| [SP_GetPayrollSubmitDetails](/docs/database/hrms/SP_GetPayrollSubmitDetails) | matching script | External payroll config |
| [SP_GetAllCompensationAnnexure](/docs/database/hrms/SP_GetAllCompensationAnnexure) | matching script | Annexure list from `CompensationAnnexure` |
| [SP_GetCompensationStructureByName](/docs/database/hrms/SP_GetCompensationStructureByName) | matching script | Default structure; may create via nested procedure |
| [SP_InsertDefaultUpdateCompensationStructureComponents](/docs/database/hrms/SP_InsertDefaultUpdateCompensationStructureComponents) | nested from by-name get | Seeds `DefaultCompensationStructure` |
| [SP_CompensationGetAllEarningSalaryComponent](/docs/database/hrms/SP_CompensationGetAllEarningSalaryComponent) | matching script | Earning component definitions |
| [SP_GetEmployeeSalaryStructure_Pivot](/docs/database/hrms/SP_GetEmployeeSalaryStructure_Pivot) | matching script | Entry grid; nested location/BU + decrypt helpers |
| [Sp_employeeListByEmployerAndEmployee](/docs/database/hrms/Sp_employeeListByEmployerAndEmployee) | matching script | Employee picker |
| [SP_GetGridConfig](/docs/database/hrms/SP_GetGridConfig) | matching script | `TGridColumnConfig` for `CompensationDetails_Grid` |
| [SP_GetEmployeeSalaryStructure](/docs/database/hrms/SP_GetEmployeeSalaryStructure) | `STOREPROCEDURE/sp_GetEmployeeSalaryStructure.sql` | Latest component-level salary rows |
| [Get_RecruitmentCandidate_SalaryStructure](/docs/database/hrms/Get_RecruitmentCandidate_SalaryStructure) | matching script | Candidate salary/annexure rows |
| [SP_GetEmployeeDetailsForCompensation](/docs/database/hrms/SP_GetEmployeeDetailsForCompensation) | matching script | Employee name/BU/designation |
| [SP_GetEmployerSalaryRevisionCycles](/docs/database/hrms/SP_GetEmployerSalaryRevisionCycles) | `STOREPROCEDURE/SP_GetEmployerSalaryRevisionCycles.sql` | PMS cycles for Entry/bulk |
| [SP_GetEmployeeSalaryRevisionDetails](/docs/database/hrms/SP_GetEmployeeSalaryRevisionDetails) | `STOREPROCEDURE/SP_GetEmployeeSalaryRevisionDetails.sql` | CTC card + cycles + recommendations |
| [SP_GetCompensationPMSRecommendation](/docs/database/hrms/SP_GetCompensationPMSRecommendation) | `STOREPROCEDURE/SP_GetCompensationPMSRecommendation.sql` | Read-only PMS recommendation popup |
| [USP_ValidateCompensationBulkUploadEmployees](/docs/database/hrms/USP_ValidateCompensationBulkUploadEmployees) | matching script | Bulk annexure eligibility |
| [SP_InsertEmployeeSalaryStructure](/docs/database/hrms/SP_InsertEmployeeSalaryStructure) | matching script | Insert into `TEmployeeSalaryStructure` (incl. revision columns) |
| [SP_InsertUpdateEmployeeSalaryStructureCompaRatioBatch](/docs/database/hrms/SP_InsertUpdateEmployeeSalaryStructureCompaRatioBatch) | nested from Node after insert | Freeze Compa-Ratio / category on saved SalaryIds |
| [SP_GetCompensationAnnexureAccBUIdLocationEmployeeid](/docs/database/hrms/SP_GetCompensationAnnexureAccBUIdLocationEmployeeid) | matching script | Annexures matching employee BU/location/date |
| [SP_GetEmployeeSalaryStructure_History](/docs/database/hrms/SP_GetEmployeeSalaryStructure_History) | matching script | Historical salary rows |
| [SP_GetCompensationComponentMapping](/docs/database/hrms/SP_GetCompensationComponentMapping) | matching script | Mapping prerequisite for sync |
| [SP_GetPayrollSyncHistory](/docs/database/hrms/SP_GetPayrollSyncHistory) | matching script | Sync history |
| [USP_InsertPayrollSyncHistory](/docs/database/hrms/USP_InsertPayrollSyncHistory) | matching script | Create/upsert sync history row |
| [SP_UpdatePayrollSyncHistory](/docs/database/hrms/SP_UpdatePayrollSyncHistory) | matching script | Cancel / fail sync status |
| [SP_InsertEmployeeSalaryStructureBatch](/docs/database/hrms/SP_InsertEmployeeSalaryStructureBatch) | matching script | Batch insert during Hive sync |
| [SP_GetPayrollSyncFailureDetails](/docs/database/hrms/SP_GetPayrollSyncFailureDetails) | matching script | Failed sync records |
| [SP_GetPayrollSyncSuccessDetails](/docs/database/hrms/SP_GetPayrollSyncSuccessDetails) | matching script | Successful sync records |
| [SP_GetCompaRatioFilterOptions](/docs/database/hrms/SP_GetCompaRatioFilterOptions) | `STOREPROCEDURE/SP_GetCompaRatioFilterOption.sql` | Report filter options |
| [SP_GetCompensationReport](/docs/database/hrms/SP_GetCompensationReport) | matching script | Report GRID/EXPORT result sets |
| Nested helpers | existing pages | `Fn_DecryptData`, `Fn_GetEmployeeName`, `FN_GetEmployeeOrgName`, `FN_LocationBU_*`, encryption open/close, Compa-Ratio `FN_GetCompaRatio*` |

Primary write table: `TEmployeeSalaryStructure`. Lookups and masters: `CompensationAnnexure`, `TCompensationStructure`, `TEarningSalaryComponents`, `TCompensationReferenceData`, `TExternal_Payroll_Configuration`, `TPayrollSyncHistory`, `tCompensationComponentMapping`, Compa-Ratio config/population helpers. Catalog blurbs: `content/llm-wiki/reference/tables/hrms.md`.

## Table relationships

Declared FKs are sparse. Edges follow columns the Entry/Report/Sync procedures join or write.

```mermaid
erDiagram
  TEmployerDetails ||--o{ TEmployeeSalaryStructure : "Employer via employee"
  TEmployee ||--o{ TEmployeeSalaryStructure : "EmployeeId"
  TEmployeeInfo ||--|| TEmployee : "EmployeeId"
  CompensationAnnexure ||--o{ TEmployeeSalaryStructure : "AnnexureId (no FK declared)"
  TCompensationStructure ||--o{ CompensationAnnexure : "CompensationStructureId (shared column)"
  TEarningSalaryComponents ||--o{ TEmployeeSalaryStructure : "ComponentId"
  TCompensationReferenceData ||--o{ TEmployeeSalaryStructure : "CompensationTypeId"
  TCountry ||--o{ TEmployeeSalaryStructure : "CurrencyId"
  TEmployerDetails ||--o{ TExternal_Payroll_Configuration : "CustomerId via settings"
  TEmployerDetails ||--o{ TPayrollSyncHistory : "EmployerId"
  TPayrollSyncHistory ||--o{ TEmployeeSalaryStructure : "SyncHistoryId"
  TEarningSalaryComponents ||--o{ tCompensationComponentMapping : "ComponentId"
```

## Known gaps

- Live menu URL is `Compensation.aspx`; `Compensation_New.aspx` is an unused alternate host in source.
- Hidden classic WebForms upload UI remains in the ASPX but is not the active path once React mounts.
- `SP_InsertUpdateEmployeeSalaryStructureCompaRatioBatch` after save is fire-and-forget; snapshot failures do not fail the compensation save.
- `SP_GetEmployeeSalaryStructure_Pivot` uses `sp_executesql` dynamic SQL.
- External payroll sync mixes SQL with Hive HTTP; gated by `IsExternalPayrollDataSyncEnabled` (not only integration `isEnabled`).
- Dedicated `ValidateEmployeeSalaryRevision` / `SaveEmployeeSalaryRevision` routes exist but are not called from `CompensationEntry.js` today — revision lands through insert params + revision-details GETs.
- Admin **Setup Compensation** (structures, annexures, Annexure Template Designer tab 625) is a different menu; this guide only covers Employee Management → Compensation.
- No llm-wiki domain lifecycle page for this screen; ER edges are derived from procedure joins, not declared FKs.
- `TEmployeeSalaryStructure` itself has no one-liner in `content/llm-wiki/reference/tables/hrms.md`.

## Reference

Confidence is medium. The call chain was read from DEV menu rows, the ASPX host, `CompensationWrapper` / `CompensationEntry` / `ExternalPayrollCompensation` / `CompaRatioReport`, Core API dashboard/recruitment routes and DAL (including salary-revision methods), SystemModel-2 `payroll-core.md`, and matching `HRMS/STOREPROCEDURE` scripts. Nested walks stop at one level.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Employee/Compensation.aspx` and `.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Employee/Compensation_New.aspx` (not menu-registered)
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Dashboard/Components/CompensationWrapper.js`
- `CompensationEntry.js`, `EmployeeCompensation.js`, `ExternalPayrollCompensation.js`, `CompensationConstantsClient.js`
- `CompaRatio/CompaRatioReport.js`, `CompaRatio/useCompaRatioFilters.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`, `RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`, `recruitmentDAL.js`
- `docs/SystemModels/SystemModel-2/domain/contexts/payroll-core.md`

### TDG HRMS DB

- DEV `TMenuDetails` MenuId 144 NavigateURL `~/HRM/Employee/Compensation.aspx`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/` scripts named in the procedure table
- `content/llm-wiki/reference/tables/hrms.md` (`CompensationAnnexure`, `TCompensationStructure`, `TExternal_Payroll_Configuration`)
- Related Admin guide: `content/guides/admin-configuration/setup-compensation.md`
