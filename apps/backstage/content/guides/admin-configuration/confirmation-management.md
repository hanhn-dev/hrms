---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Confirmation Management
---

# Confirmation Management

## Overview

An HR administrator opens **Confirmation Management** to decide how probation confirmation works for an organisation, before any employee fills in an assessment. They pick the organisation, then work through tabs. They design the confirmation form (competencies, KRAs, weights), keep competency and KRA dictionaries, add extra questions, and map each form to designations, roles, or business units with a score method and rating scale. On **Reviews** (tab 192) they add organisation-wide checkpoints: a review name, how many days after the date of joining it starts, which form and score method it uses, and how many days the employee has to finish it. They set how many days a probation extension lasts, which managers may rate, and which review levels must comment or see earlier ratings. They can reassign an assessment that is already in flight, rename the labels employees see, and turn employer switches on or off (self-assessment required, automatic confirmation, decimal ratings, revising the form when the last approver extends probation, pausing the form when a resignation starts, and others).

Tab visibility follows menu **61**. The page asks for the role grant and for the user grant twice (once with `TUsers.UserID`, once with the employee id). If all of those lookups fail, every tab stays visible. A successful lookup that grants nothing for this menu hides every tab.

A nightly **Auto Confirmation** job later reads those review rules. For each rule it finds employees whose joining date matches the trigger day, writes a review row, and starts a confirmation assessment. That job is not a screen on this menu. The employee **Confirmation Assessment** menu, where someone fills and approves a probation form, is a different feature.

`llm-wiki/domain/employee-lifecycle.md` names the probation-to-confirmed transition and the employer flags that gate it. It does not trace this setup screen. Reassignment also touches the shared routing row described in `llm-wiki/domain/approval-workflow.md`. Table catalog rows for the CMS tables are in `llm-wiki/reference/tables/hrms.md`. `TCMSConfigureReviewRules` and `TCMSEmployeeConfirmationReview` are not in that catalog yet.

## Workflow

```mermaid
flowchart TD
  subgraph Open["Open the setup screen"]
    Menu["Admin Configuration, Confirmation Management"] --> Host["PMS_React ConfirmationMasterSetup.aspx"]
    Host --> React["ConfirmationMasterSetup"]
    React --> Orgs["GET separation/GetGlobalAccessEmployerList"]
    Orgs --> OrgSP["SP_GetGlobalAccessEmployerList"]
    React --> Tabs["GET dashboard permission tab details"]
    Tabs --> TabSP["Sp_AdminRoleM_GetTabRoleDet and Sp_GetTabUserDetails"]
  end

  subgraph Form["Form and dictionaries"]
    React --> SaveForm["POST SaveConfirmationCompetencyCategory"]
    SaveForm --> FormSP["Sp_AdminPMS_InsCompetencyCategories_HT"]
    FormSP --> Cat[("TPMSCategoryMaster and section tables")]
    React --> Dict["Competency, KRA category, KRA dictionary"]
    Dict --> DictSP["Sp_AdminPMS_Ins/Upd/Del Competency and GoalCategory"]
    DictSP --> DictT[("TPMSCompetencyMaster, TPMSGoalCategory, TPMSGoalCategoryDetails")]
  end

  subgraph Map["Mapping, components, permissions, config"]
    React --> MapSave["POST SaveEmployeeConfirmationMapping"]
    MapSave --> MapSP["SP_AdminCMS_UpdEmployeeConfirmationMappingSubmit"]
    MapSP --> MapT[("TCMSEmployeeConfirmationMapping and ForDesignation, ForRole, ForBU")]
    React --> Comp["POST SaveCMSConfirmationComponent"]
    Comp --> CompSP["SP_AdminCMS_Ins or Upd ConfirmationComponents"]
    React --> Cfg["POST UpdateCMSConfiguration"]
    Cfg --> CfgSP["Sp_CMS_UpdateConfiguration"]
    CfgSP --> CfgT[("TPMSEmployerConfiguration")]
    React --> Perm["Conf Permissions and manager rating permission"]
    Perm --> PermSP["SP_CMS_ManagerRatingPermissions and Sp_CMS_InsAppPermissions"]
  end

  subgraph Reviews["Organisation review rules"]
    React --> RevGet["GET GetConfigureReviewRules"]
    RevGet --> RevRead["Inline SELECT on TCMSConfigureReviewRules"]
    React --> RevSave["POST SaveConfigureReviewRules"]
    RevSave --> RevSP["SP_CMS_INSConfigureReviewRules"]
    RevSP --> RevT[("TCMSConfigureReviewRules")]
  end

  subgraph Job["Auto Confirmation job"]
    Sched["AutoConfirmationScheduler"] --> ListSP["Sp_AdminPMS_GetAutoConfigConfirmationReview"]
    ListSP --> RevT
    Sched --> EmpSP["SP_PMS_GetEmployeeForConfirmationReview"]
    Sched --> InsSP["Sp_AdminCMS_INSEmployeeForConfirmationReview"]
    InsSP --> RevEmp[("TCMSEmployeeConfirmationReview")]
    InsSP --> StartSP["Sp_CMS_InsertEmployeeConfirmation"]
    StartSP --> Header[("TCMSEmployeeConfirmation")]
  end

  subgraph Live["Already-started assessment"]
    React --> Re["POST AddReassignConfirmation"]
    Re --> ReSP["SP_AdminCMS_UpdReassignManager"]
    ReSP --> Route["USP_WorkFlow_Routing_Levels"]
    ReSP --> TRW[("TRequestWorkflows and TCMSEmployeeConfirmation")]
  end
```

Saving a KRA category that is being turned active, or saving a KRA dictionary row, can also run an inline `UPDATE` on `TPMSGoalCategory` that clears `IsDeleted`. Dictionary save also sets `IsActive = 1` on that heal. Those statements are not stored procedures. They live in `performanceAssessmentDAL.js` (`__undeleteGoalCategory` and `__ensureGoalCategoryUsableForDictionary`).

`Sp_AdminPMS_GetConfigurationValues`, used when the Configurations tab loads, inserts a default `TPMSEmployerConfiguration` row when the employer has none.

Loading review rules is also inline SQL. `GetConfigureReviewRules` selects `TCMSConfigureReviewRules` directly. There is no get procedure. Saving a non-empty list calls `SP_CMS_INSConfigureReviewRules`, which deletes every rule for that employer and inserts the table-valued rows. Saving an empty list skips the procedure and deletes the employer rows in Node.

`Sp_CMS_UpdateConfiguration` writes the switches onto `TPMSEmployerConfiguration`, then replaces `TCMSConfirmationViewManagerPermissions` and `TCMSMappingEmploymentTypes`. The comment-level and rating-level inserts in that procedure are commented out, so the TVPs the Configurations tab sends for those two lists are not written.

## Request journey

Three requests matter. Designing the form stores the questionnaire. Mapping that form decides who it applies to. Saving review rules stores the organisation checkpoints that the scheduler later turns into assessments. Configuration flags, dictionaries, and reassignment are on the same screen and are drawn in the workflow above.

