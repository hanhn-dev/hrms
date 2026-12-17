---
confidence: high
last-analyzed: 2026-12-16
menu: Performance Assessment
submenu: 9-Box Grid
---

# 9-Box Grid

## Overview

After an appraisal cycle has been rated, an HR administrator, an HR user, a compensation and benefits user, or a manager with reportees opens **Performance Assessment → 9-Box Grid** to see where people sit on a 3×3 performance × potential matrix. The live page is `~/HRM/PMS_React/NineBoxGrid.aspx`. It stamps the session employee and employer into hidden fields and mounts the React `NineBoxGrid` route. Nothing on this screen is saved. Bands are calculated when the procedures run.

On load the page asks for cycles that already have nine-box switched on (`IsEnableNineBoxGrid = 1`) and at least one row in `TPMS_AppraisalNineBoxGrid`, reads the employer final-score display format, and — when the signed-in role name is `ADMINISTRATOR`, `HR`, or `CNB` — fills the business-unit multi-select. It then selects the newest cycle and loads Matrix View. Each cell shows the employer’s label, color, and suggestive action from `TPMS_NineBoxGridDetails`, plus a short list of **approved** employees whose latest review frequency in that cycle landed in that Low / Moderate / High band. A **more** link opens a popup of those people. Grid View lists the same scoped employees in a table. Final Rating is shown as the score, the rating definition, or both (`IsPMSFinalScoreDisplayFormat` `F` / `R` / `B`). Search and Reset re-query. Reset returns to Matrix View and the newest cycle.

Performance comes from the cumulative rating (or the bell-curve normalized rating when the employer uses normalisation that way). Potential comes from `EmpPotentialByNineBoxValue` on the self-appraisal, or from the average weightage on `TPMS_NineBoxFinalReviewerQuestionnaire` when that value is 0. Those values are captured on the assessment form and under **Admin Configuration → Performance Management**, along with cell labels, colors, questionnaires, and per-cycle ranges.

SystemModel-2 treats nine-box as the calibration step of the appraisal workflow (`docs/SystemModels/SystemModel-2/behavior/workflows/performance-appraisal.md` and `domain/contexts/performance.md`). There is no llm-wiki domain page for these tables.

## Workflow

```mermaid
flowchart TD
  Menu["Performance Assessment / 9-Box Grid"] --> Page["NineBoxGrid.aspx"]
  Page --> Spa["NineBoxGrid container"]
  Spa --> Cycles["GET GetNinesBoxAssessmentCycles"]
  Spa --> Cfg["GET GetConfigurationValues"]
  Spa --> Bu["GET GetBusinessUnitByOrgEmployeeId"]
  Cycles --> CycleSp["Sp_AdminPMS_GetNinesBoxAssessmentCycles"]
  Cfg --> CfgSp["Sp_AdminPMS_GetConfigurationValues"]
  Bu --> BuSp["SP_PMS_GetBusinessUnitByOrg_EmployeeId"]
  CycleSp --> CycleTbl[("TPMSAppraisalCycles plus TPMS_AppraisalNineBoxGrid")]
  CfgSp --> CfgTbl[("TPMSEmployerConfiguration")]
  BuSp --> BuTbl[("TOrgHierarchyDetails")]
  Cycles --> Matrix["Newest cycle, Matrix View"]
  Matrix --> MatrixApi["GET GetNineBoxAssessmentMatrix"]
  MatrixApi --> MatrixSp["SP_PMS_GetNineBoxAssessmentMatrix"]
  MatrixSp --> Cells[("Approved names on TPMS_NineBoxGridDetails cells")]
  Grid["Search or Grid View"] --> ListApi["GET GetNineBoxAssessmentList"]
  ListApi --> ListSp["SP_PMS_GetNineBoxAssessmentList"]
  ListApi --> Enrich["Also GetConfigurationValues and GetAppraisalCycleRating"]
  Enrich --> ScaleSp["SP_PMS_GetRatingScaleDet"]
  Cells --> More["Cell more link"]
  More --> ListApi
```

Business-unit options are requested only when `hdnNineBoxIsHrAdminManagerCNB` is true. The multi-select is still on the page for other roles; it stays empty.

