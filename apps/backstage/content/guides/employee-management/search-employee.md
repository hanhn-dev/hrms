---
confidence: medium
last-analyzed: 2026-12-16
menu: Employee Management
submenu: Search Employee
---

# Search Employee

## Overview

An HR user or manager opens **Employee Management → Search Employee** (`~/HRM/Employee/SearchEmployee.aspx`) to find people across organisations they can access, then act on a selection (open My Details, apply leave, copy, deactivate/reactivate, toggle birthday/anniversary notifications).

Default UI is **New Look** (`localStorage` key `employee-search-layout`, default `new`). The ASPX mounts the Vite `EmployeeManagement` SPA into `#employee-search-root`. That SPA lists people through Core API `GET /api/employees/{id}/team-members` with `isSearch=Y` (large employment-number lists use `POST …/team-members/search`), which runs the ad-hoc batch `getReporteesRaw.sql` (inlined from `Sp_CM_Mydetails_DirectIndirectReports` + `Sp_CM_Revamp_SearchEmployee`) — not a live `EXEC` of those procedure names. Select-all / badge counts use `getReporteesIdsRaw.sql`. Saved advanced filters use the `Sp_Mydetails_Enhanced_*` filter procedures. Mutating footer actions call Operation APIs (`deactivate`, `deactivate-with-assets`, `reactivate`, `copy`, birthday/anniversary toggle).

Switching layout to classic shows `#old-search` (Telerik filters + grid). That path posts back to `SearchEmployee.aspx.cs` and searches with `SP_AdminEMP_EmployeeSearch` via `EmployeeDal.EmployeeSearch`. Optional search-purpose logging writes `SP_AdminMstr_InsEmpSearchPurposeDetails`. Classic deactivate still goes through `ResignationBLL` / separation DAL rather than the Node Operation APIs.

**Who's involved:**

- **HR / admin** — primary operators of Search Employee; may deactivate when `IsAllowDeactivationFromSearchEmployee` allows (SystemModel-2 `hr-core.md` documents this flag).
- **Manager** — searches reportees / accessible orgs depending on access mapping.
- **Employee (subject)** — selected row; Update Employee redirects into My Details with `from=SearchEmployee`.

Deactivation lifecycle context is in `llm-wiki/domain/employee-lifecycle.md`; table blurbs in `llm-wiki/reference/tables/hrms.md`.

## Workflow

```mermaid
flowchart TD
  Nav["Left nav Search Employee"] --> ASPX["SearchEmployee.aspx"]
  ASPX -->|"layout new default"| SPA["EmployeeManagement SPA"]
  ASPX -->|"layout old"| Classic["old-search WebForms"]
  SPA --> TM["GET or POST team-members isSearch Y"]
  TM --> Raw["getReporteesRaw.sql ad-hoc"]
  Raw --> Emp[("TEmployee TEmployeeInfo TORGChart")]
  SPA --> Filters["saved-filters APIs"]
  Filters --> FGet["Sp_Mydetails_Enhanced_Getfilters"]
  Filters --> FUp["Sp_Mydetails_Enhanced_Advancedfilters_Upsert"]
  Filters --> FDel["Sp_Mydetails_Enhanced_Advancedfilters_Delete"]
  SPA --> Ops["footer operations"]
  Ops --> Deact["POST deactivate Source SearchEmployee"]
  Deact --> DeactSP["SP_SEP_DeActivateEmployee_BY_ID"]
  Ops --> React["POST reactivate"]
  React --> ReactSP["SP_ReActivateEmployee"]
  Ops --> Copy["POST copy"]
  Copy --> CopySP["Sp_AdminEMP_CopyEmployee"]
  Classic --> SearchBtn["Search postback"]
  SearchBtn --> ClassicSP["SP_AdminEMP_EmployeeSearch"]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as SearchEmployee SPA
  participant App as Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Search Employee and runs a New Look search
  User->>UI: open Search Employee and search
  UI->>App: GET or POST team-members with isSearch=Y
  App->>SP: ad-hoc getReporteesRaw.sql batch
  SP->>DB: select accessible employees for search branch
  DB-->>UI: page of employees plus totalCount
  alt user deactivates when customer setting allows
    User->>UI: Deactivate dialog confirm
    UI->>App: POST deactivate source SearchEmployee
    App->>SP: SP_SEP_DeActivateEmployee_BY_ID
    SP->>DB: deactivate employee and related rows
    Note over User,DB: End - employee inactive snackbar shown
  else user only browsed the list
    Note over User,DB: End - results shown no mutation
  end
```

