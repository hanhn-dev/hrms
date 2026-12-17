---
confidence: medium
last-analyzed: 2026-12-16
menu: My Details
---

# My Details

## Overview

An employee wants their HR profile to stay current. They open **My Details** (left-nav menu id 5) and land on `PersonalInformation.aspx`, which hosts the React SPA `MyDetails_React` in `#my-details-root`. They see a summary (name follows the configured display format), then section cards for personal, contact, family, nominee, bank, passport, employment, and the rest. A pencil appears only on sections their role, or a per-employee override, marks editable. They change a field and save.

If the employer has mapped a workflow to page title `EmploymentTypeChange` **and** the person saving is treated as the employee themselves, the change does not hit `TEmployee` yet. It becomes a pending change request. The manager sees **My Details Update Approval** on Notifications (`RPI_MyDetailsApprovals`) and opens `MyDetailsApproval.aspx` to approve or reject. Approve writes the queued old/new values into the real employee tables; reject closes the request. If no such workflow is mapped, or the updater is not the employee id the procedure compares, the same save writes the satellite `TEmployee*` row immediately and the snackbar says updated, not sent for approval. A waiting save leaves the section cache in place, so a successful response does not mean the value on screen has changed.

Managers and HR also use this page to open someone else's profile (`?Id=` encrypted, or from Direct/Indirect Reportees / All Employees). Admin, HR, or a manager may edit an **inactive** employee the same way (bank details for full and final, for example). There is no extra approval setting for that. Background verification is shown for other people, not for self. History groups past and future-dated official changes. Documents upload to disk plus `SP_EMPMD_AddEmpAttachment`. A Digital ID card flyout and a profile-completion banner sit on the same page when the employee is looking at themselves.

**Who's involved:**

- **Employee** — views and (where `IsEditable = Y`) edits their own profile; may wait for approval; may be asked to confirm a complete profile.
- **Reporting manager / approver** — acts on `EmploymentTypeChange` rows in `TRequestWorkflows`.
- **HR / admin** — opens other people, including inactive employees, and typically applies changes immediately; configures fields (**Admin Configuration → My Details Field Config**, menu 1154) and tab permissions. Those admin screens are not this menu item.

SystemModel-2 names this SPA as the live profile surface (`domain/contexts/hr-core.md`, `data/schemas/employee-dynamic-field-engine.md`, `domain/contexts/profile-completion.md`). There is no `llm-wiki/domain` lifecycle page for My Details. `llm-wiki/domain/employee-lifecycle.md` covers active employment and satellite `TEmployee*` tables; `llm-wiki/domain/approval-workflow.md` covers the generic engine. My Details **queues** on `TRequestWorkflows` with `RequestType = EmploymentTypeChange` but **approves** via `Sp_ApproveRejectMyDetailsReview`, not `SP_ApproveWorkFlowRequest`. Table one-liners live in `llm-wiki/reference/tables/hrms.md`.

## Workflow

```mermaid
flowchart TD
  Nav["Left nav My Details menu 5"] --> ASPX["PersonalInformation.aspx"]
  ASPX --> SPA["MyDetails_React"]
  SPA -->|"mount section"| Get["GET /api/employees/id/section"]
  Get --> GetORM["getEmployeeDetailsBySection"]
  GetORM --> GetSP["SP_MyDetails_GetEmployeeDetailsForGivenFields"]
  GetSP --> Fields[("TEmployeeDetail_Fields plus TEmployee star")]
  SPA -->|"Save"| Put["PUT /api/employees/id/section"]
  Put --> Proc["processMyDetailsUpdate"]
  Proc --> Tpl["Usp_Mydetails_Enhanced_Process_Template"]
  Tpl --> Child["section child SP"]
  Child -->|"self and EmploymentTypeChange workflow"| CR[("TMyDetailsChangeRequests")]
  CR --> RW[("TRequestWorkflows ApproveStatus P")]
  Child -->|"no workflow or updater is not the employee"| Live[("TEmployee star write now")]
  Proc --> Gap["refreshPendingItems"]
  Notif["Notifications RPI_MyDetailsApprovals"] --> Appr["MyDetailsApproval.aspx"]
  Appr --> Pend["GET /api/dashBoard/getPendingMyDetailsApprovals"]
  Pend --> PendSP["SP_GetChangeRequestDetails"]
  Appr --> Dec["POST /api/dashBoard/approveRejectMyDetailsApproval"]
  Dec --> Rev["Sp_ApproveRejectMyDetailsReview"]
  Rev -->|"Approve"| Apply[("domain tables plus IsApproved 1")]
  Rev -->|"Reject"| Close[("TRequestWorkflows ApproveStatus R")]
```

`EmploymentTypeChange` is the historical workflow page title for **any** queued My Details field change, not only employment-type. Current Employment and Skills/Domain apply immediately (no `TMyDetailsChangeRequests` on that path). Documents, profile picture, access-control, and saved filters skip the template SP. After a successful template save, Node refreshes profile-completion gaps for the editor and the subject; a refresh failure does not fail the save.