## Request journey

This screen has no write. The journey is the default Matrix View load after the cycle list returns. Grid View and the cell popup call `GetNineBoxAssessmentList` instead of the matrix procedure. The list handler also loads configuration and the cycle rating scale so it can format Final Rating before the JSON returns. The grid then formats again from `FinalRatingValue`.

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as NineBoxGrid SPA
  participant App as Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Performance Assessment 9-Box Grid
  User->>UI: open NineBoxGrid.aspx
  UI->>App: GET /api/performanceAssessment/GetNinesBoxAssessmentCycles
  App->>SP: Sp_AdminPMS_GetNinesBoxAssessmentCycles
  SP->>DB: cycles with nine-box enabled and range rows
  UI->>App: GET /api/performanceAssessment/GetConfigurationValues
  App->>SP: Sp_AdminPMS_GetConfigurationValues
  SP->>DB: read TPMSEmployerConfiguration including final-score format
  opt Role name is ADMINISTRATOR, HR, or CNB
    UI->>App: GET /api/performanceAssessment/GetBusinessUnitByOrgEmployeeId
    App->>SP: SP_PMS_GetBusinessUnitByOrg_EmployeeId
    SP->>DB: business units for the filter
  end
  UI->>App: GET /api/performanceAssessment/GetNineBoxAssessmentMatrix
  App->>SP: SP_PMS_GetNineBoxAssessmentMatrix
  SP->>DB: approved employees named onto nine-box cells
  Note over User,DB: End - matrix cells show labels, colors, and approved name snippets
```

## Entry points

> SystemModel-2 lists `NineBoxGrid` under `HRM/PerformanceAssessment`. Both WebForms pages compile. Left-nav menu id 601 was retargeted to the React shell by `HRMS-DATABASE/HRMS/DML/PMSRelease-React/MenuDetails.sql`. `NineBoxMatrixView` is also embedded, read-only and without the more link, on Assessment Status (`ViewAssessments.js`). That embed uses form-content rows, not these 9-Box Grid APIs.

| UI page / route | Purpose |
|---|---|
| `~/HRM/PMS_React/NineBoxGrid.aspx` | Left-nav **Performance Assessment → 9-Box Grid**. Stamps `hdnNineBoxEmpId`, `hdnNineBoxEmployerId`, `hdnNineBoxBusinessUnitLabel`, `hdnNineBoxIsHrAdminManagerCNB`. Logs activity `NineBoxGrid`. Hosts `#root`. |
| `RouteConstants.NINE_BOX_GRID` → `/HRM/PMS_React/NineBoxGrid.aspx` | Client route in `Areas/routes.js` mounting the `NineBoxGrid` container. |
| `~/HRM/PerformanceAssessment/NineBoxGrid.aspx` | Legacy WebForms postback. Same three read procedures via `PerformanceAssessmentBLL`. Business units via `ConfirmationBLL`. Left-nav opens the React page. |

## Code → database call chain

SPA base URL is Core API `/api` (`app.js` → `routeIndex.js` → `/performanceAssessment`). The React page code-behind does not call a procedure. Node DAL uses `mssql` `request().execute`. The legacy page uses Enterprise Library `GetStoredProcCommand`.

