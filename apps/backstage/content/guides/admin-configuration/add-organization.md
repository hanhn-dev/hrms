---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Add Organization
---

# Add Organization

## Overview

An administrator opens **Admin Configuration → Organization Setup → Add Organization** to register a company. A parent organisation is a new company. A child organisation sits under a parent the administrator can already see. They enter the name, addresses, contact numbers, industry, country, time zone, attendance modes, notice-period basis, digital-id basis, password rules, and optional header, footer, and watermark images. They also frame the logo: one crop for the website and, when the organisation is offered a mobile crop, a second crop for the phone app.

Submit creates one employer row and a customer number when the installation's `CustomerNo` parameter allows a new row. The success message shows that customer number. For a new parent, the same message tells the administrator to open the HRMS License page and choose modules. A child is covered by the family's existing licence, so the same save asks Client Onboarding to open a plan for that child. Industry default data is not copied on this save. That copy happens later from **Client Onboarding → Setup Data Management → Copy Data → Industry Default**.

The same screen lists organisations the user can see. Edit loads one row into the form and saves with Update. Delete marks a row deleted only when it has no active employees and no child organisations. A user who is not a super admin, and whose menu tab is not editable, does not see Submit, Delete, or Reset.

`llm-wiki/domain/overview.md` names `TEmployerDetails` as the tenant row. `llm-wiki/domain/concept-map.md` draws the wider employer tree, mostly by column convention. `llm-wiki/reference/tables/hrms.md` summarizes the table. `llm-wiki/domain/attendance-lifecycle.md` describes `AttendanceCaptureType` on that table.

## Workflow

```mermaid
flowchart TD
  Open["AddOrganization.aspx load"] --> Lookups["Countries, industry, notice period, attendance modes, parent list, grid"]
  Lookups --> Submit{"Submit button text"}
  Submit -->|"Submit"| Insert["EmployerDal.AddEmployerDetails"]
  Insert --> AddSP["SP_AdminORG_AddEmployerDet"]
  AddSP --> Gate{"CustomerNo is star or first custid 100"}
  Gate -->|"yes"| Row["Insert TEmployerDetails, clone masters, seed role permissions"]
  Gate -->|"no"| Skip["Employer insert skipped"]
  AddSP --> ReadBack["Page reads Custid and EmployerId"]
  ReadBack --> Mobile["Write Images PNG and update TMobileCustomer.LogoURL"]
  Mobile --> MobileOk{"Mobile file written"}
  MobileOk -->|"no"| Halt["Stop before header, activity, plan, and payroll"]
  MobileOk -->|"yes"| Header["SP_UpdateHeaderFooterInOrganization on the logged-in employer"]
  Header --> Act["Sp_InsertActivityLog"]
  Act --> Cob["USP_COB_InstantiatePlanForEmployer"]
  Cob --> PayAdd["Payroll PostData AddMaster when the user is a payroll user"]
  Submit -->|"Update"| Upd["EmployerDal.UpdateSelectedEmployerDetails"]
  Upd --> UpdSP["SP_AdminORG_UpdEmployerDetails"]
  UpdSP --> ActUpd["Sp_InsertActivityLog"]
  ActUpd --> Valid{"IsValid is 1"}
  Valid -->|"yes"| MobileUpd["Write mobile PNG, then header on the edited employer"]
  Valid -->|"no"| Warn["Warning. Employer row unchanged. Payroll UpdateMaster still posts"]
  MobileUpd --> PayUpd["Payroll PostData UpdateMaster when the user is a payroll user"]
  Grid["Delete selected rows"] --> Rem["SP_AdminORG_RemoveEmployer"]
  Rem --> Soft["Set isdeleted when the organisation is unused"]
```

