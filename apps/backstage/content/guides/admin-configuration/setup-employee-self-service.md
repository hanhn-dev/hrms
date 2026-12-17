---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Setup Employee Self Service
---

# Setup Employee Self Service

## Overview

An administrator opens **Admin Configuration → Setup Employee Self Service** to prepare what employees later see under Employee Self Service. This page is the setup screen at `~/HRM/MasterSetup/SetupEmployeeSelfService.aspx`. It is not the employee menu of the same name.

The administrator picks an organisation, then works in the tab their role can see. **Voucher Master** defines voucher types and the amounts an employee may request. **Create Voucher** opens a voucher for a month, a set of locations, and a date window, then initiates it, cancels it, or marks the amount credited. **Template Builder** stores an employee-letter template, its placeholders, and whether the employee must accept or acknowledge it. **Generate Documents** fills that template for selected employees and saves a PDF path. If a category merge for that employee and document is still waiting, submit stops. Otherwise the page either queues a merge or writes the generated document for approval or straight to the employee. **Helpdesk** is a React screen on the same page for help-desk groups, categories, activities, and activity owners. **Support Contacts Master** keeps the department contacts employees can call.

The old WebForms help-desk category grid in this code-behind is commented out. The Helpdesk tab shows the React root and loads `CreateHelpDeskGroup`.

`docs/SystemModels/SystemModel-2/` has no workflow or surface page for this screen. Table descriptions live in `llm-wiki/reference/tables/hrms.md`. There is no domain `erDiagram` for this setup.

## Workflow

```mermaid
flowchart TD
  Open["SetupEmployeeSelfService.aspx"] --> Tabs["Show tabs the role can see"]
  Tabs --> VoucherMaster["Voucher Master"]
  Tabs --> CreateVoucher["Create Voucher"]
  Tabs --> Templates["Template Builder"]
  Tabs --> Generate["Generate Documents"]
  Tabs --> Helpdesk["Helpdesk React screen"]
  Tabs --> Contacts["Support Contacts Master"]

  VoucherMaster --> TypeList["SP_AdminESS_GetVoucherTypes"]
  VoucherMaster --> TypeSave{"Submit or Update"}
  TypeSave -->|Submit| TypeIns["SP_InsertVoucherTypeMaster"]
  TypeSave -->|Update| TypeUpd["SP_UpdateVoucherTypeMaster"]

  CreateVoucher --> VList["SP_AdminESS_GetVouchers"]
  CreateVoucher --> VSave{"Submit or Update"}
  VSave -->|Submit| VIns["SP_AdminESS_InsEmpBenefitVouchers"]
  VSave -->|Update| VUpd["SP_AdminESS_UpdEmpBenefitVouchers"]
  CreateVoucher --> VStatus["SP_AdminESS_UpdVoucherStatus"]

  Templates --> TList["SP_GetEmpLetterDocTemplate"]
  Templates --> TFields["SP_GetTemplateFields"]
  Templates --> TSave{"Save or Update"}
  TSave -->|Save| TIns["SP_InsertEmpLetterDocumentTemplates"]
  TSave -->|Update| TUpd["SP_UpdateEmpLetterDocumentTemplates"]
  Templates --> TDel["SP_DeleteEmpLettersDocTemplateByDocId"]

  Generate --> Pending["SP_Get_EmpMergeDocGeneratedDetails"]
  Pending --> PendingBranch{"Merge still pending"}
  PendingBranch -->|yes| StopMerge["Tell the admin to check later"]
  PendingBranch -->|no| GBody["SP_GetEmployeeLetterDetails"]
  GBody --> GWf["SP_CM_GetWorkflowTreeXmlDetailsByPageTitle"]
  GWf --> GBranch{"Template has a category"}
  GBranch -->|yes| GMerge["SP_InsertEmpMergeDocGeneratedDetails"]
  GBranch -->|no| GNew["SP_InsertEmpDocGeneratedDetailsNew"]
  Generate --> GList["SP_GenerateDocument_List"]
  Generate --> GAct{"Grid action"}
  GAct -->|Initiate| GTime["SP_InsertTimlineEmpDocGeneratedDetails"]
  GAct -->|Pullback or extend| GUpd["SP_UpdateEmpDocGeneratedDetails"]
  GAct -->|Delete| GDel["SP_EmpDocGeneratedDetails_Delete"]

  Helpdesk --> HApi["Core API helpdesk routes"]
  HApi --> HGroup["SP_HelpDeskGroup"]
  HApi --> HCat["SP_HelpDeskGroup_Category"]
  HApi --> HAct["SP_HelpDeskGroup_Category_Activity"]

  Contacts --> CList["Sp_GetSupportContactDetails"]
  Contacts --> CSave["SP_ESS_InsUpdate_SupportContact"]
```

Voucher status on the grid is derived in `SP_AdminESS_GetVouchers`. An initiation-pending row whose active-to date has passed is shown as Auto-Cancelled. An initiated row past that date is shown as Voucher In Process. Those labels are not extra stored statuses.