| Entry point | App method (`file:line`) | Stored procedure |
|---|---|---|
| Page mount → cycle dropdown | `NineBoxGrid.js` `__bindAppraisalCycleList` (`155`) → `GET_NINES_BOX_ASSESSMENT_CYCLES` (`apiURLConstants.js:75`) → `GetNinesBoxAssessmentCycles` (`performanceAssessmentController.js:1509`) → DAL `1828` / execute `1834` | `Sp_AdminPMS_GetNinesBoxAssessmentCycles` |
| Page mount → final-score format | `NineBoxGrid.js` `__loadFinalScoreDisplayFormat` (`114`) → `GET_CONFIG_VALUES` (`apiURLConstants.js:23`) → `GetConfigurationValues` (`performanceAssessmentController.js:1356`) → DAL `1563` / execute `1569` | `Sp_AdminPMS_GetConfigurationValues` |
| Page mount (Administrator / HR / CNB) → BU filter | `NineBoxGrid.js` `__bindOrganisationUnit` (`179`) → `GET_BUSINESS_UNIT_BY_ORG_EMPLOYEE_ID` (`apiURLConstants.js:78`) → `GetBusinessUnitByOrgEmployeeId` (`performanceAssessmentController.js:1567`) → DAL `1876` / execute `1883` | `SP_PMS_GetBusinessUnitByOrg_EmployeeId` |
| Auto-load / Search / Matrix radio | `NineBoxGrid.js` `__bindDataToNineBoxMatrixGrid` (`219`) → `GET_NINE_BOX_ASSESSMENT_MATRIX` (`apiURLConstants.js:77`) → `GetNineBoxAssessmentMatrix` (`performanceAssessmentController.js:1558`) → DAL `1859` / execute `1868` | `SP_PMS_GetNineBoxAssessmentMatrix` |
| Search / Grid radio | `NineBoxGrid.js` `__bindNineBoxGrid` (`200`) → `GET_NINE_BOX_ASSESSMENT_LIST` (`apiURLConstants.js:76`) → `GetNineBoxAssessmentList` (`performanceAssessmentController.js:1518`) → DAL `1842` / execute `1851`; controller also `GetConfigurationValues` (`1529`) and `GetAppraisalCycleRating` (`1540`) | `SP_PMS_GetNineBoxAssessmentList`; enrichment `Sp_AdminPMS_GetConfigurationValues`, `SP_PMS_GetRatingScaleDet` |
| Grid View rating-scale rows (SPA, in parallel with the list) | `NineBoxGrid.js` `__loadAppraisalCycleRatingScale` (`134`) → `GET_APPRAISAL_CYCLE_RATING` (`apiURLConstants.js:368`) → `GetAppraisalCycleRating` (`performanceAssessmentController.js:3374`) → DAL `5896` / execute `5902` | `SP_PMS_GetRatingScaleDet` |
| Cell **more** popup | `NineBoxGrid.js` `BindNineBoxEmployeeList` (`283`) → same list URL; filtered in the browser by the cell’s performance and potential levels | `SP_PMS_GetNineBoxAssessmentList` (same enrichment as the list handler) |
| Legacy cycles / list / matrix | `NineBoxGrid.aspx.cs` `__bindAppraisalCycleList` (`72`), `__bindNineBoxGrid` (`58`), `__bindDataToNineBoxMatrixGrid` (`164`) → `PerformanceAssessmentBLL.cs` `407` / `398` / `402` → `PerformanceAssessmentDAL.cs` `1176` / `1153` / `1164` | same three primary procedures |
| Legacy business units | `NineBoxGrid.aspx.cs` `__bindOrganisationUnit` (`80`) → `ConfirmationBLL.cs` `188` → `ConfirmationDAL.cs` `466` | `SP_PMS_GetBusinessUnitByOrg_EmployeeId` |

## API endpoints