### Save a confirmation form

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Confirmation Management
  participant App as Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin saves a confirmation form
  Admin->>UI: Enter form name, sections, weights
  UI->>App: POST /api/performanceAssessment/SaveConfirmationCompetencyCategory
  App->>SP: Sp_AdminPMS_InsCompetencyCategories_HT
  SP->>DB: Write TPMSCategoryMaster and section rows
  Note over Admin,DB: End - the form appears on Form Designing
```

### Map the form

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Confirmation Management
  participant App as Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin maps a form to the organisation
  Admin->>UI: Choose form, score method, rating scale, and scope
  UI->>App: POST /api/performanceAssessment/IsEmployeeConfirmationMappingExists
  App->>SP: Sp_AdminCMS_GetEmployeeConfirmationMappingExists
  SP-->>App: Whether that scope is already mapped
  Admin->>UI: Save the mapping
  UI->>App: POST /api/performanceAssessment/SaveEmployeeConfirmationMapping
  App->>SP: SP_AdminCMS_UpdEmployeeConfirmationMappingSubmit
  SP->>DB: Write TCMSEmployeeConfirmationMapping and scope rows
  Note over Admin,DB: End - the mapping is listed on Form Mapping
```

### Save review rules, then the job starts a review

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  actor Job as Auto Confirmation job
  participant UI as Reviews tab
  participant App as Core API or scheduler
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin saves organisation review rules
  Admin->>UI: Name, days after joining, form, score method, complete-within days
  UI->>App: POST /api/performanceAssessment/SaveConfigureReviewRules
  App->>SP: SP_CMS_INSConfigureReviewRules
  SP->>DB: Delete then insert TCMSConfigureReviewRules for that employer
  Note over Job,DB: Later - the job starts one review per matching employee
  Job->>App: ProcessAutoConfirmation
  App->>SP: Sp_AdminPMS_GetAutoConfigConfirmationReview
  SP->>DB: Read TCMSConfigureReviewRules
  App->>SP: SP_PMS_GetEmployeeForConfirmationReview
  SP-->>App: Employees whose joining date matches the trigger day
  App->>SP: Sp_AdminCMS_INSEmployeeForConfirmationReview
  SP->>DB: Insert TCMSEmployeeConfirmationReview
  SP->>SP: Sp_CMS_InsertEmployeeConfirmation
  SP->>DB: Insert TCMSEmployeeConfirmation
  Note over Admin,DB: End - a confirmation assessment exists for that employee