Saving a help-desk group from this screen posts to `InsertUpdateHelpDeskGroupCategory`. That handler writes `THelpDeskGroup` first, then each category row.

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Generate Documents
  participant App as WebForms
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin submits a letter for selected employees
  Admin->>UI: Choose a template and employees, then Submit
  UI->>App: Postback btnSubmitRequest_Click
  App->>SP: SP_Get_EmpMergeDocGeneratedDetails
  SP->>DB: Read pending rows in TEmployeeMergedDocumentGeneratedDetails
  alt a merge for this employee and document is still pending
    Note over Admin,DB: End - admin is told the merge is still in progress
  else no pending merge
    App->>SP: SP_GetEmployeeLetterDetails
    SP->>DB: Read employee fields for the letter body
    App->>SP: SP_CM_GetWorkflowTreeXmlDetailsByPageTitle
    SP->>DB: Read workflow tree for DocumentBuilderESS
    alt template is tied to a document category and the file exists
      App->>SP: SP_InsertEmpMergeDocGeneratedDetails
      SP->>DB: Insert a pending merge row
      Note over Admin,DB: End - admin is told the merge will finish later
    else no category merge
      App->>SP: SP_InsertEmpDocGeneratedDetailsNew
      SP->>DB: Insert the generated document and approval rows
      alt workflow details exist
        SP->>DB: Status becomes Pending with Approver
      else no workflow and acceptance or acknowledgement is on
        SP->>DB: Status becomes Sent to Employee
      end
      Note over Admin,DB: End - the generated-document grid shows the new status
    end
  end
```

## Entry points

`docs/SystemModels/SystemModel-2/` does not name this page. The live path is the aspx, the voucher user control, and `CreateHelpDeskGroup`. The commented help-desk category region in the code-behind is not a live entry.

| Entry | Purpose |
|---|---|
| `~/HRM/MasterSetup/SetupEmployeeSelfService.aspx` | Admin setup. Tabs are Voucher Master, Create Voucher, Template Builder, Generate Documents, Helpdesk, and Support Contacts Master. |
| `SetupEmployeeVoucher.ascx` | Create Voucher tab. The page calls `BindPageData` when that tab loads. |
| `CreateHelpDeskGroup` in `dashboard_react` | Helpdesk tab. `RouteConstants.HELPDESK_SETUP` is this aspx URL, and the tab shows `#root`. |
| `SetupEmployeeSelfService.aspx/GetAllActiveInactiveEmployeeResults` | Telerik search used on this page. Page method on `SeachBoxCommonMethods`. |
| `SetupEmployeeSelfService.aspx/GetAllActiveInactiveEmployeeCrossBUResults` | Telerik search on Support Contacts Master. Page method on `SeachBoxCommonMethods`. |

`Page_Load` logs the visit, loads the React bundle name, and binds the tab registry for menu `SETUP_EMPLOYEE_SELF_SERVICE`. The first visible tab is Voucher Master when that tab is allowed, otherwise Create Voucher, otherwise the first visible tab. A remembered tab that the user can no longer see is not shown.

## Code → database call chain

