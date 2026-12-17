---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: HRMSLicense
---

# HRMSLicense

## Overview

A super-admin opens **Admin Configuration → HRMS Licenses** to record which parent organisation is licensed, which HRMS modules it bought, who the customer and account-manager contacts are, how many licences and buffer seats were purchased, and the go-live and expiry dates. They can attach a supporting file, mark the licence Active or Inactive, and open a history of earlier saves. Setting a licence Inactive soft-deletes the users, employees, and organisation rows under that root employer. Setting it Active again restores rows that this path previously soft-deleted.

The same screen has a second tab, **Data Retention Setup**. That tab is for an organisation whose licence is already inactive. The admin chooses how many days to keep the data, whether to send reminder emails and how often, and optional supporting documents. Schedulers later use those dates; this page only stores the setup.

The WebForms host only loads the logged-in employee into hidden fields and the Dashboard React bundle. Licence and retention reads and writes go through Core API dashboard routes. Saving a licence also rebuilds that employer's dynamic menu from the opted modules and, when menu rows exist, seeds the lookup catalogue for those modules. After the HTTP response, a client-onboarding planner hook creates or resyncs that family's onboarding plan. Default organisation data is no longer copied from this screen. The save toast points the admin to **Client Onboarding → Setup Data Management → Copy Data → Industry Default**.

`docs/SystemModels/SystemModel-2` has no page for this screen. `llm-wiki/domain` has no licence lifecycle page. Table blurbs for the shared employer, module, menu, and document tables are in `llm-wiki/reference/tables/hrms.md`. Licence and retention tables are not in that catalog.

## Workflow

```mermaid
flowchart TD
  Open["Open HRMSLicenses.aspx"] --> Shell["React HRMSLicenseContainer"]
  Shell --> Tab{"Active tab"}
  Tab -->|"Manage Licenses"| LoadM["GET employers, modules, document path, licence list"]
  LoadM --> GridM["TLicence grid"]
  GridM --> Edit{"History or submit"}
  Edit -->|"History"| Hist["GET USP_TLicenceHistory_List"]
  Edit -->|"Submit"| Save["POST UpdateHRMSLicense"]
  Save --> USP["USP_TLicence_SaveUpdate"]
  USP --> HistW["USP_TLicenceHistory_SaveUpdate"]
  USP --> Role["On update USP_Update_RoleTabUser_By_Module"]
  USP --> Pivot["USP_TEmployerModuleData_Update"]
  Save --> Menu["USP_Employer_MenuHierarchy_By_Module"]
  Menu --> Persist{"Menu string empty"}
  Persist -->|"No"| Ins["Sp_AdminRoleM_InsDynamicMenuHierarchy and SP_Clone_LookupCatalogueByModule"]
  Persist -->|"Yes"| Skip["Skip menu persist and lookup seed"]
  Save --> Hook["After response onLicenseSaved"]
  Tab -->|"Data Retention Setup"| LoadR["GET inactive orgs and retention list"]
  LoadR --> Docs{"New files"}
  Docs -->|"Yes"| Up["POST Document Upload SP_DOCUMENT_INS"]
  Docs -->|"No"| SaveR["POST InsertUpdateEmployerDataRetention"]
  Up --> SaveR
  SaveR --> Ret["SP_Licence_InsertUpdateEmployerDataRetention"]
  Ret --> RetH["SP_Licence_InsertEmployerDataRetention_History"]
```