```

An empty rule list does not call `SP_CMS_INSConfigureReviewRules`. Node deletes `TCMSConfigureReviewRules` for the employer itself. The procedure also does nothing when its table-valued parameter is empty, which is why the empty case is handled in the DAL.

## Entry points

> The left-nav item is retargeted by `HRMS-DATABASE/HRMS/DML/PMSRelease-React/MenuDetails.sql`, which sets `tmenudetails.NavigateURL` from `~/HRM/PMS/ConfirmationMasterSetup.aspx` to `~/HRM/PMS_React/ConfirmationMasterSetup.aspx`. The React host mounts `ConfirmationMasterSetup`. The WebForms page `HRM/PMS/ConfirmationMasterSetup.aspx` is still in the project and still posts back to its own code-behind. It is not the URL that DML writes onto the menu. Catalog text in `TDataCatalog` records the path **Admin Configuration > Confirmation Management**. `docs/SystemModels/SystemModel-2` no longer has a performance or confirmation workflow page, so the live URL is taken from that menu DML.

| Entry point | Purpose | Live? |
|---|---|---|
| `HRM/PMS_React/ConfirmationMasterSetup.aspx` | Host page. Puts employer, employee, and business-unit label into hidden fields | Yes. Menu target |
| `Areas/ConfirmationMasterSetup/Containers/ConfirmationMasterSetup.js` | Tab shell for menu 61, including Reviews (tab 192) | Yes |
| `HRM/PMS/ConfirmationMasterSetup.aspx` | Legacy WebForms setup page | Compiled, not the menu URL after the DML |
| `HRMS.Scheduler` `AutoConfirmationScheduler.ProcessAutoConfirmation` | Reads review rules and starts assessments. No screen | Yes. Separate from the menu |
| `GET /api/employees/:employeeId/profile` | Resolves `TUsers.UserID` when the page has no `hdnUserId`, so tab grants can be loaded | Yes, only for that lookup. Repository query, not a stored procedure |

## Code → database call chain

Every `/api/performanceAssessment` route below is registered in `Routes/performanceAssessmentRoutes.js` with `Authorize`. The React facade is `confirmationMasterApi.js` unless the line is the container, `ReviewsTab.js`, or `menuTabPermissions.js`. Excel bulk insert on the dictionaries calls the same save endpoints one row at a time. It does not add a procedure.

The tab-grant client constants use `/dashboard/...`. Express mounts that router at `/dashBoard` in `Routes/routeIndex.js`.

| UI | API | DAL or repository (`file:line`) | Procedure |
|---|---|---|---|
| Organisation dropdown `ConfirmationMasterSetup.js:593` | `GET /api/separation/GetGlobalAccessEmployerList` | `separationDAL.js:990` via `separationController.js:756` | `SP_GetGlobalAccessEmployerList` |
| Tab grants `menuTabPermissions.js:93` | `GET /api/dashBoard/GetPermissionRoleTabDetails` | `dashBoardDAL.js:856` via `dashboardController.js:817` | `Sp_AdminRoleM_GetTabRoleDet` |
| Tab grants `menuTabPermissions.js:98` | `GET /api/dashBoard/GetPermissionUserTabDetailsByuserId` | `dashBoardDAL.js:841` via `dashboardController.js:805` | `Sp_GetTabUserDetails` |
| Tab grants `menuTabPermissions.js:104` | Same GET, with the employee id when it is not the user id | `dashBoardDAL.js:841` via `dashboardController.js:805` | `Sp_GetTabUserDetails` |
| User id lookup `menuTabPermissions.js:64` | `GET /api/employees/:employeeId/profile` | `ProfileQueryHandler.js:18` | None. `EmployeeRepository.getEmployeeInfoWithTabAccess` |
| Form list `ConfirmationMasterSetup.js:160` | `GET .../GetPMSCompetencyCategories_New` | `performanceAssessmentDAL.js:530` | `SP_AdminPMS_GetCompetencyCategory_New` |
| Form sections `confirmationMasterApi.js:65` | `GET .../GetPMSCompetencySections` | `performanceAssessmentDAL.js:545` | `SP_AdminPMS_GetCompetencySections` |
| Save form `confirmationMasterApi.js:63` | `POST .../SaveConfirmationCompetencyCategory` | `performanceAssessmentDAL.js:7994` | `Sp_AdminPMS_InsCompetencyCategories_HT` |
| Delete form `confirmationMasterApi.js:62` | `POST .../DeleteCompetencyCategory` | `performanceAssessmentDAL.js:7838` | `SP_AdminPMS_DelCompetencyCategory` |
| Competency list `ConfirmationMasterSetup.js:199` | `GET .../GetAllAvailableCompetencies` | `performanceAssessmentDAL.js:6973` | `Sp_AdminPMS_GetAllCompetency` |
| Save competency `confirmationMasterApi.js:35` | `POST .../SaveCompetencies` | `performanceAssessmentDAL.js:7041` | `Sp_AdminPMS_InsCompetency` |
| Update competency `confirmationMasterApi.js:36` | `POST .../UpdateCompetencies` | `performanceAssessmentDAL.js:7058` | `Sp_AdminPMS_UpdCompetency` |
| Delete competency `confirmationMasterApi.js:37` | `POST .../DeleteCompetencyById` | `performanceAssessmentDAL.js:7076` | `Sp_AdminPMS_DelCompetency` |
| KRA categories `ConfirmationMasterSetup.js:225` | `GET .../GetAllGoalCategories` | `performanceAssessmentDAL.js:3320` | `SP_AdminPMS_GetAllGoalCategory` |
| Save KRA category `confirmationMasterApi.js:39` | `POST .../SaveGoalCategory` | `performanceAssessmentDAL.js:7093` | `Sp_AdminPMS_InsGoalCategory` |
| Update KRA category `confirmationMasterApi.js:40` | `POST .../UpdateGoalCategory` | `performanceAssessmentDAL.js:7117`, then inline `UPDATE` at `9051` when reactivated | `Sp_AdminPMS_UpdGoalCategory` |
| Delete KRA category `confirmationMasterApi.js:41` | `POST .../DeletePMSGoalCategory` | `performanceAssessmentDAL.js:7150` | `Sp_AdminPMS_DelGoalCategory` |
| Dictionary rows `ConfirmationMasterSetup.js:259` | `GET .../GetAllGoalCategoriesDetails` | `performanceAssessmentDAL.js:3334` | `SP_AdminPMS_GetAllGoalCategoryDetails` |
| Save KRA dictionary `confirmationMasterApi.js:43` | `POST .../SaveGoalCategoryDetails` | `performanceAssessmentDAL.js:7222`, inline `UPDATE` at `9072` before the KRA insert | `Sp_AdminPMS_InsKRADictionaryDetails` or `Sp_AdminPMS_InsGoalCategoryDetails` when the body is a goal-dictionary row |
| Update dictionary `confirmationMasterApi.js:44` | `POST .../UpdateGoalCategoryDetails` | `performanceAssessmentDAL.js:7339`, same inline `UPDATE` at `9072` before the KRA update | `Sp_AdminPMS_UPDKRADictionaryDetails` or `Sp_AdminPMS_UPDGoalCategoryDetails` |
| Delete dictionary `confirmationMasterApi.js:45` | `POST .../DeletePMSGoalCategoryDetails` | `performanceAssessmentDAL.js:7466` | `SP_AdminPMS_DelGoalCategoryDetails` |
| Components `ConfirmationMasterSetup.js:313` | `GET .../GetConfirmationComponentList` | `performanceAssessmentDAL.js:6929` | `Sp_AdminCMS_GetConfirmationComponents` |
| Save component `confirmationMasterApi.js:60` | `POST .../SaveCMSConfirmationComponent` | `performanceAssessmentDAL.js:7772` | `SP_AdminCMS_InsConfirmationComponents` or `SP_AdminCMS_UpdConfirmationComponents` when `componentId` is set |
| Delete component `confirmationMasterApi.js:61` | `POST .../DeleteCMSConfirmationComponent` | `performanceAssessmentDAL.js:7822` | `SP_AdminCMS_DelConfirmationComponent` |
| Mappings `ConfirmationMasterSetup.js:338` | `GET .../GetAllEmployeeConfirmationMappings` | `performanceAssessmentDAL.js:6940` | `Sp_AdminCMS_GetAllEmployeeConfirmationMapping` |
| Designations `ConfirmationMasterTabsB.js:93` | `GET .../GetDesignationsForFormMapping` | `performanceAssessmentDAL.js:6347` | `Sp_AdminPMS_GetAllDesignationsForMapping` |
| Roles `ConfirmationMasterTabsB.js:106` | `GET .../GetAssignedEmpRoles` | `performanceAssessmentDAL.js:6359` | `SP_GetAssignedEmployeeRoles` |
| Business units `ConfirmationMasterTabsB.js:132` | `GET .../GetBusinessUnitByOrgEmployeeId` | `performanceAssessmentDAL.js:1876` | `SP_PMS_GetBusinessUnitByOrg_EmployeeId` |
| Rating scales `confirmationMasterApi.js:76` | `GET .../GetRatingScale` | `performanceAssessmentDAL.js:183` | `Sp_PMS_GetRatingDetails` |
| Employment types `confirmationMasterApi.js:68` | `GET .../GetEmploymentTypeListCMS` | `performanceAssessmentDAL.js:7580` | `SP_CMS_GetEmploymentTypeList` |
| Review levels `confirmationMasterApi.js:69` | `GET .../GetConfirmationReviewLevel` | `performanceAssessmentDAL.js:7570` | `Sp_AdminCMS_GetConfirmationReviewLevel` |
| Employees picker `confirmationMasterApi.js:67` | `GET .../GetEmployeeListByOrganization` | `performanceAssessmentDAL.js:4203` | `SP_AdminEMP_GetEmpListByOrg` |
| Mapping exists `confirmationMasterApi.js:57` | `POST .../IsEmployeeConfirmationMappingExists` | `performanceAssessmentDAL.js:7636` | `Sp_AdminCMS_GetEmployeeConfirmationMappingExists` |
| Save mapping `confirmationMasterApi.js:55` | `POST .../SaveEmployeeConfirmationMapping` | `performanceAssessmentDAL.js:7597` | `SP_AdminCMS_UpdEmployeeConfirmationMappingSubmit` |
| Delete mapping `confirmationMasterApi.js:56` | `POST .../DeleteEmployeeConfirmationMapping` | `performanceAssessmentDAL.js:7619` | `Sp_AdminPMS_DelEmployeeConfirmationMapping` |
| Mapping scope `confirmationMasterApi.js:70` | `GET .../GetCMSCategoryDesignationMappings` | `performanceAssessmentDAL.js:7653` | `Sp_AdminCMS_GetEmployeeConfirmationDesMapping` |
| Mapping scope `confirmationMasterApi.js:72` | `GET .../GetCMSCategoryRoleMappings` | `performanceAssessmentDAL.js:7664` | `Sp_AdminCMS_GetEmployeeConfirmationRoleMapping` |
| Mapping scope `confirmationMasterApi.js:74` | `GET .../GetCMSCategoryBUMappings` | `performanceAssessmentDAL.js:7675` | `Sp_AdminCMS_GetEmployeeConfirmationBUMapping` |
| Reviews form list `ReviewsTab.js:382` | `GET .../GetInitConfirmationCompetencyCategory` | `performanceAssessmentDAL.js:516` | `SP_PMS_GetInitConfirmationCompetencyCategory` |
| Reviews form details `ReviewsTab.js:384` | `GET .../GetPMSCompetencyCategories_New` | `performanceAssessmentDAL.js:530` | `SP_AdminPMS_GetCompetencyCategory_New` |
| Reviews rating scales `ReviewsTab.js:386` | `GET .../GetRatingScale` with `B`, then `A` if empty | `performanceAssessmentDAL.js:183` | `Sp_PMS_GetRatingDetails` |
| Load review rules `ReviewsTab.js:353` | `GET .../GetConfigureReviewRules` | `performanceAssessmentDAL.js:8719` | None. Inline `SELECT` from `TCMSConfigureReviewRules` |
| Save review rules `ReviewsTab.js:523` | `POST .../SaveConfigureReviewRules` | `performanceAssessmentDAL.js:8740` | `SP_CMS_INSConfigureReviewRules`, or an inline `DELETE` when `rules` is empty |
| Notice periods `ConfirmationMasterSetup.js:360` | `GET .../GetNoticePeriodMaster` | `performanceAssessmentDAL.js:1142` | `Sp_GetCMSNOticePeriodDays` |
| Save notice period `confirmationMasterApi.js:31` | `POST .../SaveNoticePeriodMaster` | `performanceAssessmentDAL.js:6998` | `Sp_AdminCMS_InsNoticePeriodDays` |
| Update notice period `confirmationMasterApi.js:32` | `POST .../UpdateNoticePeriodMaster` | `performanceAssessmentDAL.js:7013` | `Sp_AdminCMS_UpdNoticePeriodDays` |
| Delete notice period `confirmationMasterApi.js:33` | `POST .../DeleteNoticePeriodMaster` | `performanceAssessmentDAL.js:7029` | `Sp_AdminCMS_DelNoticePeriodDays` |
| Manager rating list `ConfirmationMasterSetup.js:374` | `GET .../GetManagerRatingPermissions` | `performanceAssessmentDAL.js:6951` | `SP_CMS_GetManagerRatingPermissions` |
| Save manager rating `confirmationMasterApi.js:50` | `POST .../ManagerRatingPermissions` | `performanceAssessmentDAL.js:7531` | `SP_CMS_ManagerRatingPermissions` |
| Permission list `ConfirmationMasterSetup.js:393` | `GET .../GetConfAppPermissions` | `performanceAssessmentDAL.js:6962` | `Sp_CMS_GetAppPermissions` |
| Permission detail `confirmationMasterApi.js:53` | `GET .../DisplayConfPermissions` | `performanceAssessmentDAL.js:7560` | `Sp_CMS_GetAppPermissionsByID` |
| Save permissions `confirmationMasterApi.js:51` | `POST .../InsertConfAppPermissions` | `performanceAssessmentDAL.js:8095` | `Sp_CMS_InsAppPermissions` |
| Delete permissions `confirmationMasterApi.js:52` | `POST .../DeleteConfAppPermissions` | `performanceAssessmentDAL.js:7547` | `Sp_CMS_DelAppPermissions` |
| Reassign search `ConfirmationMasterSetup.js:415` | `GET .../GetEmployeeToReassignConfirmation` | `performanceAssessmentDAL.js:6985` | `SP_AdminCMS_SrchEmpForConfReAssign` |
| Reassign `confirmationMasterApi.js:48` | `POST .../AddReassignConfirmation` | `performanceAssessmentDAL.js:7511` | `SP_AdminCMS_UpdReassignManager` |
| Custom labels `ConfirmationMasterSetup.js:435` | `GET .../GetCustomLabelsData` | `performanceAssessmentDAL.js:3770` | `SP_AdminPMS_GetEmployerPMSCustomFields` |
| Save labels `confirmationMasterApi.js:47` | `POST .../InsertCustomLabelsData` | `performanceAssessmentDAL.js:7483` | `Sp_AdminPMS_InsEmployerPMSCustomFields` |
| Configuration `ConfirmationMasterSetup.js:453` | `GET .../GetConfigurationValues` | `performanceAssessmentDAL.js:1563` | `Sp_AdminPMS_GetConfigurationValues` |
| Save configuration `confirmationMasterApi.js:59` | `POST .../UpdateCMSConfiguration` | `performanceAssessmentDAL.js:7718` | `Sp_CMS_UpdateConfiguration` |
| Job reads rules `AutoConfirmationScheduler.cs:107` | None. .NET scheduler | `PerformanceAssessmentDAL.cs:929` | `Sp_AdminPMS_GetAutoConfigConfirmationReview` |
| Job finds employees `AutoConfirmationScheduler.cs:131` | None | `ConfirmationDAL.cs:549` | `SP_PMS_GetEmployeeForConfirmationReview` |
| Job starts a review `AutoConfirmationScheduler.cs:141` | None | `ConfirmationDAL.cs:559` | `Sp_AdminCMS_INSEmployeeForConfirmationReview`, which then executes `Sp_CMS_InsertEmployeeConfirmation` |

`SP_AdminCMS_UpdReassignManager` then calls `Sp_InsHomePageNotificationCnts`, `USP_WorkFlow_Routing_Levels`, `Fn_GetHomePageNotificationIdByRequestType`, and `Split`. Search and the employee picker call `Sp_OpenEncryptionKeys` and `SP_CloseEncryptionKey`. Those nested objects are one level down.

`SP_CMS_INSConfigureReviewRules` takes `UDT_TCMSConfigureReviewRules`. It deletes the employer's rows, then inserts distinct name, trigger days, category, score method, rating scale, and complete-within days.

## API endpoints

Routes are under `/api`. Query and body fields below are what the controller reads. Most handlers do not reject a missing field before calling the procedure. `Authorize` is on each performance-assessment, separation, and dashboard route in this table. The scheduler rows have no HTTP route.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/separation/GetGlobalAccessEmployerList` | query `employeeId` | Organisations the employee can administer | `separationRoutes.js:57` |
| GET | `/api/dashBoard/GetPermissionRoleTabDetails` | query `EmployerId`, `RoleId` | Role tab grants for menu 61. Client constant path is `/dashboard/...` | `DashBoardRoutes.js:62` |
| GET | `/api/dashBoard/GetPermissionUserTabDetailsByuserId` | query `EmployerId`, `UserId` | User tab grants | `DashBoardRoutes.js:61` |
| GET | `/api/employees/:employeeId/profile` | route `employeeId` | User id for the tab lookup | `Features/Employee/Profile/routes.js:34` |
| GET | `/api/performanceAssessment/GetPMSCompetencyCategories_New` | query `employerId`, optional `activeType` (page sends `B` or `A`) | Form list | `performanceAssessmentController.js:429` |
| GET | `/api/performanceAssessment/GetPMSCompetencySections` | query `categoryId` | One form's sections | `performanceAssessmentController.js:442` |
| POST | `/api/performanceAssessment/SaveConfirmationCompetencyCategory` | body form payload (`categoryName`, `employerId`, `appraisalType`, section arrays, and the other fields the DAL binds) | Insert or update a form | `performanceAssessmentController.js:969` |
| POST | `/api/performanceAssessment/DeleteCompetencyCategory` | body `categoryId`, `employerId`, `modifiedBy` | Delete a form | `performanceAssessmentController.js:965` |
| GET | `/api/performanceAssessment/GetAllAvailableCompetencies` | query `employerId`, optional `activeType` | Competency dictionary | `performanceAssessmentController.js:836` |
| POST | `/api/performanceAssessment/SaveCompetencies` | body `competencyName`, `competencyDescription`, `employerId`, `isActive`, `createdBy`, `isCameFrom` | Insert competency | `performanceAssessmentController.js:866` |
| POST | `/api/performanceAssessment/UpdateCompetencies` | body as save, plus `competencyId`, `modifiedBy` | Update competency | `performanceAssessmentController.js:867` |
| POST | `/api/performanceAssessment/DeleteCompetencyById` | body `competencyId`, `employerId` | Delete competency | `performanceAssessmentController.js:868` |
| GET | `/api/performanceAssessment/GetAllGoalCategories` | query `employerId` | KRA categories | `performanceAssessmentController.js:2174` |
| POST | `/api/performanceAssessment/SaveGoalCategory` | body `employerId`, `categoryName`, `isActive`, `createdBy`, measure fields, `categoryType`, `isCameFrom` | Insert category | `performanceAssessmentController.js:872` |
| POST | `/api/performanceAssessment/UpdateGoalCategory` | body as save, plus `categoryId` | Update category | `performanceAssessmentController.js:873` |
| POST | `/api/performanceAssessment/DeletePMSGoalCategory` | body `categoryId`, `employerId` | Delete category | `performanceAssessmentController.js:874` |
| GET | `/api/performanceAssessment/GetAllGoalCategoriesDetails` | query `employerId` | Dictionary rows | `performanceAssessmentController.js:2183` |
| POST | `/api/performanceAssessment/SaveGoalCategoryDetails` | body category id plus either goal-dictionary fields or `rows` for the KRA table type | Insert dictionary rows | `performanceAssessmentController.js:878` |
| POST | `/api/performanceAssessment/UpdateGoalCategoryDetails` | body as save, plus `categoryDetailsId` | Update dictionary rows | `performanceAssessmentController.js:879` |
| POST | `/api/performanceAssessment/DeletePMSGoalCategoryDetails` | body `categoryDetailsId`, `employerId` | Delete a dictionary row | `performanceAssessmentController.js:880` |
| GET | `/api/performanceAssessment/GetConfirmationComponentList` | query `employerId` | Additional components | `performanceAssessmentController.js:812` |
| POST | `/api/performanceAssessment/SaveCMSConfirmationComponent` | body component name, type, choices, sequence, evidence flags, level tables, `categoryIds`, optional `componentId` | Insert or update a component | `performanceAssessmentController.js:956` |
| POST | `/api/performanceAssessment/DeleteCMSConfirmationComponent` | body `componentId`, `employerId`, `modifiedBy` | Delete a component | `performanceAssessmentController.js:957` |
| GET | `/api/performanceAssessment/GetAllEmployeeConfirmationMappings` | query `employerId` | Form mappings | `performanceAssessmentController.js:818` |
| GET | `/api/performanceAssessment/GetDesignationsForFormMapping` | query `employerId` | Designation picker | `performanceAssessmentController.js:2921` |
| GET | `/api/performanceAssessment/GetAssignedEmpRoles` | query `employerId` | Role picker | `performanceAssessmentController.js:2930` |
| GET | `/api/performanceAssessment/GetBusinessUnitByOrgEmployeeId` | query `employeeId`, `employerId` | Business-unit picker | `performanceAssessmentController.js:1567` |
| GET | `/api/performanceAssessment/GetRatingScale` | query `employerId`, `activeFlag` | Rating scales. Reviews asks for `B`, then `A` | `performanceAssessmentController.js:203` |
| GET | `/api/performanceAssessment/GetEmploymentTypeListCMS` | query `employerId` | Non-confirmed and confirmed employment types | `performanceAssessmentController.js:945` |
| GET | `/api/performanceAssessment/GetConfirmationReviewLevel` | query `employerId` | Review levels for configuration | `performanceAssessmentController.js:944` |
| GET | `/api/performanceAssessment/GetEmployeeListByOrganization` | query `employerId`, `employeeId` | Employee picker | `performanceAssessmentController.js:2661` |
| POST | `/api/performanceAssessment/IsEmployeeConfirmationMappingExists` | body `categoryId`, `employerId`, `designationIds`, `roleIds`, `businessUnitIds` | Duplicate-scope check | `performanceAssessmentController.js:951` |
| POST | `/api/performanceAssessment/SaveEmployeeConfirmationMapping` | body mapping id, category, rating scale, score method, designation, role, and business-unit id lists, selection flags, `employerId`, `createdBy` | Save a mapping | `performanceAssessmentController.js:946` |
| POST | `/api/performanceAssessment/DeleteEmployeeConfirmationMapping` | body `employerId`, `confirmationMappingId` | Delete a mapping | `performanceAssessmentController.js:947` |
| GET | `/api/performanceAssessment/GetCMSCategoryDesignationMappings` | query `employerId`, `confirmationMappingId` | Designations on a mapping | `performanceAssessmentController.js:952` |
| GET | `/api/performanceAssessment/GetCMSCategoryRoleMappings` | query `employerId`, `confirmationMappingId` | Roles on a mapping | `performanceAssessmentController.js:953` |
| GET | `/api/performanceAssessment/GetCMSCategoryBUMappings` | query `employerId`, `confirmationMappingId` | Business units on a mapping | `performanceAssessmentController.js:954` |
| GET | `/api/performanceAssessment/GetInitConfirmationCompetencyCategory` | query `employerId` | Form dropdown on Reviews | `performanceAssessmentRoutes.js:39`, `performanceAssessmentController.js:419` |
| GET | `/api/performanceAssessment/GetConfigureReviewRules` | query `employerId` | Load review rules. Inline select, not a procedure | `performanceAssessmentRoutes.js:126`, `performanceAssessmentController.js:961` |
| POST | `/api/performanceAssessment/SaveConfigureReviewRules` | body `employerId`, `createdBy`, `rules` (name, `reviewInitDays`, `categoryId`, `scoreMethod`, `ratingScaleId`, `reviewCompleteDays`) | Replace the employer's review rules | `performanceAssessmentRoutes.js:127`, `performanceAssessmentController.js:963` |
| GET | `/api/performanceAssessment/GetNoticePeriodMaster` | query `employerId`, optional `activeType` (page sends `B`) | Extension day counts | `performanceAssessmentController.js:792` |
| POST | `/api/performanceAssessment/SaveNoticePeriodMaster` | body `numberOfDays`, `employerId`, `createdBy`, `status` | Insert a day count | `performanceAssessmentController.js:854` |
| POST | `/api/performanceAssessment/UpdateNoticePeriodMaster` | body `transId`, `numberOfDays`, `updatedBy` or `createdBy`, `status`, `employerId` | Update a day count | `performanceAssessmentController.js:858` |
| POST | `/api/performanceAssessment/DeleteNoticePeriodMaster` | body `transId` | Delete a day count | `performanceAssessmentController.js:862` |
| GET | `/api/performanceAssessment/GetManagerRatingPermissions` | query `employerId` | Who may enter manager ratings | `performanceAssessmentController.js:824` |
| POST | `/api/performanceAssessment/ManagerRatingPermissions` | body `employeeIds`, `employerId`, `createdBy`, `mngrCommentsMandatory`, `isDeleted`, `action` | Grant or remove that permission | `performanceAssessmentController.js:938` |
| GET | `/api/performanceAssessment/GetConfAppPermissions` | query `employerId` | Confirmation appraisal permissions | `performanceAssessmentController.js:830` |
| GET | `/api/performanceAssessment/DisplayConfPermissions` | query `permissionId` or `appraisalPermissionsId` | One permission row | `performanceAssessmentController.js:943` |
| POST | `/api/performanceAssessment/InsertConfAppPermissions` | body employee ids, types, designation, organisation units, level tables, view flags, optional `appraisalPermissionsId` | Insert or update permissions | `performanceAssessmentController.js:970` |
| POST | `/api/performanceAssessment/DeleteConfAppPermissions` | body `appraisalPermissionIds`, `modifiedBy` | Delete permissions | `performanceAssessmentController.js:939` |
| GET | `/api/performanceAssessment/GetEmployeeToReassignConfirmation` | query `employerId`, `employeeName` | Search assessments to reassign | `performanceAssessmentController.js:843` |
| POST | `/api/performanceAssessment/AddReassignConfirmation` | body `mappingDetailsDetails` or `reassignedEmployee`, `newManagerId` or `routeTo`, `createdBy` | Reassign the approver | `performanceAssessmentController.js:934` |
| GET | `/api/performanceAssessment/GetCustomLabelsData` | query `employerId` | Custom field labels | `performanceAssessmentController.js:2355` |
| POST | `/api/performanceAssessment/InsertCustomLabelsData` | body employer id, competency and KRA label fields, `createdBy`, `isCameFrom`, and goal label fields | Save labels | `performanceAssessmentController.js:884` |
| GET | `/api/performanceAssessment/GetConfigurationValues` | query `employerId` | Load configuration. May insert a default row | `performanceAssessmentController.js:1356` |
| POST | `/api/performanceAssessment/UpdateCMSConfiguration` | body employer id, due-day counts, boolean flags including `isRevisionConfFormByLastLevelOnExtension`, `isPauseConfFormOnResignation`, `confResignPullbackRecovery` (`R` or `H`), and the review-level and employment-type tables | Save configuration | `performanceAssessmentController.js:955` |