A new organisation with no uploaded file stores the TDG default image. `TEmployerDetails.EmployerLogo` is not nullable, and `SP_AdminORG_AddEmployerDet` inserts `@EmployerLogo` as given. On update, an empty logo parameter leaves the stored image as it is (`IIF` in `SP_AdminORG_UpdEmployerDetails`).

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Add Organization
  participant App as WebForms
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin submits the organisation form
  Admin->>UI: Frame logo crops and click Submit or Update
  UI->>App: Postback with crop fractions in hidden fields
  alt creating
    App->>SP: SP_AdminORG_AddEmployerDet
    SP->>DB: Insert employer when CustomerNo allows it
    SP->>DB: Copy settings, mobile customer, field config, and role permissions
    App->>DB: Write mobile PNG and set TMobileCustomer.LogoURL
    opt mobile file write succeeds
      App->>SP: SP_UpdateHeaderFooterInOrganization
      SP->>DB: Store header, footer, and watermark on the logged-in employer
      App->>SP: Sp_InsertActivityLog
      App->>SP: USP_COB_InstantiatePlanForEmployer
      SP->>DB: Insert a plan only when the family licence is active
    end
    Note over Admin,DB: End - success message shows the customer number, or a warning when Custid is empty
  else updating
    App->>SP: SP_AdminORG_UpdEmployerDetails
    App->>SP: Sp_InsertActivityLog
    alt validation refuses the change
      SP-->>App: IsValid 0 and a message
      Note over Admin,DB: End - employer row unchanged and mobile file not written
    else validation passes
      SP->>DB: Update TEmployerDetails
      App->>DB: Write mobile PNG and set TMobileCustomer.LogoURL
      App->>SP: SP_UpdateHeaderFooterInOrganization
      SP->>DB: Store header, footer, and watermark on the edited employer
      Note over Admin,DB: End - success message from the procedure
    end
  end
