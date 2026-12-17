---
confidence: high
last-analyzed: 2026-12-16
menu: Employee Management
submenu: Bulk Profile Update
---

# Bulk Profile Update

## Overview

An HR user needs to change the same My Details fields for many employees at once. They open **Employee Management → Bulk Profile Update** (`BulkProfileUpdate.aspx`, menu id `1168`), which hosts the Employee_React SPA. On the **Employee Data** tab they pick a country of employment, filter people by business unit / designation / work location, choose sections and fields, then download an Excel template (optionally prefilled with existing values). They edit the sheet offline, upload it, wait for queue validation, fix invalid rows on the result screen, and finally **Process**. Process runs in batches of 50 through `SP_BulkUpdateProfile_Process_Template`, which dispatches per section into the live `TEmployee*` tables (and history helpers). The **Profile Picture** tab follows the same upload/validate/process shape but writes pictures via `SP_EC_InsertUpdateEmployeePicture` instead of the section template SP.

**Who's involved:**

- **HR / admin with Bulk Profile Update access** — builds the template, uploads, validates, processes. Scope is **active employees only**.
- **Employees in scope** — rows in the sheet; visibility is limited by the uploader’s location/BU mapping (`FN_LocationBU_GetEmployeeDetails_Clone`).
- **Queue workers** — Node `ApplicationQueue` (concurrency 1) validates and processes uploads asynchronously after the API returns 202.

Canonical behaviour for batch size, `ValidationFailed`, IFSC, free-text education masters, employment-number eligibility, name-case formatting, and active-only rules lives in SystemModel-2 `docs/SystemModels/SystemModel-2/domain/contexts/hr-core.md`. There is no dedicated `llm-wiki/domain` page; upload staging tables are catalogued in `llm-wiki/reference/tables/hrms.md` (`TEmployeeDetail_Upload`, `TEmployeeDetail_Upload_Section`, `TProcessedBatchResult`).

## Workflow

```mermaid
flowchart TD
  Nav["Left nav Bulk Profile Update"] --> ASPX["BulkProfileUpdate.aspx"]
  ASPX --> SPA["Employee_React BulkUpdate"]
  SPA --> Countries["GET getCountriesOfEmployment"]
  Countries --> CountrySP["SP_GetCountryOfEmployment"]
  SPA --> Filters["GET employee list and BU/title/location filters"]
  Filters --> EmpSP["SP_BulkProfileUpdate_EmployeeListByFilters"]
  Filters --> BuSP["SP_BulkProfileUpdate_BusinessUnitByLogin_Org_Country"]
  Filters --> DesSP["SP_BulkProfileUpdate_DesignationByLogin_Org_Country"]
  Filters --> LocSP["SP_BulkProfileUpdate_LocationByLogin_Org_Country"]
  SPA --> Sections["GET /api/lookup/sections and fields"]
  Sections --> Orm["Sequelize TEmployeeDetail_Section / Fields"]
  SPA -->|"Download template"| DL["POST uploads/downloadTemplate"]
  DL --> GetFields["SP_BulkUpdateProfile_GetEmployeeDetailsForGivenFields"]
  SPA -->|"Upload xlsx"| UP["POST uploads"]
  UP --> Doc["SP_DOCUMENT_INS plus TEmployeeDetail_Upload rows"]
  SPA -->|"Validate"| ValQ["Queue UploadValidationHandler"]
  ValQ --> NodeVal["Node validators no section process SP"]
  SPA -->|"Process"| Proc["POST uploads/uploadId/process"]
  Proc --> Batch["BatchUploadProcessHandler"]
  Batch --> Side["IFSC education masters name case"]
  Side --> ProcSP["SP_BulkUpdateProfile_Process_Template"]
  ProcSP --> Child["Section child SP"]
  Child --> Live[("TEmployee star plus history")]
  SPA -->|"Profile Picture Process"| Img["BulkImageProcessHandler"]
  Img --> PicSP["SP_EC_InsertUpdateEmployeePicture"]
```

## Request journey