## Request journey

The employee request that creates work for someone else is **Save on their own profile** when an `EmploymentTypeChange` workflow is mapped. HR saving someone else's profile is the same screen but a different terminal state (immediate write). Approve/reject is a second request started by the manager.

```mermaid
sequenceDiagram
  autonumber
  actor Employee
  participant UI as PersonalInformation.aspx
  participant App as Core API
  participant SP as Stored procedure
  participant DB as HRMS_PROD

  Note over Employee,DB: Start - employee opens My Details and edits a section
  Employee->>UI: open My Details
  UI->>App: GET /api/employees/id/personal-details
  App->>SP: SP_MyDetails_GetEmployeeDetailsForGivenFields
  SP->>DB: SELECT configured fields for that section
  DB-->>UI: section form
  Employee->>UI: change fields then Save
  UI->>App: PUT /api/employees/id/personal-details
  App->>SP: Usp_Mydetails_Enhanced_Process_Template
  SP->>SP: Usp_Mydetails_Enhanced_UpdateEmployeeDetails
  alt self-edit and EmploymentTypeChange workflow is mapped
    SP->>DB: INSERT TMyDetailsChangeRequests and details
    SP->>DB: INSERT TRequestWorkflows RequestType EmploymentTypeChange ApproveStatus P
    SP->>DB: INSERT TEmailNotification TemplateName EmploymentTypeChange
    Note over Employee,DB: End - snackbar sent for approval profile unchanged
  else no workflow or updater is not the employee
    SP->>DB: UPDATE TEmployee or satellite table now
    Note over Employee,DB: End - snackbar updated successfully
  end
  App->>SP: SP_ProfileCompletion_RefreshPendingItems
```

```mermaid
sequenceDiagram
  autonumber
  actor Approver
  participant UI as MyDetailsApproval.aspx
  participant App as Core API
  participant SP as Stored procedure
  participant DB as HRMS_PROD

  Note over Approver,DB: Start - approver opens a pending My Details change
  Approver->>UI: Notifications Approve Reject or dashboard link
  UI->>App: GET /api/dashBoard/getPendingMyDetailsApprovals
  App->>SP: SP_GetChangeRequestDetails
  SP->>DB: SELECT TMyDetailsChangeRequestDetails for that ChangeRequestId
  DB-->>UI: old vs new by section
  alt approver approves
    Approver->>UI: comments then Approve
    UI->>App: POST /api/dashBoard/approveRejectMyDetailsApproval
    App->>SP: Sp_ApproveRejectMyDetailsReview
    SP->>DB: apply queued values to TEmployee star
    SP->>DB: TMyDetailsChangeRequests.IsApproved = 1
    SP->>DB: TRequestWorkflows ApproveStatus C
    Note over Approver,DB: End - profile shows the new values
  else approver rejects
    Approver->>UI: comments then Reject
    UI->>App: POST /api/dashBoard/approveRejectMyDetailsApproval
    App->>SP: Sp_ApproveRejectMyDetailsReview
    SP->>DB: TRequestWorkflows ApproveStatus R
    Note over Approver,DB: End - profile unchanged request closed
  end
```

The Notifications grid (`SP_GetPendingmyDetailsReview`) aliases `ChangeRequestId AS EmployeeId`. The redirect query string `employeeID` is therefore the **change-request id**, which is what `SP_GetChangeRequestDetails` expects.

## Entry points

> SystemModel-2 lists `MyDetails_React` in scope and as the employee self-service profile (`domain/contexts/hr-core.md`, `architecture/decomposition/react-microfrontends.md`). It has no `behavior/workflows` page for this feature. Default layout is New Look (`localStorage.my-details-layout` unset means `"new"`). Classic `#old-details` is still in the aspx and the New Look switch can show it, but `LegacyProfileSectionEditingEnabled` is hardcoded `false`, so those sections render disabled and link into the SPA (`openNewMyDetailsSection`). Search Employee and Employee Management can open the same page with `?action=Update&Id=` (encrypted).

| UI page / route | Purpose |
|---|---|
| `/HRM/EmployeeInformation/PersonalInformation.aspx` | Left-nav **My Details** (menu 5). Hosts `#my-details-root` (React). Classic tabs under `#old-details` are disabled. Constant `URL_PERSONAL_INFO`. |
| `/HRM/DashBoard_React/MyDetailsApproval.aspx` | Approver review. Query `employeeID` is encrypted **ChangeRequestId**. `RouteConstants.MY_DETAILS_APPROVAL`. |
| `/Notifications.aspx` panel `RPI_MyDetailsApprovals` | Badge and grid of pending requests; **Approve / Reject** redirects to `MyDetailsApproval.aspx`. |