| Entry | Method | Stored procedure |
|---|---|---|
| Voucher type grid | `bindVoucherTypeMasterList` `SetupEmployeeSelfService.aspx.cs:736` → `VoucherBLL.GetEmpBenifitVoucherList` `VoucherBLL.cs:51` → `VoucherDAL.GetVoucherTypeList` `VoucherDAL.cs:103` | `SP_AdminESS_GetVoucherTypes` |
| Submit voucher type | `insertVoucherTypeMaster` `SetupEmployeeSelfService.aspx.cs:795` → `VoucherBLL.InsertVoucherTypeMaster` `VoucherBLL.cs:61` → `VoucherDAL.InsertVoucherTypeMaster` `VoucherDAL.cs:129` | `SP_InsertVoucherTypeMaster` |
| Update voucher type | `updateVoucherTypeMaster` `SetupEmployeeSelfService.aspx.cs:783` → `VoucherBLL.UpdateVoucherTypeMaster` `VoucherBLL.cs:56` → `VoucherDAL.UpdateVoucherTypeMaster` `VoucherDAL.cs:114` | `SP_UpdateVoucherTypeMaster` |
| Create Voucher list | `bindEmpBenifitVoucherList` `SetupEmployeeVoucher.ascx.cs:415` → `VoucherDAL.GetEmpBenifitVoucherList` `VoucherDAL.cs:157` | `SP_AdminESS_GetVouchers` |
| Voucher type dropdown | `bindVoucherTypes` `SetupEmployeeVoucher.ascx.cs:423` → `VoucherBLL.GetEmpBenifitVoucherList` | `SP_AdminESS_GetVoucherTypes` |
| Base locations | `bindBaseLocations` `SetupEmployeeVoucher.ascx.cs:458` → `WorkflowManagementDAL.GetAllLocationsByEmployeeId` `WorkflowManagementDAL.cs:150` | `SP_AdminWM_GetLocationByOrg_EmployeeId` |
| Submit voucher | `btnVoucherSubmit_Click` `SetupEmployeeVoucher.ascx.cs:119` → `VoucherDAL.InsertEmployeeBenefitVoucher` `VoucherDAL.cs:172` | `SP_AdminESS_InsEmpBenefitVouchers` |
| Update voucher | `SetupEmployeeVoucher.ascx.cs:134` → `VoucherDAL.UpdateEmployeeVounter` `VoucherDAL.cs:196` | `SP_AdminESS_UpdEmpBenefitVouchers` |
| Initiate, cancel, or close | `updateRequestStatus` `SetupEmployeeVoucher.ascx.cs:303` → `VoucherDAL.UpdateEmployeeVoucherStatus` `VoucherDAL.cs:222` | `SP_AdminESS_UpdVoucherStatus` |
| Subscribed employees | `getEmployeeVoucherList` `SetupEmployeeVoucher.ascx.cs:295` → `VoucherDAL.GetAppliedEmployeeVoucherList` `VoucherDAL.cs:239` | `SP_AdminESS_GetVoucherAppEmpList` |
| Template list | `SetupEmployeeSelfService.aspx.cs:1385` → `EmployeeBll.GetEmployeeDocumentTypeMasterList` `EmployeeBLL.cs:155` → `EmployeeDal.GetDocTemplatesList` `EmployeeDAL.cs:466` | `SP_GetEmpLetterDocTemplate` |
| Template placeholders | `loadDefaultFieldsItems` `SetupEmployeeSelfService.aspx.cs:1570` → `EmployeeBll.GetDefaultTemplatePageFields` `EmployeeBLL.cs:247` → `DBHelper.GetDefaultTemplatePageFields` `DBHelper.cs:2441` | `SP_GetTemplateFields` with `EMPLOYEELETTERS` |
| Save template | `SetupEmployeeSelfService.aspx.cs:1447` → `EmployeeBll.SaveEmployeeLetterDocTemplateDetails` `EmployeeBLL.cs:208` → `EmployeeDAL.cs:573` | `SP_InsertEmpLetterDocumentTemplates` |
| Update template | `SetupEmployeeSelfService.aspx.cs:1434` → `EmployeeBLL.cs:235` → `EmployeeDAL.cs:579` | `SP_UpdateEmpLetterDocumentTemplates` |
| Delete template | `SetupEmployeeSelfService.aspx.cs:1407` → `EmployeeBLL.cs:258` → `EmployeeDAL.cs:611` | `SP_DeleteEmpLettersDocTemplateByDocId` |
| Edit template | `SetupEmployeeSelfService.aspx.cs:1599` → `EmployeeBLL.cs:179` → `EmployeeDAL.cs:489` | `SP_GetEmpLetterDocTemplateByID` |
| Letter header images | `saveTemplateToDrive` `SetupEmployeeSelfService.aspx.cs:1466` → `SealSignatureImageDAL.GetHeaderFooterImages` `SealSignatureImageDAL.cs:95` | Inline `SELECT` on `TEmployerDetails`. No procedure. |
| Customer folder for the PDF | `getTemplatePath` `SetupEmployeeSelfService.aspx.cs:1762` → `EmployerDal.GetSelectedEmployerDetails` `EmployerDAL.cs:497` | `SP_AdminORG_GetEmployerDet` |
| Employee picker | `loadGenerateLettersEmpData` `SetupEmployeeSelfService.aspx.cs:577` → `EmployeeHelper.GetAllActiveInActiveEmployeeList` `EmployeeHelper.cs:129` | `SP_GetAllActiveInActiveEmployeeList` |
| Generated-document grid | `SetupEmployeeSelfService.aspx.cs:2308` → `EmployeeBLL.cs:280` → `EmployeeDAL.cs:535` | `SP_GenerateDocument_List` with `IsConfirmation` `N` |
| Pending category merges | `btnSubmitRequest_Click` `SetupEmployeeSelfService.aspx.cs:1806` → `SetupMasterDBHelper.GetEmpMergeDocGeneratedDetails` `SetupMasterDBHelper.cs:220` | `SP_Get_EmpMergeDocGeneratedDetails` |
| Workflow check | `SetupEmployeeSelfService.aspx.cs:1876` → `GenericWorkFlowBll.CheckWorkFlowAvailable` → `GenericWorkFlowDal.GetWorkFlowTreeXml` `GenericWorkFlowDAL.cs:30` | `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` for `DocumentBuilderESS` |
| Letter body values | `generateDocumentAndSaveToNAS` `SetupEmployeeSelfService.aspx.cs:2507` → `EmployeeBLL.cs:290` → `EmployeeDAL.cs:632` | `SP_GetEmployeeLetterDetails` |
| Category file for a merge | `SetupEmployeeSelfService.aspx.cs:1896` → `SetupMasterDBHelper.GetEmpBulkUploadDetailByCategoryId` `SetupMasterDBHelper.cs:108` | `SP_Get_EmpBulkUploadDetail` |
| My Details fallback for that file | `SetupMasterDBHelper.cs:142` → `MyDetailsDal.GetEmployeeAttachmentDetails` `MyDetailsDAL.cs:860` | `SP_EMPMD_GetEmpAttachment` |
| Queue a merged letter | `SetupEmployeeSelfService.aspx.cs:1903` → `EmployeeBLL.cs:226` → `EmployeeDAL.cs:1890` | `SP_InsertEmpMergeDocGeneratedDetails` |
| Save a generated letter | `SetupEmployeeSelfService.aspx.cs:1917` → `EmployeeBLL.cs:221` → `EmployeeDAL.cs:1858` | `SP_InsertEmpDocGeneratedDetailsNew` |
| Initiate timeline | `SetupEmployeeSelfService.aspx.cs:2045` → `EmployeeDAL.ApplyTimelineSelectedDocumentAndRecord` `EmployeeDAL.cs:1756` | `SP_InsertTimlineEmpDocGeneratedDetails` |
| Pullback or extend | `SetupEmployeeSelfService.aspx.cs:2064` and `2141` → `EmployeeDAL.UpdateEmpDocGeneratedDetails` `EmployeeDAL.cs:1774` | `SP_UpdateEmpDocGeneratedDetails` |
| History | `SetupEmployeeSelfService.aspx.cs:2096` → `EmployeeDAL.GetEmployeeGeneratedDocumentsHistoryDetails` `EmployeeDAL.cs:2221` | `SP_GenerateDocument_HistoryGet` |
| Delete generated row | `SetupEmployeeSelfService.aspx.cs:2815` → `EmployeeDAL.RemoveSelectedDocumentAndRecord` `EmployeeDAL.cs:1737` | `SP_EmpDocGeneratedDetails_Delete` |
| Share-email CC and domain | `btnShareDocumentViaEmail1` `SetupEmployeeSelfService.aspx.cs:2572` → `DBHelper.GetJobSchedulerConfiguration` `DBHelper.cs:3094` | `SP_GetJobSchedulerConfigurations` |
| Sender address for the share email | `SetupEmployeeSelfService.aspx.cs:2622` → `CommonDAL.GetEmployerEmail` `CommonDAL.cs:73` | `SP_CM_GetEmployerEmail` |
| Mark published after share | `SetupEmployeeSelfService.aspx.cs:2774` → `EmployeeDAL.UpdateStatusofDocument` `EmployeeDAL.cs:1983` | Inline `UPDATE` on `TEmployeeDocumentGeneratedDetails`. No procedure. |
| Module dropdown | `SetupEmployeeSelfService.aspx.cs:3714` → `WorkflowManagementBLL.GetHRMSModules` `WorkflowManagementBLL.cs:127` → `WorkflowManagementDAL.cs:356` | `SP_AdminWM_GetHRMSModules` |
| Document category dropdown | `SetupEmployeeSelfService.aspx.cs:3723` → `CommonDAL.GetAttachmentCategorys` `CommonDAL.cs:402` | `SP_GetAttachmentCategory` |
| Support-contact grid | `SetupEmployeeSelfService.aspx.cs:3385` → `EmployeeBLL.cs:487` → `EmployeeDAL.GetDepartmentAndSupportContactsList` `EmployeeDAL.cs:1645` | `Sp_GetSupportContactDetails` |
| Insert or update contact | `SetupEmployeeSelfService.aspx.cs:3115` and `3090` → `EmployeeDAL.cs:1657` and `1677` | `SP_ESS_InsUpdate_SupportContact` |
| Delete contact | `SetupEmployeeSelfService.aspx.cs:3364` → `EmployeeDAL.RemoveSelectedSupportContacts` `EmployeeDAL.cs:1698` | `SP_ESS_InsUpdate_SupportContact` |
| Fill email and phone from a search hit | `SetupEmployeeSelfService.aspx.cs:3416` → `EmployeeDAL.GetPopulatedEmailandContact` `EmployeeDAL.cs:1723` | `Sp_GetSupportcontactdetailsbyid` |
| Active/inactive employee search | `GetAllActiveInactiveEmployeeResults` `SearchBoxCommonMethods.cs:223` → `EmployeeHelper.cs:129` | `SP_GetAllActiveInActiveEmployeeList` |
| Support-contact employee search | `GetAllActiveInactiveEmployeeCrossBUResults` `SearchBoxCommonMethods.cs:233` → `GetAllActiveInactiveCrossBUEmployee` `SearchBoxCommonMethods.cs:271` → `EmployeeHelper.cs:138` | `SP_ESS_CrossBUEmployeeAssignment` |
| Helpdesk category lookup | `CreateHelpDeskGroup.js:224` → `helpdeskDAL.GetHelpDeskCategoryNew` `helpdeskDAL.js:227` | `SP_HelpDeskGroup_Category_Lkp` with flag `G` |
| Helpdesk groups | `CreateHelpDeskGroup.js:235` → `helpdeskDAL.GetHelpDeskGroup` `helpdeskDAL.js:255` | `SP_HelpDeskGroup` |
| Helpdesk group categories | `CreateHelpDeskGroup.js:251` and `282` → `helpdeskDAL.GetHelpDeskGroupCategory` `helpdeskDAL.js:398` | `SP_HelpDeskGroup_Category` |
| Save group and its categories | `CreateHelpDeskGroup.js:315` → `helpdeskBLL.InsertUpdateHelpDeskGroupCategory` `helpdeskBLL.js:22` → `helpdeskDAL.InsertUpdatetHelpDeskGroup` `helpdeskDAL.js:279` then `InsertUpdateHelpDeskGroupCategory` `helpdeskDAL.js:423` | `SP_HelpDeskGroup`, then `SP_HelpDeskGroup_Category` with flag `S` |
| Activities | `CreateHelpDeskGroup.js:479` → `helpdeskDAL.GetHelpDeskGroupCategoryActivity` `helpdeskDAL.js:305` | `SP_HelpDeskGroup_Category_Activity` |
| Save activity | `CreateHelpDeskGroup.js:612` → `helpdeskDAL.InsertUpdateHelpDeskGroupCategoryActivity` `helpdeskDAL.js:367` | `SP_HelpDeskGroup_Category_Activity` with flag `S` |
| Activity-owner list | `CreateHelpDeskGroup.js:635` → `helpdeskController.GetActivityOwnerListing` `helpdeskController.js:347` | Group uses `SP_HelpDeskGroup`. Category uses `SP_HelpDeskGroup_Category`. Activity uses `SP_HelpDeskGroup_Category_Activity`. |
| Save activity owners | `CreateHelpDeskGroup.js:695` → `helpdeskController.AssignActivityOwners` `helpdeskController.js:373` | Group calls `InsertUpdatetHelpDeskGroup` (`SP_HelpDeskGroup`). Category calls `AssignEmployeeToHelpDeskGroupCategory` (`SP_HelpDeskGroup_Category`). Activity calls `SP_HelpDeskGroup_Category_Activity`. |
| Helpdesk employee search | `CreateHelpDeskGroup.js:516` → `helpdeskDAL.SearchEmployee` `helpdeskDAL.js:445` | `SP_ESS_CrossBUEmployeeAssignment` |
| Employer web config on the Helpdesk tab | `CreateHelpDeskGroup.js:835` → `dashBoardDAL.GetEmployerWebConfig` `dashBoardDAL.js:1080` | `SP_GetCustomerSettings` |

