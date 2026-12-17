---
confidence: medium
last-analyzed: 2026-12-16
menu: Employee Management
submenu: Employee Creation
---

# Employee Creation

## Overview

An HR user opens **Employee Management → Employee Creation** (`~/HRM/Employee/Employee.aspx`) to hire someone into the tenant. On the **Create Employee** tab they enter personal details (and optionally an employment number), satisfy the mandatory profile-picture rule when configured, then click **Add**. The page checks license headcount, duplicate tax id / employment number, and personal fields; `SP_EC_AddNewEmployee` then inserts a partially active employee (`IsActive` `P`), employment-info stub, user login, and related rows. The UI unlocks **Employment Details**. Saving employment details calls `SP_EC_UpdateEmployeeOfficialInformation`, credits leave on DOJ, optionally writes shift roster / budget-source rows, posts to payroll, and queues the EmployeeCreation welcome email.

The same page hosts **Bulk Employee Creation** / **Import Data** tabs and a **Pending Employee Creation** grid (`SP_GetPartialEmployeeDet`) for partial employees. This guide follows the Create Employee path only.

SystemModel-2 `domain/contexts/hr-core.md` names this screen for the mandatory photo rule (PBI 183029) and DEFAULT name-case formatting on type/save. Lifecycle context for the hired employee sits in `llm-wiki/domain/employee-lifecycle.md`; table blurbs are in `llm-wiki/reference/tables/hrms.md`.

## Workflow

```mermaid
flowchart TD
  Open["Employee.aspx load"] --> Activity["CommonUtil.LogActivity EmployeeCreation"]
  Open --> Audit["DBHelper.AuditTrail"]
  Audit --> AuditSP["SP_InsertAuditTrail"]
  Open --> Pending["ucCreateEmployeeList SP_GetPartialEmployeeDet"]
  Open --> Lookups["Employment type title gender marital grade"]
  Open --> Ajax["AJAX CheckInCheckOutAPI Customer CheckPermission"]
  Personal["Add personal info"] --> License["USP_GetLogo or USP_GetLogo_InCloud"]
  Personal --> DupTax["SP_EC_CheckIfEmployeeExists"]
  Personal --> Avail["USP_Check_Availability"]
  Personal --> Create["SP_EC_AddNewEmployee"]
  Create --> Pic["SP_EC_InsertUpdateEmployeePicture"]
  Create --> Custom["SP_MyDetails_EMPMD_UpdEmpCustomFields"]
  Create --> PayrollAdd["PostToPayrollAPI AddEmployee"]
  Official["Add employment details"] --> OfficialSP["SP_EC_UpdateEmployeeOfficialInformation"]
  Official --> Leave["SP_LeaveCreditDOJ"]
  Official --> Roster["USP_InsertEmployeeRoaster optional"]
  Official --> Email["SP_InsertUserEmailNotification EmployeeCreation"]
  Official --> PayrollUpd["PostToPayrollAPI UpdateEmployee"]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor HR
  participant UI as Create Employee
  participant App as WebForms
  participant SP as Stored procedure
  participant DB as Database

  Note over HR,DB: Start - HR submits personal details
  HR->>UI: Fill personal panel and click Add
  UI->>App: Postback Add_PersonalInfo
  App->>App: Validate personal picture and dynamic fields
  App->>SP: USP_GetLogo or USP_GetLogo_InCloud for license count
  alt license exhausted
    App-->>UI: License count has exceeded
    Note over HR,DB: End - no employee insert
  else license ok
    App->>SP: SP_EC_CheckIfEmployeeExists for tax id
    App->>SP: USP_Check_Availability for employment number
    App->>SP: SP_EC_AddNewEmployee
    SP->>DB: Insert TEmployee TEmployeeInfo TUsers TUserEmployee and related
    SP-->>App: New EmployeeId and EmploymentNumber
    App->>SP: SP_EC_InsertUpdateEmployeePicture
    App->>SP: SP_MyDetails_EMPMD_UpdEmpCustomFields when custom values exist
    App->>App: PostToPayrollAPI AddEmployee
    App-->>UI: Partial employee created message and enable Employment Details
    Note over HR,DB: Mid - personal insert done employee still partial
    HR->>UI: Fill employment panel and click Add
    UI->>App: Postback btnOfficialAdd_Click
    App->>SP: SP_EC_UpdateEmployeeOfficialInformation
    SP->>DB: Activate employment fields and related updates
    App->>SP: SP_LeaveCreditDOJ
    opt shift roster enabled
      App->>SP: USP_InsertEmployeeRoaster and USP_CalculateDailyAttendance
    end
    App->>SP: SP_InsertUserEmailNotification template EmployeeCreation
    App->>App: PostToPayrollAPI UpdateEmployee
    App-->>UI: Employment Details Updated Successfully
    Note over HR,DB: End - employee active and welcome email queued
  end
```