Adjacent, not this menu item: **Admin Configuration → My Details Field Config** (1154), Employee Information Configuration (name display), profile-completion settings (excluded `Employee_React`), Digital ID template design (`Employee_React`), and the access-control APIs that drive which tabs are visible/editable.

SPA top tabs (`MyDetails.tsx`): Profile Information, Direct Reportees, Indirect Reportees, All Employees, History, Asset Info. `ProfileCompletionHost` mounts on the same page for a self view. The summary can open a Digital ID card flyout.

Profile sections include Personal, Skill, Domain, Passport & Visa, Past Employment, Bank, Nomination, Nominee, Education, Family, Contact, Emergency Contact, Certification, Employment, Additional Info, Documents, Background Verification (others only). Section ids (`ORM/Constants.js`): Personal 1, Skill 2, Domain 3, Passport 4, Visa 5, Past Employment 6, Bank 7, Nomination 8, Education 9, Family 10, Contact 11, Emergency Contact 12, Certification 13, Current Employment 14, Additional Info 15, Documents 16, Nominee 17.

## Code → database call chain

Live saves go Node → `processMyDetailsUpdate` → `Usp_Mydetails_Enhanced_Process_Template`. There is no C# BLL on that path. Classic `#old-details` still contains `MyDetailsBLL` / `MyDetailsDAL` (Enterprise Library) and the `SP_EMPMD_*` family, but section editing is switched off in code-behind and is omitted from the rows below except as a gap.

| Entry point | DAL / BLL / service (`file:line`) | Stored procedure |
|---|---|---|
| Section GET (personal, skill, domain, passport, visa, past employment, bank, nomination, education, family, contact, emergency, certification, employment, additional-Info) | `getEmployeeDetailsBySection` (`ORM/Data/getEmployeeDetailsBySection.js:63`) via each `*/Service.js` | `SP_MyDetails_GetEmployeeDetailsForGivenFields` |
| Section PUT (same set, plus nominee) | `processMyDetailsUpdate` (`Utils/ProcessMyDetailsUpdate.js:513`) via each `*/Controller.js` `Put` | `Usp_Mydetails_Enhanced_Process_Template` → child SP by `TEmployeeDetail_Section.SECTION` |
| Personal details PUT with image | `uploadPersonalDetailsImage` (`PersonalDetails/UploadPersonalDetailsImage.js:71`) after a successful template PUT | `Usp_Mydetails_Enhanced_UpdateProfilePicture` |
| Inline field validation POST | `validateField` (`Validation/Service.js`) | none (FieldRepository + FieldValidator) |
| GET `/api/lookup/my-details-fields` | `MyDetailsFieldsQueryHandler.js` | none (Sequelize on `TEmployeeDetail_Fields`) |
| GET nomination-family | `getNominationFamilyData` (`ORM/Data/getNominationFamilyData.js:13`) | `SP_Mydetails_Enhanced_Getfamilyfornomination` |
| GET nominee-details | `getNomineeDetails` (`ORM/Data/getNomineeDetails.js:11`) | `SP_Mydetails_GetNomineeDetails` |
| DELETE nominee-details/:nomineeId | `NomineeDetails/Controller.js` `Delete` → `processMyDetailsUpdate` | `Usp_Mydetails_Enhanced_Process_Template` (section 17, action delete) |
| GET family-members-for-nomination | `FamilyDetails/Service.js` `getFamilyMembersForNomination` | `SP_MyDetails_GetEmployeeDetailsForGivenFields` then in-memory filter |
| GET document-categories | `getDocumentCategories` (`ORM/Data/getDocumentCategories.js:35`) | `SP_GetAttachmentCategory` |
| GET/POST documents | `getDocumentsList` (`ORM/Data/getDocumentsList.js:30`); `addEmployeeAttachment` (`ORM/Data/addEmployeeAttachment.js:21`) | `SP_EMPMD_GetEmpAttachment`, `SP_Get_EmpBulkUploadFile`, `SP_Get_MyDetails_EmpBulkUploadFile` / `SP_EMPMD_AddEmpAttachment` |
| DELETE documents/:attachmentId | `deleteEmployeeAttachment` (`ORM/Data/deleteEmployeeAttachment.js:41`) | `SP_EMPMD_DelEmpAttachment` |
| GET background-verification | `getBackgroundVerification` (`ORM/Data/getBackgroundVerification.js:12`) | `SP_BGV_GetEmployeeBGVDetails` |
| GET employee-summary | `getEmployeeSummary` (`ORM/Data/getEmployeeSummary.js:22`) | `Usp_Mydetails_Enhanced_EmployeeSummary` |
| GET history-changes | `getHistoryChanges` (`ORM/Data/getHistoryChanges.js:34`) | `SP_Mydetails_Enhanced_GetEmpHistoryDetails` |
| DELETE history-changes/:futureTransID | `deleteFutureChange` (`ORM/Data/deleteFutureChange.js:13`) | `Sp_EMPMD_DelEmpfutureinfo` |
| GET pending-approval-items / counts / details | `getPendingApprovalItems` (`ORM/Data/getPendingApprovalItems.js:13`) plus history | `SP_Mydetails_Enhanced_GetEmpPendingApprovalItems` and `SP_Mydetails_Enhanced_GetEmpHistoryDetails` |
| GET reportees / count | `getReportees` / `getReporteesCount` (`ORM/Data/getReportees.js:24`, `getReporteesCount.js:18`) | `Sp_CM_Mydetails_DirectIndirectReports` / `_Count` |
| GET/POST team-members | `TeamMembers/Service.js` `getMergedTeamMembers` | raw SQL `getReporteesRaw.sql` (not a named My Details SP) |
| GET/POST/PUT/DELETE team-members saved-filters | `teamMemberSavedFilters.js:12`, `:145`, `:233` | `Sp_Mydetails_Enhanced_Getfilters`, `Sp_Mydetails_Enhanced_Advancedfilters_Upsert`, `Sp_Mydetails_Enhanced_Advancedfilters_Delete` |
| GET bank-details/validate-ifsc | `BankDetails/Service.js` `validateIfsc` (npm `ifsc`); unknown codes saved with `USP_SaveBank` / `USP_SaveBankBranch` (`BankDetails/Service.js:51`) | `USP_SaveBank`, `USP_SaveBankBranch` on master insert only |
| GET/POST access-control | `ORM/Data/accessControl.js:13`, `:31`, `:90` | `Sp_Mydetails_Tabs_Modules`, `SP_GetRoleOrEmployeePermissions`, `Sp_MydetailsRolebasedPermission` |
| Profile-completion refresh after save | `ProcessMyDetailsUpdate.js:546` → `ProfileCompletion/evaluator.js` | `SP_ProfileCompletion_RefreshPendingItems` |
| Digital ID card on the summary | `Features/DigitalIdCard/routes/card.js:28` | `SP_DigitalIdCardTemplate_ResolveForEmployee`, `SP_DigitalIdCard_GetFieldValues` |
| Approver load | `dashBoardDAL.GetPendingMyDetailsApprovals` (`dashBoardDAL.js:1389`) | `SP_GetChangeRequestDetails` |
| Approver decide | `dashBoardDAL.ApproveRejectMyDetailsApproval` (`dashBoardDAL.js:1766`) | `Sp_ApproveRejectMyDetailsReview` |
| Notifications grid (WebForms) | `AddCandidateDAL.GetPendingMyDetailsReview` | `SP_GetPendingmyDetailsReview` |