Up and down arrows on the support-contact grid reorder the in-memory table only. They do not call a procedure.

## API endpoints

The voucher, template, generate, and support-contact tabs are WebForms postbacks. They do not call a Web API controller.

The Helpdesk tab calls the Core API. `app.js` mounts `routeIndex` at `/api`. `routeIndex.js` mounts `HelpdeskRoutes.js` at `/helpdesk` and the live dashboard router at `/dashBoard`. The V2 and V3 help-desk routers are not the ones this screen uses.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/helpdesk/GetHelpDeskCategoryNew` | `employerId`, `flagGetSet` (`G`), `loggedInUser` | Category names for the Helpdesk tab | `apiURLConstants.js:411`, `HelpdeskRoutes.js:24`, `helpdeskController.js:180` |
| GET | `/api/helpdesk/GetHelpDeskGroup` | `flagGetSet` (`G`), `employerId`, `Filter` | Help-desk groups | `apiURLConstants.js:412`, `HelpdeskRoutes.js:29` |
| GET | `/api/helpdesk/GetHelpDeskGroupCategory` | `flagGetSet` (`G`), `employerId`, `Filter` | Group and category rows | `apiURLConstants.js:414`, `HelpdeskRoutes.js:35`, `helpdeskController.js:234` |
| GET | `/api/helpdesk/GetHelpDeskGroupCategoryForDropdown` | `flagGetSet`, `employerId`, `groupId`, `Filter` | Categories for one group. Same DAL method as the list | `apiURLConstants.js:413`, `HelpdeskRoutes.js:42`, `helpdeskController.js:329` |
| POST | `/api/helpdesk/InsertUpdateHelpDeskGroupCategory` | Body with `flagGetSet`, `EmployerId`, `GroupName`, `TransID`, `IsActive`, `assignedTo`, `categories`, `newlyAddedCategories`, `loggedInUser` | Insert or update the group, then each category | `apiURLConstants.js:415`, `HelpdeskRoutes.js:38`, `helpdeskController.js:320` |
| GET | `/api/helpdesk/GetHelpDeskGroupCategoryActivity` | `flagGetSet`, `employerId`, `groupCategoryID`, `Filter`, `DropDownFlag` | Activities | `apiURLConstants.js:416`, `HelpdeskRoutes.js:45` |
| POST | `/api/helpdesk/InsertUpdateHelpDeskGroupCategoryActivity` | Activity, group category, owners, TAT, notification targets, active flag | Insert or update an activity | `apiURLConstants.js:417`, `HelpdeskRoutes.js:48`, `helpdeskController.js:225` |
| GET | `/api/helpdesk/GetActivityOwnerListing` | `flagGetSet`, `employerId`, `adminConfigEntityLevel`, `Filter` | Owner grid. The level chooses group, category, or activity | `apiURLConstants.js:418`, `HelpdeskRoutes.js:54`, `helpdeskController.js:347` |
| POST | `/api/helpdesk/AssignActivityOwners` | `adminConfigEntityLevel` plus the owner payload | Saves owners on the group, category, or activity procedure | `apiURLConstants.js:419`, `HelpdeskRoutes.js:53`, `helpdeskController.js:373` |
| GET | `/api/helpdesk/SearchEmployee` | `employeeId`, `employerId` | Employees the admin can assign | `apiURLConstants.js:420`, `HelpdeskRoutes.js:56`, `helpdeskController.js:398` |
| GET | `/api/dashBoard/GetEmployerWebConfig` | `CustomerId` | Customer settings used by the Helpdesk tab | `apiURLConstants.js:110`, `DashBoardRoutes.js:70` |
| POST | `SetupEmployeeSelfService.aspx/GetAllActiveInactiveEmployeeResults` | Telerik `SearchBoxContext` | Employee name search that stays inside the organisation list | `SetupEmployeeSelfService.aspx:626`, `SearchBoxCommonMethods.cs:223` |
| POST | `SetupEmployeeSelfService.aspx/GetAllActiveInactiveEmployeeCrossBUResults` | Telerik `SearchBoxContext` | Support-contact name search across the user's business-unit scope | `SetupEmployeeSelfService.aspx:788`, `SearchBoxCommonMethods.cs:233` |

`HelpdeskRoutes.js` also exposes `POST /api/helpdesk/InsertUpdatetHelpDeskGroup`. This screen does not post to that route. Group writes go through `InsertUpdateHelpDeskGroupCategory`, and group-level owner assignment goes through `AssignActivityOwners`.

## Stored procedures & tables involved

Pages below are the procedures this screen executes, plus the procedures those scripts call for the setup path. Encryption helpers, `Fn_GetEmployeeName`, `Split`, workflow email helpers, and the organisation and module lookups already have database pages.

| Object | Script | Role on this screen |
|---|---|---|
| [SP_AdminESS_GetVoucherTypes](/docs/database/hrms/SP_AdminESS_GetVoucherTypes) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminESS_GetVoucherTypes.sql` | Voucher types for the master grid and the Create Voucher dropdown. Reads `TvoucherTypeMaster`. |
| [SP_InsertVoucherTypeMaster](/docs/database/hrms/SP_InsertVoucherTypeMaster) | `STOREPROCEDURE/SP_InsertVoucherTypeMaster.sql` | Inserts a type when the name is new for the employer. |
| [SP_UpdateVoucherTypeMaster](/docs/database/hrms/SP_UpdateVoucherTypeMaster) | `STOREPROCEDURE/SP_UpdateVoucherTypeMaster.sql` | Updates a type unless the new name is already used. |
| [SP_AdminESS_GetVouchers](/docs/database/hrms/SP_AdminESS_GetVouchers) | `STOREPROCEDURE/SP_AdminESS_GetVouchers.sql` | Active vouchers and the status label the grid shows. |
| [SP_AdminESS_InsEmpBenefitVouchers](/docs/database/hrms/SP_AdminESS_InsEmpBenefitVouchers) | `STOREPROCEDURE/SP_AdminESS_InsEmpBenefitVouchers.sql` | Inserts `TVoucher`, amount rows, and location rows. |
| [SP_AdminESS_UpdEmpBenefitVouchers](/docs/database/hrms/SP_AdminESS_UpdEmpBenefitVouchers) | `STOREPROCEDURE/SP_AdminESS_UpdEmpBenefitVouchers.sql` | Replaces amounts and locations. An extended validity queues `TEmailNotification`. |
| [SP_AdminESS_UpdVoucherStatus](/docs/database/hrms/SP_AdminESS_UpdVoucherStatus) | `STOREPROCEDURE/SP_AdminESS_UpdVoucherStatus.sql` | Initiate, close, or cancel. Writes email and, for initiate and close, a WhatsApp row when messaging is on. |
| [SP_AdminESS_GetVoucherAppEmpList](/docs/database/hrms/SP_AdminESS_GetVoucherAppEmpList) | `STOREPROCEDURE/SP_AdminESS_GetVoucherAppEmpList.sql` | Employees who applied, excluding employee-cancelled requests. |
| [SP_AdminWM_GetLocationByOrg_EmployeeId](/docs/database/hrms/SP_AdminWM_GetLocationByOrg_EmployeeId) | `STOREPROCEDURE/SP_AdminWM_GetLocationByOrg_EmployeeId.sql` | Locations the user may pick, limited by page and role location lists. |
| [SP_GetEmpLetterDocTemplate](/docs/database/hrms/SP_GetEmpLetterDocTemplate) | `STOREPROCEDURE/SP_GetEmpLetterDocTemplate.sql` | Template grid. Reads `TDocumentTemplates`. |
| [SP_GetEmpLetterDocTemplateByID](/docs/database/hrms/SP_GetEmpLetterDocTemplateByID) | `STOREPROCEDURE/SP_GetEmpLetterDocTemplateByID.sql` | One template for edit. Reads `TDocumentTemplates`. |
| [SP_InsertEmpLetterDocumentTemplates](/docs/database/hrms/SP_InsertEmpLetterDocumentTemplates) | `STOREPROCEDURE/SP_InsertEmpLetterDocumentTemplates.sql` | Inserts `TEmpLetterDocumentTemplates`. |
| [SP_UpdateEmpLetterDocumentTemplates](/docs/database/hrms/SP_UpdateEmpLetterDocumentTemplates) | `STOREPROCEDURE/SP_UpdateEmpLetterDocumentTemplates.sql` | Updates `TEmpLetterDocumentTemplates`. |
| [SP_DeleteEmpLettersDocTemplateByDocId](/docs/database/hrms/SP_DeleteEmpLettersDocTemplateByDocId) | `STOREPROCEDURE/SP_DeleteEmpLettersDocTemplateByDocId.sql` | Sets `Isdeleted` on `TEmpLetterDocumentTemplates`. |
| [SP_GetTemplateFields](/docs/database/hrms/SP_GetTemplateFields) | `STOREPROCEDURE/SP_GetTemplateFields.sql` | Placeholder list. This page passes `EMPLOYEELETTERS`. |
| [SP_GenerateDocument_List](/docs/database/hrms/SP_GenerateDocument_List) | `STOREPROCEDURE/SP_GenerateDocument_List.sql` | Generated-document grid. Joins `TEmployeeDocumentGeneratedDetails` to `TDocumentTemplates`. |
| [SP_GetEmployeeLetterDetails](/docs/database/hrms/SP_GetEmployeeLetterDetails) | `STOREPROCEDURE/SP_GetEmployeeLetterDetails.sql` | Placeholder values for one employee. |
| [SP_Get_EmpMergeDocGeneratedDetails](/docs/database/hrms/SP_Get_EmpMergeDocGeneratedDetails) | `STOREPROCEDURE/SP_Get_EmpMergeDocGeneratedDetails.sql` | Pending merges. Reads `TEmployeeMergedDocumentGeneratedDetails`. Submit blocks when the same employee and document are still in that list. |
| [SP_InsertEmpDocGeneratedDetailsNew](/docs/database/hrms/SP_InsertEmpDocGeneratedDetailsNew) | `STOREPROCEDURE/SP_InsertEmpDocGeneratedDetailsNew.sql` | Inserts the generated row, workflow rows, a home-page count, and the first status. |
| [SP_InsertEmpMergeDocGeneratedDetails](/docs/database/hrms/SP_InsertEmpMergeDocGeneratedDetails) | `STOREPROCEDURE/SP_InsertEmpMergeDocGeneratedDetails.sql` | Queues a category merge in `TEmployeeMergedDocumentGeneratedDetails`. |
| [SP_InsertTimlineEmpDocGeneratedDetails](/docs/database/hrms/SP_InsertTimlineEmpDocGeneratedDetails) | `STOREPROCEDURE/SP_InsertTimlineEmpDocGeneratedDetails.sql` | Sets expiry and status `Sent to Employee` when acceptance or acknowledgement has a timeline. |
| [SP_UpdateEmpDocGeneratedDetails](/docs/database/hrms/SP_UpdateEmpDocGeneratedDetails) | `STOREPROCEDURE/SP_UpdateEmpDocGeneratedDetails.sql` | Pullback, timeline extension, and other status changes. |
| [SP_GenerateDocument_HistoryGet](/docs/database/hrms/SP_GenerateDocument_HistoryGet) | `STOREPROCEDURE/SP_GenerateDocument_HistoryGet.sql` | Status history plus workflow approval levels. |
| [SP_EmpDocGeneratedDetails_Delete](/docs/database/hrms/SP_EmpDocGeneratedDetails_Delete) | `STOREPROCEDURE/SP_EmpDocGeneratedDetails_Delete.sql` | Soft-deletes the generated row and deletes its `DocumentBuilderESS` workflow rows. |
| [SP_Get_EmpBulkUploadDetail](/docs/database/hrms/SP_Get_EmpBulkUploadDetail) | `STOREPROCEDURE/SP_Get_EmpBulkUploadDetail.sql` | Successful bulk-upload file for a category. |
| [SP_EMPMD_GetEmpAttachment](/docs/database/hrms/SP_EMPMD_GetEmpAttachment) | `STOREPROCEDURE/SP_EMPMD_GetEmpAttachment.sql` | Attachment fallback when the bulk-upload query is empty. |
| [SP_GetJobSchedulerConfigurations](/docs/database/hrms/SP_GetJobSchedulerConfigurations) | `STOREPROCEDURE/SP_GetJobSchedulerConfigurations.sql` | Share-email CC (`EmailCCApprovedDoc`) and `DomainURL`. |
| [SP_CM_GetEmployerEmail](/docs/database/hrms/SP_CM_GetEmployerEmail) | `STOREPROCEDURE/SP_CM_GetEmployerEmail.sql` | Notification sender address. |
| [Sp_GetSupportContactDetails](/docs/database/hrms/Sp_GetSupportContactDetails) | `STOREPROCEDURE/Sp_GetSupportContactDetails.sql` | Active support contacts. External contacts are `EmployeeId` 0. |
| [SP_ESS_InsUpdate_SupportContact](/docs/database/hrms/SP_ESS_InsUpdate_SupportContact) | `STOREPROCEDURE/SP_ESS_InsUpdate_SupportContact.sql` | Insert or update `TEmpSupportContact`. |
| [Sp_GetSupportcontactdetailsbyid](/docs/database/hrms/Sp_GetSupportcontactdetailsbyid) | `STOREPROCEDURE/Sp_GetSupportcontactdetailsbyid.sql` | Email and mobile for an employment number. |
| [SP_GetAttachmentCategory](/docs/database/hrms/SP_GetAttachmentCategory) | `STOREPROCEDURE/SP_GetAttachmentCategory.sql` | Category dropdown. This page passes employer only. |
| [SP_GetAllActiveInActiveEmployeeList](/docs/database/hrms/SP_GetAllActiveInActiveEmployeeList) | `STOREPROCEDURE/SP_GetAllActiveInActiveEmployeeList.sql` | Employees for Generate Documents. The page then keeps `IsActive = Y`. |
| [SP_ESS_CrossBUEmployeeAssignment](/docs/database/hrms/SP_ESS_CrossBUEmployeeAssignment) | `STOREPROCEDURE/SP_ESS_CrossBUEmployeeAssignment.sql` | Employees in the user's location and business-unit scope. |
| [SP_HelpDeskGroup_Category_Lkp](/docs/database/hrms/SP_HelpDeskGroup_Category_Lkp) | `STOREPROCEDURE/SP_HelpDeskGroup_Category_Lkp.sql` | Flag `G` reads `TMHelpDeskCategoryType`. |
| [SP_HelpDeskGroup](/docs/database/hrms/SP_HelpDeskGroup) | `STOREPROCEDURE/SP_HelpDeskGroup.sql` | Get or save `THelpDeskGroup`. |
| [SP_HelpDeskGroup_Category](/docs/database/hrms/SP_HelpDeskGroup_Category) | `STOREPROCEDURE/SP_HelpDeskGroup_Category.sql` | Get or save `THelpDeskGroup_Category`. |
| [SP_HelpDeskGroup_Category_Activity](/docs/database/hrms/SP_HelpDeskGroup_Category_Activity) | `STOREPROCEDURE/SP_HelpDeskGroup_Category_Activity.sql` | Get or save `THelpDeskGroup_Category_Activity`. |
| [SP_CM_GetWorkflowTreeXmlDetailsByPageTitle](/docs/database/hrms/SP_CM_GetWorkflowTreeXmlDetailsByPageTitle) | existing page | Whether `DocumentBuilderESS` has a workflow tree. |
| [SP_AdminORG_GetEmployerDet](/docs/database/hrms/SP_AdminORG_GetEmployerDet) | existing page | Employer row used for the letter folder. |
| [SP_AdminWM_GetHRMSModules](/docs/database/hrms/SP_AdminWM_GetHRMSModules) | existing page | Module dropdown. |
| [SP_GetCustomerSettings](/docs/database/hrms/SP_GetCustomerSettings) | existing page | Helpdesk tab customer settings. |