```

A payroll user also gets an outbound `POST` to the payroll host after a create whose mobile file was written, after an update that passed validation and whose mobile file was written, after an update the procedure refused, and after every delete attempt the grid accepts. That call is in [API endpoints](#api-endpoints). It is not a stored procedure on this database.

## Entry points

No SystemModel-2 workflow or context page names this screen. The live page is the WebForms class `HRMS.Web.AddOrganization`. The breadcrumb is Home / Admin Configuration / Organization Setup / Add Organization.

| Entry point | Purpose | Live? |
|---|---|---|
| `HRM/Organization/AddOrganization.aspx` | Create, edit, list, and delete organisations, including the in-page logo crop | Yes |
| `HRM/Settings/AddIndustryType.aspx` | Super-admin popup to maintain the industry list. Close rebinds the combo on this page | Yes, separate page |
| `POST {payroll host}/api/Payroll/PostData` | Outbound payroll sync after create, update, or delete when the user is a payroll user | Yes, outbound only |

No React screen and no `PageMethod` or `fetch` call implement this form. The crop dialog is a script block in the aspx (`logoCrop`) that writes `hdnWebCrop` and `hdnMobileCrop` before the normal submit postback. Digital-id basis options are hardcoded in `bindDigitalIdCardBasedOn`. Time zones come from the web server's local time-zone list, not from a procedure.

## Code → database call chain

| Entry | Method | Stored procedure |
|---|---|---|
| Load | `DBHelper.AuditTrail` (`DBHelper.cs:218`) from `bindDataOnPageLoad` (`AddOrganization.aspx.cs:339`) | `SP_InsertAuditTrail` |
| Parent list, global access | `WebCommon.GetGlobalAccessEmployerList` (`Web.Common.cs:548`) → `DBHelper.GetGlobalAccessEmployerList` (`DBHelper.cs:3194`) | `SP_GetGlobalAccessEmployerList` |
| Parent list, otherwise | `EmployeeHelper.GetChildOrganizations` (`EmployeeHelper.cs:45`) from `AddOrganization.aspx.cs:548` | `sp_GetChildOrganisations` |
| Personal fields to purge | `ReportBLL.GetAvailableFieldsForDeletion` (`ReportBLL.cs:51`) → `ReportDAL.GetAvailableFieldsForDeletion` (`ReportDAL.cs:20`) → `getAvailableFields` (`ReportDAL.cs:87`) | `SP_GetPersonalFields` |
| Country combo | `CountryBll.GetCountries` (`CountryBLL.cs:20`) → `CountryDal.GetCountries` (`CountryDal.cs:21`) | `SP_GetCountries` |
| Notice period combo | `EmployerDal.GetNoticePeriodTypes` (`EmployerDAL.cs:638`) | `SP_GetNoticePeriodTypes` |
| Attendance mode combo | `MyDetailsDal.GetAttendanceModesByEmployer` (`MyDetailsDAL.cs:434`) with source `Organization` | `USP_GET_tAttendanceCaptureMode` |
| Industry combo | `EmployerDal.GetIndustryTypes` (`EmployerDAL.cs:575`) | `USP_OTD_GetIndustryType` |
| Grid | `MyDetailsDal.SearchOrganizations` (`MyDetailsDAL.cs:1004`) | `SP_CM_GetOrganizationDet` |
| Payroll-cycle checkbox and edit | `DBHelper.GetCustomerSettings` (`DBHelper.cs:3426`) | `SP_GetCustomerSettings` |
| Edit one row | `EmployerDal.GetSelectedEmployerDetails` (`EmployerDAL.cs:497`) from `AddOrganization.aspx.cs:1020` | `SP_AdminORG_GetEmployerDet` |
| Create | `EmployerDal.AddEmployerDetails` (`EmployerDAL.cs:411`) from `AddOrganization.aspx.cs:672` | `SP_AdminORG_AddEmployerDet` |
| Create, onboarding plan | `EmployerDal.InstantiateCobPlan` (`EmployerDAL.cs:682`) from `AddOrganization.aspx.cs:735` | `USP_COB_InstantiatePlanForEmployer` |
| Update | `EmployerDal.UpdateSelectedEmployerDetails` (`EmployerDAL.cs:333`) from `AddOrganization.aspx.cs:603` | `SP_AdminORG_UpdEmployerDetails` |
| Header, footer, watermark | `EmployerDal.UpdateHeaderFooterImg` (`EmployerDAL.cs:651`) from `AddOrganization.aspx.cs:802` | `SP_UpdateHeaderFooterInOrganization` |
| Activity log | `CommonUtil.LogActivity` (`Common.cs:53`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` |
| Delete | `EmployerDal.RemoveSelectedEmployer` (`EmployerDAL.cs:486`) from `AddOrganization.aspx.cs:968` | `SP_AdminORG_RemoveEmployer` |

Logo crop is a real write, and it does not have its own procedure. `buildLogos` (`AddOrganization.aspx.cs:1702`) reads the posted fractions, crops in memory, and passes the website bytes as `@EmployerLogo` on the add or update procedure. `saveMobileLogo` (`AddOrganization.aspx.cs:1818`) writes `Images/{customer number}/Icons/Logo.png`, then `EmployerDal.UpdateMobileLogoUrl` (`EmployerDAL.cs:277`) runs an inline `UPDATE dbo.TMobileCustomer SET LogoURL`. `GetCustomerNumber` (`EmployerDAL.cs:170`) and `IsMobileConfigured` (`EmployerDAL.cs:292`) are inline `SELECT`s. The DAL comment says this path deliberately does not call `usp_ins_upd_TMobileCustomer`, because that procedure overwrites every mobile column.

`SP_AdminORG_AddEmployerDet` then calls `FN_ConvertBase64ToSTR`, `SP_Clone_OrgMasterData`, `SP_MyDetails_SeedDefaultRolePermissions`, and `SP_BulkProfileUpdate_InsertFieldConfigForNewEmployer` (once per profile section, country `INDIA`). `SP_AdminORG_UpdEmployerDetails` calls `dbo.Split` and `SP_DigitalIdCard_DeactivateTemplatesForRemovedCriteria`. When the notice-period basis changes, that procedure also sets `TNoticePeriodConfig.IsActive` to 0 for the employer. `USP_COB_InstantiatePlanForEmployer` calls `USP_COB_GetUnplannedEmployers` and `USP_COB_CreateCustomerPlanFromBaseline`, which inserts `TCOB_CustomerPlan` and `TCOB_CustomerPlanEntity`. The non-superadmin branch of `sp_GetChildOrganisations` calls `FN_LocationBU_GetEmployeeDetails`.