Template dispatch (`Usp_Mydetails_Enhanced_Process_Template.sql`). `@UpdatedBy` is set from `@LoginId` (`:107`), and Node passes the route `:employeeId` as that first argument (`ProcessMyDetailsUpdate.js:501`).

| `TEmployeeDetail_Section.SECTION` | Child procedure |
|---|---|
| Personal Details | `Usp_Mydetails_Enhanced_UpdateEmployeeDetails` |
| Skill Details | `Usp_Mydetails_Enhanced_ProcessEmployeesSkillsInformation` |
| Domain Details | `Usp_Mydetails_Enhanced_ProcessEmployeesDomainInformation` |
| Passport Details | `Usp_Mydetails_Enhanced_UpdateEmployeePassportInformation` |
| Visa Details | `Usp_Mydetails_Enhanced_UpdateEmployeeVisaInformation` |
| Past Employment Details | `Usp_Mydetails_Enhanced_ProcessEmployeesPastEmploymentInformation` |
| Bank Details | `Usp_Mydetails_Enhanced_ProcessEmployeesBankDetailInformation` |
| Education Details | `Usp_Mydetails_Enhanced_ProcessEmployeesEducationInformation` |
| Nomination Details | `Usp_Mydetails_Enhanced_ProcessEmployeesNominationInformation` |
| Nominee Details | `Usp_Mydetails_Enhanced_ProcessEmployeesNomineeInformation` |
| Family Details | `Usp_Mydetails_Enhanced_ProcessEmployeesFamilyInformation` |
| Contact Details | `Usp_Mydetails_Enhanced_ProcessEmployeesContactInformation` |
| Emergency Contact Details | `Usp_Mydetails_Enhanced_ProcessEmployeesEmergencyContactInformation` |
| Certification Details | `Usp_Mydetails_Enhanced_ProcessEmployeesCertificationInformation` |
| Current Employment Details | `Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails` |
| Additional Info | `Usp_Mydetails_Enhanced_UpdateAdditionalInfo` |

Leaf updates that own the queue-vs-immediate gate use `Count(WorkflowId) > 0 AND @empID = @updatedBy` (example: `SP_Mydetails_Enhanced_UpdateEmployeePersonalInformation.sql:424`).

## API endpoints

Feature routers mount at app root. My Details is under `/api/employees` (JWT `guards` plus `assertViewedEmployeeEmployerAccess` on `MyDetails/routes.js`). Lookup is under `/api/lookup`. Approval sits on the legacy `/api` dashboard router (`DashBoardRoutes.js` → `/dashBoard`). Profile completion is `/api/profile-completion`. Digital ID is `/api/digital-id-card`.

