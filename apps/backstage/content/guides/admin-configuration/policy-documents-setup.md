---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Policy Documents Setup
---

# Policy Documents Setup

## Overview

An administrator opens **Admin Configuration → Policy Documents Setup** to publish a company policy as a PDF. They enter a policy name, a version, an optional description, and the acknowledgement sentence employees will read. They can require sign-off within a number of days, pick how firmly that sign-off is enforced, turn on a repeating reminder, allow download, and exclude one group so the policy does not cover them. The exclusion is one of employment type, grade, designation, or business unit. The labels on the page say the selected group is not covered for existing employees and is not auto-started for new joiners.

**Submit** stores a new policy as active and writes the PDF under that customer's policy folder. The procedure also keeps a history snapshot, turns each posted exclusion list into an exclusion rule, creates a pending assignment for each covered active employee, and queues an activation email for those employees. When WhatsApp is enabled for the employer, it also queues a WhatsApp row. **Update** changes a policy while someone still has a pending or overdue assignment. Switching Active and Inactive withdraws or restores those assignments and still writes the rest of the posted fields. Once no pending or overdue assignment remains, a content change with the same Active flag is refused, and the page says the record is already attested. **Delete** is only for an inactive policy. It keeps a history row and marks the policy deleted. Opening or downloading a row streams the PDF from disk.

Employee sign-off itself is **Self Attestation** (`SelfAttestation.aspx`), not this screen. This page still uses the single exclusion list. The multi-rule audience editor, sign-off download, and the daily assignment jobs are stored procedures with no caller in this page.

`docs/SystemModels/SystemModel-2` has no workflow or context page for this setup. `llm-wiki/reference/tables/hrms.md` has a one-line blurb for `TPolicyDocument` and leaves it with no referenced parent. There is no domain page for the policy-document lifecycle. The `llm-wiki` tree is not in the database repo; the blurb was read from the Backstage mirror.

## Workflow

```mermaid
flowchart TD
  Open["Admin opens Policy Documents Setup"] --> Log["Sp_InsertActivityLog"]
  Log --> First{"First load?"}
  First -->|"yes"| Audit["SP_InsertAuditTrail"]
  Audit --> Lookups["Designations, org XML, grades, employment types"]
  Lookups --> List["Sp_AdminPD_GetAllPolicyDoc"]
  List --> Grid["Grid of policies that are not deleted"]
  First -->|"no"| Action{"Which postback?"}
  Action -->|"Submit new"| Path["SP_AdminPD_GetEmailTempDocPath"]
  Path --> Check["Sp_AdminPD_GetAllPolicyDoc version check"]
  Check --> Ins["Sp_AdminPD_InsPolicyDoc"]
  Ins --> Dup{"Name and version already stored?"}
  Dup -->|"yes"| Fail["Return ErrorCode 1 and show unable to upload"]
  Dup -->|"no"| Saved["Insert TPolicyDocument and a history snapshot"]
  Saved --> Rules{"Exclusion lists posted?"}
  Rules -->|"yes"| Excl["Write legacy exclusion groups"]
  Rules -->|"no"| Assign{"Active and cover existing employees?"}
  Excl --> Assign
  Assign -->|"yes"| Rows["Sp_PD_CreateInitialAssignments"]
  Assign -->|"no"| File["Save the PDF, then rebind the grid"]
  Rows --> Queue["Queue email and maybe WhatsApp"]
  Queue --> File
  Action -->|"Update"| Upd["Sp_AdminPD_UpdPolicyDoc"]
  Upd --> Status{"Active flag changed?"}
  Status -->|"yes"| Flip["History, status, withdraw or reactivate, then the content update"]
  Status -->|"no"| Gate{"Any pending or overdue assignment?"}
  Gate -->|"yes"| Full["History, content update, rebuild exclusion groups, queue mail"]
  Gate -->|"no"| Blocked["ErrorCode 1 and the attested message"]
  Action -->|"Edit"| One["Sp_AdminPD_GetPolicyDoc"]
  Action -->|"Delete"| Del["SP_AdminPD_DeletePolicyDoc"]
  Del --> DelOk{"Policy is inactive?"}
  DelOk -->|"yes"| Soft["History plus IsDeleted"]
  DelOk -->|"no"| Keep["Active policy cannot be deleted"]
  Action -->|"Open or download"| Disk["Stream the PDF from DocumentPath"]
```