Menu edit rights on this page are read from the session tab lists in `WebCommonTab.GetTabsByMenu` (`Web.Common.Tab.cs:59`). That overload does not call a procedure.

## API endpoints

The screen is a WebForms postback. It does not expose an HTTP API for save, for the logo crop, or for industry defaults.

After a create whose mobile file was written, `handlePostSubmit` calls `WebCommon.PostAddMasterToPayrollAPI` (`AddOrganization.aspx.cs:820`). After an update, including one the procedure refused, it calls `PostUpdateMasterToPayrollAPI` (`AddOrganization.aspx.cs:826`). Delete calls the same update method (`AddOrganization.aspx.cs:972`) for each selected row the grid is allowed to process. All three run only when `IsValidPayrollUser()` is true. Create passes the logged-in user's employer id. Update and delete pass the organisation being saved or removed. The employee id on the payroll model is `0`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| POST | `{payroll host}/api/Payroll/PostData` | `EmployerID` int, required; `EmployeeID` int, required, always `0` on this screen; `LoggedInUserID` int, required; `EventName` `AddMaster` or `UpdateMaster`, required; `MasterName` `TEmployerDetails`, required; `UserID` int, optional, default `0` | Tell payroll that the organisation master changed | `WebAPIClient.cs:109`, `WebAPIClient.cs:148`, `WebAPIClient.cs:158` |

Industry default data is copied by Client Onboarding, not by this page. Those routes are `GET /api/clientonboard2/otd/defaultCopy/targets` and `POST /api/clientonboard2/otd/defaultCopy/run` (`ClientOnboardingRoutes.js:518`). They call `USP_OTD_ApplyDefaultsForEmployer` from `dashBoardDAL.SeedMasterData` (`dashBoardDAL.js:4691`).

## Stored procedures & tables involved

The page constants are `SP_AdminORG_AddEmployerDet` and `SP_AdminORG_UpdEmployerDetails` (`DBConstant.cs:441` and `:439`). `EmployerDal` has no `ApplyOtdDefaults` method. This page does not call `USP_OTD_ApplyDefaultsForEmployer`.

| Object | Script | Purpose |
|---|---|---|
| `SP_AdminORG_AddEmployerDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_AddEmployerDet.sql` | Create the employer when `CustomerNo` allows it, assign `custid`, clone starter rows, seed role permissions and field config |
| `SP_AdminORG_UpdEmployerDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_UpdEmployerDetails.sql` | Update the employer, or return `IsValid` 0 when employment-number length or attendance mode is still in use |
| `SP_AdminORG_GetEmployerDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_GetEmployerDet.sql` | Load one employer for edit and for header paths |
| `SP_AdminORG_RemoveEmployer` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_RemoveEmployer.sql` | Soft-delete when there is no active employee and no live child |
| `SP_UpdateHeaderFooterInOrganization` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateHeaderFooterInOrganization.sql` | Store image paths and letterhead sizes on `TEmployerDetails` |
| `USP_COB_InstantiatePlanForEmployer` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_COB_InstantiatePlanForEmployer.sql` | Plan a licensed organisation |
| `SP_CM_GetOrganizationDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetOrganizationDet.sql` | Grid of organisations |
| `USP_OTD_GetIndustryType` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/159568/USP_OTD_GetIndustryType.sql` | Industry combo |
| `SP_GetNoticePeriodTypes` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetNoticePeriodTypes.sql` | Notice-period combo |
| `USP_GET_tAttendanceCaptureMode` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GET_tAttendanceCaptureMode.sql` | Attendance-mode combo |
| `SP_GetCountries` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCountries.sql` | Country combo |
| `sp_GetChildOrganisations` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetChildOrganisations.sql` | Parent combo for a non-global user |
| `SP_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Parent combo for global access |
| `SP_GetPersonalFields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetPersonalFields.sql` | Fields offered for personal-data purge |
| `SP_GetCustomerSettings` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomerSettings.sql` | Flags such as attendance mode and payroll cycle |
| `SP_InsertAuditTrail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertAuditTrail.sql` | Page-open audit row |
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Create, update, and delete activity rows |