The request that changes employee data is **Process** on a validated Employee Data upload. Download/upload/validate prepare staging rows; they do not write profile tables.

```mermaid
sequenceDiagram
  autonumber
  actor HR
  participant UI as BulkProfileUpdate.aspx
  participant App as Core API Node
  participant Q as ApplicationQueue
  participant SP as Stored procedure
  participant DB as HRMS

  Note over HR,DB: Start - HR opens Bulk Profile Update and builds a template
  HR->>UI: open Employee Data tab
  UI->>App: GET /api/employees/getCountriesOfEmployment
  App->>SP: SP_GetCountryOfEmployment
  SP->>DB: SELECT distinct countries in scope
  UI->>App: GET filters and employee list
  App->>SP: SP_BulkProfileUpdate_* filter and list SPs
  SP->>DB: SELECT employees via FN_LocationBU_GetEmployeeDetails_Clone
  HR->>UI: choose employees sections fields then Download
  UI->>App: POST /api/employees/id/uploads/downloadTemplate
  App->>SP: SP_BulkUpdateProfile_GetEmployeeDetailsForGivenFields
  SP->>DB: dynamic SELECT configured columns
  DB-->>UI: Excel blob
  HR->>UI: upload filled xlsx
  UI->>App: POST /api/employees/id/uploads
  App->>SP: SP_DOCUMENT_INS
  App->>DB: INSERT TEmployeeDetail_Upload and sections
  HR->>UI: Validate
  UI->>App: POST /api/employees/id/uploads/uploadId/validate
  App->>Q: enqueue UPLOAD_VALIDATION
  Q-->>UI: status Validated or ValidationFailed
  HR->>UI: Process
  UI->>App: POST /api/employees/id/uploads/uploadId/process
  App->>Q: enqueue UPLOAD_PROCESS
  Q->>SP: SP_BulkUpdateProfile_Process_Template per batch of 50
  SP->>SP: section child procedure
  SP->>DB: UPDATE or INSERT TEmployee star
  Note over HR,DB: End - grid shows Processed with profile rows updated
```

```mermaid
sequenceDiagram
  autonumber
  actor HR
  participant UI as BulkProfileUpdate.aspx
  participant App as Core API Node
  participant Q as ApplicationQueue
  participant SP as Stored procedure
  participant DB as HRMS

  Note over HR,DB: Start - HR processes a Profile Picture bulk upload
  HR->>UI: Profile Picture tab upload zip plus sheet
  UI->>App: POST /api/employees/id/uploads
  App->>SP: SP_DOCUMENT_INS
  App->>DB: INSERT TEmployeeDetail_Upload UploadType BulkImageUpdate
  HR->>UI: Validate then Process
  UI->>App: POST /api/employees/id/uploads/uploadId/process
  App->>Q: enqueue BULK_IMAGE_PROCESS
  Q->>SP: SP_EC_InsertUpdateEmployeePicture
  SP->>DB: UPDATE or INSERT TEmployeePictures
  Note over HR,DB: End - pictures stored for processed employees
```

## Entry points

| UI page / route | Purpose |
|---|---|
| `/HRM/Employee_React/BulkProfileUpdate.aspx` | Left-nav **Bulk Profile Update** (menu `1168`). WebForms shell sets session hidden fields; React mounts on `#root`. |
| `/HRM/Employee_React/BulkProfileUpdate.aspx/:resultId` | Valid/invalid result grid for one upload (`ValidInvalidRecords`). |
| Employee_React route `ROUTES.BulkProfileUpdate` | `BulkProfileUpdateLayout` → `BulkUpdatePage` → `TemplateBuilder` (Employee Data / Profile Picture tabs). |

Page code-behind (`BulkProfileUpdate.aspx.cs:21`) only logs `ActivityDescription.BulkProfileUpdate` and binds the logged-in user; there is **no WebForms postback** data path. All work is Core API over JWT. This is a separate screen from **Employee Bulk Update** (`EmployeeBulkUpdate.aspx`).

## Code → database call chain