Product location falls back to hardcoded On-Cloud and In-Premise because `getProductLocationList` is commented out. A Manage Licenses attachment is a filesystem write through `UploadFile` and a path stored on `TLicence.DocumentName`. Retention documents are `TDOCUMENTS` rows.

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as HRMS Licenses
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin opens the page or saves a licence or retention row
  Admin->>UI: Open HRMSLicenses.aspx
  UI->>App: GET GetAllEmployers, GetModuleList, getDocumentPath, GetHRMSLicenseList
  App->>SP: sp_GetAllEmployers, USP_HRMS_Module_List, SP_CM_GetEmailTemplatesDocumentPath, USP_TLicence_List
  SP->>DB: Read employers, modules, document path, licences
  alt Manage Licenses save
    Admin->>UI: Submit the licence form
    UI->>App: POST UpdateHRMSLicense
    App->>SP: USP_TLicence_SaveUpdate
    SP->>DB: Write TLicence and replace TEmployerModule
    SP->>SP: USP_TLicenceHistory_SaveUpdate
    alt update path
      SP->>SP: USP_Update_RoleTabUser_By_Module
    end
    SP->>SP: USP_TEmployerModuleData_Update
    App->>SP: USP_Employer_MenuHierarchy_By_Module
    opt menu string is non-empty
      App->>SP: Sp_AdminRoleM_InsDynamicMenuHierarchy
      App->>SP: SP_Clone_LookupCatalogueByModule
    end
    App-->>UI: HTTP 200
    opt document selected
      UI->>App: POST UploadFile filesystem write
    end
    opt active licence and planner hook
      App->>SP: USP_TLicence_List then COB plan create or resync
    end
  else Licence history
    Admin->>UI: Open history for a row
    UI->>App: GET GetHRMSLicenseHistoryList
    App->>SP: USP_TLicenceHistory_List
  else Data Retention Setup
    Admin->>UI: Open the retention tab or save
    UI->>App: GET GetInActiveOrganizationList and ListDataRetention
    App->>SP: SP_License_GetInActiveOrganizationList and SP_Licence_ListDataRetention
    opt files to upload
      UI->>App: POST Document Upload
      App->>SP: SP_DOCUMENT_INS
    end
    UI->>App: POST InsertUpdateEmployerDataRetention
    App->>SP: SP_Licence_InsertUpdateEmployerDataRetention
    SP->>SP: SP_Licence_InsertEmployerDataRetention_History
  end
  Note over Admin,DB: End - grid rebound and toast shown