Classic search (when layout is `old`) is a WebForms postback to the same ASPX; `getEmployeeSearchData` → `EmployeeDal.EmployeeSearch` → `SP_AdminEMP_EmployeeSearch`. That path does not use the team-members API.

## Entry points

SystemModel-2 `hr-core.md` documents Search Employee deactivation gating via `IsAllowDeactivationFromSearchEmployee` and the New Look SPA under `EmployeeManagement/src/features/employee-search/`.

| UI page / route | Purpose |
|---|---|
| `/HRM/Employee/SearchEmployee.aspx` | Left-nav **Search Employee**. Hosts `#employee-search-root` (New Look) and `#old-search` (classic). |
| `/HRM/EmployeeManagement/BuildJs/` | Built SPA assets loaded by the ASPX when New Look is active. |
| Vite standalone `:8001` | Local `EmployeeManagement` without ASPX host (dev only). |

Adjacent redirects from footer operations: My Details (`PersonalInformation.aspx?from=SearchEmployee`), Apply Leave (`AttendanceLeave.aspx`). Admin flag `IsAllowDeactivationFromSearchEmployee` lives on customer settings, not on this menu item.

## Code → database call chain

New Look list/count/ids do **not** `EXEC` `Sp_CM_Mydetails_DirectIndirectReports` / `Sp_CM_Revamp_SearchEmployee`; logic was migrated into ORM SQL files. Classic search still uses `SP_AdminEMP_EmployeeSearch`.

| Entry point | DAL / BLL / service (`file:line`) | Stored procedure / SQL |
|---|---|---|
| New Look list (`isSearch: "Y"`) | `getReporteesRaw` (`ORM/Data/getReporteesRaw.js:96`) via TeamMembers service | ad-hoc `getReporteesRaw.sql` (inlined search SPs) |
| New Look select-all / status badge counts | `getReporteesIdsRaw` (`ORM/Data/getReporteesIdsRaw.js:55`) | ad-hoc `getReporteesIdsRaw.sql` |
| Saved filters GET | `getTeamMemberSavedFilters` (`ORM/Data/teamMemberSavedFilters.js:10`) | `Sp_Mydetails_Enhanced_Getfilters` |
| Saved filters create/update | `createTeamMemberSavedFilter` / `updateTeamMemberSavedFilter` (`teamMemberSavedFilters.js:137` / `:186`) | `Sp_Mydetails_Enhanced_Advancedfilters_Upsert` |
| Saved filters delete | `deleteTeamMemberSavedFilter` (`teamMemberSavedFilters.js:231`) | `Sp_Mydetails_Enhanced_Advancedfilters_Delete` |
| Deactivate | `deactivateEmployee` (`ORM/Data/deactivateEmployee.js:48`) | `SP_SEP_DeActivateEmployee_BY_ID` (`@Source='SearchEmployee'`) |
| Deactivate with assets follow-up | `deactivateEmployeeWithAssets` (`ORM/Data/deactivateEmployeeWithAssets.js`) | `SP_SEP_DeActivateEmployeeWithAssets` (after BY_ID) |
| Reactivate | `reactivateEmployee` (`ORM/Data/reactivateEmployee.js:70`) | `SP_ReActivateEmployee` |
| Copy employee | `copyEmployee` (`ORM/Data/copyEmployee.js:14`) | `Sp_AdminEMP_CopyEmployee` |
| Birthday / anniversary toggle | `toggleBirthdayAnniversaryNotification` (`ORM/Data/toggleBirthdayAnniversaryNotification.js:16`) | `SP_AdminEMP_DisBDayAnnivrNotification` |
| Classic Search click | `EmployeeDal.EmployeeSearch` (`EmployeeDAL.cs:1299`) from `getEmployeeSearchData` (`SearchEmployee.aspx.cs:818`) | `SP_AdminEMP_EmployeeSearch` |
| Classic search-purpose log | `SetupMasterDAL.InsertEmployeeSearchPurposeDetails` (`SetupMasterDAL.cs:1352`) | `SP_AdminMstr_InsEmpSearchPurposeDetails` |
| Classic root email check (copy-related) | `EmployeeDal.EmployeeSearchRoot` (`EmployeeDAL.cs:2283`) | `SP_AdminEMP_RootEmployerEmployeeSearch` |
| Page load | `CommonUtil.LogActivity` from `SearchEmployee.aspx.cs:72` | `Sp_InsertActivityLog` |