| Entry point | Handler / service (`file:line`) | Stored procedure / persistence |
|---|---|---|
| Page load activity | `BulkProfileUpdate.aspx.cs:21` `CommonUtil.LogActivity` | activity log (not profile write) |
| Initial countries | `BulkUpdateProvider.js:203` → `EmployeeRepository.getCountriesOfEmployment` (`Core/Repositories/EmployeeRepository.js:65`) | `SP_GetCountryOfEmployment` |
| Employee picker list | `BulkUpdateProvider.js:265` → `EmployeeListHandler.js:22` | `SP_BulkProfileUpdate_EmployeeListByFilters` |
| BU filter | `BulkUpdateProvider.js:267` → `EmployeeBusinessUnitFiltersHandler.js:22` | `SP_BulkProfileUpdate_BusinessUnitByLogin_Org_Country` |
| Designation filter | `BulkUpdateProvider.js:268` → `EmployeeDesignationFiltersHandler.js:22` | `SP_BulkProfileUpdate_DesignationByLogin_Org_Country` |
| Work location filter | `BulkUpdateProvider.js:269` → `EmployeeWorkLocationFiltersHandler.js:22` | `SP_BulkProfileUpdate_LocationByLogin_Org_Country` |
| Sections list | `EmployeeHttpClient.js:30` → `SectionsQueryHandler` → `SectionRepository.getSectionsByCategory` | Sequelize `TEmployeeDetail_Section` (no SP); UI drops **Nomination Details** |
| Fields list | Lookup `FieldsQueryHandler` → `FieldRepository.getSystemFields` | Sequelize `TEmployeeDetail_Fields` (no SP) |
| Download / preview template | `DownloadBulkProfileUpdateComponent` → `DownloadTemplateQueryHandler` → `BulkProfileTemplateBuilder._getEmployeesInformationBySection` (`BulkProfileTemplateBuilder.js:321`) | `SP_BulkUpdateProfile_GetEmployeeDetailsForGivenFields` (when existing data requested) |
| Upload template | `UploadFile` → `UploadTemplateCommandHandler` → `BulkTemplateInsert` then Sequelize create | `SP_DOCUMENT_INS` + `TEmployeeDetail_Upload` / `TEmployeeDetail_Upload_Section` |
| List uploads | `UploadedFilesGridNew` → `UploadsQueryHandler` | Sequelize upload models (no SP) |
| Validate | `EmployeeHttpClient.js:167` → `ValidateUploadHandler.js:37` → queue `UPLOAD_VALIDATION` → `UploadValidationHandler.js:17` | Node validators; optional IFSC/education master helpers; **no** `Process_Template`. Terminal statuses `Validated` or `ValidationFailed` |
| Revalidate | `RevalidateUploadHandler` (synchronous PUT) | Node validators in-request; new IFSC/education masters are **not** created until process |
| Process Employee Data | `EmployeeHttpClient.js:199` → `UploadProcessHandler.js:32` → queue `UPLOAD_PROCESS` → `BatchUploadProcessHandler.js:31` → `UploadRepository.processBatch` (`UploadRepository.js:579`) | Pre-SQL: Auto Present, name-case (PBI 153697), `saveNewIfscRowsToMaster`, `saveNewEducationMastersOnProcess`. Then `SP_BulkUpdateProfile_Process_Template` → section child SP (batches of 50) |
| Process Profile Picture | same process route → `BulkImageProcessHandler.js:14` / `:210` | `SP_EC_InsertUpdateEmployeePicture` (batches of 100) |
| Retry process | `RetryUploadProcessHandler.js:29` | Re-enqueues `UPLOAD_PROCESS` or `BULK_IMAGE_PROCESS` when status is `Processed` |
| Delete upload | `DeleteUploadHandler` | Sequelize soft/hard delete on upload rows |

`SP_BulkUpdateProfile_Process_Template` section dispatch (`TEmployeeDetail_Section.SECTION`):