## Entry points

Breadcrumb on the page is Home / Employee Management / Employee Creation. Page class is `HRMS.Web.Employee`. Title attribute is Employee Creation.

SystemModel-2 `hr-core.md` confirms this aspx is the live manual-create path (mandatory photo + name-case), not a React create screen.

| Entry point | Purpose | Live? |
|---|---|---|
| `HRM/Employee/Employee.aspx` (`~/HRM/Employee/Employee.aspx`) | Create Employee tab (also Bulk / Import tabs and pending list) | Yes |
| `~/HRM/Employee/Employee.aspx?TabName=Create Employee` | Land on Create Employee | Yes |
| `~/HRM/Employee/Employee.aspx?EmployeId={id}&TabName=Create Employee` | Resume a pending / partial employee | Yes |
| `~/HRM/Employee/Employee.aspx?action=Add&HR=1` | Redirect constant used after some flows | Yes |
| Query `CandidateId` / `CandidateSourceId` or `CandidateType` | Prefill from recruitment or pre-onboarding | Yes |

No React create screen owns this menu leaf. Bulk Employee Creation is a sibling tab on the same aspx and is out of scope for this guide.

## Code → database call chain

| Entry | Method | Stored procedure |
|---|---|---|
| Load | `CommonUtil.LogActivity` from `Employee.aspx.cs:427` | `Sp_InsertActivityLog` |
| Load | `DBHelper.AuditTrail` from `Employee.aspx.cs:446` | `SP_InsertAuditTrail` |
| Load / org change | `ucCreateEmployeeList.GetPendingEmployeeCreationList` → `EmployeeHelper.GetPendingCreateEmployeeList` (`EmployeeHelper.cs:300`) from `Employee.aspx.cs:5134` | `SP_GetPartialEmployeeDet` |
| Load | `DBHelper.GetCustomerSettings` / `EmployeeBll.GetRRSDonorSettingDetails` | `SP_GetCustomerSettings`, `SP_GetRRSDonorDetailsSettings` |
| Load lookups | `EmployerBll.GetEmploymentTypeList` / `EmployeeBll.GetPersonalTitles` / `GetGenderList` / `GetMaritalStatus` / `GetGradeDetails` | `SP_CM_GetEmploymentTypeList`, `SP_EC_GetPersonalTitle`, `SP_EC_GetGender`, `SP_CM_GetMaritalStatus`, `SP_SEP_GetGradeDetails` |
| Load name case | `EmployeeBll.GetDefaultNameCaseFormat` from `Employee.aspx.cs:361` | `USP_EmployeeNameDisplay_GetConfig` (via DAL) |
| Client ready | jQuery POST to CheckInCheckOutAPI `Customer/CheckPermission` (`Employee.aspx:137`) | External API (not an HRMS SP) |
| Client generate / avail | CheckInCheckOutAPI `Employee/GenerateEmploymentNumber` / `CheckAvailability` (`Employee.aspx:631`, `:662`) | External API wrappers |
| Generate employment number (server) | `DashboardDAL.GetGenerateEmploymentNumber` (`DashboardDAL.cs:29`) from `Employee.aspx.cs:896` | `USP_Generate_Employment_Number` |
| Add personal | `DBHelper.GetLogoDetails` / `GetLogoInCloudDetails` from `Employee.aspx.cs:932` / `959` | `USP_GetLogo` / `USP_GetLogo_InCloud` |
| Add personal | `EmployeeBll.CheckIfEmpExists` → `EmployeeDal.CheckIfEmpExists` (`EmployeeDAL.cs:670`) from `Employee.aspx.cs:2255` | `SP_EC_CheckIfEmployeeExists` |
| Add personal | `DashboardDAL.CheckAvailability` (`DashboardDAL.cs:45`) from `Employee.aspx.cs:976` | `USP_Check_Availability` |
| Add personal | `EmployeeBll.AddNewEmployee` → `EmployeeDal.AddNewEmployee` (`EmployeeDAL.cs:684`) from `Employee.aspx.cs:1005` | `SP_EC_AddNewEmployee` |
| After create | `EmployeeBll.InsertUpdateEmployeePicture` (`EmployeeDAL.cs:817`) from `Employee.aspx.cs:2243` / `2264` | `SP_EC_InsertUpdateEmployeePicture` |
| After create | `MyDetailsBll.AddEmpCustomFieldInfo` from `Employee.aspx.cs:792` / `801` | `SP_MyDetails_EMPMD_UpdEmpCustomFields` |
| After create | `WebCommon.PostToPayrollAPI` … `AddEmployee` from `Employee.aspx.cs:2290` | Payroll HTTP API |
| Donor budget grid | `AddCandidateBll.GetBudgetSourceDetails` | `USP_Create_Employee_Get_RRS_Details` |
| Update personal | `EmployeeBll.UpdateEmployeePersonalInformation` (`EmployeeDAL.cs:861`) | `SP_EC_UpdateEmployeePersonalInformation` |
| Add employment | Budget validation / save from `Employee.aspx.cs:1459` / `1476` | `USP_Employee_BudgetSource_Validation` / `USP_Create_Employee_BudgetSource_Save` |
| Add employment | Future auto-present from `Employee.aspx.cs:1484` | `Sp_InsertUpdateEmployeeInfoFutureDetails` |
| Add employment | `EmployeeBll.UpdateEmployeeOfficialInformation` (`EmployeeDAL.cs:942`) from `Employee.aspx.cs:1489` | `SP_EC_UpdateEmployeeOfficialInformation` |
| Add employment | `LeaveManagementDAL.CreditLeaveOnDOJ` from `Employee.aspx.cs:1490` | `SP_LeaveCreditDOJ` |
| Add employment | `EmployeeBll.InsertEmployeeShiftGroupDetails` / `RecalculateEmployeeAttendance` from `Employee.aspx.cs:1520+` | `USP_InsertEmployeeRoaster` / `USP_CalculateDailyAttendance` |
| Add employment | `EmployeeBll.SendEmailtoUser` (`EmployeeDAL.cs:2249`) from `Employee.aspx.cs:1587` | `SP_InsertUserEmailNotification` |
| Add employment | `WebCommon.PostToPayrollAPI` … `UpdateEmployee` from `Employee.aspx.cs:1572` | Payroll HTTP API |
| Resume pending | `EmployeeBll.GetEmployeeFullInformation` (`EmployeeDAL.cs:357`) | `SP_CM_GetEmployeeFullInformation` |