A new policy from this page is saved as active, and the coverage defaults leave existing employees, new joiners, and re-evaluation all on, so the insert creates assignments and queues notifications. The PDF is written after the insert procedure returns success. An update writes a replacement PDF before it calls the procedure.

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Policy Documents Setup
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin opens the page or posts an action
  Admin->>UI: Open the page or click Submit, Update, Edit, or Delete
  UI->>App: WebForms postback
  App->>SP: Sp_InsertActivityLog
  SP->>DB: Insert TActivityLog
  alt First load
    App->>SP: SP_InsertAuditTrail
    SP->>DB: Insert TAuditTrail
    App->>SP: Sp_AdminPMS_GetAllDesignationsForMapping
    SP->>DB: Read TTitle
    App->>SP: sp_GetOrganisationHierarchy
    SP->>DB: Read TOrganisationHierarchy and TOrgHierarchyDetails
    App->>SP: SP_AdminLM_GetAllGradeDet
    SP->>DB: Read TGrade
    App->>SP: SP_CM_GetEmploymentTypeList
    SP->>DB: Read TMEmploymentTypes and TEmploymentTypeClubWith
    App->>SP: Sp_AdminPD_GetAllPolicyDoc
    SP->>DB: Read policies, assignment counts, and call Fn_GetEmployeeName
  else Submit a new policy
    App->>SP: SP_AdminPD_GetEmailTempDocPath
    SP->>DB: Read TDocumentPaths for PolicyDocuments
    App->>SP: Sp_AdminPD_GetAllPolicyDoc
    SP->>DB: Read the list used to reject a duplicate name and version
    App->>SP: Sp_AdminPD_InsPolicyDoc
    SP->>DB: Insert TPolicyDocument and a history snapshot, or return ErrorCode 1
    opt Exclusion lists were posted
      SP->>DB: Insert TPolicyApplicabilityGroup and TPolicyApplicabilityCondition
    end
    opt Inserted, active, and existing employees are covered
      SP->>DB: Sp_PD_CreateInitialAssignments inserts TPolicyAssignment
    end
    opt Inserted and the policy is active
      SP->>DB: Insert TEmailNotification and maybe TWhatsAppNotification
    end
    Note over App,DB: When ErrorCode is 0 the PDF is saved under the template folder
    App->>SP: Sp_AdminPD_GetAllPolicyDoc
    SP->>DB: Rebind the grid
  else Update
    App->>SP: Sp_AdminPD_GetAllPolicyDoc
    SP->>DB: Read the list used to reject a duplicate name and version
    App->>SP: Sp_AdminPD_UpdPolicyDoc
    alt Active flag changed
      SP->>DB: Write history, flip status, withdraw or reactivate assignments
      SP->>DB: Continue into the content update and queue mail
    else Active flag unchanged and a pending or overdue assignment exists
      SP->>DB: Write history, update the policy, rebuild legacy exclusion groups
      opt Policy is active
        SP->>DB: Queue PolicyDocumentActivation for employees not already queued
      end
      opt Policy is inactive
        SP->>DB: Queue PolicyDocumentDeactivated for employees not already queued
      end
    else Active flag unchanged and no pending or overdue assignment
      SP->>DB: Return ErrorCode 1 and leave the policy unchanged
    end
    App->>SP: Sp_AdminPD_GetAllPolicyDoc
    SP->>DB: Rebind the grid
  else Edit one row
    App->>SP: Sp_AdminPD_GetPolicyDoc
    SP->>DB: Read TPolicyDocument and TDocumentAttestation
  else Delete an inactive policy
    App->>SP: SP_AdminPD_DeletePolicyDoc
    SP->>DB: Insert history and set IsDeleted when the policy is inactive
    App->>SP: Sp_AdminPD_GetAllPolicyDoc
    SP->>DB: Rebind the grid
  else Open or download the file
    App->>UI: Stream the PDF from the stored path
  end
  Note over Admin,DB: End - the grid matches the saved policy or the page shows the error
