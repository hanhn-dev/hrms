---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Customer Config
---

# Customer Config

## Overview

An HR administrator opens **Admin Configuration → Customer Config** to turn product behavior on or off for one customer. The left nav lands on `~/HRM/DashBoard_React/CustomerSetting.aspx`. That WebForms page logs activity type `CustomerConfig` (340), writes the signed-in user into hidden fields, and loads the `dashboard_react` bundle. React then mounts the Customer Config shell.

On load the shell asks which host tabs this employer may see (`USP_CustomerTabConfig_Sel` against `CustomerTabConfigMaster`) and stores the Business Unit label (`USP_TR_GetCustomizeLabel`, a synonym into the Training database). The story this guide follows is the **Setup Customer Setting** host tab. That tab mounts `CustomerSettingCategory`. The administrator picks a customer from `sp_GetAllEmployers`, loads the settings row with `SP_GetCustomerSettings`, edits one vertical category, and saves.

Categories on that tab are Auth, Employee Management, Master, External Payroll, Feature, LMS, Recruitment, L&A, ESS, T&E, Pre-Onboarding, Mobile, Third Party, Advance, Alumni, Retirement, Celebration Hub, and Documents. Save of those categories (except Alumni) posts `POST /api/employees/UpdateSetupCustomerSetting` with a `tab` key. The handler looks up `PROCEDURE_BY_TAB` and runs the matching `USP_UPD_TCustomerSettings_*` procedure with named parameters. L&A also writes the Apply Leave page switch through `USP_UPD_TCustomerSettings_ApplyLeaveNewLook`. LMS may then call `Sp_MQB_ApplyGlobalRatingScaleToEvaluationQuestions` when a fixed rating scale changes. Alumni invitation settings use a separate `/api/alumni` pair and `USP_UPD_TCustomerSettings_Alumni`. ESS help-desk options call `SP_CustomerConfig_ValidateHelpDesk` before the save is allowed when open tickets would conflict.

Employees never open this screen. Later product screens read `TCustomerSettings` for the flags saved here.

`llm-wiki/reference/tables/hrms.md` lists `TCustomerSettings` and `CustomerTabConfigMaster` in one line each. There is no domain page for this feature, so the table diagram below is taken from the table scripts.

## Workflow

```mermaid
flowchart TD
  Open["CustomerSetting.aspx"] --> Log["Sp_InsertActivityLog type 340"]
  Log --> Tabs["GET dashBoard/GetCustomerTabConfigs"]
  Tabs --> TabSp["USP_CustomerTabConfig_Sel"]
  TabSp --> Host["Host tabs from CustomerTabConfigMaster"]
  Host --> Setup["Setup Customer Setting tab"]
  Setup --> List["GET dashBoard/GetAllEmployers"]
  List --> EmpSp["sp_GetAllEmployers"]
  EmpSp --> Pick["Pick customer"]
  Pick --> Load["GET dashBoard/GetEmployerWebConfig"]
  Load --> GetSp["SP_GetCustomerSettings"]
  GetSp --> Edit["Edit one category"]
  Edit --> Save["POST employees/UpdateSetupCustomerSetting"]
  Save --> Upd["USP_UPD_TCustomerSettings by tab"]
  Upd --> TCS[("TCustomerSettings")]
  Save --> LeaveLook["L&A also USP_UPD_TCustomerSettings_ApplyLeaveNewLook"]
  LeaveLook --> TCS
  Edit --> Help["ESS GET GetCustomerConfigValidateHelpdesk"]
  Help --> ValSp["SP_CustomerConfig_ValidateHelpDesk"]
  Edit --> Alumni["Alumni POST UpdateAlumniInvitationSettings"]
  Alumni --> AlumSp["USP_UPD_TCustomerSettings_Alumni"]
  AlumSp --> TCS
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Customer Config React
  participant App as Core WebAPI
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator opens Customer Config and saves one category
  Admin->>UI: Open CustomerSetting.aspx
  UI->>App: Page_Load then React boot
  App->>SP: Sp_InsertActivityLog
  SP->>DB: Insert TActivityLog
  UI->>App: GET dashBoard/GetCustomerTabConfigs
  App->>SP: USP_CustomerTabConfig_Sel
  SP->>DB: Read CustomerTabConfigMaster
  Admin->>UI: Open Setup Customer Setting and pick a customer
  UI->>App: GET dashBoard/GetAllEmployers
  App->>SP: sp_GetAllEmployers
  SP->>DB: Read TEmployerDetails
  UI->>App: GET dashBoard/GetEmployerWebConfig
  App->>SP: SP_GetCustomerSettings
  SP->>DB: Read TCustomerSettings
  Admin->>UI: Edit a category and click Save
  UI->>App: POST employees/UpdateSetupCustomerSetting
  App->>SP: USP_UPD_TCustomerSettings for that tab
  SP->>DB: Update TCustomerSettings
  opt L and A save includes the Apply Leave page switch
    App->>SP: USP_UPD_TCustomerSettings_ApplyLeaveNewLook
    SP->>DB: Update TCustomerSettings
  end
  opt LMS fixed rating scale changed
    UI->>App: POST employees/applyGlobalRatingScale
    App->>SP: Sp_MQB_ApplyGlobalRatingScaleToEvaluationQuestions
    SP->>DB: Update TQuestion and TQuestionOption
  end
  Note over Admin,DB: End - toast success and the settings row matches the save
```