```

## Entry points

Live menu node **HRMS Licenses** under **Admin Configuration** (`tMenuDetails` menu id 1174, parent menu id 3, NavigateURL `~/HRM/Dashboard_React/HRMSLicenses.aspx`). React route `RouteConstants.HRMS_LICENSE` is `/HRM/Dashboard_React/HRMSLicenses.aspx`. This guide's `submenu` is **HRMSLicense**, matching the area folder. The left-nav text is **HRMS Licenses**.

| Entry | Purpose |
|---|---|
| `~/HRM/Dashboard_React/HRMSLicenses.aspx` | WebForms host. Logs activity `HRMSLicenses` (enum 476), copies the session employee into hidden fields, and loads `dashboard_react.*.min.js`. |
| React `HRMSLicenseContainer` | Tabs Manage Licenses and Data Retention Setup. Only the active tab is mounted. |
| React `HRMSLicense` | Licence form, grid, history, file upload and download. |
| React `DataRetentionSetup` | Retention form, grid, history, and document list. Polls both lists every 60 seconds. |

`docs/SystemModels/SystemModel-2` does not name a live versus dead sibling for this page. Customer License Report and License Insight are different menu items and are not this screen. `DashBoardRoutes_V2.js` and `dashboardController_V3.js` also define the same licence handlers, but `routeIndex.js` mounts v1 `DashBoardRoutes.js` at `/api/dashBoard`. The only extra mount is `/api/v2/dashBoard/GetHRMSLicenseList` for the client-onboarding planner, not this page.

## Code → database call chain

| Entry | Method | Database |
|---|---|---|
| Page load, `HRMSLicenses.aspx.cs:27` | `CommonUtil.LogActivity` and session `LoggedInUser`. No licence SP. | None |
| Manage load, `HRMSLicense.js:487` | `GET_ALL_CUSTOMER_LIST(1)` → `GetAllEmployers` (`dashboardController.js:829`) → `dashBoardDAL.GetAllEmployers` (`dashBoardDAL.js:885`) | `sp_GetAllEmployers` with `@IsRootEmployerIDOnly` = 1 and token `@EmployeeID` |
| Manage load, `HRMSLicense.js:500` | `GET_HRMS_MODULE_LIST` → `GetModuleList` (`dashboardController.js:3460`) → `dashBoardDAL.GetModuleList` (`dashBoardDAL.js:4658`) | `USP_HRMS_Module_List` |
| Manage load, `HRMSLicense.js:562` | `GET_DOCUMENT_PATH("HRMSLicense")` → `GetDocumentPath` (`dashboardController.js:3542`) → `dashBoardDAL.GetDocumentPath` (`dashBoardDAL.js:4755`) | `SP_CM_GetEmailTemplatesDocumentPath` |
| Manage load / refresh, `HRMSLicense.js:519` | `GET_HRMS_LICENSE_LIST()` with no employer id → `GetHRMSLicenseList` (`dashboardController.js:3336`) → `dashBoardDAL.GetHRMSLicenseList` (`dashBoardDAL.js:4540`) | `USP_TLicence_List` with null `@EmployerID` |
| History, `HRMSLicense.js:533` | `GET_HRMS_LICENSE_HISTORY_LIST` → `GetHRMSLicenseHistoryList` (`dashboardController.js:3345`) → `dashBoardDAL.GetHRMSLicenseHistoryList` (`dashBoardDAL.js:4553`) | `USP_TLicenceHistory_List` |
| Save, `HRMSLicense.js:784` | `UPDATE_HRMS_LICENSE` → `UpdateHRMSLicense` (`dashboardController.js:3182`) → `dashBoardDAL.UpdateHRMSLicense` (`dashBoardDAL.js:4499`) | `USP_TLicence_SaveUpdate`. Insert or update writes `TLicence`, replaces `TEmployerModule`, then `USP_TLicenceHistory_SaveUpdate`. Update also calls `USP_Update_RoleTabUser_By_Module`. When `@RequestFrom` is null, `USP_TEmployerModuleData_Update` rebuilds `TEmployerModuleData`. Inactive/Active flips soft-delete `Tusers`, `TEmployee`, `TEmployerDetails`, and `TLicence` under the root employer. |
| Save menu, `dashboardController.js:3189` | `LicenseDetailsDAL.GenerateDynamicMenuBasedOnOptedModules` (`LicenseDetailsDAL.js:45`) | `USP_Employer_MenuHierarchy_By_Module` |
| Save menu persist, `dashboardController.js:3271` | `LicenseDetailsBLL.InsertDynamicMenuHierarchy` (`LicenseDetailsBLL.js:15`) → `InsertDynamicMenuHierarchy` (`LicenseDetailsDAL.js:61`) then `SeedLookupCatalogue` (`LicenseDetailsDAL.js:98`) in the same transaction | `Sp_AdminRoleM_InsDynamicMenuHierarchy`, then `SP_Clone_LookupCatalogueByModule`. Skipped when the filtered menu string is empty. |
| Save after response, `dashboardController.js:3289` | `firePlannerHook("onLicenseSaved")` → `PlannerAuditBLL.onLicenseSaved` (`PlannerAuditBLL.js:399`) | Re-reads `USP_TLicence_List`. For an Active licence, `USP_COB_GetActivePlans`, `USP_COB_GetUnplannedEmployers`, `USP_COB_CreateCustomerPlanFromBaseline`, and `USP_COB_ResyncPlanModules` when the module set changed. Not awaited. |
| Licence file, `HRMSLicense.js:1079` | `UPLOAD_FILE` → `UploadFile` (`dashboardController.js:3479`) | No SP. Writes the file under the `TDocumentPaths` folder. |
| Retention orgs, `DataRetentionSetup.js:312` | `GET_INACTIVE_ORGANIZATION_LIST_FOR_RETENTION` → `GetInActiveOrganizationList` (`dashboardController.js:3354`) → `dashBoardDAL.GetInActiveOrganizationList` (`dashBoardDAL.js:4566`) | `SP_License_GetInActiveOrganizationList` |
| Retention list, `DataRetentionSetup.js:324` | `GET_EMPLOYER_DATA_RETENTION_LIST` → `ListDataRetention` (`dashboardController.js:3414`) → `dashBoardDAL.ListDataRetention` (`dashBoardDAL.js:4618`) | `SP_Licence_ListDataRetention` |
| Retention files, `DataRetentionSetup.js:544` | `UPLOAD_DOCUMENT(employeeId, "CustomerLicense")` → `documentController.Upload` (`documentController.js:15`) → `documentDAL.SaveDocumentInfo` (`documentDAL.js:37`) | `SP_DOCUMENT_INS` into `TDOCUMENTS` |
| Retention save, `DataRetentionSetup.js:573` | `INSERT_UPDATE_EMPLOYER_DATA_RETENTION` → `InsertUpdateEmployerDataRetention` (`dashboardController.js:3364`) → `dashBoardDAL.InsertUpdateEmployerDataRetention` (`dashBoardDAL.js:4579`) | `SP_Licence_InsertUpdateEmployerDataRetention` → nested `SP_Licence_InsertEmployerDataRetention_History` |
| Retention history, `DataRetentionSetup.js:669` | `GET_EMPLOYER_DATA_RETENTION_HISTORY_LIST` → `ListDataRetentionHistory` (`dashboardController.js:3424`) | `SP_Licence_ListDataRetentionHistory` |
| Retention documents, `DataRetentionSetup.js:596` and `:689` | `GET_EMPLOYER_DATA_RETENTION_DOCUMENTS` → `ListDataRetentionDocuments` (`dashboardController.js:3437`) | `SP_Licence_ListDataRetention_Documents` |

`getProductLocationList` in `HRMSLicense.js:573` is commented out, so `USP_HRMS_Product_Location` is not called. `SeedMasterData` (`dashboardController.js:4028`) and `GetIndustryTypeList` are still routed, and this page does not call them. Submit (`HRMSLicense.js:707`) only saves the licence. `EmailAddress` on the procedure is `CustomerPrimaryEmails`. The request still sends `ContactEmail`, and the DAL does not bind it.

## API endpoints

The host page is WebForms. Feature data is Core API JSON. Dashboard licence routes use `Authorize`. They are mounted at `/api/dashBoard` (`routeIndex.js`). Express routing is case-insensitive, so the client's `/dashboard/...` paths hit the same router. Paths below are the client constants in `apiURLConstants.js`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/dashBoard/GetAllEmployers` | `superId` bit, required by the page (`1`). Employee id from the token, optional in the DAL. | Root employer dropdown | `apiURLConstants.js:68`, `DashBoardRoutes.js` `GetAllEmployers` |
| GET | `/dashboard/GetModuleList` | none | Active modules for the multi-select | `apiURLConstants.js:524`, `DashBoardRoutes.js:297` |
| GET | `/dashBoard/getDocumentPath` | `documentType` string, required (`HRMSLicense`) | Upload folder from `TDocumentPaths` | `apiURLConstants.js:555`, `DashBoardRoutes.js:306` |
| GET | `/dashboard/GetHRMSLicenseList` | `employerId` optional. The page omits it. | Licence grid | `apiURLConstants.js:528`, `DashBoardRoutes.js:290` |
| GET | `/dashboard/GetHRMSLicenseHistoryList` | `licenseId` required | History modal | `apiURLConstants.js:529`, `DashBoardRoutes.js:291` |
| POST | `/dashBoard/UpdateHRMSLicense` | JSON body. `ParentOrganization` int required. `LicenseId` int optional (null inserts). `Module` CSV required. `LicensePurchased` int, `BufferLicense` int, `Status` string (`Active` or `Inactive`), `StartPeriod` and `EndPeriod` dates, `ProductLocation` int, `Comments` string, `DocumentName` string optional, `CreatedBy` and `UpdatedBy` int, `ContactName`, `ContactNumber`, `CustomerPrimaryEmails`, `CustSecondaryEmail`, `AMName`, `AMContactNumber`, `AMPrimaryEmails`, `AMSecondaryEmails`. `ContactEmail` is sent and not bound. | Insert or update the licence, rebuild the menu, then return. Planner hook runs after the response. | `apiURLConstants.js:523`, `DashBoardRoutes.js:289`, `HRMSLicense.js:760` |
| POST | `/dashBoard/UploadFile` | multipart `filetoupload`, plus fields `fileName`, `uploadToPath`, `directory` | Write the licence attachment to disk | `apiURLConstants.js:556`, `DashBoardRoutes.js:305` |
| GET | `/dashBoard/downloadFile` | `docPath` string required, `inline` optional (`1` forces inline) | Open the licence attachment from disk. No stored procedure. v1 route has no `Authorize`. | `apiURLConstants.js:572`, `DashBoardRoutes.js:231`, `dashboardController.js:2554` |
| GET | `/dashboard/GetInActiveOrganizationList` | `EmployerID` optional. The page omits it. | Retention organisation dropdown | `apiURLConstants.js:530`, `DashBoardRoutes.js:292` |
| GET | `/dashboard/ListDataRetention` | `EmployerID` optional. The page omits it. | Retention grid | `apiURLConstants.js:533`, `DashBoardRoutes.js:294` |
| POST | `/dashboard/InsertUpdateEmployerDataRetention` | `EmployerId` int required, `DataRetentionPeriod` number required (`>= 0`), `Comments` string required, `IsSendEmailReminder` bool, `SendEmailReminBeforeDays` and `EmailReminderFrequencyDays` required when the reminder flag is true, `DataRetentionId` optional (0 inserts), `DocumentID` CSV optional, `CreatedBy` and `UpdatedBy` int | Insert or update retention. HTTP 400 when the procedure returns `IsValid` 0. | `apiURLConstants.js:532`, `DashBoardRoutes.js:293`, `dashboardController.js:3364` |
| GET | `/dashboard/ListDataRetentionHistory` | `DataRetentionId` required | Retention history | `apiURLConstants.js:535`, `DashBoardRoutes.js:295` |
| GET | `/dashboard/ListDataRetentionDocuments` | `DataRetentionId` and optional `DataRetentionHistoryId`. At least one is required. | Retention documents | `apiURLConstants.js:537`, `DashBoardRoutes.js:296` |
| POST | `/Document/Upload` | query `createdBy`, optional `documentURI` (`CustomerLicense`). Multipart file. | Insert a retention document row | `apiURLConstants.js:557`, `documentRoutes.js:8` |
| GET | `/Document/Download` | `documentId` required, `download=1` or `inline=1` | Open or download a retention document | `apiURLConstants.js:649`, `documentRoutes.js:11` |