| Section | Child procedure |
|---|---|
| Personal Details | `SP_BulkUpdateProfile_UpdateEmployeeDetails` |
| Skill Details | `SP_BulkUpdateProfile_ProcessEmployeesSkillsInformation` |
| Domain Details | `SP_BulkUpdateProfile_ProcessEmployeesDomainInformation` |
| Passport Details | `SP_BulkUpdateProfile_UpdateEmployeePassportInformation` |
| Visa Details | `SP_BulkUpdateProfile_UpdateEmployeeVisaInformation` |
| Past Employment Details | `SP_BulkUpdateProfile_ProcessEmployeesPastEmploymentInformation` |
| Bank Details | `SP_BulkUpdateProfile_ProcessEmployeesBankDetailInformation` |
| Education Details | `SP_BulkUpdateProfile_ProcessEmployeesEducationInformation` |
| Nomination Details | `SP_BulkUpdateProfile_ProcessEmployeesNominationInformation` |
| Family Details | `SP_BulkUpdateProfile_ProcessEmployeesFamilyInformation` |
| Contact Details | `SP_BulkUpdateProfile_ProcessEmployeesContactInformation` |
| Emergency Contact Details | `SP_BulkUpdateProfile_ProcessEmployeesEmergencyContactInformation` |
| Certification Details | `SP_BulkUpdateProfile_ProcessEmployeesCertificationInformation` |
| Current Employment Details | `SP_BulkUpdateProfile_UpdateCurrentEmploymentDetails` |

Queue registration: `Utils/FeatureRegister.js:49-52`. On API start, pending Validating/Processing rows are re-queued (`Queue/Util.js:7-31`). `ApplicationQueue` concurrency is 1; dispatcher retries 3 times at 5s (`Helpers/Queue/Dispatcher.js`).

## API endpoints