Shared section PUT body (middleware `validateRequest`): `employerId` (int, required), `countryId` (int, required), `data` (object or array, required), `ignoreValidation` (bool, optional). Path `employeeId` is required on every `/:employeeId/…` route.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/employees/:employeeId/personal-details` (and skill-details, domain-details, passport-details, visa-details, past-employment-details, bank-details, nomination-details, education-details, family-details, contact-details, emergency-contact-details, certification-details, employment-details, additional-Info, nominee-details) | path `employeeId` (int, required) | Load one section | each `*/Controller.js` `Get`; routes in `MyDetails/routes.js` |
| `PUT` | same paths as GET | path `employeeId`; body shared PUT; personal-details also multipart `profileImage` / `image` (optional) | Validate and save one section | each `*/Controller.js` `Put` |
| `DELETE` | `/api/employees/:employeeId/nominee-details/:nomineeId` | path `employeeId`, `nomineeId` (int, required) | Soft-delete a nominee through the template | `MyDetails/routes.js:622` |
| `POST` | `/api/employees/:employeeId/validation` | path `employeeId`; body `employerId`, `countryId`, `sectionId`, `fieldName`, `data` (all required) | Validate one field without persisting | `MyDetails/routes.js:300` |
| `GET` | `/api/lookup/my-details-fields` | query `employerId`, `countryId` (required), `sectionId` (optional) | Field metadata for the form | `MyDetailsFieldsQueryHandler.js` |
| `GET` | `/api/employees/:employeeId/nomination-family` | path `employeeId` | Family rows for nomination | `MyDetails/routes.js:371` |
| `GET` | `/api/employees/:employeeId/family-members-for-nomination` | path `employeeId` | Active family members for the nomination picker | `MyDetails/routes.js:668` |
| `GET` | `/api/employees/:employeeId/document-categories` | path `employeeId`; query `employerId` | Attachment categories | `MyDetails/routes.js:377` |
| `GET` | `/api/employees/:employeeId/documents` | path `employeeId`; query `categoryId` (optional) | Document list | `MyDetails/routes.js:445` |
| `POST` | `/api/employees/:employeeId/documents` | path `employeeId`; multipart `payload` JSON (required: `employerId`, `categories`/`files`) | Upload documents | `MyDetails/routes.js:445` |
| `DELETE` | `/api/employees/:employeeId/documents/:attachmentId` | path `employeeId`, `attachmentId`; body `updatedBy` (int, required) | Hard-delete one attachment | `MyDetails/routes.js:488` |
| `GET`/`HEAD` | `/api/employees/:employeeId/documents/file` | path `employeeId`; query `employerId`, `categoryId`, `fileName`; `download` optional. **Public** (no JWT guard) | Preview or download a file | `Employee/router.js:115` |
| `GET` | `/api/employees/:employeeId/bank-details/payroll-policy` | path `employeeId`; query `employerId` (required) | Whether multiple payroll accounts are allowed (`getCustomerSettings`) | `MyDetails/routes.js:520`, `BankDetails/Controller.js:119` |
| `GET` | `/api/employees/bank-details/validate-ifsc/:ifsc` | path `ifsc` (required) | Check an IFSC code | `MyDetails/routes.js:526` |
| `GET` | `/api/employees/:employeeId/background-verification` | path `employeeId` | BGV rows (read-only) | `MyDetails/routes.js:335` |
| `GET` | `/api/employees/:employeeId/employee-summary` | path `employeeId` | Header summary | `MyDetails/routes.js:810` |
| `GET` | `/api/employees/:employeeId/history-changes` | path `employeeId`; query `sections`, `pageNumber`, `pageSize`, `from`, `to`, `type`, `fields` (all optional) | History / future changes | `MyDetails/routes.js:780` |
| `DELETE` | `/api/employees/:employeeId/history-changes/:futureTransID` | path `employeeId`, `futureTransID` (required) | Delete a future-dated official change | `MyDetails/routes.js:786` |
| `GET` | `/api/employees/:employeeId/pending-approval-items` | path `employeeId` | Pending change rows | `MyDetails/routes.js:792` |
| `GET` | `/api/employees/:employeeId/pending-approval-counts` | path `employeeId` | Per-section badge counts | `MyDetails/routes.js:798` |
| `GET` | `/api/employees/:employeeId/pending-approval-details` | path `employeeId`; query section id | Lazy per-section pending diffs | `MyDetails/routes.js:804` |
| `GET` | `/api/employees/:employeeId/reportees` | path `employeeId`; query `type` (`all`/`direct`/`indirect`, default `all`), `isActive` (`Y`/`N`, optional), `employerId` (optional) | Reportee grids | `MyDetails/routes.js:712` |
| `GET` | `/api/employees/:employeeId/reportees/count` | same as reportees | Tab counts | `MyDetails/routes.js:774` |
| `GET` | `/api/employees/:employeeId/team-members` | path `employeeId`; query `type` (`all`/`active`/`inactive`, required), `employerId` (required), `filterJson`, `searchTerm`, `employmentNumbers`, `page`, `pageSize`, `sortColumn`, `sortDirection` (optional) | All Employees grid | `MyDetails/routes.js:816` |
| `POST` | `/api/employees/:employeeId/team-members/search` | path `employeeId`; body `type`, `employerId` (required); `filterJson`, `searchTerm`, `employmentNumbers`, paging and sort (optional) | Same grid when the employment-number list is too long for a query string | `MyDetails/routes.js:973` |
| `GET` | `/api/employees/:employeeId/team-members/ids` | path + `type`, `employerId` required; `filterJson`, `searchTerm` optional | Select-all ids | `MyDetails/routes.js:1027` |
| `GET` | `/api/employees/:employeeId/team-members/count` | path + `type`, `employerId` required | Tab count | `MyDetails/routes.js:1079` |
| `GET`/`POST` | `/api/employees/:employeeId/team-members/saved-filters` | GET query `employerId` required; POST body `employerId`, `name`, `scope` (`private`/`public`), `conditions` required | Saved advanced filters | `MyDetails/routes.js:1166` |
| `PUT`/`DELETE` | `/api/employees/:employeeId/team-members/saved-filters/:filterId` | path `filterId`; PUT body as POST; DELETE query `employerId` required | Update or delete a saved filter | `MyDetails/routes.js:1261` |
| `GET` | `/api/employees/access-control/modules` | none | Tab/module tree | `MyDetails/routes.js:76` |
| `GET`/`POST` | `/api/employees/access-control/permissions` | GET query `employerId` required, `roleId` XOR `employeeId`; POST body `employerId`, `modulePermissions` required, `roleId` XOR `employeeId` | Role/employee tab edit rights | `MyDetails/routes.js:169` |
| `GET` | `/api/profile-completion/asks/current` | query `employeeId` | Current profile-completion ask and gaps (banner on this page) | `ProfileCompletion/askRouter.js:7` |
| `POST` | `/api/profile-completion/asks/:askId/confirm` | path `askId`; body employee id | Employee confirms the profile | `ProfileCompletion/askRouter.js:9` |
| `GET` | `/api/digital-id-card/employees/:employeeId/card` | path `employeeId`; permission `card` | Resolve the employee's card template | `DigitalIdCard/routes/card.js:28` |
| `POST` | `/api/digital-id-card/employees/:employeeId/card/email` | path `employeeId`; multipart PDF `file` | Email the exported card | `DigitalIdCard/routes/card.js:62` |
| `GET` | `/api/dashBoard/getPendingMyDetailsApprovals` | query `employeeId` (int, required — actually **ChangeRequestId**) | Approver old/new grid | `DashBoardRoutes.js:80` |
| `POST` | `/api/dashBoard/approveRejectMyDetailsApproval` | body `employeeId`, `loggedInUser`, `employerId`, `requestType` (`EmploymentTypeChange`), `status`, `comments` | Approve or reject | `DashBoardRoutes.js:81` |

`NominationFamily/Controller.js` defines `Put` but `routes.js` only wires GET for `/nomination-family`. Profile-completion settings, ad-hoc start, and reports are the same router and are admin/report surfaces, not this menu.

## Stored procedures & tables involved

> Live reads go through **`SP_MyDetails_GetEmployeeDetailsForGivenFields`**, not `Usp_Mydetails_EnhancedcentralizedInformation` (that aggregator exists in the DB tree and is unused by this Node feature). Writes go through **`Usp_Mydetails_Enhanced_Process_Template`**. Approval is **`Sp_ApproveRejectMyDetailsReview`**, not `SP_ApproveWorkFlowRequest`. `TMyDetailChangesNotification` is a separate post-apply notify path (`SP_AddMyDetailsChanges`), not the pending-approval queue. `SP_ProfileCompletion_*` scripts are not in this database tree; the Node caller is.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TEmployee` / satellite `TEmployee*` | `HRMS-DATABASE/HRMS/TABLES/` | Profile of record. Immediate writes and approved CR apply land here. | `llm-wiki/domain/employee-lifecycle.md`, `llm-wiki/reference/tables/hrms.md` |
| `TEmployeeDetail_Section` / `TEmployeeDetail_Fields` | `HRMS-DATABASE/HRMS/TABLES/` | Section catalog and per-employer/country field config. Template field-count gate. | — |
| `TMyDetailsChangeRequests` | `HRMS-DATABASE/HRMS/TABLES/TMyDetailsChangeRequests.sql` | Pending self-edit header. No PK, no FK in the script. | `llm-wiki/reference/tables/hrms.md` |
| `TMyDetailsChangeRequestDetails` | `…/TMyDetailsChangeRequestDetails.sql` | Field-level old/new. Index on `ChangeRequestId`. No FK to header. | same |
| `TRequestWorkflows` | `HRMS-DATABASE/HRMS/TABLES/` | `RequestType = EmploymentTypeChange`, `RequestTransid = ChangeRequestId`, `ApproveStatus` P/C/R. | `llm-wiki/domain/approval-workflow.md` |
| `TMyDetailChangesNotification` | `…/TMyDetailChangesNotification.sql` | Post-change notify header. PK + FK `EmployeeId → TEmployee`. | `llm-wiki/reference/tables/hrms.md` |
| `TMyDetailsChangesNotificationDetails` | `…/TMyDetailsChangesNotificationDetails.sql` | Notify field deltas. FK to notification header. | same |
| `Mydetails_Enhanced_Advancedfilters` | `…/Mydetails_Enhanced_Advancedfilters.sql` | Saved All Employees filters. No PK, no FK. | — |
| `TEmailNotification` | `HRMS-DATABASE/HRMS/TABLES/` | Queued `EmploymentTypeChange` mail when a CR is inserted. | — |
| `Usp_Mydetails_Enhanced_Process_Template` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/` | Write dispatcher. Returns `IsSuccessful`, `IsWaitingForApproval`. | — |
| `SP_MyDetails_GetEmployeeDetailsForGivenFields` | same | Section GET. | — |
| `Usp_Mydetails_Enhanced_ProcessEmployeesNomineeInformation` | same | Nominee section child of the template. | — |
| `Sp_InsertMyDetailsUpdateRequests` | same | Shared CR + workflow + email insert helper. | — |
| `Sp_ApproveRejectMyDetailsReview` | same | Apply or close a CR. | — |
| `SP_GetChangeRequestDetails` | same | Approver UI payload. Parameter named `EmployeeId` is ChangeRequestId. | — |
| `SP_GetPendingmyDetailsReview` | same | Notifications grid for the manager. | — |
| `SP_Mydetails_Enhanced_GetEmpPendingApprovalItems` | same | Pending-approval badge source. | — |
| `SP_AddMyDetailsChanges` | same | Immediate-change notify rows (not the approval queue). | — |

## Table relationships

No `llm-wiki/domain` page has an `erDiagram` for these change-request tables. `approval-workflow.md` diagrams `TRequestWorkflows` against leave and attendance, not My Details. Declared FKs below come from each table's `CREATE TABLE`. `TMyDetailsChangeRequests`, `TMyDetailsChangeRequestDetails`, and `Mydetails_Enhanced_Advancedfilters` have none — those edges are the joins the live procedures use.

```mermaid
erDiagram
  TEmployee ||--o{ TMyDetailsChangeRequests : "EmployeeId (no FK declared)"
  TMyDetailsChangeRequests ||--o{ TMyDetailsChangeRequestDetails : "ChangeRequestId (no FK declared)"
  TMyDetailsChangeRequests ||--o{ TRequestWorkflows : "ChangeRequestId as RequestTransid EmploymentTypeChange (no FK declared)"
  TEmployee ||--o{ TMyDetailChangesNotification : "EmployeeId (FK declared)"
  TMyDetailChangesNotification ||--o{ TMyDetailsChangesNotificationDetails : "ChangeRequestID (FK declared)"
  TEmployee ||--o{ TEmployeeInfo : "EmployeeId"
  TEmployee ||--o{ TEmployeeContactDetails : "EmployeeId"
  TEmployeeDetail_Section ||--o{ TEmployeeDetail_Fields : "SectionId (config, not a CR)"
  TEmployee ||--o{ Mydetails_Enhanced_Advancedfilters : "CreatedBy (no FK declared)"
```

## Known gaps

- **No SystemModel-2 workflow page** and **no** `llm-wiki/domain` My Details lifecycle. The DB repo has no `llm-wiki/` tree; the pages cited here were read from the Backstage mirror. `approval-workflow.md` names `SP_ApproveWorkFlowRequest` as the central dispatcher; this feature does not call it.
- **Classic layout is still in the aspx and still switchable**, but `LegacyProfileSectionEditingEnabled` is `false` (`PersonalInformation.aspx.cs:9019`). Sections are disabled and deep-link into New Look. The compiled `MyDetailsBLL` / `SP_EMPMD_*` postback chain was not re-traced.
- **`Usp_Mydetails_EnhancedcentralizedInformation`** exists in the DB folder and is not on the live Node GET path.
- **`EmploymentTypeChange`** is the RequestType / workflow page title for queued My Details field edits. Current Employment and Skills/Domain process SPs apply immediately.
- **Notifications `employeeID` is ChangeRequestId.** `SP_GetPendingmyDetailsReview` selects `ChangeRequestId AS EmployeeId`; `SP_GetChangeRequestDetails` filters details by that id.
- **`TMyDetailsChangeRequests` DDL drift:** no PRIMARY KEY; procedures insert `RequestedDateUtc`, which is absent from the TABLE script.
- **Team members list** uses raw SQL (`getReporteesRaw.sql`), not `Sp_CM_Mydetails_DirectIndirectReports`. Direct/indirect reportees still call that SP.
- **`NominationFamily` PUT** is implemented in the controller but not mounted in `routes.js`.
- **Documents file GET** is on `publicEmployees` (no JWT guard).
- **`@UpdatedBy` is the route `:employeeId`**, not `req.EID`. The template sets `@UpdatedBy = @LoginId` from that argument, so an impersonated save whose JSON `ID` equals the route id looks like a self-edit to the leaf `@empID = @updatedBy` gate.
- **`SP_ProfileCompletion_*` SQL is not in the database tree.** Node calls `SP_ProfileCompletion_RefreshPendingItems` after a save; the ask/confirm routes are documented in SystemModel-2 only.
- **Access-control and Field Config** configure this page; they are Admin Configuration / Employee Management surfaces, not left-nav My Details children.
- **BGV** on this page is read-only (`SP_BGV_GetEmployeeBGVDetails`). Create/edit lives under Employee Management → Background Verification.
- **Digital ID template design** is `Employee_React`, not this menu. My Details only resolves and emails the employee's card.
- Not every child `Usp_Mydetails_Enhanced_ProcessEmployees*` body was read line-by-line. The queue-vs-immediate gate was confirmed on personal information (`:424`) and assumed for the other children that call `Sp_InsertMyDetailsUpdateRequests`.

## Reference

Confidence is **medium**: the host page, the disabled classic flag, Node `/api/employees` routers, `processMyDetailsUpdate` (inactive subjects, template call, profile-completion refresh), template dispatch including Nominee, the personal-information approval gate, and the approver dashboard SPs were read at `file:line`. Child process bodies other than personal information, and the profile-completion SQL, were not. There is no domain `erDiagram` to reuse. Relationships are declared FKs plus the joins those procedures use.

### SourceCode

- `docs/SystemModels/SystemModel-2/domain/contexts/hr-core.md` — My Details as employee self service; December 2026 inactive-employee edit and history
- `docs/SystemModels/SystemModel-2/data/schemas/employee-dynamic-field-engine.md` — section ids, the two procedures, `IsWaitingForApproval`, nominee and pending-approval routes
- `docs/SystemModels/SystemModel-2/domain/contexts/profile-completion.md` — ask banner on this page
- `docs/SystemModels/SystemModel-2/experience/surfaces/surfaces.md` — classic profile sections link to My Details
- `HRMS.Web/HRMS.Web/HRM/EmployeeInformation/PersonalInformation.aspx` (+ `.cs`, `DisableLegacyProfileSections`)
- `HRMS.Web/HRMS.Web/HRM/MyDetails_React/src/components/MyDetails.tsx`, `profileCompletion/ProfileCompletionHost.tsx`, `digital-id-card/`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/MyDetailsApproval.aspx`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/MyDetails/routes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/MyDetails/Utils/ProcessMyDetailsUpdate.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/router.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/ProfileCompletion/askRouter.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/DigitalIdCard/routes/card.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Constants.js`, `ORM/Data/getEmployeeDetailsBySection.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`, `Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.Shared/HRMS.DataAccessLayer/MyDetailsDAL/MyDetailsDAL.cs` (classic layout only)
- `HRMS.Shared/HRMS.BusinessLayer/MyDetails/MyDetailsBLL.cs` (classic layout only)

### TDG HRMS DB

- `llm-wiki` is not checked out under `d:\TDG HRMS DB`. Pages below were read from `apps/backstage/content/llm-wiki/` (the mirror).
- `llm-wiki/domain/employee-lifecycle.md` — active employment and satellite `TEmployee*` (does not document change requests)
- `llm-wiki/domain/approval-workflow.md` — generic `TRequestWorkflows` / `SP_ApproveWorkFlowRequest` (does not name `Sp_ApproveRejectMyDetailsReview`)
- `llm-wiki/domain/background-verification.md` — BGV lifecycle; this page only reads it
- `llm-wiki/reference/tables/hrms.md` — `TMyDetailsChangeRequests`, `TMyDetailsChangeRequestDetails`, `TMyDetailChangesNotification`, `TMyDetailsChangesNotificationDetails`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` — menu Value 5 My Details; 1154 Field Config
- `HRMS-DATABASE/HRMS/TABLES/TMyDetailsChangeRequests.sql`, `TMyDetailsChangeRequestDetails.sql`, `TMyDetailChangesNotification.sql`, `TMyDetailsChangesNotificationDetails.sql`, `Mydetails_Enhanced_Advancedfilters.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Usp_Mydetails_Enhanced_Process_Template.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Mydetails_Enhanced_UpdateEmployeePersonalInformation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_ApproveRejectMyDetailsReview.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetChangeRequestDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetPendingmyDetailsReview.sql`