There is no WebForms postback for licence or retention data. `POST /dashBoard/SeedMasterData` (`source`, `employerId`, optional `sourceEmployerId`, `moduleIds`) and `GET /dashBoard/GetIndustryTypeList` remain on the router and are not called by this page. `GET /dashBoard/downloadFile`, `POST /document/upload`, and `GET /document/download` do not use the `Authorize` middleware that the dashboard licence write routes use.

## Stored procedures & tables involved

No `llm-wiki/domain` page covers this feature, so the relationships below are taken from the table scripts. `llm-wiki/reference/tables/hrms.md` has blurbs for the shared tables named in the Wiki column. It does not list `TLicence`, `TLicenceHistory`, `TEmployerModuleHistory`, or the `TEmployerDataRetention*` tables.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `USP_TLicence_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TLicence_SaveUpdate.sql` | Insert or update `TLicence`, replace `TEmployerModule`, soft-delete or restore the root tree, write history, sync role and tab access on update, refresh the module pivot | none |
| `USP_TLicence_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TLicence_List.sql` | Licence grid with modules, employer name, active-user count, and retention join | none |
| `USP_TLicenceHistory_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TLicenceHistory_List.sql` | History rows for one licence | none |
| `USP_TLicenceHistory_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TLicenceHistory_SaveUpdate.sql` | Snapshot `TLicence` into `TLicenceHistory` and modules into `TEmployerModuleHistory` | none |
| `USP_HRMS_Module_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_HRMS_Module_List.sql` | Active `THrmsModules` for the picker | `llm-wiki/reference/tables/hrms.md` |
| `sp_GetAllEmployers` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetAllEmployers.sql` | Parent organisation dropdown | `llm-wiki/reference/tables/hrms.md` |
| `SP_CM_GetEmailTemplatesDocumentPath` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetEmailTemplatesDocumentPath.sql` | `TDocumentPaths` row for type `HRMSLicense` | `llm-wiki/reference/tables/hrms.md` |
| `USP_Employer_MenuHierarchy_By_Module` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Employer_MenuHierarchy_By_Module.sql` | Base menu XML plus menu ids for licensed modules | `llm-wiki/reference/tables/hrms.md` |
| `Sp_AdminRoleM_InsDynamicMenuHierarchy` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminRoleM_InsDynamicMenuHierarchy.sql` | Persist the filtered menu for the employer | `llm-wiki/reference/tables/hrms.md` |
| `SP_Clone_LookupCatalogueByModule` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Clone_LookupCatalogueByModule.sql` | Copy licensed-module lookup rows into `TLOOKUP` and module lookup tables | `llm-wiki/reference/tables/hrms.md` |
| `USP_Update_RoleTabUser_By_Module` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Update_RoleTabUser_By_Module.sql` | On licence update, history and adjust role, tab, and user page mappings for removed modules | none |
| `USP_TEmployerModuleData_Update` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TEmployerModuleData_Update.sql` | Rebuild pivot `TEmployerModuleData` from `TEmployerModule` | none |
| `USP_COB_GetActivePlans`, `USP_COB_GetUnplannedEmployers`, `USP_COB_CreateCustomerPlanFromBaseline`, `USP_COB_ResyncPlanModules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Planner side effect after a successful Active licence save | none |
| `SP_License_GetInActiveOrganizationList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_License_GetInActiveOrganizationList.sql` | Inactive licences joined to `TEmployerDetails` | `llm-wiki/reference/tables/hrms.md` |
| `SP_Licence_InsertUpdateEmployerDataRetention` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_InsertUpdateEmployerDataRetention.sql` | Insert or update retention and its document links. Refuses a second active row and an employer with no inactive licence. | none |
| `SP_Licence_InsertEmployerDataRetention_History` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_InsertEmployerDataRetention_History.sql` | Nested retention and document history | none |
| `SP_Licence_ListDataRetention` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_ListDataRetention.sql` | Retention grid | none |
| `SP_Licence_ListDataRetentionHistory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_ListDataRetentionHistory.sql` | Retention history grid | none |
| `SP_Licence_ListDataRetention_Documents` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_ListDataRetention_Documents.sql` | Retention document list | none |
| `SP_DOCUMENT_INS` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DOCUMENT_INS.sql` | Insert `TDOCUMENTS` | `llm-wiki/reference/tables/hrms.md` |
| `TLicence`, `TLicenceHistory` | `DML/95707/2.DDL - TLicence, TLicenceHistory, TEmployerModule,TEmployerModuleHistory.sql`, later columns in `DDL/TLicence_119819.sql` | Licence and history. No `TABLES/TLicence.sql`. | none |
| `TEmployerModule`, `TEmployerModuleHistory`, `THrmsModules` | `TABLES/TEmployerModule.sql`, `TABLES/THrmsModules.sql`, DML/95707 | Licensed modules. `LicenceID` is an added column, not in the original create script. | `llm-wiki/reference/tables/hrms.md` (`TEmployerModule`, `THrmsModules` only) |
| `TEmployerDataRetention`, `TEmployerDataRetention_Documents`, `TEmployerDataRetention_History`, `TEmployerDataRetention_Documents_History` | `TABLES/tEmployerDataRetention.sql` and sibling files | Retention setup, documents, and history | none |
| `TEmployerDetails`, `TEmployee`, `Tusers`, `TDOCUMENTS`, `TDocumentPaths`, `TDynamicMenuHierarchy`, `tMenuDetails`, `TLOOKUP` | `TABLES/` | Organisations, people, files, menu, lookups | `llm-wiki/reference/tables/hrms.md` |

## Table relationships

Declared foreign keys were not found on `TLicence`, `TLicenceHistory`, `TEmployerModule`, `TEmployerModuleHistory`, `TEmployerDataRetention`, or `TEmployerDataRetention_Documents`. The diagram shows the joins this page and its procedures use, and labels each one as not declared.

```mermaid
erDiagram
  TLicence }o..o| TEmployerDetails : "EmployerID no FK declared"
  TLicenceHistory }o..o| TLicence : "LicenceID no FK declared"
  TEmployerModule }o..o| TLicence : "LicenceID no FK declared"
  TEmployerModule }o..o| THrmsModules : "HrmsModuleID no FK declared"
  TEmployerModuleHistory }o..o| TLicenceHistory : "LicenceHistoryID no FK declared"
  TEmployerDataRetention }o..o| TEmployerDetails : "EmployerId no FK declared"
  TEmployerDataRetention }o..o| TLicence : "EmployerId plus Inactive status no FK declared"
  TEmployerDataRetention_Documents }o..o| TEmployerDataRetention : "DataRetentionId no FK declared"
  TEmployerDataRetention_Documents }o..o| TDOCUMENTS : "DocumentID no FK declared"
  TEmployerDataRetention_History }o..o| TEmployerDataRetention : "DataRetentionId no FK declared"
  TDynamicMenuHierarchy }o..o| TEmployerDetails : "Employerid no FK declared"
  TDocumentPaths }o..o| TLicence : "DocumentType HRMSLicense no FK declared"