## Entry points

SystemModel-2 has no Customer Config workflow page. The live host is `CustomerSetting.aspx` plus the React route `RouteConstants.CUSTOMER_CONFIG`. `SetupCustomerSetting.js` is still in the tree and still posts the older `INS_UPD_CUSTOMER_SETTING` call, and the Setup Customer Setting tab does not mount it.

| Entry | Purpose |
|---|---|
| `~/HRM/DashBoard_React/CustomerSetting.aspx` | Left-nav Customer Config host. React route `/HRM/DashBoard_React/CustomerSetting.aspx`. |
| `Areas/CustomerSetting/Container/CustomerSetting.js` | Host tab strip driven by `USP_CustomerTabConfig_Sel`. Tab value 2 renders `CustomerSettingCategory`. |
| `Areas/CustomerSetting/Components/CustomerSettingCategories/*` | Setup Customer Setting UI (customer picker, vertical categories, save). |
| `Areas/AlumniPortal/Components/AlumniSettings.js` | Alumni category inside that tab. Own load and save, not `UpdateSetupCustomerSetting`. |

## Code → database call chain

Page-load logging uses Enterprise Library (`Database.GetStoredProcCommand`). Dashboard reads use the Node `mssql` driver (`.execute`). Category saves use `executeStoredProcedure` with a named `EXEC` built from `PROCEDURE_BY_TAB`. A `queryText` map in the same handler is assigned and never read.