All of these are `Authorize` GETs on `/api/performanceAssessment`. This page does not post a save. The handlers do not reject a missing query value; the page always sends the arguments below. Required means the procedure parameter has no default.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/performanceAssessment/GetNinesBoxAssessmentCycles` | query `employerId` (int, required) | Cycle dropdown, newest `AppraisalCycleId` first | `performanceAssessmentRoutes.js:167`, controller `1509` |
| `GET` | `/api/performanceAssessment/GetNineBoxAssessmentMatrix` | query `employerId` (int, required), `appraisalCycleId` (int, required), `organizationUnits` (string, optional; empty becomes NULL), `employeeId` (int, required) | Nine cell rows with label, color, and approved name HTML | `performanceAssessmentRoutes.js:169`, controller `1558` |
| `GET` | `/api/performanceAssessment/GetNineBoxAssessmentList` | same four query fields as the matrix | Employee rows. Handler rewrites `FinalRating` using config format and the rating scale, and adds `FinalRatingValue` | `performanceAssessmentRoutes.js:168`, controller `1518` |
| `GET` | `/api/performanceAssessment/GetConfigurationValues` | query `employerId` (int, required) | Employer PMS flags, including `IsPMSFinalScoreDisplayFormat` | `performanceAssessmentController.js:1356` |
| `GET` | `/api/performanceAssessment/GetBusinessUnitByOrgEmployeeId` | query `employeeId` (int, required), `employerId` (string, optional on the procedure, sent by the page) | Business-unit multi-select | `performanceAssessmentRoutes.js:170`, controller `1567` |
| `GET` | `/api/performanceAssessment/GetAppraisalCycleRating` | query `appraisalCycleId` (int, required for this page), `confirmationId` (int, optional, default 0; the URL helper sends 0) | Rating or weightage scale rows used to format Final Rating | `performanceAssessmentRoutes.js:341`, controller `3374` |

## Stored procedures & tables involved

> The menu and the legacy page both call the same three read procedures. The React list path is the one that also calls configuration and rating-scale procedures. Admin setup procedures (`Sp_AdminPMS_GetNineBoxGridDetails`, `Sp_AdminPMS_INSNineBoxGridDetails`, `Sp_AdminPMS_GetNineBoxQuestionnaire`, `Sp_AdminPMS_INSNineBoxQuestionnaire`) are not called from this menu.

No llm-wiki page covers these objects.

| Object | File path | Purpose | Page |
|---|---|---|---|
| `Sp_AdminPMS_GetNinesBoxAssessmentCycles` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPMS_GetNinesBoxAssessmentCycles.sql` | Distinct non-deleted cycles for the employer with `IsEnableNineBoxGrid = 1` and a join to `TPMS_AppraisalNineBoxGrid`, newest id first | — |
| `SP_PMS_GetNineBoxAssessmentMatrix` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetNineBoxAssessmentMatrix.sql` | Role-scoped placement. Returns every `TPMS_NineBoxGridDetails` cell for the employer. Name snippets include only `FormStatus = 'Approved'` | — |
| `SP_PMS_GetNineBoxAssessmentList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetNineBoxAssessmentList.sql` | Same scope and banding. `PerformanceLevel` and `GridLabel` are `'--'` unless the form is Approved | — |
| `Sp_AdminPMS_GetConfigurationValues` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPMS_GetConfigurationValues.sql` | Employer PMS configuration, including final-score display format, from `TPMSEmployerConfiguration` | — |
| `SP_PMS_GetBusinessUnitByOrg_EmployeeId` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetBusinessUnitByOrg_EmployeeId.sql` | Active org units for the employer, narrowed by the user’s page or role business-unit mapping when one exists | — |
| `SP_PMS_GetRatingScaleDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetRatingScaleDet.sql` | Cycle rating or weightage scale (`ScoreMethod` `R` / `W` / `M`). `confirmationId` 0 stays on the appraisal cycle | — |
| `TPMSAppraisalCycles` | PMS tables | Cycle header. `IsEnableNineBoxGrid` gates the dropdown | — |
| `TPMS_AppraisalNineBoxGrid` | `HRMS-DATABASE/HRMS/DDL/PMSRelease-P23/TPMS_AppraisalNineBoxGrid.sql` | Per-cycle Low / Moderate / High min–max for `NineBoxGridType` Performance and Potential | — |
| `TPMS_NineBoxGridDetails` | `HRMS-DATABASE/HRMS/DDL/PMSRelease-P23/TPMS_NineBoxGridDetails.sql` | Employer cell labels, definitions, suggestive actions, and colors (`RowId` / `ColumnId`). Employee names are aggregated onto these rows at read time | — |
| `TPMS_NineBoxPotentialLevels` | `HRMS-DATABASE/HRMS/DDL/PMSRelease-P23/TPMS_NineBoxPotentialLevels.sql` | Fallback potential names (1 Low, 2 Moderate, 3 High) when the cycle has no Potential ranges | — |
| `TPMS_NineBoxFinalReviewerQuestionnaire` | `HRMS-DATABASE/HRMS/DDL/PMSRelease-P23/TPMS_NineBoxFinalReviewerQuestionnaire.sql` | Potential score average on `AppraisalFormId` when `EmpPotentialByNineBoxValue` is 0 | — |
| `TPMSEmployeeSelfAppraisal` | PMS tables | Forms, `FormStatus`, `EmpPotentialByNineBoxValue`, `ReviewFrequncyId` | — |
| `TPMSAppraisalCumulativeRating` | PMS tables | Cumulative rating used as the performance score | — |
| `TPMSEmployeeAppraisalForBellCurve` | PMS tables | `NormalizedRating` when normalisation applies and a normalized rating exists | — |
| `TPMSEmployerConfiguration` | PMS tables | `IsNormalized`, `IsNormalizedRatingsFinalRatings`, final-score display flags | — |
| `TPMS_AppraisalReviewFrequency` | PMS tables | Only the cycle’s max `ReviewFrequencyId` with `FormActivedate <= getdate()` is kept | — |
| `TPMSEmployeeAppraisalCycleMapping` / `TPMSCategoryMaster` | PMS tables | Mapping and category weightage / appraisal type used in the score expression | — |
| `TPMSAppraisalPermissions` | PMS tables | Left-joined permission row; final-weightage flag is computed and not shown on this screen | — |
| `TEmployee` / `TEmployeeInfo` / `TOrgHierarchyDetails` / `TORGChart` / `TTitle` | core HRMS | Identity, business unit, designation, functional manager, reports-to | — |
| `TUsers` / `TRoles` / `TUserEmployee` | core HRMS | Numeric `RoleID` that chooses the wide scope versus the reportee scope | — |
| `TPMSRatingScaleDetails` / `TPMSRatingMaster` / `TPMSWeightageScaleDetails` / `TPMSWeightageMaster` | PMS tables | Scale rows behind Final Rating formatting | — |

Both list and matrix procedures call `Sp_OpenEncryptionKeys` and `Fn_GetEmployeeName`. RoleId `1`, `2`, or `9` sees employees from `FN_LocationBU_GetEmployeeDetails`. Any other role is limited to functional manager, `TORGChart.ReportsTo`, or `Fn_DirectIndirectReportee`, still inside that location/BU function. An empty organization-unit argument is treated as no unit filter.

## Table relationships

Nine-box DDL scripts declare no foreign keys. `TEmployeeInfo.EmployeeId` does reference `TEmployee.EmployeeId`. The other edges are the joins the list and matrix procedures use.

```mermaid
erDiagram
  TEmployee ||--o{ TEmployeeInfo : "EmployeeId"
  TPMSAppraisalCycles ||--o{ TPMS_AppraisalNineBoxGrid : "AppraisalCycleId (no FK declared)"
  TPMSAppraisalCycles ||--o{ TPMSEmployeeSelfAppraisal : "AppraisalCycleId (no FK declared)"
  TPMSAppraisalCycles ||--o{ TPMS_AppraisalReviewFrequency : "AppraisalCycleId (no FK declared)"
  TPMSEmployeeSelfAppraisal ||--o{ TPMSEmployeeAppraisalCycleMapping : "AppraisalCycleId EmployeeId (no FK declared)"
  TPMSEmployeeSelfAppraisal ||--o{ TPMSAppraisalCumulativeRating : "AppraisalCycleId ReviewFrequncyId EmployeeId (no FK declared)"
  TPMSEmployeeSelfAppraisal ||--o{ TPMS_NineBoxFinalReviewerQuestionnaire : "TransId to AppraisalFormId (no FK declared)"
  TPMSEmployeeSelfAppraisal ||--o{ TPMSEmployeeAppraisalForBellCurve : "AppraisalCycleId EmployeeId ReviewFrequncyId (no FK declared)"
  TEmployerDetails ||--o{ TPMS_NineBoxGridDetails : "EmployerId (no FK declared)"
  TEmployerDetails ||--o{ TPMSEmployerConfiguration : "EmployerId (no FK declared)"
  TEmployeeInfo }o--|| TOrgHierarchyDetails : "BusinessUnitId to UnitID (no FK declared)"
  TPMS_NineBoxPotentialLevels ||--o{ TPMSEmployeeSelfAppraisal : "PotentialLevelId (no FK declared)"
```

## Known gaps

- **No llm-wiki domain page** for 9-Box Grid. SystemModel-2 names the calibration step and the `HRM/PerformanceAssessment` folder; it does not describe the React shell that the menu actually opens.
- **Legacy WebForms sibling** `HRM/PerformanceAssessment/NineBoxGrid.aspx` still compiles and calls the same three procedures. It does not format Final Rating. The menu target is the React page.
- **Admin setup is a different menu.** Grid labels, questionnaires, and cycle ranges are written from Performance Management, not from this page.
- **Assessment Status reuses `NineBoxMatrixView`** with matrix rows already inside the assessment payload (`ViewAssessments.js`). That is not `GetNineBoxAssessmentMatrix`.
- **Two different role checks.** The business-unit dropdown uses role **names** `ADMINISTRATOR`, `HR`, and `CNB`. The list and matrix procedures branch on numeric `RoleID` `1`, `2`, or `9`. This guide does not map those ids onto the names.
- **Final Rating is formatted twice** on Grid View. The list handler formats it, and `__bindNineBoxGrid` formats `FinalRatingValue` again. The cell popup does not show Final Rating.
- **Nine-box GETs use `Authorize`.** Dashboard drill-down routes on the same router also call `assertEmployerAccess`.
- **Latest review frequency only.** The cursor keeps rows whose `ReviewFrequncyId` equals the cycle’s maximum review frequency. On that second pass, the bell-curve lookup uses the logged-in `@EmployeeId` parameter, not the assessed `@lv_EmployeeID`. The first insert into the working table uses the assessed employee. The band that reaches the screen is the cursor’s band.
- **Matrix name HTML** (`<b>`, `<br/>`) is built in SQL, XML-encoded, then decoded in `NineBoxMatrixView`. Changing the snippet markup means changing the procedure and the component together.
- **Nested helpers** (`FN_LocationBU_GetEmployeeDetails`, `Fn_DirectIndirectReportee`, `Fn_GetEmployeeName`, `Sp_OpenEncryptionKeys`) were not expanded past the call.

## Reference

Confidence is high for the React page, the Core API handlers, and the six procedures this menu calls. The bell-curve parameter note above is from the procedure text; it was not executed against a database.

### SourceCode

- `docs/SystemModels/SystemModel-2/behavior/workflows/performance-appraisal.md`
- `docs/SystemModels/SystemModel-2/domain/contexts/performance.md`
- `docs/SystemModels/SystemModel-2/data/entities/performance-entities.md`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/NineBoxGrid.aspx` and `NineBoxGrid.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Areas/NineBoxGrid/Containers/NineBoxGrid.js`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Areas/NineBoxGrid/Components/NineBoxMatrixView.js`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Areas/NineBoxGrid/Components/NineBoxEmployeePopup.js`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Common/routeConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/performanceAssessmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/performanceAssessmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/performanceAssessmentDAL.js`
- `HRMS.Web/HRMS.Web/HRM/PerformanceAssessment/NineBoxGrid.aspx.cs`
- `HRMS.Shared/HRMS.BusinessLayer/PerformanceAssessment/PerformanceAssessmentBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/ConfirmationAndPerformance/PerformanceAssessmentDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/ConfirmationAndPerformance/ConfirmationBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/ConfirmationAndPerformance/ConfirmationDAL.cs`
- `HRMS.Shared/HRMS.Common/Common.cs` (`IsUserInHrAdminManagerCNBRole`)

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/DML/PMSRelease-React/MenuDetails.sql` (menu 601 navigate URL)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPMS_GetNinesBoxAssessmentCycles.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetNineBoxAssessmentMatrix.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetNineBoxAssessmentList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPMS_GetConfigurationValues.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetBusinessUnitByOrg_EmployeeId.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetRatingScaleDet.sql`
- `HRMS-DATABASE/HRMS/DDL/PMSRelease-P23/TPMS_NineBoxGridDetails.sql`
- `HRMS-DATABASE/HRMS/DDL/PMSRelease-P23/TPMS_AppraisalNineBoxGrid.sql`
- `HRMS-DATABASE/HRMS/DDL/PMSRelease-P23/TPMS_NineBoxPotentialLevels.sql`
- `HRMS-DATABASE/HRMS/DDL/PMSRelease-P23/TPMS_NineBoxFinalReviewerQuestionnaire.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeInfo.sql` (declared `EmployeeId` foreign key)
- No `llm-wiki/domain` page exists for this feature.
