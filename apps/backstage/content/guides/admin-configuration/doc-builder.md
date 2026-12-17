---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Doc Builder
---

# Doc Builder

## Overview

An HR administrator needs reusable HTML letters — employee letters, recruitment offers, and offer-rolled-out letters — with placeholders, an optional email body, categories, a date format, and a list of roles or employees who may generate the letter. They open **Admin Configuration → Doc Builder** (`~/HRM/DocBuilder/DocBuilderSetup.aspx`). The WebForms page logs the visit, copies the session into hidden fields, and mounts the React editor in `#rmRoot`.

In that editor they pick an organization when global access is on, choose a licensed module, write the letter in the TipTap editor, and save. Save writes the HTML (and, for employee letters, the email HTML) under the customer folder from `TDocumentPaths`, then inserts or updates `TDocumentTemplates`. If the employer has auto-generated document numbers turned on and the matching `DOCUMENTREFERENCENUMBER` placeholder is missing, the procedure raises an error and does not write the row. A recruitment offer (module 8) that already has a workflow also opens an approval request and an email notification. Delete marks the row deleted (`Isdeleted = 1`). For module 8 it also pullbacks the pending workflow.

Employees and candidates do not open this screen. Later ESS and recruitment flows generate letters from the saved HTML.

**Who is involved:**

- **HR administrator** — maintains templates. The left-nav item is **Doc Builder** under **Admin Configuration** (menu value 1200). `Site.Master` requires a logged-in session.
- **Workflow approver** — for a recruitment offer saved with a workflow, may receive a homepage count and an email after insert, and a pullback notice after delete. They do not edit the template on this screen.
- **Employee or candidate** — receives the generated letter later, from ESS or recruitment, not from this page.

There is no SystemModel-2 workflow page for Doc Builder, and no `llm-wiki` domain page. The table catalog at `llm-wiki/reference/tables/hrms.md` describes `TAttachmentCategory`, `TDocumentPaths`, `TOfferLetterHeaderFooter`, and `THrmsModules`. `TDocumentTemplates` is not in that catalog. Relationships below are taken from the table DDL.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Doc Builder"] --> Host["DocBuilderSetup.aspx"]
  Host --> Log["CommonUtil.LogActivity"]
  Log --> Act["Sp_InsertActivityLog"]
  Host --> React["BuilderData editor"]
  React --> Org{"Global access on"}
  Org -->|yes| Emp["SP_GetGlobalAccessEmployerList"]
  Org -->|no| Load["Load templates and lookups"]
  Emp --> Load
  Load --> List["USP_Admin_GetDocTemplate reads TDocumentTemplates"]
  Load --> Mods["SP_AdminWM_DocBuilder_GetHRMSModules"]
  React --> Save["Save"]
  Save --> Files["Write HTML under TDocumentPaths folder"]
  Files --> Gate{"Auto document number on and placeholder missing"}
  Gate -->|yes| Err["USP_Admin_InsDocTemplates or Update raises error"]
  Gate -->|no| Branch{"Module 8 and workflow id not zero"}
  Branch -->|yes| Offer["Insert TDocumentTemplates then TRequestWorkflows and TEmailNotification"]
  Branch -->|no| Full["Insert or update the full TDocumentTemplates row"]
  Offer --> Hist["USP_SaveHistory writes TDocumentTemplates_History"]
  Full --> Hist
  Save --> HF{"Module id is 8"}
  HF -->|yes| HFsp["SP_UpdateHeaderFooterInOfferTemplate upserts TOfferLetterHeaderFooter"]
  React --> Del["Delete"]
  Del --> Soft["USP_Admin_DeleteDocTemplateByDocId sets Isdeleted"]
  Soft --> Pull{"Module id is 8"}
  Pull -->|yes| Wf["Pullback TRequestWorkflows and insert TEmailNotification"]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as Screen
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - administrator saves a document template
  User->>UI: Save template
  UI->>App: POST InsertAdminDocTemplates
  Note over App: HTML and email files are written before the procedure runs
  App->>SP: SP_CM_GetEmailTemplatesDocumentPath
  SP->>DB: read TDocumentPaths
  App->>SP: USP_Admin_InsDocTemplates
  alt Auto number on and DOCUMENTREFERENCENUMBER missing
    SP-->>App: raise error and return
    App-->>UI: save failed
  else Placeholder present or auto number off
    alt Module 8 and workflow id is not zero
      SP->>DB: insert TDocumentTemplates
      SP->>DB: USP_SaveHistory writes TDocumentTemplates_History
      SP->>DB: seed TRequestWorkflows and TEmailNotification
    else Other module or no workflow
      SP->>DB: insert the full TDocumentTemplates row
      SP->>DB: USP_SaveHistory writes TDocumentTemplates_History
    end
    App-->>UI: DocumentId
    opt Module id is 8
      UI->>App: POST InsertHeaderFooterDetails
      App->>SP: SP_UpdateHeaderFooterInOfferTemplate
      SP->>DB: upsert TOfferLetterHeaderFooter
    end
  end
  Note over User,DB: End - the template row is stored and the list reloads