```

## Known gaps

- **No SystemModel-2 page** and no `llm-wiki/domain` page for HRMS Licenses. Licence and retention tables are absent from `llm-wiki/reference/tables/hrms.md`.
- **Submenu versus menu text.** Left-nav text is **HRMS Licenses** (menu id 1174). This guide's `submenu` is **HRMSLicense**. Folder casing is `DashBoard_React`. The NavigateURL and React route use `Dashboard_React`.
- **Default-data seeding left this page.** `HRMSLicense.js` no longer calls `SeedMasterData`. `POST /dashBoard/SeedMasterData` and `GET /dashBoard/GetIndustryTypeList` are still mounted. `USP_OTD_SetEmployerOrganizationType` is gone. Industry is saved on Add Organization.
- **`GetHRMSLicenseList` is unfiltered from this UI.** The page sends no `employerId`, so the procedure lists every licence. The same procedure is also called by the planner (`PlannerAuditDAL.getLicense`) and by `/api/v2/dashBoard/GetHRMSLicenseList`.
- **Product location API is dead on this page.** The select falls back to On-Cloud (`1`) and In-Premise (`2`). Edit mapping looks for display strings `Cloud` and `On Premise` (`HRMSLicense.js:1011`). The column comment in the 95707 DDL says `1. Cloud, 2. On Premise`.
- **`ContactEmail` is not stored.** The form still collects it. `dashBoardDAL.UpdateHRMSLicense` writes `CustomerPrimaryEmails` into `@EmailAddress`.
- **Licence attachment is not a document-table row.** Manage Licenses stores a path on `TLicence.DocumentName`. Retention uses `TDOCUMENTS` via `SP_DOCUMENT_INS`. Licence `downloadFile` and the document upload and download routes are not behind `Authorize`.
- **Inactive soft-delete is broad.** Status `Inactive` soft-deletes `Tusers`, `TEmployee`, and `TEmployerDetails` for every employer under the root, then marks the licence soft-deleted. The UI writes `Inactive`. The retention procedure looks for `InActive`. That match depends on a case-insensitive collation.
- **Menu rebuild can skip persist and lookup seed.** An empty menu string skips `Sp_AdminRoleM_InsDynamicMenuHierarchy` and `SP_Clone_LookupCatalogueByModule` (a new organisation with no `tMenuDetails` rows).
- **COB planner hook is fire-and-forget** after the HTTP response. Failures do not roll back the licence. An Inactive save is skipped. A child organisation added later is not planned here.
- **Retention requires one inactive licence** with `UpdatedWhen` set, and insert fails when an active retention row already exists for the employer.
- **Several scripts start with `USE [HRM-CL-Prod]`**, including `USP_HRMS_Module_List` and `USP_Employer_MenuHierarchy_By_Module`.
- **No `TABLES/TLicence.sql`.** Licence DDL is the 95707 script plus later `ALTER`s in `DDL/TLicence_119819.sql`. `TEmployerModule.sql` does not declare `LicenceID`.
- **License Insight, Customer License Report, and `USP_LicenseInsight_*`** are not used by this page.
- **Data Retention Setup polls every 60 seconds** (`DataRetentionSetup.js:335`).
- **Duplicate controllers.** `dashboardController_V2.js` and `dashboardController_V3.js` still contain licence handlers. The mounted dashboard router is v1.

## Reference

Confidence is **high** for the React → v1 dashboard controller → DAL → stored procedure path. `docs/SystemModels/SystemModel-2` does not cover this screen. Foreign keys in the diagram are absent from the table scripts. Joins are the ones the procedures and the page use.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/HRMSLicenses.aspx`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/HRMSLicenses.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/HRMSLicense/Containers/HRMSLicenseContainer.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/HRMSLicense/Components/HRMSLicense.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/HRMSLicense/Components/DataRetentionSetup.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/routeConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/LicenseReadRoutes_V2.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/documentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/documentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/LicenseDetailsDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/documentDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/PlannerAuditDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/LicenseDetailsBLL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/PlannerAuditBLL.js`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (mirrored under Backstage `content/llm-wiki`). No domain page for this feature. The DB repo has no `llm-wiki` folder.
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TLicence_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TLicence_List.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TLicenceHistory_List.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TLicenceHistory_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_HRMS_Module_List.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetAllEmployers.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetEmailTemplatesDocumentPath.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Employer_MenuHierarchy_By_Module.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminRoleM_InsDynamicMenuHierarchy.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Clone_LookupCatalogueByModule.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Update_RoleTabUser_By_Module.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TEmployerModuleData_Update.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_License_GetInActiveOrganizationList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_InsertUpdateEmployerDataRetention.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_InsertEmployerDataRetention_History.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_ListDataRetention.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_ListDataRetentionHistory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Licence_ListDataRetention_Documents.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DOCUMENT_INS.sql`
- `HRMS-DATABASE/HRMS/DML/95707/1.DML - TMenuDetails - HRMS Licenses.sql`
- `HRMS-DATABASE/HRMS/DML/95707/2.DDL - TLicence, TLicenceHistory, TEmployerModule,TEmployerModuleHistory.sql`
- `HRMS-DATABASE/HRMS/DDL/TLicence_119819.sql`
- `HRMS-DATABASE/HRMS/TABLES/tEmployerDataRetention.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployerDataRetention_Documents.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployerModule.sql`
- `HRMS-DATABASE/HRMS/TABLES/THrmsModules.sql`