## API endpoints

New Look talks to Core API (not ASPX postbacks) for list and mutations:

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/employees/{employeeId}/team-members` | `type`, `employerId`, `isSearch`, `searchTerm`, paging/sort (query; required path `employeeId`) | Paged search list (`isSearch=Y`) | `MyDetails/routes.js:906` |
| POST | `/api/employees/{employeeId}/team-members/search` | Same fields in JSON body incl. optional `employmentNumbers[]` | Same list when allow-list is large | `MyDetails/routes.js:973` |
| GET | `/api/employees/{employeeId}/team-members/ids` | Same filter query shape | Matching ids / select-all | `MyDetails/routes.js:1028` |
| GET | `/api/employees/{employeeId}/team-members/count` | Same filter query shape | Count helper | `MyDetails/routes.js:1080` |
| GET/POST | `/api/employees/{employeeId}/team-members/saved-filters` | employer/owner on GET; filter payload on POST | List / create saved filters | `MyDetails/routes.js:1166` |
| PUT/DELETE | `/api/employees/{employeeId}/team-members/saved-filters/{filterId}` | filter id + update payload | Update / delete | `MyDetails/routes.js:1261` |
| POST | `/api/employees/{employeeId}/deactivate` | body employer/lastWorkingDate/source etc. | Deactivate (`source: SearchEmployee`) | `Operation/routes.js:262` |
| POST | `/api/employees/{employeeId}/deactivate-with-assets` | same body shape | Follow-up when assets block | `Operation/routes.js:338` |
| POST | `/api/employees/{employeeId}/reactivate` | body employer etc. | Reactivate | `Operation/routes.js:416` |
| POST | `/api/employees/{employeeId}/copy` | path employeeId | Copy employee | `Operation/routes.js:124` |
| GET | `/api/employees/{employeeId}/copy-eligibility` | path employeeId | Preflight before copy | `Operation/routes.js:148` |
| PATCH | `/api/employees/notifications/birthday-anniversary` | employee ids, type, disabled flag | Toggle birthday/anniversary | `Operation/routes.js:64` |

Classic `#old-search` uses **WebForms postbacks** on `SearchEmployee.aspx` (RadAjaxPanel) — no REST for the grid search itself.

## Stored procedures & tables involved

| Object | Script / location | Purpose | Wiki |
|---|---|---|---|
| `getReporteesRaw.sql` / `getReporteesIdsRaw.sql` | `HRMS.Core.WebAPI.Node/ORM/Data/` | New Look search membership and paging (ad-hoc) | — |
| `Sp_Mydetails_Enhanced_Getfilters` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Load private + public saved filters | — |
| `Sp_Mydetails_Enhanced_Advancedfilters_Upsert` | matching STOREPROCEDURE | Add/update saved filter | — |
| `Sp_Mydetails_Enhanced_Advancedfilters_Delete` | matching STOREPROCEDURE | Soft-delete saved filter | — |
| `SP_SEP_DeActivateEmployee_BY_ID` | matching STOREPROCEDURE | Deactivate from Search (skips checklist when `@Source=SearchEmployee`) | `llm-wiki/domain/employee-lifecycle.md` |
| `SP_SEP_GetDeactivationChecklist` | matching STOREPROCEDURE | Nested checklist when `@Source` is not Search Employee | same |
| `USP_ProcessEmployeeLeaveSeparationAdjustment` | matching STOREPROCEDURE | Nested leave pro-rata on deactivate | — |
| `SP_DeviceRegistrations_DeleteByEmployee` | matching STOREPROCEDURE | Nested device cleanup on deactivate | — |
| `SP_SEP_DeActivateEmployeeWithAssets` | matching STOREPROCEDURE | Asset-aware deactivate follow-up | — |
| `SP_ReActivateEmployee` | matching STOREPROCEDURE | Reactivate inactive employee | — |
| `Sp_AdminEMP_CopyEmployee` | matching STOREPROCEDURE | Clone employee + satellite rows | — |
| `SP_AdminEMP_DisBDayAnnivrNotification` | matching STOREPROCEDURE | Toggle ShowBirthday / ShowAnniversary | — |
| `SP_AdminEMP_EmployeeSearch` | matching STOREPROCEDURE | Classic grid search | — |
| `SP_AdminMstr_InsEmpSearchPurposeDetails` | matching STOREPROCEDURE | Classic search-purpose audit rows | — |
| `SP_AdminEMP_RootEmployerEmployeeSearch` | matching STOREPROCEDURE | Classic root-org email lookup | — |