```

## Entry points

`docs/SystemModels/SystemModel-2` has no Doc Builder page. The live screen is the WebForms host plus the React route in `routes.jsx`. `routeIndex.js` mounts only `Routes/DocBuilderRoute.js` at `/docBuilder`. `DocBuilderRoute_V2.js` and `DocBuilderRoute_V3.js` (and their controllers and DAL copies) are not required from `routeIndex.js`. The React URL file leaves the V2 and V3 blocks commented and calls the unversioned `/docBuilder` paths. `docBuilderBLL.js` is constructed by the controller and has no methods; database calls go from the controller to `docBuilderDAL.js`.

| Entry point | Purpose |
| --- | --- |
| `HRMS.Web/HRMS.Web/HRM/DocBuilder/DocBuilderSetup.aspx` | Logged-in host. Logs activity type `DocumentBuilder` (347), copies session identity into hidden fields, mounts `BuildJS/DocBuilder.min.js` in `#rmRoot`. |
| React route `/HRM/DocBuilder/DocBuilderSetup.aspx` in `routes.jsx` | Renders `Common/BuilderData.jsx`, the template list and editor. |
| `POST /api/docBuilder/*` via `Routes/DocBuilderRoute.js` | Live Node API. Every route uses `Authorize`. |
| `GET /api/dashBoard/getGlobalAccessEmployerList` | Organization picker when global access is on. |
| `GET /api/recruitment/getWorkFlowDetails` | Loads the `DocumentBuilderESS` workflow id used on insert. |
| `GET /api/dashBoard/GetCustomerSettings` | Customer settings loaded with placeholders. The UI string is `/dashboard/GetCustomerSettings`. |

## Code → database call chain

Node data access is `mssql` `.execute`. The page-load activity log uses Enterprise Library (`Database.GetStoredProcCommand`).