`TEmployerDetails` is summarized in `llm-wiki/reference/tables/hrms.md`. Attendance capture on that table is also described in `llm-wiki/domain/attendance-lifecycle.md`.

## Table relationships

`TEmployerDetails` declares `FK_Pref_Employerid` from `Employerid` to itself (`TEmployerDetails.sql:96`). `ParentEmployerid` and `RootEmployerId` have no foreign key in that script. `IndustryTypeId` is added later as a nullable int with no foreign key (`DDL/159568/001_DDL_IndustryTypeDefault_Schema.sql`). That script creates `TIndustryType` and states the missing key is deliberate. `TDeletePersonalFields.EmployerID` references `TEmployerDetails.Employerid`. `TEmployeeInfo.EmployerID` references `TEmployerDetails.Employerid`, and `TEmployeeInfo.EmployeeId` references `TEmployee.EmployeeId`. `TMobileCustomer` and `TCustomerSettings` declare no foreign key. `CustomerNumber` is matched to `TEmployerDetails.custid` only in the page's inline SQL. `TCOB_CustomerPlan` has no `CREATE TABLE` under this tree, so no foreign key is claimed for it here. `llm-wiki/domain/concept-map.md` draws a wider employer tree by convention, including employees, users, roles, leave types, and workflows. Those extra edges are not repeated here.

```mermaid
erDiagram
  TEmployerDetails ||--|| TEmployerDetails : "FK_Pref_Employerid on Employerid"
  TEmployerDetails ||--o{ TEmployerDetails : "ParentEmployerid no FK declared"
  TEmployerDetails ||--o{ TDeletePersonalFields : "Fk_DeletePersonalFields"
  TEmployerDetails ||--o{ TEmployeeInfo : "FK_TEmployeeInfo_Employerid"
  TEmployee ||--|| TEmployeeInfo : "EmployeeId FK"
  TEmployerDetails ||--o{ TMobileCustomer : "custid to CustomerNumber no FK declared"
  TEmployerDetails ||--o{ TCustomerSettings : "EmployerId no FK declared"
  TIndustryType ||--o{ TEmployerDetails : "IndustryTypeId no FK declared"
```

## Known gaps