Primary tables: `TEmployee`, `TEmployeeInfo`, `TORGChart`, `TUsers` / `TUserEmployee`, `Mydetails_Enhanced_Advancedfilters` (+ history), `TCustomerSettings`, `TResignationDetails`, `TEmployeeHistory` / `TEmployeeInfoHistory`, `TDeviceRegistrations`. Catalog blurbs in `llm-wiki/reference/tables/hrms.md`.

## Table relationships

```mermaid
erDiagram
  TEmployee ||--|| TEmployeeInfo : has
  TEmployee ||--o| TORGChart : reports
  TEmployee ||--o| TUserEmployee : maps
  TUserEmployee ||--|| TUsers : login
  TEmployee }o--|| TEmployerDetails : employer
  TEmployerDetails ||--o| TCustomerSettings : settings
  TEmployee ||--o{ TResignationDetails : separation
  TEmployee ||--o{ TEmployeeHistory : history
  TEmployee ||--o{ Mydetails_Enhanced_Advancedfilters : saved_filters
  Mydetails_Enhanced_Advancedfilters ||--o{ Mydetails_Enhanced_Advancedfilters_History : versions
  TEmployee ||--o{ TDeviceRegistrations : devices
```

## Known gaps

- New Look list/count path has **no live stored-procedure page** for the search itself — only ad-hoc SQL derived from `Sp_CM_Mydetails_DirectIndirectReports` / `Sp_CM_Revamp_SearchEmployee`. Those procedure scripts still exist in Liquibase but are not what Search Employee executes today.
- Classic lookup combo fills (`CommonDAL.GetTitleList`, skills, visa types, org XML) and classic `ResignationBLL.DeActivateEmployee` separation stack are not fully traced to individual SP pages here.
- `Sp_AdminEMP_CopyEmployee` nests many `SP_BulkUpdateProfile_InsertEmployee*History` helpers; those nested pages were not written in this pass.
- Encryption open/close helpers (`Sp_OpenEncryptionKeys*`) are treated as infrastructure, not feature SPs.
- SystemModel-2 documents deactivation gating and SPA ownership but has no dedicated Search Employee workflow page.

## Reference

Confidence is medium. New Look Core API + ORM paths and classic WebForms search agree with inventoried scripts. Main gap is the ad-hoc SQL search batch vs leftover Liquibase procedure names.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Employee/SearchEmployee.aspx`
- `HRMS.Web/HRMS.Web/HRM/Employee/SearchEmployee.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/employee-search/`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/MyDetails/TeamMembers/`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/MyDetails/routes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/Operation/`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Data/getReporteesRaw.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Data/getReporteesIdsRaw.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Data/teamMemberSavedFilters.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Data/deactivateEmployee.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Data/reactivateEmployee.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Data/copyEmployee.js`
- `HRMS.Shared/HRMS.DataAccessLayer/Employee/EmployeeDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Masters/SetupMasterDAL.cs`
- `docs/SystemModels/SystemModel-2/domain/contexts/hr-core.md`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminEMP_EmployeeSearch.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_DeActivateEmployee_BY_ID.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminEMP_CopyEmployee.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Mydetails_Enhanced_Getfilters.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ReActivateEmployee.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminEMP_DisBDayAnnivrNotification.sql`
- `llm-wiki/domain/employee-lifecycle.md`
- `llm-wiki/reference/tables/hrms.md`