`llm-wiki/reference/tables/hrms.md` describes `TvoucherTypeMaster`, `TVoucher`, `TVoucherAmount`, `TVoucherBaseLocations`, `TEmployeeBenefitVoucher`, `TEmpLetterDocumentTemplates`, `TEmployeeDocumentGeneratedDetails`, `TEmpSupportContact`, and the `THelpDeskGroup*` tables. Those rows are catalog blurbs. They are not a substitute for the declared keys below. No domain page covers this setup, so the diagram comes from the table scripts.

## Table relationships

Declared foreign keys from the table scripts. Edges that are only a shared column are labelled that way.

```mermaid
erDiagram
  TEmployerDetails ||--o{ TvoucherTypeMaster : "FK_TvoucherTypeMasterEmployerId"
  TvoucherTypeMaster ||--o{ TVoucher : "FK_VoucherTypeId"
  TVoucher ||--o{ TVoucherAmount : "FK_TVoucherAmount"
  TVoucher ||--o{ TVoucherBaseLocations : "FK_TVoucherBaseLocations"
  TVoucher ||--o{ TEmployeeBenefitVoucher : "FK_VoucherDetailId"
  TEmployee ||--o{ TEmployeeBenefitVoucher : "FK_TEmployeeBenefitVoucherEmployeeId"
  TEmployerDetails ||--o{ TEmpLetterDocumentTemplates : "FK_TEmpLetterDocumentTemplatesEmployerId"
  TEmployerDetails ||--o{ TDocumentTemplates : "FK_TDocumentTemplatesEmployerId"
  TEmpLetterDocumentTemplates ||--o{ TEmployeeDocumentGeneratedDetails : "FK_DocumentTypeId"
  THelpDeskGroup ||--o{ THelpDeskGroup_Category : "FK_THelpDeskGroup_TransID"
  THelpDeskGroup_Category_Lkp ||--o{ THelpDeskGroup_Category : "FK_THelpDeskGroup_Category_Lkp_TransID"
  THelpDeskGroup_Category ||--o{ THelpDeskGroup_Category_Activity : "FK_THelpDeskGroup_Category_TransID"
  TEmpSupportContact }o--o| TEmployerDetails : "EmployerId (no FK declared)"
  TEmployeeMergedDocumentGeneratedDetails }o--o| TEmployerDetails : "EmployerID (no FK declared)"
```