| Entry | Method | Database |
|---|---|---|
| Every page load, `CustomerSetting.aspx.cs:23` | `CommonUtil.LogActivity` (`Common.cs:53`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog`. Activity type `CustomerConfig` = 340 (`Enums.cs:283`). |
| Host boot, `CustomerSetting.js:78` | `DashBoardController.GetCustomerTabConfigs` (`dashboardController.js:1861`) → `GetCustomerTabConfigs` (`dashBoardDAL.js:3054`) | `USP_CustomerTabConfig_Sel` |
| Host boot, `CustomerSetting.js:132` | `DashBoardController.GetLabelDetails` (`dashboardController.js:4036`) → `GetLabelDetails` (`dashBoardDAL.js:6132`) | `USP_TR_GetCustomizeLabel` (synonym to `Training.dbo`) |
| Customer list, `CustomerSettingsContext.js:88` | `DashBoardController.GetAllEmployers` (`dashboardController.js:829`) → `GetAllEmployers` (`dashBoardDAL.js:885`) | `sp_GetAllEmployers` |
| Mobile schema, `CustomerSettingsContext.js:89` | `getMobileSchema` (`getMobileSchema.js:16`) | `USP_UPD_TCustomerSettings_Mobile_GETUserConfigMasterJson` |
| Load settings, `CustomerList.js:27` | `DashBoardController.GetEmployerWebConfig` (`dashboardController.js:1084`) → `GetEmployerWebConfig` (`dashBoardDAL.js:1080`) | `SP_GetCustomerSettings` |
| Apply Leave switch on load, `CustomerList.js:36` | `GetApplyLeaveNewLook` (`GetApplyLeaveNewLook.js:14`) | `USP_GET_TCustomerSettings_ApplyLeaveNewLook` |
| Save category, `CustomerSettingsContext.js:217` and `SettingTab.js` save | `UpdateSetupCustomerSetting` (`UpdateSetupCustomerSetting.js:106`) → `PROCEDURE_BY_TAB` (`UpdateSetupCustomerSetting.js:56`) | `USP_UPD_TCustomerSettings_Auth`, `_EmployeeManagement`, `_Master` (also retirement), `_ExternalPayroll`, `_Feature`, `_LMS`, `_Recruitment`, `_LNA`, `_ESS`, `_TNE`, `_PreOnboarding`, `_Mobile`, `_ThirdPartyApps`, `_MeetingIntegrations`, `_Advance`, `_CelebrationHub`, `_DocumentsSetting` |
| L&A extra write, `UpdateSetupCustomerSetting.js:534` | Same handler after the L&A procedure when `IsApplyLeavePageNewLookEnabled` is boolean | `USP_UPD_TCustomerSettings_ApplyLeaveNewLook` |
| LMS Teams gate, `UpdateSetupCustomerSetting.js:517` and `SettingTab.js:378` | Status check before LMS save when Teams is on | `USP_GET_TCustomerSettings_MeetingIntegrationsStatus` |
| Recruitment provider flags, `UpdateSetupCustomerSetting.js:545` | Inline `UPDATE TCustomerSettings` after the recruitment procedure | Sets `Meeting*Enabled` from the recruitment switches |
| LMS rating apply, `CustomerSettingsContext.js:118` | `ApplyGlobalRatingScale` (`ApplyGlobalRatingScale.js:47`) | `Sp_MQB_ApplyGlobalRatingScaleToEvaluationQuestions` |
| ESS help-desk check, `HelpDeskRequestAssign.js` and `MapActivityOwnerToHelpDesk.js` | `DashBoardController.GetCustomerConfigValidateHelpdesk` (`dashboardController.js:3172`) → `GetCustomerConfigValidateHelpdesk` (`dashBoardDAL.js:4483`) | `SP_CustomerConfig_ValidateHelpDesk` |
| Alumni load and save, `AlumniSettings.js:82` and `:170` | `AlumniController.GetAlumniInvitationSettings` (`alumniController.js:8`) → `alumniDAL.js:14`; `UpdateAlumniInvitationSettings` (`alumniController.js:19`) → `alumniBLL.js:15` → `alumniDAL.js:26` | `USP_GET_TCustomerSettings_Alumni`, `USP_UPD_TCustomerSettings_Alumni` |
| MMT keys, third-party checkbox | `checkIfMMTKeysAvailable.js` and `UpdateMMTKeys.js` | `Usp_MMT_Integration_Employerdet`, `Usp_MMT_Integration_EmployerKeys_Upsert` |
| Copy travel field config from master | `CopyWebTravelTNEConfigurationFromMaster.js:38` | `SP_Update_WebTravelTNEConfiguration` |

After a successful category save the handler clears the in-memory customer-settings cache by `EmployerId` (`clearCachedCustomerSettings`, `UpdateSetupCustomerSetting.js:86`).

`USP_UPD_TCustomerSettings_EmployeeManagement` also updates `TEmployeedetail_Fields` mandatory flags. `USP_UPD_TCustomerSettings_Feature` inserts `TCustomerSettingsEmployeeTagAudit`. `USP_UPD_TCustomerSettings_ExternalPayroll` upserts `TExternal_Payroll_Configuration`. `USP_UPD_TCustomerSettings_TNE` inserts or updates `TTNEEmployerConfiguration` and calls `USP_SaveHistory`. `USP_UPD_TCustomerSettings_CelebrationHub` inserts `TCelebrationAuditLog` and updates `TCelebrationBroadcast` when the hub is turned off.

## API endpoints

Settings are not a WebForms postback. The host page boots React, and React calls the Core Node API. The settings router is mounted at both `/api/employees` and `/api/employers` (`Features/Employer/router.js`). React customer-config calls use `/api/employees` except the evaluation-question count, which uses `/api/employers`. Dashboard routes are registered under `/api/dashBoard` (`routeIndex.js:19`). Several React constants spell that prefix `dashboard`; the registered segment is `dashBoard`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/dashBoard/GetCustomerTabConfigs` | `employerId` query, int, required by the caller | Which host tabs are visible. This v1 route has no `Authorize` middleware. | `DashBoardRoutes.js:155` |
| GET | `/api/dashBoard/GetLabelDetails` | `employerId` query, int | Business Unit label text | `DashBoardRoutes.js:361` |
| GET | `/api/dashBoard/GetAllEmployers` | `superId` query, optional (DAL treats missing as 0). `employeeId` comes from the token (`req.EID`), not the query. | Customer picker | `DashBoardRoutes.js:63`, `dashboardController.js:829` |
| GET | `/api/dashBoard/GetEmployerWebConfig` | `CustomerId` query, string | Full settings row | `DashBoardRoutes.js:70`, `dashboardController.js:1084` |
| GET | `/api/dashBoard/GetCustomerConfigValidateHelpdesk` | `EmployerId`, `HelpDeskRequestAssign`, `MapHelpdeskActivityOwner` query | Block an ESS help-desk change when open tickets exist | `DashBoardRoutes.js:287` |
| POST | `/api/employees/UpdateSetupCustomerSetting` | Body `tab` string, `customerId`, `employeeId`, `customerSettingObject` object. All four required. | Save one category | `Features/Employer/Settings/routes.js:51`, handler `UpdateSetupCustomerSetting.js:109` |
| GET | `/api/employees/meeting-integrations-status` | `customerId` query | LMS Teams gate and meeting credential status | `routes.js:52` |
| GET | `/api/employees/apply-leave-new-look` | `customerId` query, string, required | Read the new Apply Leave page switch | `routes.js:53`, `GetApplyLeaveNewLook.js:10` |
| POST | `/api/employees/meeting-integrations-test` | Body `employerId`, `provider`, `credentials` | Test Teams, Zoom, or Google credentials before enable | `routes.js:54`, `MeetingIntegrationsSetting.js` |
| GET | `/api/employees/mobile-schema` | none | Mobile user-configuration schema | `routes.js:100`, `getMobileSchema.js:16` |
| GET | `/api/employees/mmt-keys` | `employerId` query, required | Whether MMT keys already exist | `routes.js:123` |
| POST | `/api/employees/mmt-keys` | Body `EmployerID`, `Status`, `CreatedBy` required. `EmployerKey`, `ActiveKey`, `InactiveKey` optional. | Upsert MMT keys | `routes.js:169` |
| POST | `/api/employees/CopyWebTravelTNEConfigurationFromMaster` | Body `employerId` integer, required, must be greater than 0 | Copy travel field config from employer 0 | `routes.js:80`, `CopyWebTravelTNEConfigurationFromMaster.js:14` |
| POST | `/api/employees/applyGlobalRatingScale` | Body `customerId`, `ratingValue` (integer 2–10), `employeeId`. All required. | Propagate a fixed LMS rating scale onto evaluation questions | `routes.js:676`, `ApplyGlobalRatingScale.js:16` |
| GET | `/api/employers/getImpactedEvaluationQuestionsCount` | `employerId` query, required | Count of evaluation questions a rating-scale change would touch | `routes.js:627`, `GetImpactedEvaluationQuestionsCount.js:13` |
| GET | `/api/dashBoard/GetImpactedFeedbackQuestionsCount` | `employerId` query | Count of feedback questions a feedback-scale change would touch | `DashBoardRoutes.js:371` |
| GET | `/api/alumni/GetAlumniInvitationSettings` | `customerId` query | Load alumni invitation schedule | `AlumniRoutes.js:8` |
| POST | `/api/alumni/UpdateAlumniInvitationSettings` | Body `customerId`, `isAlumniInvitationEmailEnabled`, `alumniInvitationSchedule`, `alumniInvitationDayOfWeek`, `alumniInvitationDayOfMonth` | Save alumni invitation settings | `AlumniRoutes.js:9`, `AlumniSettings.js:157` |

`POST /api/employees/applyGlobalFeedbackRatingScale` is mounted. The React call that would use it is commented out in `CustomerSettingsContext.js`.

## Stored procedures & tables involved

`llm-wiki/reference/tables/hrms.md` names `TCustomerSettings` and `CustomerTabConfigMaster`. No domain page covers these procedures, so the list below is from the scripts the Setup Customer Setting path executes.

| Object | File | Purpose |
|---|---|---|
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-load activity into `TActivityLog` |
| `USP_CustomerTabConfig_Sel` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_CustomerTabConfig_Sel.sql` | Host tab flags from `CustomerTabConfigMaster` joined to `TEmployerDetails` |
| `sp_GetAllEmployers` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetAllEmployers.sql` | Customer picker |
| `SP_GetCustomerSettings` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomerSettings.sql` | Load settings. Joins `TCustomerSettings`, `TEmployerDetails`, `TExternal_Payroll_Configuration`, `TTNEEmployerConfiguration`, `tDocSequenceNumberGenerator`, and the employee-tag audit |
| `USP_UPD_TCustomerSettings_Auth` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_UPD_TCustomerSettings_Auth.sql` | Auth flags on `TCustomerSettings` |
| `USP_UPD_TCustomerSettings_EmployeeManagement` | `…/USP_UPD_TCustomerSettings_EmployeeManagement.sql` | Employee-management flags and `TEmployeedetail_Fields` |
| `USP_UPD_TCustomerSettings_Master` | `…/USP_UPD_TCustomerSettings_Master.sql` | Master fields and retirement reminder columns |
| `USP_UPD_TCustomerSettings_ExternalPayroll` | `…/USP_UPD_TCustomerSettings_ExternalPayroll.sql` | Payroll flags plus `TExternal_Payroll_Configuration` |
| `USP_UPD_TCustomerSettings_Feature` | `…/USP_UPD_TCustomerSettings_Feature.sql` | Feature toggles and `TCustomerSettingsEmployeeTagAudit` |
| `USP_UPD_TCustomerSettings_LMS` | `…/USP_UPD_TCustomerSettings_LMS.sql` | LMS flags and rating-scale columns |
| `USP_UPD_TCustomerSettings_Recruitment` | `…/USP_UPD_TCustomerSettings_Recruitment.sql` | Recruitment flags |
| `USP_UPD_TCustomerSettings_LNA` | `…/USP_UPD_TCustomerSettings_LNA.sql` | Leave and attendance flags |
| `USP_UPD_TCustomerSettings_ApplyLeaveNewLook` | `…/USP_UPD_TCustomerSettings_ApplyLeaveNewLook.sql` | New Apply Leave page switch |
| `USP_GET_TCustomerSettings_ApplyLeaveNewLook` | `…/USP_GET_TCustomerSettings_ApplyLeaveNewLook.sql` | Read that switch |
| `USP_UPD_TCustomerSettings_ESS` | `…/USP_UPD_TCustomerSettings_ESS.sql` | Help-desk assign options |
| `USP_UPD_TCustomerSettings_TNE` | `…/USP_UPD_TCustomerSettings_TNE.sql` | Travel and expense JSON plus `TTNEEmployerConfiguration` |
| `USP_UPD_TCustomerSettings_PreOnboarding` | `…/USP_UPD_TCustomerSettings_PreOnboarding.sql` | Pre-onboarding JSON |
| `USP_UPD_TCustomerSettings_Mobile` | `…/USP_UPD_TCustomerSettings_Mobile.sql` | Mobile user configuration |
| `USP_UPD_TCustomerSettings_Mobile_GETUserConfigMasterJson` | `…/USP_UPD_TCustomerSettings_Mobile_GETUserConfigMasterJson.sql` | Mobile settings schema JSON |
| `USP_UPD_TCustomerSettings_ThirdPartyApps` | `…/USP_UPD_TCustomerSettings_ThirdPartyApps.sql` | Meeting tokens and MMT flag |
| `USP_UPD_TCustomerSettings_MeetingIntegrations` | `…/USP_UPD_TCustomerSettings_MeetingIntegrations.sql` | Teams, Zoom, and Google credentials |
| `USP_GET_TCustomerSettings_MeetingIntegrationsStatus` | `…/USP_GET_TCustomerSettings_MeetingIntegrationsStatus.sql` | LMS Teams save gate |
| `USP_UPD_TCustomerSettings_Advance` | `…/USP_UPD_TCustomerSettings_Advance.sql` | Advance comment and reapply flags |
| `USP_UPD_TCustomerSettings_CelebrationHub` | `…/USP_UPD_TCustomerSettings_CelebrationHub.sql` | Celebration Hub flag, audit row, and broadcast disable |
| `USP_UPD_TCustomerSettings_DocumentsSetting` | `…/USP_UPD_TCustomerSettings_DocumentsSetting.sql` | Auto document number and start number |
| `USP_GET_TCustomerSettings_Alumni` | `…/USP_GET_TCustomerSettings_Alumni.sql` | Alumni invitation read |
| `USP_UPD_TCustomerSettings_Alumni` | `…/USP_UPD_TCustomerSettings_Alumni.sql` | Alumni invitation write. Not in `PROCEDURE_BY_TAB`. |
| `SP_CustomerConfig_ValidateHelpDesk` | `…/SP_CustomerConfig_ValidateHelpDesk.sql` | Looks for an open row in `tHelpDesk` |
| `Sp_MQB_ApplyGlobalRatingScaleToEvaluationQuestions` | `…/Sp_MQB_ApplyGlobalRatingScaleToEvaluationQuestions.sql` | Updates `TQuestion` and `TQuestionOption` |

Primary tables: `TCustomerSettings`, `TEmployerDetails`, `CustomerTabConfigMaster`, `TExternal_Payroll_Configuration`, `TTNEEmployerConfiguration` (table script under `HRMS_TRAVELNEXPENSE`), `TActivityLog`, `TCustomerSettingsEmployeeTagAudit`, `TCelebrationBroadcast`, `TCelebrationAuditLog`, `TEmployeedetail_Fields`, `tHelpDesk`, `TQuestion`, `TQuestionOption`.

## Table relationships

The table scripts for these objects declare a primary key (or, for `TActivityLog`, an identity `LogId` and no primary key) and do not declare a foreign key from `TCustomerSettings.EmployerId`, `CustomerTabConfigMaster.EmployerID`, `TExternal_Payroll_Configuration.CustomerId`, or `TTNEEmployerConfiguration.EmployerID` to `TEmployerDetails`. `TEmployerDetails` does declare `FK_Pref_Employerid` from `Employerid` back to itself. Joins in `SP_GetCustomerSettings` and `USP_CustomerTabConfig_Sel` use those columns anyway.

```mermaid
erDiagram
  TEmployerDetails {
    int Employerid PK
    varchar custid
    int ParentEmployerid
  }
  TCustomerSettings {
    int Id PK
    varchar CustomerId
    int EmployerId
  }
  CustomerTabConfigMaster {
    int CustomerTabConfigMasterID PK
    int EmployerID
  }
  TExternal_Payroll_Configuration {
    int Id PK
    varchar CustomerId
  }
  TTNEEmployerConfiguration {
    int TEmployerConfigurationID PK
    int EmployerID
  }
  TCustomerSettingsEmployeeTagAudit {
    int AuditId PK
    varchar CustomerId
    int EmployerId
  }
  TCelebrationBroadcast {
    int Id PK
    int EmployerId
  }
  TActivityLog {
    int LogId
    int ActivityTypeId
    int EmployeeId
  }
  TEmployerDetails ||--o| TCustomerSettings : "EmployerId (no FK declared)"
  TEmployerDetails ||--o| CustomerTabConfigMaster : "EmployerID (no FK declared)"
  TCustomerSettings ||--o| TExternal_Payroll_Configuration : "CustomerId (no FK declared)"
  TCustomerSettings ||--o| TTNEEmployerConfiguration : "EmployerId (no FK declared)"
  TCustomerSettings ||--o{ TCustomerSettingsEmployeeTagAudit : "CustomerId (no FK declared)"
  TEmployerDetails ||--o{ TCelebrationBroadcast : "EmployerId (no FK declared)"
```

## Known gaps

- Other host tabs on the same page are not traced here: Show and Hide Tabs, Customer Setting (Hive payroll), Setup Mobile Customer, Send Official Email, Copy Lookup Data, Search Email Notifications, Clone Dashboard Preferences, Set Country Wise Fields, Bulk Import Employee, Set Mobile App Access, Lock/Unlock User Account, Organization settings, Email Template Validation, Pre-Onboarding Settings, Employment Number Update, Copy Config Entries, Copy Wish Entries, Copy Employer Module, and Copy Attendance Capture. Workflow Management is still rendered for tab value 13, and the tab button that would select it is commented out.
- `SetupCustomerSetting.js` still calls the older insert/update customer-setting endpoint. The Setup Customer Setting tab mounts `CustomerSettingCategory` instead.
- `UpdateSetupCustomerSetting.js` still builds a `queryText` map of positional `EXEC` strings. The handler that runs is `PROCEDURE_BY_TAB` plus named binding. The two maps do not list the same L&A parameters. Retirement's unused `queryText` string also omits the reminder columns that the live object sends.
- Alumni is a category on this tab and saves through `/api/alumni`, not through `PROCEDURE_BY_TAB`. `USP_UPD_TCustomerSettings_Alumni` exists and is not in that map.
- `USP_TR_GetCustomizeLabel` is only a synonym under `HRMS/SYNONYMS` in this checkout. The procedure body lives in the Training database.
- `USP_SaveHistory` is called from `USP_UPD_TCustomerSettings_TNE` and from `Sp_MQB_ApplyGlobalRatingScaleToEvaluationQuestions`. No `USP_SaveHistory.sql` was found under `HRMS/STOREPROCEDURE` or `HRMS/SYNONYMS`.
- `USP_UPD_TCustomerSettings_Master.sql` still opens with `USE [HRM-CL-Prod]`.
- SystemModel-2 has no Customer Config page.
- `/api/customerSetting/restrictMultiUsers` and `getDeviceIds` were noted on the previous pass and are not called from this React page.

## Reference

Confidence is medium. The Setup Customer Setting load and save path, including Documents, Alumni, the Apply Leave switch, and the meeting-integration side calls, was read in SourceCode and in the HRMS scripts. The other host tabs on `CustomerSetting.aspx` were identified and not followed into their procedures. The November 9 guide is archived beside this file. This pass adds Documents and the separate Alumni save, records that category save now binds `PROCEDURE_BY_TAB` by name, and labels table links that have no declared foreign key.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/CustomerSetting.aspx`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/CustomerSetting.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerSetting/Container/CustomerSetting.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerSetting/Components/CustomerSettingCategories/`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/AlumniPortal/Components/AlumniSettings.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employer/router.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employer/Settings/routes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employer/Settings/Handlers/UpdateSetupCustomerSetting.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employer/Settings/Handlers/ApplyGlobalRatingScale.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employer/Settings/Handlers/GetApplyLeaveNewLook.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/AlumniRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/alumniController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/alumniDAL.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (catalog lines only; no domain page)
- `HRMS-DATABASE/HRMS/TABLES/TCustomerSettings.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployerDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/CustomerTabConfigMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TExternal_payroll_configuration.sql`
- `HRMS-DATABASE/HRMS/TABLES/TActivityLog.sql`
- `HRMS-DATABASE/HRMS_TRAVELNEXPENSE/TABLES/TTNEEmployerConfiguration.sql`
- `HRMS-DATABASE/HRMS/DDL/101658_HighlightResignedTerminatedEmployees_TCustomerSettings.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationBroadcast.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationAuditLog.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_CustomerTabConfig_Sel.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCustomerSettings.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_UPD_TCustomerSettings_*.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CustomerConfig_ValidateHelpDesk.sql`
- `HRMS-DATABASE/HRMS/SYNONYMS/USP_TR_GetCustomizeLabel.sql`