| Entry | Method | Stored procedure |
| --- | --- | --- |
| `DocBuilderSetup.aspx.cs:27` | `CommonUtil.LogActivity` (`Common.cs:53`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` |
| `BuilderData.jsx:160` list | `docBuilderDAL.GetAdminDocTemplates` (`docBuilderDAL.js:50`) | `USP_Admin_GetDocTemplate` |
| `BuilderData.jsx:277` modules | `GetAdminModules` (`docBuilderDAL.js:462`) | `SP_AdminWM_DocBuilder_GetHRMSModules` |
| `BuilderData.jsx:289` date format | `GetDateDisplay` (`docBuilderDAL.js:567`) | `SP_GetDateDisplayFormats` |
| `BuilderData.jsx:189` categories | `GetAdminDocumentsCategory` (`docBuilderDAL.js:489`) | `SP_GetAttachmentCategory` |
| `index.jsx:821` placeholders | `GetAdminPlaceholders` (`docBuilderDAL.js:474`) | `SP_GetTemplateFields` |
| `index.jsx:826` settings | `dashBoardDAL.GetCustomerSettings` (`dashBoardDAL.js:460`) | `SP_GetCustomerSettings` |
| `BuilderData.jsx:172` generate-by-role | `GetAccessPermissionRole` (`docBuilderDAL.js:527`) | `SP_Get_Document_RolesList` (`TabId` 114) |
| `BuilderData.jsx:258` generate-by-employee | `GetAccessPermissionEmployee` (`docBuilderDAL.js:540`) | `SP_Get_Document_EmployeesList` (`TabId` 114) |
| `DocumentAccessCell.jsx:66` | `GetDocumentTemplateRoleEmployees` (`docBuilderDAL.js:553`) | `SP_Get_DocumentTemplate_Role_Employees` |
| `BuilderData.jsx:342` email CC roles | `GetWorkflowGroup` (`docBuilderDAL.js:513`) | `SP_AdminRoleM_GetRoles` |
| `BuilderData.jsx:144` workflow | `recruitmentDAL.GetWorkFlowDetails` (`recruitmentDAL.js:155`) | `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` |
| `OrganizationMultiSelectDropDown.jsx:32` | `dashBoardDAL.GetGlobalAccessEmployerList` (`dashBoardDAL.js:827`) | `SP_GetGlobalAccessEmployerList` |
| `BuilderData.jsx:629` insert | `InsertAdminDocTemplates` (`docBuilderDAL.js:76`) writes HTML, then `GetAdminHtmlStoragePath` (`docBuilderDAL.js:501`) | `SP_CM_GetEmailTemplatesDocumentPath`, then `USP_Admin_InsDocTemplates` |
| `BuilderData.jsx:581` update | `UpdateAdminDocTemplates` (`docBuilderDAL.js:384`) | `USP_Admin_UpdateDocumentTemplates` |
| `BuilderData.jsx:685` delete | `DeleteAdminDocTemplates` (`docBuilderDAL.js:448`) | `USP_Admin_DeleteDocTemplateByDocId` |
| `BuilderData.jsx:390` header and footer | `DocBuilderRouteController.InsertHeaderFooterDetails` (`DocBuilderRouteController.js:22`) | `SP_AdminORG_GetEmployerDet`, and for module 8 only `SP_UpdateHeaderFooterInOfferTemplate` |
| `BuilderData.jsx:800` edit header and footer | `GetHeaderFooterDetails` (`docBuilderDAL.js:37`) | `SP_GetHeaderFooterForOfferLetter` |
| `BuilderData.jsx:795` edit HTML | `GetDocumentTemplateHtmlAndEmailHtml` (`docBuilderDAL.js:146`) | none (reads files from the stored paths) |
| Organization image upload, list, send, delete (`index.jsx`, `indexemail.jsx`) | `UploadOrganizationImages`, `GetOrganizationImages`, `SendOrganizationFiles`, `DeleteOrganizationImage` | none (customer image folder on disk) |

`USP_Admin_InsDocTemplates`, `USP_Admin_UpdateDocumentTemplates`, and `USP_Admin_DeleteDocTemplateByDocId` call `USP_SaveHistory` for `TDocumentTemplates` / `TDocumentTemplates_History`. The offer-with-workflow insert also calls `SP_CM_GetDataforRequestWorkFlows`, `Sp_InsHomePageNotificationCnts`, and `SP_CM_GetDataForEmailNotification`. Module 8 delete calls the same notification and email helpers with request type `DocumentBuilderRecruitment`.

## API endpoints

All `/api/docBuilder` routes require `Authorize`. Bodies are not schema-validated; the DAL reads the fields below. The app mounts routes at `/api` (`app.js`).

| Verb | Route | Parameters | Purpose | Source |
| --- | --- | --- | --- | --- |
| POST | `/api/docBuilder/GetAdminDocTemplates` | body `employerId` (number). DAL also sends `IsActive` null and `IsConfirmation` `N`. | List templates for the employer. | `DocBuilderRoute.js:13`, `docBuilderDAL.js:50` |
| POST | `/api/docBuilder/InsertAdminDocTemplates` | body fields read by `InsertAdminDocTemplates` (see below). | Write HTML, then insert. | `DocBuilderRoute.js:14`, `docBuilderDAL.js:76` |
| POST | `/api/docBuilder/UpdateAdminDocTemplates` | same shape as insert, plus `documentId` and `updatedBy`; no `workflowId`, `requestType`, or `documentType`. | Rewrite HTML and update the row. | `DocBuilderRoute.js:15`, `docBuilderDAL.js:384` |
| POST | `/api/docBuilder/DeleteAdminDocTemplates` | body `documentId`, `Employerid` (DAL maps `EmployerId`), `EmployeeId`. | Soft-delete. | `DocBuilderRoute.js:16`, `docBuilderDAL.js:448` |
| POST | `/api/docBuilder/GetAdminModules` | body `employerId`. | Licensed modules 8, 12, 18, 26. | `DocBuilderRoute.js:18`, `docBuilderDAL.js:462` |
| POST | `/api/docBuilder/GetAdminPlaceholders` | body `employerId`, `requestType`, `formName`, `fieldCategory`. UI sends `OFFERDOCUMENT` / `CANDIDATEOFFERLETTER` for module 8, `OFFERDOCUMENT` / `OFFERROLLEDOUT` for module 18, otherwise `EMPLOYEELETTERS`, and `fieldCategory` `N`. | Placeholder list. | `DocBuilderRoute.js:19`, `docBuilderDAL.js:474` |
| POST | `/api/docBuilder/GetAdminDocumentsCategory` | body `employerId`. `templateId` is accepted and not sent to SQL. | Attachment categories. | `DocBuilderRoute.js:20`, `docBuilderDAL.js:489` |
| POST | `/api/docBuilder/GetDateDisplay` | body `employerId` is ignored. | Date formats. | `DocBuilderRoute.js:31`, `docBuilderDAL.js:567` |
| POST | `/api/docBuilder/GetAccessPermissionRole` | body `employerId`. | Roles that can generate letters (`TabId` 114). | `DocBuilderRoute.js:27`, `docBuilderDAL.js:527` |
| POST | `/api/docBuilder/GetAccessPermissionEmployee` | body `employerId`. | Employees that can generate letters (`TabId` 114). | `DocBuilderRoute.js:28`, `docBuilderDAL.js:540` |
| POST | `/api/docBuilder/GetDocumentTemplateRoleEmployees` | body `documentid`, `roleIds`, `employeeIds`. | Resolve stored id lists to names. | `DocBuilderRoute.js:29`, `docBuilderDAL.js:553` |
| GET | `/api/docBuilder/GetWorkflowGroup` | query `employerId`. | Role list used as email CC options. | `DocBuilderRoute.js:21`, `docBuilderDAL.js:513` |
| GET | `/api/recruitment/getWorkFlowDetails` | query `employerId`, `employeeId`, `pageTitle` (UI sends `DocumentBuilderESS`). | Workflow id stored on insert. | `RecruitmentRoutes.js:21`, `recruitmentDAL.js:155` |
| GET | `/api/dashBoard/getGlobalAccessEmployerList` | query `employeeId` is ignored. Handler uses `req.EID`. | Organizations for global access. | `DashBoardRoutes.js:61`, `dashboardController.js:791` |
| GET | `/api/dashBoard/GetCustomerSettings` | query `CustomerId`. | Customer settings beside placeholders. | `DashBoardRoutes.js:47`, `dashBoardDAL.js:460` |
| POST | `/api/docBuilder/GetDocumentTemplateHtmlAndEmailHtml` | body `templatePath`, `emailtemplatePath`. | Read saved HTML from disk. | `DocBuilderRoute.js:22`, `docBuilderDAL.js:146` |
| POST | `/api/docBuilder/GetDocumentTemplateHtml` | body `filename`, `customerId`, `moduleId`. | Read one HTML file. Not used by the save/edit path above. | `DocBuilderRoute.js:6`, `docBuilderDAL.js:257` |
| POST | `/api/docBuilder/GetHeaderFooterDetails` | body `documentid`, `EmployerId`. | Header, footer, watermark, margins. | `DocBuilderRoute.js:9`, `docBuilderDAL.js:37` |
| POST | `/api/docBuilder/InsertHeaderFooterDetails` | body `useDefault`, margins, `documentid`, `EmployerId`, `moduleId`, `documentName`, `customerId`, `htmlContent`, and `headerImage` / `footerImage` / `watermarkImage` (`image`, `extenstion`, `updated`). | Write images and a PDF. Persists `TOfferLetterHeaderFooter` only when `moduleId` is 8. | `DocBuilderRoute.js:7`, `DocBuilderRouteController.js:22` |
| GET | `/api/docBuilder/GetImageForDocumentBuilder` | query `filename`, `documentid`. | Serve a header, footer, or watermark file. | `DocBuilderRoute.js:8` |
| POST | `/api/docBuilder/UploadOrganizationImages` | body `base64Str`, `filename`, `forRecruitment`, `customerId`. | Save an inline image. | `DocBuilderRoute.js:24` |
| GET | `/api/docBuilder/GetOrganizationImages` | query `forRecruitment`, `customerId`. | List those images. | `DocBuilderRoute.js:23` |
| GET | `/api/docBuilder/SendOrganizationFiles` | query `imagePath`. | Send one image file. | `DocBuilderRoute.js:25` |
| DELETE | `/api/docBuilder/DeleteOrganizationImage` | query `imagePath`. | Delete one image file. | `DocBuilderRoute.js:26` |
| POST | `/api/docBuilder/CreateTemplatePDFForESS` | body `EmployerId`, `IsUseDefaultHeaderFooterForESS`, `HtmlContent`, `PdfFileName`. | Build a PDF and DOCX. Not called by this screen. | `DocBuilderRoute.js:30`, `DocBuilderRouteController.js:235` |

Insert body fields read by the DAL: `documentName`, `documentDescription`, `templatemodule`, `documentType`, `documentFields`, `createdBy`, `employerId`, `moduleId`, `noofDays`, `isActive`, `enableAcceptanceTimeline`, `enableAcknowledgement`, `employeeAcceptance`, `requestType`, `timeline`, `reminderFrequency`, `categoryId`, `workflowId`, `ccEmailAddresses`, `subject`, `subjectDocumentFields`, `emailDocumentFields`, `emailHtmlData`, `emailFileName`, `customerId`, `htmlData`, `fileName`, `roleIds`, `employeeIds`, `useDefaultHeaderFooterForESS`, `dateFormatId`. The UI always sends `requestType` `EMPLOYEELETTERS`. `roleIds` and `employeeIds` may be null. The procedure’s email and role parameters default to null; `ModuleId` defaults to 0. `AnnexureTemplateId` is not sent.

## Stored procedures & tables involved

Live procedures are the unversioned DAL (`docBuilderDAL.js`) plus the two dashboard/recruitment lookups the editor calls. V2 and V3 DAL files repeat the same procedure names and are not mounted.

| Object | File | Purpose | Catalog |
| --- | --- | --- | --- |
| `USP_Admin_GetDocTemplate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Admin_GetDocTemplate.sql` | List `TDocumentTemplates` for the employer (confirmation flag `N` from this screen). Joins `TAttachmentCategory` for category names and `THrmsModules` / `TEmployerModule`. | — |
| `USP_Admin_InsDocTemplates` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Admin_InsDocTemplates.sql` | Blocks save when `TCustomerSettings.IsAutoGenDocNumber` is on and `tFields.DOCUMENTREFERENCENUMBER` is missing (form `CANDIDATEOFFERLETTER`, `OFFERROLLEDOUT`, or `EMPLOYEELETTERS`). Module 8 with a non-zero workflow inserts a short offer row, then `TRequestWorkflows` and `TEmailNotification`. Otherwise inserts the full letter row. Both paths call `USP_SaveHistory`. | — |
| `USP_Admin_UpdateDocumentTemplates` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Admin_UpdateDocumentTemplates.sql` | Same document-number check, then history and `UPDATE TDocumentTemplates`. Does not reopen workflow. | — |
| `USP_Admin_DeleteDocTemplateByDocId` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Admin_DeleteDocTemplateByDocId.sql` | History, then `Isdeleted = 1` and `Status = Pullback`. Module 8 also updates `TRequestWorkflows` and inserts `TEmailNotification`. | — |
| `SP_AdminWM_DocBuilder_GetHRMSModules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminWM_DocBuilder_GetHRMSModules.sql` | Active `THrmsModules` joined to `TEmployerModule` for the root employer, ids 8, 12, 18, 26. Module 18 is labeled Offer Rolled Out. | `THrmsModules` in `llm-wiki/reference/tables/hrms.md` |
| `SP_GetTemplateFields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetTemplateFields.sql` | Placeholder fields, mainly `TFields`, plus employer and module lookups. | — |
| `SP_GetAttachmentCategory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAttachmentCategory.sql` | Categories from `TAttachmentCategory`. `@IsForDocumentBuilder` defaults to 0. | `TAttachmentCategory` in `llm-wiki/reference/tables/hrms.md` |
| `SP_GetDateDisplayFormats` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetDateDisplayFormats.sql` | Rows from `TDateFormatMaster`. | — |
| `SP_Get_Document_RolesList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_Document_RolesList.sql` | Roles on tab 114 (`tRoles`, `tRoleTabDetails`, `tTabDetails`). | — |
| `SP_Get_Document_EmployeesList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_Document_EmployeesList.sql` | Employees on that tab (`tEmployee`, `tEmployeeInfo`, user and role tab tables). | — |
| `SP_Get_DocumentTemplate_Role_Employees` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_DocumentTemplate_Role_Employees.sql` | Names for a comma-separated role or employee list. | — |
| `SP_AdminRoleM_GetRoles` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminRoleM_GetRoles.sql` | Employer roles (`TRoles`) used as CC options. | — |
| `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetWorkflowTreeXmlDetailsByPageTitle.sql` | Workflow tree for page title `DocumentBuilderESS` (`TWorkflowManagement` and location/business-unit workflow tables). | `TWorkflowManagement` in `llm-wiki/reference/tables/hrms.md` |
| `SP_CM_GetEmailTemplatesDocumentPath` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetEmailTemplatesDocumentPath.sql` | Folder for `OfferLetter` or `EmployeeLetterTemplates` from `TDocumentPaths`. | `TDocumentPaths` in `llm-wiki/reference/tables/hrms.md` |
| `SP_GetHeaderFooterForOfferLetter` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetHeaderFooterForOfferLetter.sql` | `TOfferLetterHeaderFooter` joined to `TEmployerDetails`, or employer defaults when no row exists. | `TOfferLetterHeaderFooter` in `llm-wiki/reference/tables/hrms.md` |
| `SP_UpdateHeaderFooterInOfferTemplate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateHeaderFooterInOfferTemplate.sql` | Insert or update `TOfferLetterHeaderFooter` by `documentid` and employer. | same |
| `SP_AdminORG_GetEmployerDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminORG_GetEmployerDet.sql` | Employer header, footer, watermark, and opacity used while building the PDF. | — |
| `SP_GetGlobalAccessEmployerList` | called from `dashBoardDAL.js:833` | Employers the signed-in employee may open. | — |
| `SP_GetCustomerSettings` | called from `dashBoardDAL.js:466` | Customer settings, including `IsAutoGenDocNumber` which the save procedures also read from `TCustomerSettings`. | — |
| `Sp_InsertActivityLog` | called from `ActivityHelper.cs:13` | Page-open audit. | — |
| `TDocumentTemplates` | `HRMS-DATABASE/HRMS/TABLES/TDocumentTemplates.sql` | Template row. Later columns include `DateFormatId`, `UseDefaultHeaderFooterForESS`, `RoleIds`, `EmployeeIds`, and `AnnexureTemplateId`. | not in the table catalog |
| `TDocumentTemplates_History` | `HRMS-DATABASE/HRMS/DDL/134687/TDocumentTemplates_History.sql` | History copy written by `USP_SaveHistory`. | — |
| `TAnnexureTemplate` | `HRMS-DATABASE/HRMS/DDL/140206.sql` | Optional annexure linked by `TDocumentTemplates.AnnexureTemplateId`. This screen does not set it. | — |

## Table relationships

Declared foreign keys are the employer key on `TDocumentTemplates` (two constraints, both to `TEmployerDetails`), `FK_TDocumentTemplates_AnnexureTemplate` from `DDL/140206.sql`, and `TOfferLetterHeaderFooter.EmployerId` to `TEmployerDetails`. `DDL/112966/DocumentId_RSS_ColumnAdd.sql` drops the header/footer `documentid` foreign key that originally referenced `TRRSDocumentTemplates`. Category, module, date format, role, and employee values are stored without a foreign key (`CategoryId`, `RoleIds`, and `EmployeeIds` are comma-separated strings).

```mermaid
erDiagram
  TEmployerDetails ||--o{ TDocumentTemplates : "Employerid FK"
  TAnnexureTemplate ||--o{ TDocumentTemplates : "AnnexureTemplateId FK"
  TEmployerDetails ||--o{ TOfferLetterHeaderFooter : "EmployerId FK"
  TDocumentTemplates ||--o{ TOfferLetterHeaderFooter : "documentid (no FK declared)"
  THrmsModules ||--o{ TDocumentTemplates : "ModuleId (no FK declared)"
  TDateFormatMaster ||--o{ TDocumentTemplates : "DateFormatId (no FK declared)"
  TAttachmentCategory ||--o{ TDocumentTemplates : "CategoryId (no FK declared)"
  TDocumentTemplates ||--o{ TDocumentTemplates_History : "DocumentId via USP_SaveHistory (no FK declared)"
  THrmsModules ||--o{ TEmployerModule : "HrmsModuleID (no FK declared)"
  TEmployerDetails ||--o{ TEmployerModule : "EmployerId (no FK declared)"
  TDocumentPaths {
    varchar DocumentType
    varchar DocumentPath
  }
```

## Known gaps

- `DocBuilderRoute_V2.js` / `DocBuilderRoute_V3.js` and the matching controller, BLL, and DAL files are present and unmounted. `docBuilderBLL.js` has no methods.
- `DocBuilderSetup.aspx.cs` does not check dynamic-menu membership. Access is the left-nav item plus a `Site.Master` session.
- `useFetchCustomerSettings` in `services.js` and `GET_MODULES_ACCESS` in `apiURLConstants.js` are not used by the mounted editor. Placeholder load calls `GetCustomerSettings` directly from `index.jsx`.
- `GetAdminDocumentsCategory` does not pass `@IsForDocumentBuilder`. The procedure defaults that flag to 0, so categories that are not flagged for Document Builder can still appear.
- Insert always sends `requestType` `EMPLOYEELETTERS`. The module 8 workflow branch and the delete pullback use other request types (`SP_CM_GetDataforRequestWorkFlows` gets the UI value; delete hardcodes `DocumentBuilderRecruitment`). Those branches were not executed here.
- The UI treats modules 8 and 18 as offer letters and sends `templatemodule` `OfferLetter` for both. The document-number check maps module 18 to form `OFFERROLLEDOUT`, but the stored `Templatemodule` column is rewritten to `OfferLetter` only when `ModuleId` is 8.
- After insert, the client calls header/footer save for modules 8 and 18. The controller writes `TOfferLetterHeaderFooter` only when `moduleId` is 8. Other modules, including 18, still build a PDF and return success. ESS saves pass an empty document id into that call.
- `AnnexureTemplateId` exists and has a foreign key. This screen never sends it, so new rows leave it null.
- `USP_SaveHistory` is called from insert, update, and delete. No `CREATE PROCEDURE USP_SaveHistory` script was found under `HRMS-DATABASE/HRMS/STOREPROCEDURE/` (only `USP_SaveHistory_MultiID` and `USP_SaveHistory_MultiFilter`).
- `SP_PendingDocumentBuilderESS`, `SP_PendingDocumentBuilderRecruitment`, `vw_DocumentBuilderESS`, and `usp_vw_DocumentBuilderESS` belong to homepage or ESS generation, not to this admin screen. `vw_DocumentBuilderESS` had no caller in SourceCode.
- `TDocumentTemplates` and `TAnnexureTemplate` are missing from `llm-wiki/reference/tables/hrms.md`. The DB repo has no `llm-wiki` folder; the catalog cited here is the Backstage mirror.
- Organization images and template HTML reads use the filesystem only.

## Reference

Confidence is medium. The aspx host, the uncommented React URLs, the mounted V1 route, the DAL `execute` names, and the procedure bodies were read. The module 8 workflow and pullback branches, and `USP_SaveHistory`, were not executed, and the history procedure script was not in the HRMS inventory.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/DocBuilder/DocBuilderSetup.aspx`
- `HRMS.Web/HRMS.Web/HRM/DocBuilder/DocBuilderSetup.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DocBuilder/routes.jsx`
- `HRMS.Web/HRMS.Web/HRM/DocBuilder/Common/BuilderData.jsx`
- `HRMS.Web/HRMS.Web/HRM/DocBuilder/Common/index.jsx`
- `HRMS.Web/HRMS.Web/HRM/DocBuilder/Common/indexemail.jsx`
- `HRMS.Web/HRMS.Web/HRM/DocBuilder/Common/DocumentAccessCell.jsx`
- `HRMS.Web/HRMS.Web/HRM/DocBuilder/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DocBuilder/SharedComponent/OrganizationMultiSelectDropDown.jsx`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DocBuilderRoute.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/DocBuilderRouteController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/docBuilderDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/docBuilderBLL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/recruitmentDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (Backstage mirror; no domain page and no `llm-wiki` tree in the DB repo)
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (menu text Doc Builder, value 1200)
- `HRMS-DATABASE/HRMS/TABLES/TDocumentTemplates.sql`
- `HRMS-DATABASE/HRMS/TABLES/TOfferLetterHeaderFooter.sql`
- `HRMS-DATABASE/HRMS/TABLES/TAttachmentCategory.sql`
- `HRMS-DATABASE/HRMS/TABLES/TDocumentPaths.sql`
- `HRMS-DATABASE/HRMS/TABLES/TDateFormatMaster.sql`
- `HRMS-DATABASE/HRMS/DDL/140206.sql`
- `HRMS-DATABASE/HRMS/DDL/112966/DocumentId_RSS_ColumnAdd.sql`
- `HRMS-DATABASE/HRMS/DDL/134687/TDocumentTemplates_History.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Admin_GetDocTemplate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Admin_InsDocTemplates.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Admin_UpdateDocumentTemplates.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Admin_DeleteDocTemplateByDocId.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminWM_DocBuilder_GetHRMSModules.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetTemplateFields.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAttachmentCategory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetDateDisplayFormats.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_Document_RolesList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_Document_EmployeesList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_DocumentTemplate_Role_Employees.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetEmailTemplatesDocumentPath.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetHeaderFooterForOfferLetter.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateHeaderFooterInOfferTemplate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetWorkflowTreeXmlDetailsByPageTitle.sql`