`SP_EC_AddNewEmployee` nests `USP_GetLogo`, `USP_Licence_Validation`, `UFN_Generate_EmploymentNumber`, encryption helpers, optional recruitment activity / milestone procs, and `SP_UpdateDailyRegisterNew`.

## API endpoints

Create and employment-detail saves are WebForms postbacks (`Add_PersonalInfo`, `btnUpdatePersonalInformation_Click`, `btnOfficialAdd_Click`). They do not expose a Core Node create API for this menu leaf.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| POST | `{CheckInCheckOutAPI}/Customer/CheckPermission` | `CustomerId` | Show or hide manual employment-number field | `Employee.aspx:137` |
| POST | `{CheckInCheckOutAPI}/Employee/GenerateEmploymentNumber` | Employment type, employer | Preview next number (client) | `Employee.aspx:631` |
| POST | `{CheckInCheckOutAPI}/Employee/CheckAvailability` | Employment number, employer | Client-side availability check | `Employee.aspx:662` |
| POST | `{payroll host}/api/Payroll/PostData` | Employer, employee, actor, event `AddEmployee` or `UpdateEmployee` | Notify payroll after personal create / employment save | `Employee.aspx.cs:2290`, `Employee.aspx.cs:1572` |
| POST | TimePort post helper | First name, last name, email | `WebCommon.PostToTimePortAPI` after employment save | `Employee.aspx.cs` employment-save path |