- The page title and breadcrumb say **Add Organization**. `HRMS-DATABASE/HRMS/DML/TDataCatalog_DML.sql` stores the navigation label **Add Organizationn** (double n). This guide uses the submenu **Add Organization**.
- `docs/SystemModels/SystemModel-2/` has no workflow or context page for this screen. The only page found there is an unrelated 360-feedback ADR.
- `STOREPROCEDURE/SP_AddEmployerDetails.sql` is a separate older procedure. The page does not call it.
- Licence assignment on this page (`LicenseDbHelper.UpdateEmployer` and `LicenseManager.ManageData`) is commented out in `handleInsertOrganization`, `handleUpdateOrganization`, and `updateActionAfterDelete`.
- On create, `uploadFileCommonMethod` and `handlePostSubmit` receive the logged-in user's employer id (`AddOrganization.aspx.cs:696` and `:707`). `SP_UpdateHeaderFooterInOrganization` filters `WHERE Employerid = @CustId`. Header, footer, and watermark paths, and the payroll `AddMaster` event, are written for that logged-in employer. `InstantiateCobPlan` is the call that receives the new employer id.
- If the mobile PNG cannot be written, `saveMobileLogo` returns false and the create path returns before the header update, the activity log, the onboarding plan, and payroll. The employer row is already inserted. On update, the same failure returns after the employer update and the activity log, and before the header update and payroll.
- A refused update (`IsValid` 0) still calls `handlePostSubmit`, which posts payroll `UpdateMaster` and resets the button to Submit. The employer row and the mobile file stay as they were.
- `SP_AdminORG_AddEmployerDet` inserts `TEmployerDetails` only when decoded `TParameters.CustomerNo` is `*` or is `100` and no row already has `custid` `100`. The copies into `TCustomerSettings` and `tMobileCustomer`, the field-config loop, and the final `SELECT` of `Custid` and `EmployerId` sit after that `IF`. `custid` itself is assigned only inside the `IF`.
- When `CustomerNo` is `100`, `EmployerDAL.GetCustomerNumber` documents that every organisation can share `custid` `100` and therefore the same mobile logo file.
- `SP_GetPersonalFields` returns every non-deleted `TPersonalfields` row. It does not use `@RequestType`, `@FormName`, `@FieldCategory`, or `@Employerid`, which the page still sends.
- `EmployeeHelper.GetChildOrganizations` does not pass `@LoginEmployeeId`. The non-superadmin branch of `sp_GetChildOrganisations` still filters with `FN_LocationBU_GetEmployeeDetails` on that parameter.
- The industry popup is `AddIndustryType.aspx`. Its save procedure is `USP_OTD_UpsertIndustryType` (`EmployerDAL.cs:615`). `AddOrganization.aspx.cs` does not call it. Closing the popup only rebinds `USP_OTD_GetIndustryType`.
- The baseline `CREATE TABLE` for `TEmployerDetails` does not list columns the procedures now read and write, including `IndustryTypeId`, `NoticePeriodBasedOn`, `HeaderHeight`, `FooterHeight`, `Opacity`, and `DigitalIdCardBasedOn`. Those columns arrive in later DDL.
- `IsMobileConfigured` is true whenever a `TMobileCustomer` row exists for the customer number. `SP_AdminORG_AddEmployerDet` inserts that row by cloning `C00000`, so the mobile crop can be offered for an organisation that has never used the mobile app.
- `d:\TDG HRMS DB\llm-wiki` is not in this checkout. The wiki pages cited above were read from the Backstage mirror `apps/backstage/content/llm-wiki`.

## Reference

Confidence is high. The postback, the DAL procedure names, and the inventoried scripts were read for this pass, including the removal of industry-default seeding from the create path. The gaps above are behaviors in the live code, not unread branches.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Organization/AddOrganization.aspx`
- `HRMS.Web/HRMS.Web/HRM/Organization/AddOrganization.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Settings/AddIndustryType.aspx.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Employer/EmployerDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/MyDetailsDAL/MyDetailsDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/EmployeeHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Employee/CountryDal.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Employee/CountryBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Reports/ReportDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Reports/ReportBLL.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Web/HRMS.Web/Common/Web.Common.cs`
- `HRMS.Web/HRMS.Web/Common/Web.Common.Tab.cs`
- `HRMS.Web/HRMS.Web/Common/WebAPIClient.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/ClientOnboardingRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_AddEmployerDet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_UpdEmployerDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_GetEmployerDet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_RemoveEmployer.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateHeaderFooterInOrganization.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_COB_InstantiatePlanForEmployer.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_COB_CreateCustomerPlanFromBaseline.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/159568/USP_OTD_GetIndustryType.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetPersonalFields.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetChildOrganisations.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployerDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TMobileCustomer.sql`
- `HRMS-DATABASE/HRMS/TABLES/TCustomerSettings.sql`
- `HRMS-DATABASE/HRMS/TABLES/TDeletePersonalFields.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeInfo.sql`
- `HRMS-DATABASE/HRMS/DDL/159568/001_DDL_IndustryTypeDefault_Schema.sql`
- `HRMS-DATABASE/HRMS/DML/TDataCatalog_DML.sql` (stored label Add Organizationn)
- `llm-wiki/domain/concept-map.md`
- `llm-wiki/domain/overview.md`
- `llm-wiki/domain/attendance-lifecycle.md`
- `llm-wiki/reference/tables/hrms.md`