`TEmployeeDocumentGeneratedDetails.DocumentTypeId` is declared against `TEmpLetterDocumentTemplates`. The generate list and several status procedures join that column to `TDocumentTemplates` instead. That join is not a declared foreign key.

`THelpDeskGroup_Category.CategoryTypeId` is declared against `THelpDeskGroup_Category_Lkp`. The get branch joins `TMHelpDeskCategoryType`. That join is not the declared key.

`TEmployeeMergedDocumentGeneratedDetails` is created in `DDL/102512_TEmployeeMergedDocumentGeneratedDetails.sql` with no foreign key. `DocumentTypeID` on that table is not declared against either template table.

## Known gaps

- Template Builder lists and loads `TDocumentTemplates` (`SP_GetEmpLetterDocTemplate`, `SP_GetEmpLetterDocTemplateByID`). Save, update, and delete write `TEmpLetterDocumentTemplates`. The generated-document foreign key also points at `TEmpLetterDocumentTemplates`. The two template tables are separate `CREATE TABLE` scripts.
- `SP_HelpDeskGroup_Category_Lkp` flag `G` reads `TMHelpDeskCategoryType`. Flag `S` writes `THelpDeskGroup_Category_Lkp`. This screen's React code calls flag `G`.
- Delete support contact passes `@EmpSupportContactID` (`EmployeeDAL.cs:1704`). `SP_ESS_InsUpdate_SupportContact` declares `@TEmpSupportContactID`. Insert and update pass the declared name. A delete can therefore miss the update branch and take the insert branch.
- `USP_SaveHistory` is executed by the document and help-desk save procedures. No `CREATE PROCEDURE` script for that name is in `HRMS/STOREPROCEDURE` or `HRMS/FUNCTIONS`. `USP_SaveHistory_MultiID` and `USP_SaveHistory_MultiFilter` are different objects.
- `UpdateStatusofDocument` and `GetHeaderFooterImages` are inline SQL, not procedures.
- The WebForms help-desk category methods in `SetupEmployeeSelfService.aspx.cs` are commented out. The live Helpdesk tab is the React screen.
- `EmployeeDAL.RemoveSelectedDocumentAndRecordNew` calls `SP_deleteEmpDocGeneratedDetailsNew`, and `GetEmpDocGeneratedHistoryDetails` calls `SP_GetEmpDocGeneratedHistoryDetails`. This page uses `SP_EmpDocGeneratedDetails_Delete` and `SP_GenerateDocument_HistoryGet` instead.
- `SP_ESS_CrossBUEmployeeAssignmentUserDefined` is used by `helpdeskDAL.GetActivityOwnertList`. The Helpdesk setup search on this screen calls `SearchEmployee`, which uses `SP_ESS_CrossBUEmployeeAssignment`.
- `SP_GetTemplateFields` also serves email, report, and offer-document field lists. This page only calls the `EMPLOYEELETTERS` branch.
- SystemModel-2 does not name this page, so the live path is the aspx, the voucher user control, and `CreateHelpDeskGroup`.