Routes mount under `/api/employees` (BulkProfileUpdate feature router + EmployeeRoutes) and `/api/lookup`. No ASP.NET postback. Validate and process return **202**.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/employees/getCountriesOfEmployment` | query `employerId`, `employeeId` (required) | Countries in scope | `EmployeeRoutes.js:58` |
| `GET` | `/api/employees/getSameBusinessUnitEmployees` | query `employeeId`, `employerId`, `countryId` (required); `businessUnit`, `designation`, `workLocation` optional | Employee multi-select | `EmployeeRoutes.js` / `EmployeeListHandler.js:22` |
| `GET` | `/api/employees/getEmployeesFilter` | query `employeeId`, `employerId`, `countryId` | BU filter options | `EmployeeBusinessUnitFiltersHandler.js:22` |
| `GET` | `/api/employees/getDesignationFilter` | same | Designation options | `EmployeeDesignationFiltersHandler.js:22` |
| `GET` | `/api/employees/getWorkLocationFilter` | same | Work location options | `EmployeeWorkLocationFiltersHandler.js:22` |
| `GET` | `/api/lookup/sections` | query `categoryId` | Section checklist | `Features/Lookup/router.js:9` |
| `GET` | `/api/lookup/fields` | query `employerId`, `sectionId`, `countryId` | Field checklist | `FieldsQueryHandler` |
| `POST` | `/api/employees/:employeeId/uploads/downloadTemplate` | path `employeeId`; body employees, section, country, flags | Excel download | BulkProfileUpdate `routes.js:53` |
| `GET` | `/api/employees/previewTemplate` | query for generated file | Public preview of template file | `Features/Employee/router.js:53` |
| `POST` | `/api/employees/:employeeId/uploads` | path `employeeId`; multipart `file`, optional `imgZipFile`, form fields | Upload template | `routes.js:80` |
| `GET` | `/api/employees/:employeeId/uploads` | path + query `employerId`, `include`, `uploadType` | Upload history grid | `routes.js:279` |
| `GET` | `/api/employees/:employeeId/uploads/:uploadId` | path ids | One upload status | `routes.js:112` |
| `DELETE` | `/api/employees/:employeeId/uploads/:uploadId` | path ids | Delete upload | `routes.js:133` |
| `GET` | `/api/employees/:employeeId/uploads/:uploadId/result` | path ids | Validation result payload | `routes.js:156` |
| `POST` | `/api/employees/:employeeId/uploads/:uploadId/validate` | path ids | Enqueue validation (202) | `routes.js:177` |
| `PUT` | `/api/employees/:employeeId/uploads/:uploadId/revalidate` | path ids; JSON body rows | Revalidate edited rows in-request | `routes.js:205` |
| `POST` | `/api/employees/:employeeId/uploads/:uploadId/process` | path ids | Enqueue process (202) | `routes.js:228` |
| `POST` | `/api/employees/:employeeId/uploads/:uploadId/retry` | path ids | Retry process | `routes.js:249` |
| `GET` | `/api/employees/:employeeId/uploads/:uploadId/preview/:image` | path ids + image | Picture preview blob | `routes.js:207` |
| `GET` | `/api/employees/bank-details/validate-ifsc/:ifsc` | path `ifsc` | IFSC proxy (revalidate UI / Razorpay package) | shared employee bank route |

`POST .../finalize-bulk-creation` is Bulk Employee Creation, not this screen.

## Stored procedures & tables involved

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `SP_GetCountryOfEmployment` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCountryOfEmployment.sql` | Distinct countries for employees in login scope | — |
| `SP_BulkProfileUpdate_EmployeeListByFilters` | `…/SP_BulkProfileUpdate_EmployeeListByFilters.sql` | Employee picker rows | — |
| `SP_BulkProfileUpdate_BusinessUnitByLogin_Org_Country` | same folder | BU filter values | — |
| `SP_BulkProfileUpdate_DesignationByLogin_Org_Country` | same folder | Designation filter values | — |
| `SP_BulkProfileUpdate_LocationByLogin_Org_Country` | same folder | Location filter values | — |
| `FN_LocationBU_GetEmployeeDetails_Clone` | `HRMS-DATABASE/HRMS/FUNCTIONS/FN_LocationBU_GetEmployeeDetails_Clone.sql` | Location/BU-scoped employee set for filters | — |
| `SP_BulkUpdateProfile_GetEmployeeDetailsForGivenFields` | `STOREPROCEDURE/` | Prefill template columns | — |
| `SP_DOCUMENT_INS` | `STOREPROCEDURE/` | Document metadata for uploaded xlsx | — |
| `SP_BulkUpdateProfile_Process_Template` | `STOREPROCEDURE/` | Batch process dispatcher | — |
| Section child `SP_BulkUpdateProfile_*` | `STOREPROCEDURE/` | Per-section live writes | — |
| `USP_SaveBank` / `USP_SaveBankBranch` | `STOREPROCEDURE/` | New IFSC masters on process only | — |
| `SP_EC_InsertUpdateEmployeePicture` | `STOREPROCEDURE/` | Profile picture binary | — |
| `TEmployeeDetail_Upload` / `TEmployeeDetail_Upload_Section` | `TABLES/` | Upload staging + JSON rows | `llm-wiki/reference/tables/hrms.md` |
| `TEmployee` / `TEmployeeInfo` / satellite `TEmployee*` | `TABLES/` | Live profile | employee lifecycle tables where documented |
| `TEmployeePictures` / `TParameters` | `TABLES/` | Picture + ImageDate parameter | — |
| `TProcessedBatchResult` | `TABLES/` | Batch idempotency for process | `llm-wiki/reference/tables/hrms.md` |
| `TBank` / `TBankBranchDetails` | `TABLES/` | IFSC master (read on validate, insert on process) | — |

## Table relationships

Declared FKs are sparse on upload/staging tables. Edges below follow the scripts and procedure joins used by this feature (many “no FK declared”). Staging table names match the catalog (`TEmployeeDetail_Upload_Section`, underscore before Section).