## Stored procedures & tables involved

> Four procedures the Conf Permissions tab executes are not in `HRMS-DATABASE`. `Sp_CMS_GetAppPermissions`, `Sp_CMS_GetAppPermissionsByID`, `Sp_CMS_InsAppPermissions`, and `Sp_CMS_DelAppPermissions` are the names in `performanceAssessmentDAL.js` and in `ConfirmationDAL.cs`. The scripts on disk are `Sp_AdminPMS_GetAppPermissions`, `Sp_AdminPMS_GetAppPermissionsByID`, `Sp_AdminPMS_InsAppPermissions`, and `Sp_AdminPMS_DelAppPermissions`. `Sp_AdminPMS_GetAppPermissions` reads `TPMSAppraisalPermissions` joined to `TPMSAppraisalCycles`, which is the performance-appraisal permission list, not a stand-in that was verified as the CMS procedure.

`SP_AdminPMS_GetConfigurationValues` is shared with Performance Management. `llm-wiki/reference/tables/hrms.md` describes the CMS and goal-category tables that were catalogued before Reviews. There is no llm-wiki domain page for this setup screen. `llm-wiki/domain/employee-lifecycle.md` covers the probation outcome, and `llm-wiki/domain/approval-workflow.md` covers `TRequestWorkflows` for `ConfirmationAssessment`. The ER diagram below is taken from the table scripts and from the columns the setup procedures insert. It is not copied from those domain pages, because their diagrams are the exit tables and the approval hub.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `Sp_AdminPMS_InsCompetencyCategories_HT` | `STOREPROCEDURE/Sp_AdminPMS_InsCompetencyCategories_HT.sql` | Insert or update the form | — |
| `SP_AdminPMS_GetCompetencyCategory_New` / `SP_AdminPMS_GetCompetencySections` / `SP_AdminPMS_DelCompetencyCategory` | `STOREPROCEDURE/` | List, redraw, and delete forms | — |
| `Sp_AdminPMS_InsCompetency` / `Upd` / `Del` / `GetAllCompetency` | `STOREPROCEDURE/` | Competency dictionary | — |
| `Sp_AdminPMS_InsGoalCategory` / `SP_AdminPMS_UpdGoalCategory` / `Del` / `GetAllGoalCategory` | `STOREPROCEDURE/` | KRA or goal categories | `llm-wiki/reference/tables/hrms.md` (`TPMSGoalCategory`) |
| `Sp_AdminPMS_InsKRADictionaryDetails` / `UPDKRADictionaryDetails` / `InsGoalCategoryDetails` / `UPDGoalCategoryDetails` / `DelGoalCategoryDetails` / `GetAllGoalCategoryDetails` | `STOREPROCEDURE/` | Dictionary rows. Node calls `Sp_AdminPMS_INSKRADictionaryDetails` and `SP_AdminPMS_DelGoalCategoryDetails`. The script files use the casing in this row | `llm-wiki/reference/tables/hrms.md` (`TPMSGoalCategoryDetails`) |
| `SP_AdminCMS_InsConfirmationComponents` / `Upd` / `Del` / `Sp_AdminCMS_GetConfirmationComponents` | `STOREPROCEDURE/` | Additional questions | `llm-wiki/reference/tables/hrms.md` (`TCMSConfirmationComponents`) |
| `SP_AdminCMS_UpdEmployeeConfirmationMappingSubmit` and the Get/Exists/Del mapping procedures | `STOREPROCEDURE/` | Form mapping and its designation, role, and business-unit rows | `llm-wiki/reference/tables/hrms.md` (`TCMSEmployeeConfirmationMapping`) |
| `Sp_GetCMSNOticePeriodDays` and `Sp_AdminCMS_Ins/Upd/DelNoticePeriodDays` | `STOREPROCEDURE/` | Probation extension day counts | `llm-wiki/reference/tables/hrms.md` (`TCMSNOticePeriodDays`) |
| `SP_CMS_GetManagerRatingPermissions` / `SP_CMS_ManagerRatingPermissions` | `STOREPROCEDURE/` | Who may rate | `llm-wiki/reference/tables/hrms.md` (`TCMSManagerRatingPermissions`) |
| `Sp_CMS_UpdateConfiguration` / `Sp_AdminPMS_GetConfigurationValues` / `Sp_AdminCMS_GetConfirmationReviewLevel` | `STOREPROCEDURE/` | Employer confirmation switches, including pause-on-resignation and pullback recovery | `llm-wiki/reference/tables/hrms.md` (`TCMSConfirmationViewManagerPermissions`) |
| `SP_CMS_INSConfigureReviewRules` | `STOREPROCEDURE/SP_CMS_INSConfigureReviewRules.sql` | Replace one employer's review rules | — |
| `UDT_TCMSConfigureReviewRules` | `UDT/PMSRelease-P40/UDT_TCMSConfigureReviewRules.sql` | Table type for that replace | — |
| `Sp_AdminPMS_GetAutoConfigConfirmationReview` | `STOREPROCEDURE/Sp_AdminPMS_GetAutoConfigConfirmationReview.sql` | Scheduler reads every review rule | — |
| `SP_PMS_GetEmployeeForConfirmationReview` | `STOREPROCEDURE/SP_PMS_GetEmployeeForConfirmationReview.sql` | Employees due for one trigger day | — |
| `Sp_AdminCMS_INSEmployeeForConfirmationReview` | `STOREPROCEDURE/Sp_AdminCMS_INSEmployeeForConfirmationReview.sql` | Insert the review row, then start the assessment | — |
| `SP_PMS_GetInitConfirmationCompetencyCategory` | `STOREPROCEDURE/SP_PMS_GetInitConfirmationCompetencyCategory.sql` | Form list for the Reviews dropdown | — |
| `SP_AdminCMS_SrchEmpForConfReAssign` / `SP_AdminCMS_UpdReassignManager` | `STOREPROCEDURE/` | Find and move an in-flight approver | `llm-wiki/domain/approval-workflow.md` for `TRequestWorkflows` |
| `USP_WorkFlow_Routing_Levels` | `STOREPROCEDURE/USP_WorkFlow_Routing_Levels.sql` | Rebuild routing levels after reassignment | `llm-wiki/domain/approval-workflow.md` |
| `Sp_AdminPMS_InsEmployerPMSCustomFields` / `SP_AdminPMS_GetEmployerPMSCustomFields` | `STOREPROCEDURE/` | On-screen labels | — |
| `Sp_PMS_GetRatingDetails` | `STOREPROCEDURE/Sp_PMS_GetRatingDetails.sql` | Rating scale picker | — |
| `SP_CMS_GetEmploymentTypeList` | `STOREPROCEDURE/SP_CMS_GetEmploymentTypeList.sql` | Employment types for auto-confirm mapping | — |
| `SP_GetGlobalAccessEmployerList` | `STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Organisation dropdown | — |
| `Sp_GetTabUserDetails` / `Sp_AdminRoleM_GetTabRoleDet` | `STOREPROCEDURE/` | Menu 61 tab grants | — |
| `TCMSConfigureReviewRules` | `DDL/PMSRelease-P40/TCMSConfigureReviewRules.sql` | One row per organisation review checkpoint. No primary key or foreign key is declared | — |
| `TCMSEmployeeConfirmationReview` | `DDL/PMSRelease-P40/TCMSEmployeeConfirmationReview.sql` | One row per employee the scheduler has queued. `Confirmationid` is nullable and the insert does not set it | — |
| `TPMSCategoryMaster` and section tables | `TABLES/` | Form header, sections, competencies, KRAs | — |
| `TPMSEmployerConfiguration` | `DDL/PMSRelease-P33/TPMSEmployerConfiguration.sql` plus later column adds | Employer switches, including `IsPauseConfFormOnResignation` and `ConfResignPullbackRecovery` | — |
| `TCMSEmployeeConfirmation` | `TABLES/TCMSEmployeeConfirmation.sql` | Assessment header created by the scheduler and updated on reassignment. This screen does not create it from a tab | `llm-wiki/reference/tables/hrms.md` |

## Table relationships

No `FOREIGN KEY` was found in the `CREATE TABLE` scripts under `HRMS-DATABASE/HRMS/TABLES/` for these objects. `DDL/PMSRelease-P40/TCMSConfigureReviewRules.sql` and `TCMSEmployeeConfirmationReview.sql` declare none either. A commented `FK_Pref_Employerid` on `TPMSEmployerConfiguration` is not an active constraint. `TCMS_ConfirmationComponentPermissions`, `TCMS_ViewConfirmationComponentPermissions`, `TCMSConfirmationComponentCategorys`, and `TCMSMappingEmploymentTypes` have no `CREATE TABLE` file in `TABLES/`. Edges below are columns the setup procedures insert or join. Each one is labeled because no FK is declared.

```mermaid
erDiagram
  TCMSEmployeeConfirmationMapping ||--o{ TCMSEmployeeConfirmationForDesignation : "ConfirmationMappingId (no FK declared)"
  TCMSEmployeeConfirmationMapping ||--o{ TCMSEmployeeConfirmationForRole : "ConfirmationMappingId (no FK declared)"
  TCMSEmployeeConfirmationMapping ||--o{ TCMSEmployeeConfirmationForBU : "ConfirmationMappingId (no FK declared)"
  TCMSEmployeeConfirmationForDesignation }o--o| TTitle : "DesignationId = TTitle.ID (no FK declared)"
  TCMSEmployeeConfirmationForRole }o--o| TEmployeeRoleMaster : "RoleId = EmployeeRoleId (no FK declared)"
  TCMSEmployeeConfirmationForBU }o--o| TOrgHierarchyDetails : "BusinessUnitId = UnitID (no FK declared)"
  TCMSConfirmationComponents ||--o{ TCMS_ConfirmationComponentPermissions : "ComponentId (no FK declared)"
  TCMSConfirmationComponents ||--o{ TCMS_ViewConfirmationComponentPermissions : "ComponentId (no FK declared)"
  TCMSConfirmationComponents ||--o{ TCMSConfirmationComponentCategorys : "ComponentId (no FK declared)"
  TPMSCategoryMaster ||--o{ TPMSCategorySections : "CategoryId (no FK declared)"
  TPMSCategorySections ||--o{ TPMSCategoryCompetencies : "SectionId (no FK declared)"
  TPMSCategorySections ||--o{ TPMSCategoryGoalKRAs : "SectionId (no FK declared)"
  TPMSGoalCategory ||--o{ TPMSGoalCategoryDetails : "Categoryid (no FK declared)"
  TCMSConfigureReviewRules }o--o| TPMSCategoryMaster : "CategoryId (no FK declared)"
  TCMSEmployeeConfirmationReview }o--o| TPMSCategoryMaster : "CategoryId (no FK declared)"
  TCMSEmployeeConfirmationReview }o--|| TEmployee : "Employeeid (no FK declared)"
  TCMSManagerRatingPermissions }o--|| TEmployeeInfo : "EmployeeID (no FK declared)"
  TPMSEmployerConfiguration ||--o{ TCMSConfirmationViewManagerPermissions : "EmployerID (no FK declared)"
  TPMSEmployerConfiguration ||--o{ TCMSMappingEmploymentTypes : "EmployerID (no FK declared)"
```

`approval-workflow.md` already draws `TRequestWorkflows` to `TCMSEmployeeConfirmation` for request type `ConfirmationAssessment`. That edge is the reassignment path and is not repeated here.

## Known gaps

- **Conf Permissions procedures are missing from the database repo.** The React tab calls `Sp_CMS_GetAppPermissions`, `Sp_CMS_GetAppPermissionsByID`, `Sp_CMS_InsAppPermissions`, and `Sp_CMS_DelAppPermissions`. Those four names are not in `STOREPROCEDURE/`, `Stored Procedures/`, `FUNCTIONS/`, or `SYNONYMS/`. The `Sp_AdminPMS_*AppPermissions` scripts are a different list joined to appraisal cycles.
- **Review-rule load and empty save are not procedures.** `GetConfigureReviewRules` is an inline `SELECT`. An empty `rules` array is an inline `DELETE`. `SP_CMS_INSConfigureReviewRules` returns without writing when the table-valued parameter has no rows, and it inserts `DISTINCT` combinations, so two identical rows become one.
- **Comment and rating permission TVPs are not persisted.** `UpdateCMSConfiguration` still binds `UDTAssessmentCommentPermissions` and `UDTAssessmentRatingPermissions`. In `Sp_CMS_UpdateConfiguration.sql` the `DELETE`/`INSERT` for `TCMS_AssessmentCommentPermissions` and `TCMS_AssessmentRatingPermissions` are commented out. View-manager permissions and employment-type mapping are written.
- **Extra parameters on dictionary and label saves.** `SaveCompetencies`, `UpdateCompetencies`, `SaveGoalCategory`, and `UpdateGoalCategory` bind `IsCameFrom`. `InsertCustomLabelsData` also binds `GoalCategoryName`, `GoalName`, `GoalDescription`, and `IsCameFrom`. `Sp_AdminPMS_InsCompetency` declares only name, description, employer, created-by, and active. `Sp_AdminPMS_InsEmployerPMSCustomFields` was checked the same way and does not declare the extra goal-label parameters.
- **Inline `UPDATE` of `TPMSGoalCategory.IsDeleted`.** Reactivating a category (`performanceAssessmentDAL.js:7144` calling `:9051`) clears `IsDeleted`. Dictionary save and update (`:7315` and `:7425` calling `:9072`) also set `IsActive = 1`. A failed dictionary save can still have cleared `IsDeleted`. The dictionary heal swallows its own error.
- **Loading configuration can insert.** `GET GetConfigurationValues` calls `Sp_AdminPMS_GetConfigurationValues`, which inserts `TPMSEmployerConfiguration` when the employer has no row.
- **`SP_CMS_GetManagerRatingPermissions` defaults `@Employerid` to 10** in the script. The page passes the selected employer.
- **Resignation flags.** The DAL comment on `UpdateCMSConfiguration` names `TEmployerDetails`. The procedure writes `IsPauseConfFormOnResignation` and `ConfResignPullbackRecovery` on `TPMSEmployerConfiguration`.
- **Legacy WebForms page** `HRM/PMS/ConfirmationMasterSetup.aspx` still contains its own postbacks and page methods. This guide follows the React host the menu DML points at.
- **Profile lookup is not a procedure.** Tab grants call `GET /api/employees/:employeeId/profile` when `hdnUserId` is absent.
- **No llm-wiki domain page** covers this setup screen. `employee-lifecycle.md` stops at the employer flags. `TCMSConfigureReviewRules` is not in `llm-wiki/reference/tables/hrms.md`.
- **SystemModel-2** does not currently contain the performance context or appraisal workflow pages an earlier pass cited. The live menu URL is the React host in `MenuDetails.sql`.
- **Create scripts missing** for `TCMS_ConfirmationComponentPermissions`, `TCMS_ViewConfirmationComponentPermissions`, `TCMSConfirmationComponentCategorys`, and `TCMSMappingEmploymentTypes`, so their keys are taken from the procedure `INSERT` lists only.
- **`TCMSConfigureReviewRules` and `TCMSEmployeeConfirmationReview`** have no primary key and no foreign key in their create scripts. The review insert does not set `Confirmationid`. The assessment header is created by the nested `Sp_CMS_InsertEmployeeConfirmation` call.
- **Confirmation Assessment** (self-assessment, approve, letter PDF) is not this menu item and is not expanded here. Reassignment and the scheduler start are included because this screen's rules and reassignment tab feed them.

## Reference

Confidence is high for the React host, the Core API methods, the review-rule procedures, and the scheduler path whose scripts were read. It is not high for the four Conf Permissions names that have no script, or for the comment and rating permission lists the configuration procedure no longer writes.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/PMS_React/ConfirmationMasterSetup.aspx`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/ConfirmationMasterSetup.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Areas/ConfirmationMasterSetup/` (`ConfirmationMasterSetup.js`, `ReviewsTab.js`, `confirmationMasterApi.js`, `ConfigurationsTab.js`)
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Common/menuTabPermissions.js`
- `HRMS.Web/HRMS.Web/HRM/PMS_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/PMS/ConfirmationMasterSetup.aspx` (legacy)
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/performanceAssessmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/performanceAssessmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/performanceAssessmentDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/separationRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/Profile/routes.js`
- `HRMS.Shared/HRMS.DataAccessLayer/ConfirmationAndPerformance/ConfirmationDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/ConfirmationAndPerformance/PerformanceAssessmentDAL.cs`
- `HRMS.Scheduler/HRMS.BusinessLayer.Scheduler/AutoConfirmationScheduler.cs`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/DML/PMSRelease-React/MenuDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CMS_INSConfigureReviewRules.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminPMS_GetAutoConfigConfirmationReview.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminCMS_INSEmployeeForConfirmationReview.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_PMS_GetEmployeeForConfirmationReview.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_CMS_UpdateConfiguration.sql`
- `HRMS-DATABASE/HRMS/UDT/PMSRelease-P40/UDT_TCMSConfigureReviewRules.sql`
- `HRMS-DATABASE/HRMS/DDL/PMSRelease-P40/TCMSConfigureReviewRules.sql`
- `HRMS-DATABASE/HRMS/DDL/PMSRelease-P40/TCMSEmployeeConfirmationReview.sql`
- `HRMS-DATABASE/HRMS/DDL/PMSRelease-P39/TPMSEmployerConfiguration.sql` (resignation columns)
- `llm-wiki/reference/tables/hrms.md`
- `llm-wiki/domain/employee-lifecycle.md`
- `llm-wiki/domain/approval-workflow.md`
- `llm-wiki/glossary/acronyms.md` (CMS is Confirmation Management System)

The `llm-wiki` pages were read from the Backstage mirror. The `llm-wiki` folder is not present under the TDG HRMS DB repo root.