## Reference

Confidence is medium. The postback and API call chain was read from the page, the voucher user control, the React Helpdesk screen, and the DAL methods they call. The letter-field procedure is large, the template list and template save do not use the same table, and the support-contact delete parameter does not match the procedure declaration.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/MasterSetup/SetupEmployeeSelfService.aspx` and `.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/MasterSetup/SetupEmployeeVoucher.ascx.cs`
- `HRMS.Web/HRMS.Web/HRM/CustomControls/SearchBoxCommonMethods.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js` and `Areas/EmployeeSelfService/Components/CreateHelpDeskGroup.js`
- `HRMS.Shared/HRMS.DataAccessLayer/EmployeeSelfService/VoucherDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Employee/EmployeeDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Employee/EmployeeBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/SetupMasterDBHelper.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/HelpdeskRoutes.js` and `Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/helpdeskBLL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/helpdeskDAL.js`
- `docs/SystemModels/SystemModel-2/` has no page for this screen

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` for the table blurbs cited above. No `llm-wiki/domain` page covers this setup.
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/` scripts named in the procedure table
- `HRMS-DATABASE/HRMS/TABLES/` for `TvoucherTypeMaster`, `TVoucher`, `TVoucherAmount`, `TVoucherBaseLocations`, `TEmployeeBenefitVoucher`, `TEmpLetterDocumentTemplates`, `TDocumentTemplates`, `TEmployeeDocumentGeneratedDetails`, `TEmpSupportContact`, `THelpDeskGroup`, `THelpDeskGroup_Category`, `THelpDeskGroup_Category_Lkp`, `THelpDeskGroup_Category_Activity`
- `HRMS-DATABASE/HRMS/DDL/102512_TEmployeeMergedDocumentGeneratedDetails.sql`