```

## Entry points

The live menu node is **Policy Documents Setup** under **Admin Configuration** (`MenuPage.POLICY_DOCUMENT_SETUP` = 64). `docs/SystemModels/SystemModel-2` does not name a second page for this item. Self Attestation is a different menu and is out of scope. No controller in SourceCode calls the newer applicability, assignment-job, or sign-off-export procedures.

| Entry | Purpose |
|---|---|
| `~/HRM/EmployeePolicy/PolicyDocumentsSetup.aspx` | Admin setup. Create, edit, delete, download, and export policy documents for the employer selected in the global-access control. |
| `~/HRM/EmployeePolicy/SelfAttestation.aspx` | Employee attestation. Not this menu item. |

Changing the global-access employer redirects back to the same setup URL.

## Code → database call chain

There is no policy Business Layer class. The page calls `PolicyDocDAL` directly. Designation and organisation lookups go through a BLL on the way to their DAL. Every database call uses Enterprise Library `GetStoredProcCommand`. Tab edit permission is read from session and does not call a procedure on this request. `PolicyDocumentProcess` has no fields for the multi-rule JSON, named employee overrides, business-day flag, or coverage flags, so those procedure parameters stay at their defaults.

| Entry | Method | Database |
|---|---|---|
| Every request, `PolicyDocumentsSetup.aspx.cs:39` | `CommonUtil.LogActivity` (`Common.cs:53`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivity` (`ActivityLog.cs:24`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog`. Activity type id is `ActivityDescription.PolicyDocumentSetup` = 320 (`Enums.cs:263`). |
| First load, `PolicyDocumentsSetup.aspx.cs:43` | `DBHelper.AuditTrail` (`DBHelper.cs:218`) | `SP_InsertAuditTrail`. |
| First load, `PolicyDocumentsSetup.aspx.cs:261` | `PerformanceManagementBLL.GetAllDesignationforMapping` (`PerformanceManagementBLL.cs:662`) → `PerformanceManagementDAL.GetAllDesignationforMapping` (`PerformanceManagementDAL.cs:1993`) | `Sp_AdminPMS_GetAllDesignationsForMapping`. |
| First load, `PolicyDocumentsSetup.aspx.cs:269` | `CommonBLL.GetOrgStructureXml` (`CommonBLL.cs:47`) → `CommonDAL.GetOrgStructureXml` (`CommonDAL.cs:504`) | `sp_GetOrganisationHierarchy`. |
| First load, `PolicyDocumentsSetup.aspx.cs:280` | `LeaveManagementDAL.GetAllGrades` (`LeaveManagementDAL.cs:236`) | `SP_AdminLM_GetAllGradeDet`. |
| First load, `PolicyDocumentsSetup.aspx.cs:285` | `EmployerDal.GetEmploymentTypeList` (`EmployerDAL.cs:93`) | `SP_CM_GetEmploymentTypeList`. |
| First load, rebind, and version check, `PolicyDocumentsSetup.aspx.cs:298`, `:512`, `:771` | `PolicyDocDAL.GetPolicyDocuments` (`PolicyDocDAL.cs:26`) | `Sp_AdminPD_GetAllPolicyDoc`. The grid `NeedDataSource` at `:170` calls the same method. |
| Submit, `PolicyDocumentsSetup.aspx.cs:65` | `PolicyDocDAL.GetTemplateDocumentPath` (`PolicyDocDAL.cs:12`) | `SP_AdminPD_GetEmailTempDocPath` with `DocumentType` `PolicyDocuments`. The folder is that path plus the customer's number. |
| Insert, `PolicyDocumentsSetup.aspx.cs:409` | `PolicyDocDAL.InsertPolicyDocument` (`PolicyDocDAL.cs:37`) | `Sp_AdminPD_InsPolicyDoc`. Success is `ErrorCode` `0` on the first result set. The PDF is saved only after that. When the row is active and `CovExisting` stays 1, the procedure calls `Sp_PD_CreateInitialAssignments`. |
| Update, `PolicyDocumentsSetup.aspx.cs:490` | `PolicyDocDAL.UpdatePolicyDocument` (`PolicyDocDAL.cs:80`) | `Sp_AdminPD_UpdPolicyDoc`. Success is `ErrorCode` `0` on the first result set. Any other code shows the attested message. A status change calls `Sp_PD_WithdrawAssignments` or `Sp_PD_ReactivateAssignments` and then continues into the content update. |
| Edit, `PolicyDocumentsSetup.aspx.cs:93` and `:816` | `PolicyDocDAL.GetPolicyDocumentDetails` (`PolicyDocDAL.cs:141`) | `Sp_AdminPD_GetPolicyDoc`. |
| Delete, `PolicyDocumentsSetup.aspx.cs:103` | `PolicyDocDAL.DeletePolicyDocument` (`PolicyDocDAL.cs:124`) | `SP_AdminPD_DeletePolicyDoc`. The page shows `ErrorMessage` from the first row. |
| Edit permission, `PolicyDocumentsSetup.aspx.cs:232` | `WebCommonTab.GetTabsByMenu` (`Web.Common.Tab.cs:59`) | No stored procedure. Uses the tab lists already in session. When the menu is not editable, Submit and Reset are hidden. |
| Open or download, `PolicyDocumentsSetup.aspx.cs:115` and `:125` | `openFileAttachment` (`PolicyDocumentsSetup.aspx.cs:1037`) | No stored procedure. Streams the file at `DocumentPath` when it exists on disk. |

`PolicyDocDAL.PendingAttestationNotification` (`PolicyDocDAL.cs:154`) calls `SP_AdminPD_MailToEmployees`. The only call from this page is commented out (`PolicyDocumentsSetup.aspx.cs:421`).

## API endpoints

This screen is a WebForms postback. It does not call HRMS Core API, and it has no page method or AJAX endpoint of its own. Grid export uses the rows already loaded in the grid.

| Postback | Handler | What is posted | Purpose | Source |
|---|---|---|---|---|
| First load and every postback | `Page_Load` | Session employee, selected employer | Activity log on every request. First load also writes the audit row and binds lookups and the grid. | `PolicyDocumentsSetup.aspx.cs:37` |
| Submit or Update | `btnSubmit_Click` | Policy name, description, acknowledgement, version, PDF, active flag, inactive reason, download, sign-off days, enforcement mode (`MANDATORY`, `REMINDER`, or `NONE`), reminder cadence (`Day`, `Alternate Day`, `Week`, `Alternate Week`), and one exclusion list | Insert when the button text is Submit. Update otherwise. Coverage, business-day, and rule-JSON parameters are not posted. | `PolicyDocumentsSetup.aspx.cs:58` |
| Reset | `btnReset_Click` | None | Clears the form. No procedure. | `PolicyDocumentsSetup.aspx.cs:84` |
| Edit | `btnGridEditOptions` | `DocumentId` in `CommandArgument` | Loads one policy into the form and switches the button to Update. | `PolicyDocumentsSetup.aspx.cs:89` |
| Delete | `btnDeleteRecord_Click` | `hdnDocumentId` | Soft-deletes that policy for the selected employer. | `PolicyDocumentsSetup.aspx.cs:97` |
| Open or download | `OpenAttachment_Click`, `btnAttachment_Click` | File path | Streams the PDF. Upload allows `pdf` only, max 5,000,000 bytes. | `PolicyDocumentsSetup.aspx.cs:115`, `:125`, `PolicyDocumentsSetup.aspx:118` |
| Export | `grdPolicyDocuments_ItemCommand` | Excel, PDF, or Word command | Exports the current grid. Hides the edit and delete columns. | `PolicyDocumentsSetup.aspx.cs:174` |
| Change employer | `ucGlobalAccessEmployer_GlobalAccessOrganizationSelectionChangeEvent` | Selected employer | Redirects to `~/HRM/EmployeePolicy/PolicyDocumentsSetup.aspx`. | `PolicyDocumentsSetup.aspx.cs:54`, `Constants.cs:617` |

The page does not set `RepeatForEvery`. That integer goes to the procedure as `0`. Reminder start is today and the reminder end is today plus the sign-off day count, using calendar `AddDays`, and only when the reminder box is checked. Assignment due dates use the procedure default `IsBusinessDays` = 1, so they are working days even though the reminder end date is a calendar date.

## Stored procedures & tables involved

Procedure names are the strings in `DBConstant.cs` and the literal `SP_AdminPD_DeletePolicyDoc` in `PolicyDocDAL`. `Sp_AdminPD_GetAllPolicyDoc` calls `Fn_GetEmployeeName` and `Fn_PD_GetApplicableEmployees`. Insert and update call the assignment procedures named below. `STRING_SPLIT` is a built-in. The list procedure returns applicability and assignment counts. The grid does not bind those columns.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `Sp_AdminPD_InsPolicyDoc` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPD_InsPolicyDoc.sql` | Inserts one policy, or returns `ErrorCode` 1 when the same name and version already exist for the employer, including a deleted row. Writes a history snapshot, builds legacy exclusion groups, creates initial assignments when active and `CovExisting` is 1, and queues activation mail for the audience from `Fn_PD_GetApplicableEmployees`. | `llm-wiki/reference/tables/hrms.md` (`TPolicyDocument`) |
| `Sp_PD_CreateInitialAssignments` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_PD_CreateInitialAssignments.sql` | One pending `TPolicyAssignment` per covered employee for the current version. Due date comes from `Fn_PD_BatchAddWorkingDays` when sign-off is on. Called by the insert procedure. | Not in the table catalog |
| `Sp_AdminPD_UpdPolicyDoc` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPD_UpdPolicyDoc.sql` | Status change writes history, withdraws or reactivates assignments, then falls through into the content update. A same-status content change is allowed only while a pending or overdue assignment exists. | `llm-wiki/reference/tables/hrms.md` (`TPolicyDocument`, `TDocumentAttestation`) |
| `Sp_PD_WithdrawAssignments` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_PD_WithdrawAssignments.sql` | Sets pending and overdue assignments to withdrawn. Signed rows stay. Called when the policy is turned inactive. | Not in the table catalog |
| `Sp_PD_ReactivateAssignments` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_PD_ReactivateAssignments.sql` | Restores unsigned assignments with a new due date when the stored `CovExisting` flag is 1. Called when the policy is turned active. | Not in the table catalog |
| `SP_AdminPD_DeletePolicyDoc` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminPD_DeletePolicyDoc.sql` | Refuses an active policy. Otherwise writes history and sets `IsDeleted`. | `llm-wiki/reference/tables/hrms.md` (`TPolicyDocument`) |
| `Sp_AdminPD_GetAllPolicyDoc` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPD_GetAllPolicyDoc.sql` | Grid list for one employer, excluding deleted rows. Also counts inclusion groups, exclusion groups, overrides, applicable employees, overdue rows, and pending rows. | `llm-wiki/reference/tables/hrms.md` (`TPolicyDocument`) |
| `Sp_AdminPD_GetPolicyDoc` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPD_GetPolicyDoc.sql` | One policy for the edit form. `IsPolicyAttested` is 1 when `TDocumentAttestation` has an attestation date. | `llm-wiki/reference/tables/hrms.md` (`TPolicyDocument`, `TDocumentAttestation`) |
| `Fn_PD_GetApplicableEmployees` | `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_PD_GetApplicableEmployees.sql` | Active employees of the policy's employer after individual overrides, exclusion groups, and inclusion groups. | Not in the table catalog |
| `Fn_PD_BatchAddWorkingDays` | `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_PD_BatchAddWorkingDays.sql` | Due dates for a batch of employees. Uses `UDT_PD_EmployeeStartDate`. | Not in the table catalog |
| `SP_AdminPD_GetEmailTempDocPath` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminPD_GetEmailTempDocPath.sql` | Root folder for the uploaded PDF. | `llm-wiki/reference/tables/hrms.md` (`TDocumentPaths`) |
| `SP_InsertAuditTrail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertAuditTrail.sql` | One page-access row on first load. | `llm-wiki/reference/tables/hrms.md` (`TAuditTrail`) |
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | One activity row on every request. Looks up the role from `TUsers`, `TUserEmployee`, and `TRoles`. | `llm-wiki/reference/tables/hrms.md` (`TActivityLog`) |
| `Sp_AdminPMS_GetAllDesignationsForMapping` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPMS_GetAllDesignationsForMapping.sql` | Active titles for the exclusion list. | `llm-wiki/reference/tables/hrms.md` (`TTitle`) |
| `sp_GetOrganisationHierarchy` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetOrganisationHierarchy.sql` | Organisation XML for the business-unit tree. | `llm-wiki/reference/tables/hrms.md` (`TOrganisationHierarchy`, `TOrgHierarchyDetails`) |
| `SP_AdminLM_GetAllGradeDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_GetAllGradeDet.sql` | Active grades for the exclusion list. | `llm-wiki/reference/tables/hrms.md` (`TGrade`) |
| `SP_CM_GetEmploymentTypeList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetEmploymentTypeList.sql` | Active employment types for the exclusion list. | `llm-wiki/reference/tables/hrms.md` (`TMEmploymentTypes`, `TEmploymentTypeClubWith`) |
| `Fn_GetEmployeeName` | `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName.sql` | Display name of the uploader on the grid. Called by the list procedure. | `llm-wiki/reference/tables/hrms.md` (`TEmployee`) |
| `TPolicyDocument` | `HRMS-DATABASE/HRMS/TABLES/TPolicyDocument.sql` | Policy header. Later columns are added by the DDL scripts in Reference, including applicability mode, coverage flags, and business-day fields. | `llm-wiki/reference/tables/hrms.md` |
| `TPolicyDocument_History` | `HRMS-DATABASE/HRMS/TABLES/TPolicyDocument_History.sql` | Snapshot written on insert, update, and delete. | Not listed in `llm-wiki/reference/tables/hrms.md` |
| `TPolicyApplicabilityGroup` | `HRMS-DATABASE/HRMS/TABLES/TPolicyApplicabilityGroup.sql` | Inclusion or exclusion group for one policy. This page writes exclusion groups with `CreatedBy` `-2`. | Not listed in `llm-wiki/reference/tables/hrms.md` |
| `TPolicyApplicabilityCondition` | `HRMS-DATABASE/HRMS/TABLES/TPolicyApplicabilityCondition.sql` | One selected value inside a group. Legacy rows use attribute 7 employment type, 3 business unit, 8 grade, or 5 designation. | Not listed in `llm-wiki/reference/tables/hrms.md` |
| `TPolicyAssignment` | `HRMS-DATABASE/HRMS/TABLES/TPolicyAssignment.sql` | One row per employee per policy version. Status 1 pending, 2 overdue, 3 signed, 4 withdrawn, 5 not applicable. | Not listed in `llm-wiki/reference/tables/hrms.md` |
| `TDocumentAttestation` | `HRMS-DATABASE/HRMS/TABLES/TDocumentAttestation.sql` | Attestation rows. The edit form uses an attestation date to lock fields. The update procedure does not. | `llm-wiki/reference/tables/hrms.md` |
| `TEmailNotification` | `HRMS-DATABASE/HRMS/TABLES/TEmailNotification.sql` | Pending `PolicyDocumentActivation` or `PolicyDocumentDeactivated` mail. | `llm-wiki/reference/tables/hrms.md` |
| `TWhatsAppNotification` | `HRMS-DATABASE/HRMS/TABLES/TWhatsAppNotification.sql` | Pending `PolicyPublish` or `PolicySignOffRequired` rows. | Mentioned in `llm-wiki/domain/employee-lifecycle.md`. No table blurb. |
| `TDocumentPaths` | `HRMS-DATABASE/HRMS/TABLES/TDocumentPaths.sql` | Folder root for document type `PolicyDocuments`. | `llm-wiki/reference/tables/hrms.md` |
| `TEmployee`, `TEmployeeInfo` | `HRMS-DATABASE/HRMS/TABLES/TEmployee.sql`, `TEmployeeInfo.sql` | Covered employees, and the uploader's employment number. | `llm-wiki/reference/tables/hrms.md` |
| `UDT_PD_EmployeeStartDate` | `HRMS-DATABASE/HRMS/UDT/UDT_PD_EmployeeStartDate.sql` | Employee id and start date passed into the batch due-date function. | Not listed in `llm-wiki/reference/tables/hrms.md` |
| `[MSG-MESH].dbo.MessagingClientConfig` | Not in this repo | Read to decide whether WhatsApp rows are queued. | No wiki page |

## Table relationships

`llm-wiki/reference/tables/hrms.md` lists `TPolicyDocument` with no referenced parent. The diagram uses the `CREATE TABLE` scripts. A join this page or its procedures use is shown as a foreign key only when that script declares one. Other joins are labeled as not declared.

```mermaid
erDiagram
  TEmployeeInfo }o--|| TEmployee : "EmployeeId FK"
  TEmployeeInfo }o--|| TEmployerDetails : "EmployerID FK"
  TEmployeeInfo }o--|| TMEmploymentTypes : "EmploymentTypeID FK"
  TEmailNotification }o--|| TEmployee : "RequestOwnerEmployeeID FK"
  TPolicyDocument ||--o{ TPolicyApplicabilityGroup : "DocumentId FK"
  TPolicyApplicabilityGroup ||--o{ TPolicyApplicabilityCondition : "GroupId FK"
  TPolicyDocument ||--o{ TPolicyAssignment : "DocumentId FK"
  TPolicyDocument ||--o{ TPolicyApplicabilityOverride : "DocumentId FK"
  TPolicyDocument ||--o{ TPolicyDocument_History : "DocumentId no FK declared"
  TPolicyDocument ||--o{ TDocumentAttestation : "Documentid no FK declared"
  TPolicyDocument ||--o{ TEmailNotification : "TransId no FK declared"
  TPolicyDocument ||--o{ TWhatsAppNotification : "TransId no FK declared"
  TEmployee ||--o{ TPolicyAssignment : "EmployeeId no FK declared"
  TEmployeeInfo }o..o| TGrade : "Grade no FK declared"
  TEmployeeInfo }o..o| TTitle : "DesignationId no FK declared"
  TEmployeeInfo }o..o| TOrgHierarchyDetails : "BusinessUnitId no FK declared"
  TMEmploymentTypes ||--o{ TEmploymentTypeClubWith : "EmploymentTypeId no FK declared"
  TOrganisationHierarchy }o..o| TOrgHierarchyDetails : "Employerid no FK declared"
  TDocumentPaths }o..o| TPolicyDocument : "DocumentType no FK declared"
```

`TEmployeeInfo.Title` does reference `TTitle.ID`. This page does not use that column. The exclusion list stores `TTitle.ID` and the audience function compares it with `TEmployeeInfo.DesignationId`, which has no foreign key. `TPolicyDocument.EnforcementMode` has check constraint `CK_TPolicyDocument_EnforcementMode` (`NULL`, `MANDATORY`, `REMINDER`, or `NONE`). Coverage has check constraint `CK_TPolicyDocument_CoverageAtLeastOne`. Those are not foreign keys. `TPolicyAssignment.EmployeeId` and `TPolicyApplicabilityOverride.EmployeeId` have no foreign key. The baseline `TPolicyDocument` and `TDocumentAttestation` scripts declare neither a primary key nor a foreign key. The child-table scripts still declare a foreign key to `TPolicyDocument.DocumentId`, which SQL Server accepts only when that column is a primary or unique key. No script in `HRMS-DATABASE` was found that adds that key.

## Known gaps

- **No SystemModel-2 page.** Nothing under `docs/SystemModels/SystemModel-2` names `PolicyDocumentsSetup`. The call chain is from the WebForms page and the DAL.
- **Self Attestation is a different page.** Employee sign-off, `SP_InsertDocumentAttestation`, and `Sp_GetDocumentAttestation` are not this menu item.
- **The form and the update gate use different attestation signals.** Edit locks fields when `TDocumentAttestation` has an attestation date. `Sp_AdminPD_UpdPolicyDoc` refuses a same-status content change only when `TPolicyAssignment` has no pending or overdue row. A policy with no assignment rows is refused with the attested message even when nobody has attested. A policy that still has a pending assignment can be updated even after someone has an attestation date. Status, acknowledgement, and sign-off days stay enabled on the locked form.
- **A status change does not stop at the status update.** After the history and withdraw or reactivate work, `Sp_AdminPD_UpdPolicyDoc` has no `RETURN`. It continues into the content update and can return two result sets. The DAL reads only the first, which is `ErrorCode` 0.
- **This page does not call the new audience or export API.** `Sp_AdminPD_SaveApplicability` runs from insert and update only when the JSON or employee-id parameters are supplied. This page never supplies them. `Sp_AdminPD_GetApplicability`, `Sp_AdminPD_GetApplicabilityEmployees`, `USP_PolicyDoc_AllUpdates`, `USP_PolicyDoc_AttributeValues`, `USP_PolicyDoc_AudiencePreview`, and `USP_PolicyDoc_AudienceEmployees` have no caller in SourceCode. The same is true of `Sp_PDExport_CreateRequest`, `Sp_PDExport_GetEligiblePolicies`, `Sp_PDExport_GetSummary`, `Sp_PDExport_GetRecordSet`, `Sp_PDExport_GetDownloads`, `Sp_PDExport_LogDownload`, and `Sp_PDExport_UpdateJobStatus`, and of `TPolicyExportRequest`, `TPolicyExportJob`, and `TPolicyExportDownloadLog`.
- **Assignment jobs are not scheduled in this repo.** `Sp_PD_AssignNewJoiners`, `Sp_PD_MarkOverdueAssignments`, and `Sp_PD_ReevaluateAssignments` describe daily or nightly runs. No script under `HRMS-DATABASE/HRMS/SQL_JOB` calls them, and no C# caller was found. This page's insert still creates the initial assignments, and a status change still withdraws or reactivates them.
- **Reminder mail procedure is not called.** `SP_AdminPD_MailToEmployees` is implemented and `PolicyDocDAL.PendingAttestationNotification` wraps it. The setup page's call is commented out.
- **Older procedure names are not this page.** `Sp_InsertPolicyDocument`, `Sp_UpdatePolicyDocument`, `Sp_GetPolicyDocument`, and `Sp_GetAllPolicyDocument` sit beside the `Sp_AdminPD_*` procedures the DAL calls.
- **Baseline `TPolicyDocument.sql` is behind the procedures.** It stops at `ModifiedDate` and declares no primary key. Later scripts add download, sign-off, deleted, deactivation, exclusion ids, enforcement mode, acknowledgement, applicability mode, coverage, and business-day columns. The procedures also read `IsReminderNotification`, `StartDate`, `RepeatForEvery`, `RepeatFor`, `EndDate`, and `NextRunDate`.
- **Delete history is a shorter column list.** Insert and update copy `AcknStatement` and the coverage columns into `TPolicyDocument_History`. Delete does not.
- **Duplicate check and the grid disagree about deleted rows.** The page rejects a duplicate from `Sp_AdminPD_GetAllPolicyDoc`, which hides `IsDeleted = 1`. `Sp_AdminPD_InsPolicyDoc` counts every `TPolicyDocument` row with that name, version, and employer, including deleted rows. Both failures show the same "unable to upload" message. `ErrorCode` 2, the coverage message, is not reachable from this page because the three coverage flags default to 1.
- **The PDF is saved after the insert and before the update.** A failed file write on insert leaves the database row. A failed update after `SaveAs` leaves the new file in place.
- **Two day counts.** The sign-off label says working days. Reminder `EndDate` is `DateTime.Today.AddDays` of the sign-off count. Assignment due dates use `IsBusinessDays` default 1 and `Fn_PD_BatchAddWorkingDays`. `RepeatForEvery` is never set on the page, and the procedure's next-run calculation is commented out. `NextRunDate` is `@StartDate`.
- **WhatsApp config is outside this database.** The insert and update procedures read `[MSG-MESH].dbo.MessagingClientConfig`. That database is not in `HRMS-DATABASE`, and no foreign key to it is declared.
- **New policy tables have no wiki blurbs.** `TPolicyDocument_History`, the applicability tables, `TPolicyAssignment`, and the export tables are absent from `llm-wiki/reference/tables/hrms.md`. `TWhatsAppNotification` is named in `llm-wiki/domain/employee-lifecycle.md` and is absent from the table catalog.

## Reference

Confidence is high for the live setup page, `PolicyDocDAL`, the lookup methods, and each procedure those calls execute. The uncalled audience, job, and export procedures were read from their headers and table scripts and are listed under Known gaps rather than treated as part of this screen. Relationships are only the foreign keys declared on those tables. `d:\TDG HRMS DB\llm-wiki` is not present; catalog citations are the Backstage mirror.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/EmployeePolicy/PolicyDocumentsSetup.aspx`
- `HRMS.Web/HRMS.Web/HRM/EmployeePolicy/PolicyDocumentsSetup.aspx.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/PolicyDocDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataContract/PolicyDoc/PolicyDocumentProcess.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`PolicyDocumentSetup` 320, `POLICY_DOCUMENT_SETUP` 64)
- `HRMS.Shared/HRMS.DataContract/Common/Constants.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/ActivityLog/ActivityLog.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.BusinessLayer/ConfirmationAndPerformance/PerformanceManagementBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/ConfirmationAndPerformance/PerformanceManagementDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/CommonBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/CommonDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/LeaveAttendanceARWFH/LeaveManagementDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Employer/EmployerDAL.cs`
- `HRMS.Web/HRMS.Web/Common/Web.Common.Tab.cs`
- `docs/SystemModels/SystemModel-2` has no page for this screen

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPD_InsPolicyDoc.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPD_UpdPolicyDoc.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminPD_DeletePolicyDoc.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPD_GetAllPolicyDoc.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPD_GetPolicyDoc.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_PD_CreateInitialAssignments.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_PD_WithdrawAssignments.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_PD_ReactivateAssignments.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminPD_GetEmailTempDocPath.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminPD_MailToEmployees.sql` (not called by this page)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertAuditTrail.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPMS_GetAllDesignationsForMapping.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetOrganisationHierarchy.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_GetAllGradeDet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetEmploymentTypeList.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_PD_GetApplicableEmployees.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_PD_BatchAddWorkingDays.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_PD_AttributeTypeId.sql`
- `HRMS-DATABASE/HRMS/UDT/UDT_PD_EmployeeStartDate.sql`
- `HRMS-DATABASE/HRMS/TABLES/TPolicyDocument.sql`
- `HRMS-DATABASE/HRMS/TABLES/TPolicyDocument_History.sql`
- `HRMS-DATABASE/HRMS/TABLES/TPolicyApplicabilityGroup.sql`
- `HRMS-DATABASE/HRMS/TABLES/TPolicyApplicabilityCondition.sql`
- `HRMS-DATABASE/HRMS/TABLES/TPolicyApplicabilityOverride.sql`
- `HRMS-DATABASE/HRMS/TABLES/TPolicyAssignment.sql`
- `HRMS-DATABASE/HRMS/TABLES/TDocumentAttestation.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmailNotification.sql`
- `HRMS-DATABASE/HRMS/TABLES/TWhatsAppNotification.sql`
- `HRMS-DATABASE/HRMS/TABLES/TDocumentPaths.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployee.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeInfo.sql`
- `HRMS-DATABASE/HRMS/DDL/AlterTPolicyDocument_Combined.sql`
- `HRMS-DATABASE/HRMS/DDL/42444_AlterStatement_TPolicyDocument.sql`
- `HRMS-DATABASE/HRMS/DDL/128481_DML_PolicyDocument.sql`
- `HRMS-DATABASE/HRMS/DDL/89710/AlterTPolicyDocument.sql`
- `HRMS-DATABASE/HRMS/DDL/91304/DDL_TPolicyDocument.sql`
- `HRMS-DATABASE/HRMS/DDL/TPolicyDocument DDL.sql`
- `HRMS-DATABASE/HRMS/DML/178047_ACKStatement.sql`
- `llm-wiki/reference/tables/hrms.md` (Backstage mirror)
- `llm-wiki/domain/employee-lifecycle.md` (`TWhatsAppNotification` only)