```mermaid
erDiagram
  TUsers ||--o{ TUserEmployee : "UserID no FK declared"
  TEmployee ||--o{ TUserEmployee : "EmployeeID no FK declared"
  TEmployee ||--o{ TEmployeeInfo : "EmployeeId join"
  TEmployerDetails ||--o{ TEmployee : "Employerid no FK declared"
  TEmployeeInfo }o--|| TOrgHierarchyDetails : "BusinessUnitId to UnitID"
  TEmployeeInfo }o--|| TLocation : "LocationId"
  TEmployeeInfo }o--o| TTitle : "Title to ID"
  TEmployeeDetail_Upload ||--o{ TEmployeeDetail_Upload_Section : "UploadID"
  TEmployeeDetail_Section ||--o{ TEmployeeDetail_Upload_Section : "SectionID"
  TEmployeeDetail_Upload ||--o{ TProcessedBatchResult : "UploadID"
  TEmployee ||--o{ TEmployeePictures : "EmployeeID"
  TDocument ||--o| TEmployeeDetail_Upload : "DocumentId convention"
```

## Known gaps

- No dedicated llm-wiki domain page; behaviour authority for product rules is SystemModel-2 `hr-core.md`, with table blurbs in `llm-wiki/reference/tables/hrms.md`.
- Sections/fields load via Sequelize ORM, not stored procedures; only SP-backed hops are listed as database pages.
- UI hides **Nomination Details** (`EmployeeHttpClient.js:32`) while `Process_Template` still dispatches that section if present in staged data.
- Validation and revalidation run in Node (`ValidationEngine`, section validators, IFSC/education helpers). New IFSC and education masters are created only on process, not on revalidate.
- Legacy `Queue/UploadProcessHandler.js` still contains an alternate `processUploadUsingSP` signature; live process uses `BatchUploadProcessHandler` → `UploadRepository.processBatch`. FeatureRegister does not register the legacy handler.
- Duplicate SQL copies under `STOREPROCEDURE/BatchProcessing/Stored Procedure/`; Node calls the root `STOREPROCEDURE` objects.
- Bulk Profile Update and Bulk Employee Creation share `Features/Employee/BulkProfileUpdate`, queue types, and `processBatch`. Creation finalize (`FINALIZE_UPLOAD`, `SP_BulkCreationProfile_Process_Template`) is out of scope here.
- Left-nav also lists **Employee Bulk Update** as a separate submenu; this guide covers **Bulk Profile Update** only (`BulkProfileUpdate.aspx`).
- Handlers still have TODOs that upload status is not fully checked before validate/process.

## Reference

Confidence is high for the Employee Data download → upload → validate → process chain, filter SPs, and SystemModel-2-documented product rules. Picture process and ORM-only lookups are included from the same SPA.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Employee_React/BulkProfileUpdate.aspx`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/BulkProfileUpdate.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Areas/BulkUpdate/`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Common/HttpClients/EmployeeHttpClient.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/BulkProfileUpdate/`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Lookup/Handlers/SectionsQueryHandler.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Lookup/Handlers/FieldsQueryHandler.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/EmployeeRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/Repositories/EmployeeRepository.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Repositories/UploadRepository.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Utils/FeatureRegister.js`
- `docs/SystemModels/SystemModel-2/domain/contexts/hr-core.md`
- `docs/SystemModels/SystemModel-2/domain/glossary/ubiquitous-language.md`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCountryOfEmployment.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BulkProfileUpdate_EmployeeListByFilters.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BulkProfileUpdate_BusinessUnitByLogin_Org_Country.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BulkProfileUpdate_DesignationByLogin_Org_Country.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BulkProfileUpdate_LocationByLogin_Org_Country.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BulkUpdateProfile_GetEmployeeDetailsForGivenFields.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BulkUpdateProfile_Process_Template.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BulkUpdateProfile_UpdateEmployeeDetails.sql` (and sibling section process SPs)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DOCUMENT_INS.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_EC_InsertUpdateEmployeePicture.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/FN_LocationBU_GetEmployeeDetails_Clone.sql`
- `llm-wiki/reference/tables/hrms.md` (`TEmployeeDetail_Upload*`, `TProcessedBatchResult`)