Server postback still calls `DashboardDAL` for generate/availability; the CheckInCheckOutAPI routes above are the client AJAX path.

## Stored procedures & tables involved

| Object | Script | Purpose | Wiki |
|---|---|---|---|
| `SP_EC_AddNewEmployee` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_EC_AddNewEmployee.sql` | Insert partial employee, employment info, user, and related rows | `llm-wiki/domain/employee-lifecycle.md` |
| `SP_EC_UpdateEmployeeOfficialInformation` | `…/SP_EC_UpdateEmployeeOfficialInformation.sql` | Complete employment details and activate | same |
| `SP_EC_UpdateEmployeePersonalInformation` | `…/SP_EC_UpdateEmployeePersonalInformation.sql` | Update personal fields after create | — |
| `SP_EC_InsertUpdateEmployeePicture` | `…/SP_EC_InsertUpdateEmployeePicture.sql` | Store employee photo bytes | — |
| `SP_EC_CheckIfEmployeeExists` | `…/SP_EC_CheckIfEmployeeExists.sql` | Duplicate tax-id check | — |
| `USP_Generate_Employment_Number` | `…/USP_Generate_Employment_Number.sql` | Preview next employment number | — |
| `USP_Check_Availability` | `…/USP_Check_Availability.sql` | Validate employment number availability | — |
| `USP_GetLogo` / `USP_GetLogo_InCloud` | matching STOREPROCEDURE scripts | License headcount before create | — |
| `SP_GetPartialEmployeeDet` | `…/SP_GetPartialEmployeeDet.sql` | Pending partial-employee grid | — |
| `SP_LeaveCreditDOJ` | `…/SP_LeaveCreditDOJ.sql` | Credit leave when employment is saved | — |
| `USP_InsertEmployeeRoaster` | `…/USP_InsertEmployeeRoaster.sql` | Shift roster rows when roster is enabled | — |
| `USP_CalculateDailyAttendance` | `…/USP_CalculateDailyAttendance.sql` | Recalculate attendance after roster | — |
| `SP_InsertUserEmailNotification` | `…/SP_InsertUserEmailNotification.sql` | Queue EmployeeCreation email | — |
| `SP_GetRRSDonorDetailsSettings` | `…/SP_GetRRSDonorDetailsSettings.sql` | Donor / budget-source UI flag | — |
| `USP_Create_Employee_Get_RRS_Details` | `…/USP_Create_Employee_Get_RRS_Details.sql` | Budget source rows from candidate | — |
| `USP_Employee_BudgetSource_Validation` / `USP_Create_Employee_BudgetSource_Save` | matching scripts | Validate and save budget source | — |
| `Sp_InsertUpdateEmployeeInfoFutureDetails` | matching script | Future-dated auto-present | — |
| `SP_MyDetails_EMPMD_UpdEmpCustomFields` | matching script | Persist create-time custom fields | — |
| Lookups / audit / activity | `SP_CM_GetEmploymentTypeList`, `SP_EC_GetPersonalTitle`, `SP_EC_GetGender`, `SP_CM_GetMaritalStatus`, `SP_SEP_GetGradeDetails`, `SP_CM_GetEmployeeFullInformation`, `SP_GetCustomerSettings`, `SP_InsertAuditTrail`, `Sp_InsertActivityLog`, `SP_GetGlobalAccessEmployerList` | Combos, resume, org picker, audit | `llm-wiki/reference/tables/hrms.md` |

Primary tables written on create: `TEmployee`, `TEmployeeInfo`, `TUsers`, `TUserEmployee`, `TORGChart`, `TEmployeeEmploymentType`, `tLeaveBalance`, `TLeaveBalanceLedger`, optional recruitment / notification tables. Employment save updates `TEmployeeInfo`, history tables, and related employment columns.

## Table relationships

Declared FKs are sparse on these scripts. The diagram below shows create-time edges used by convention and the few declared keys that matter for this screen (aligned with `llm-wiki/domain/employee-lifecycle.md` and table catalog rows).

```mermaid
erDiagram
  TEmployerDetails ||--o{ TEmployee : "Employerid no FK declared"
  TEmployee ||--|| TEmployeeInfo : "EmployeeId"
  TEmployee ||--o{ TUserEmployee : "EmployeeID no FK declared"
  TUsers ||--o{ TUserEmployee : "UserID no FK declared"
  TEmployee ||--o{ TORGChart : "EmployeeId"
  TEmployee ||--o{ TEmployeeEmploymentType : "EmployeeId"
  TEmployee ||--o{ tLeaveBalance : "EmployeeId"
  TRRSCandidate ||--o| TEmployee : "CandidateId when sourced"
```

## Known gaps

- SystemModel-2 covers mandatory photo and name-case on this page but has no dedicated Create Employee workflow page.
- Employment-number permission for the text field goes through CheckInCheckOutAPI, not `DashboardDAL.CheckPermission` / `SP_GetCustomerSettings`.
- Client AJAX also hits CheckInCheckOutAPI for generate/availability while postback uses `DashboardDAL` — both paths exist.
- `SP_EC_InsertUpdateEmployeePicture` constant in `DBConstant.cs` has a trailing space in the procedure name string.
- Bulk Employee Creation and Import Data tabs share this aspx but are not traced here.
- `SP_EC_AddNewEmployee` is large (license, encryption, recruitment join, WhatsApp / email side effects). Nested behavior beyond one level is summarized, not fully expanded.
- Payroll and TimePort posts are HTTP side effects outside Liquibase inventory.
- Some lookup / master binds (locations, calendars, shift groups, reporting managers) load through shared helpers not fully listed in the call-chain table.

## Reference

Confidence is medium. Postback handlers, DAL constants, and inventoried SQL scripts agree for the Create Employee happy path. Gaps are the dual CheckInCheckOutAPI vs DashboardDAL paths, bulk/import tabs, and nested recruitment side effects inside `SP_EC_AddNewEmployee`.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Employee/Employee.aspx`
- `HRMS.Web/HRMS.Web/HRM/Employee/Employee.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Employee/ucCreateEmployeeList.ascx.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Employee/EmployeeBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Employee/EmployeeDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/EmployeeHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DashboardDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/LeaveAttendanceARWFH/LeaveManagementDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/MyDetailsDAL/MyDetailsDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Recruitment/AddCandidateDAL.cs`
- `docs/SystemModels/SystemModel-2/domain/contexts/hr-core.md`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_EC_AddNewEmployee.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_EC_UpdateEmployeeOfficialInformation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_EC_UpdateEmployeePersonalInformation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_EC_InsertUpdateEmployeePicture.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_EC_CheckIfEmployeeExists.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Generate_Employment_Number.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Check_Availability.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetPartialEmployeeDet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetLogo.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetLogo_InCloud.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_LeaveCreditDOJ.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_InsertEmployeeRoaster.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertUserEmailNotification.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployee.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeInfo.sql`
- `HRMS-DATABASE/HRMS/TABLES/TUsers.sql`
- `HRMS-DATABASE/HRMS/TABLES/TUserEmployee.sql`
- `llm-wiki/domain/employee-lifecycle.md` (mirrored under Backstage `content/llm-wiki/`)
- `llm-wiki/reference/tables/hrms.md`
