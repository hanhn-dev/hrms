---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Assign Question Template
---

# Assign Question Template

## Overview

An HR administrator needs a named interview template to carry a chosen set of questions. They open **Admin Configuration → Question Builder → Assign Question Template** (`~/HRM/Settings/QuestionTemplate.aspx`, menu id 31). The page is a WebForms form. They pick an interview template, move questions from **Available Questions** into **Selected Questions**, and submit. Submit replaces every `TAssignedQuestions` row for that template id with the ids now in the selected list. Each new row stores `TemplateId`, `QuestionId`, `createdate`, and `createdby`. `TemModCategoryId` and `QuestionSequence` stay null.

The questions themselves are created on **Add Questionnaire**. **Available Questions** is the active rows in `TQuestionnaireMaster` for the selected organisation. The template names come from active, not-deleted `TExitInterviewTemplate` rows that are linked to a module in `TTemplateModule`. The page sends `ModuleId` as null, so the combo lists every module's templates for that organisation. A global-access user can switch organisation in the page header, which reloads this same URL. If the signed-in role has no editable tab for menu id 31, the Submit button is hidden. That check reads the tab list already stored in session.

Picking a template reloads **Selected Questions** through `SP_SEP_GetAssignedQuestions` with employee id 0. Because the template id is greater than 0, that procedure calls `FN_GetInterviewQuestionOrder`, which falls through to `FN_GetInterviewTemplateLiveOrder` for the Separation module. A row comes back when its category resolves to Separation. Rows this page just saved, with a null category, stay out of the selected list. The page then shows "Selected records added/updated successfully." and leaves both list boxes as they were.

SystemModel-2 has no workflow or context page for this screen. The table catalog in `llm-wiki/reference/tables/hrms.md` describes `TAssignedQuestions`, `TQuestionnaireMaster`, `TExitInterviewTemplate`, and `THrmsModules`. No domain page has an `erDiagram` for this assignment.

**Who's involved:**

- **HR administrator** — chooses the template and the questions, then submits.
- **Employee** — does not open this screen. Exit-interview and other readers use the assignment rows later, through procedures that also expect a template-module category.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration, Question Builder, Assign Question Template"] --> Host["QuestionTemplate.aspx"]
  Host --> Load["Page load"]
  Load --> Active["SP_AdminQB_GetActiveQuestions"]
  Load --> Names["SP_SEP_GetExitInterviewTemplates, ModuleId null"]
  Active --> Qm["TQuestionnaireMaster"]
  Names --> Tpl["TExitInterviewTemplate and TTemplateModule"]
  Host --> Pick["Template selected, employee id 0"]
  Pick --> Assigned["SP_SEP_GetAssignedQuestions"]
  Assigned --> OrderFn["FN_GetInterviewQuestionOrder"]
  OrderFn --> Live["FN_GetInterviewTemplateLiveOrder for Separation"]
  Live --> Rows["TAssignedQuestions whose category module is Separation"]
  Pick --> ActiveAgain["SP_AdminQB_GetActiveQuestions"]
  Host --> Submit["Submit"]
  Submit --> Save["SP_AdminQB_InsSelectedQuestion"]
  Save --> SplitFn["dbo.Split"]
  Save --> Replace["Replace TAssignedQuestions for that template id"]
```

## Request journey

### HR administrator — save the selected questions for one template

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as QuestionTemplate.aspx
  participant App as QuestionsAndTemplatesDAL
  participant SP as SP_AdminQB_InsSelectedQuestion
  participant DB as Database

  Note over Admin,DB: Start - administrator submits the selected questions
  Admin->>UI: Submit
  UI->>App: InsertSelectedQuestion
  App->>SP: template id, comma-separated question ids, employee id
  SP->>DB: delete TAssignedQuestions for that template, then insert the split ids
  Note over Admin,DB: End - assignment rows for that template are replaced with a null category
```

The insert writes `TemplateId`, `QuestionId`, `createdate`, and `createdby` only. The next time someone picks that template, `SP_SEP_GetAssignedQuestions` calls `FN_GetInterviewTemplateLiveOrder` with the Separation module id. That function keeps a row when the left-joined module id equals Separation. A null `TemModCategoryId` leaves the module id null, so the new rows stay out of **Selected Questions**.

## Entry points

`QuestionTemplate.aspx` is the live page for this left-nav item. Menu id 31 is **Assign Question Template** under **Question Builder**. The markup is Telerik list boxes and a Submit button. There is no React root on the page. SystemModel-2 has no page that names a different live entry point.

| UI page | Purpose |
|---|---|
| `HRM/Settings/QuestionTemplate.aspx` | Pick a template, move questions, and submit the assignment |

`QuestionnaireHelper.cs` still calls the older names `SP_GetActiveQuestions` and `SP_InsertSelectedQuestion`. This page calls `QuestionsAndTemplatesBLL` and the `SP_AdminQB_*` constants in `DBConstant.cs`.

## Code → database call chain

Calls use Enterprise Library `GetStoredProcCommand`. `CommonDAL.GetTemplateList` goes through `DBHelper.m_returnDbObject` and still executes a stored procedure. `InsertSelectedQuestion` wraps the execute in a `TransactionScope`.

| Entry | Method | Stored procedure |
|---|---|---|
| Page load, available questions | `getAvailableQuestionList` (`QuestionTemplate.aspx.cs:146`) → `GetActiveQuestion` (`QuestionsAndTemplatesBLL.cs:18`) → `GetActiveQuestion` (`QuestionsAndTemplatesDAL.cs:20`) | `SP_AdminQB_GetActiveQuestions` |
| Page load, template names | `getAvailableTemplateList` (`QuestionTemplate.aspx.cs:154`) → `GetTemplateList` (`CommonBLL.cs:663`) → `GetTemplateList` (`CommonDAL.cs:282`) | `SP_SEP_GetExitInterviewTemplates` |
| Template change, selected questions | `cboTemplateName_SelectedIndexChanged` (`QuestionTemplate.aspx.cs:97`) → `GetAssignedQuestions` (`ResignationBLL.cs:203`) → `GetAssignedQuestions` (`ResignationDAL.cs:536`) | `SP_SEP_GetAssignedQuestions` → `FN_GetInterviewQuestionOrder` → `FN_GetInterviewTemplateLiveOrder` |
| Template change, available questions | same event → `GetActiveQuestion` (`QuestionsAndTemplatesBLL.cs:18`) | `SP_AdminQB_GetActiveQuestions` |
| Submit | `btnSubmit_Click` (`QuestionTemplate.aspx.cs:90`) → `insertSelectedQuestion` (`QuestionTemplate.aspx.cs:172`) → `InsertSelectedQuestion` (`QuestionsAndTemplatesBLL.cs:23`) → `InsertSelectedQuestion` (`QuestionsAndTemplatesDAL.cs:28`) | `SP_AdminQB_InsSelectedQuestion` |
| Page load and after a successful submit | `LogActivity` (`QuestionTemplate.aspx.cs:48` and `QuestionTemplate.aspx.cs:188`) → `CommonUtil.LogActivity` (`Common.cs:53`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` |

`DBConstant.cs:1124` maps `SP_GetActiveQuestions` to `SP_AdminQB_GetActiveQuestions`. `DBConstant.cs:1126` maps `SP_InsertSelectedQuestion` to `SP_AdminQB_InsSelectedQuestion`. The template-change call passes employee id `0`. Page load logs activity type 317 (`AssignQuestionTemplate`). A successful submit logs activity type 128 (`AddOrUpdateQuestionnaireTemplateMaster`).

## API endpoints

This page is a WebForms postback. It has no `HRMS.CoreAPI` controller and no PageMethod. The only client script closes the notification.

| Action | Mechanism | Parameters |
|---|---|---|
| First load | `Page_Load` when `IsPostBack` is false | Organisation from the global-access employer control |
| Template change | `cboTemplateName` `AutoPostBack` | Selected template id (`transid`), employer id, employee id `0` |
| Submit | `btnSubmit_Click` | Template id, selected question ids joined with commas, logged-in employee id |

`GET /masterquebank/getQuestionTemplateUsage` belongs to Master Question Bank (`masterquestionbankRoutes.js`). This aspx does not call it.

## Stored procedures & tables involved

The template-change read now goes through the interview-order functions (PBI 176763). With employee id 0, `InterviewType` and `SourceDetailId` stay null, so the issued-sequence predicate matches no row and `FN_GetInterviewTemplateLiveOrder` supplies the list. `llm-wiki/reference/tables/hrms.md` describes `TAssignedQuestions`, `TQuestionnaireMaster`, `TExitInterviewTemplate`, and `THrmsModules`. It does not describe `TTemplateModule`, `TTemplateModuleCategory`, or `TInterviewIssuedQuestionSequence`.

| Object | File | Purpose |
|---|---|---|
| `SP_AdminQB_GetActiveQuestions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminQB_GetActiveQuestions.sql` | Active questions for the organisation, including `IsScoringEnabled` and `MaxScore` |
| `SP_SEP_GetExitInterviewTemplates` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_GetExitInterviewTemplates.sql` | Active template names joined to a module. Default `@ModuleId` is 8. This page sends null, so every module is returned. Also returns introductory-content columns |
| `SP_SEP_GetAssignedQuestions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_GetAssignedQuestions.sql` | Assigned questions. A template id greater than 0 uses the order functions. Separation module id comes from `THrmsModules.ModuleName = 'Separation'`, else 13 |
| `FN_GetInterviewQuestionOrder` | `HRMS-DATABASE/HRMS/FUNCTIONS/FN_GetInterviewQuestionOrder.sql` | Issued order when interview type and source id match, otherwise the live template order |
| `FN_GetInterviewTemplateLiveOrder` | `HRMS-DATABASE/HRMS/FUNCTIONS/FN_GetInterviewTemplateLiveOrder.sql` | Current `TAssignedQuestions` rows for one template, left-joined to category and module, filtered to the module id passed in |
| `SP_AdminQB_InsSelectedQuestion` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminQB_InsSelectedQuestion.sql` | Delete assignment rows for one template, then insert the split question ids |
| `Split` | `HRMS-DATABASE/HRMS/FUNCTIONS/Split.sql` | Split the comma-separated question ids. Result column is `Data` |
| `Sp_SEP_GetExitIntTempIdByEmpId` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_SEP_GetExitIntTempIdByEmpId.sql` | Template id from an open resignation or termination. Runs only when `@Employeeid > 0`. This page passes 0 |
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Activity row on load and after submit |
| `TQuestionnaireMaster` | `HRMS-DATABASE/HRMS/TABLES/TQuestionnaireMaster.sql` | Question text and active flag. `llm-wiki/reference/tables/hrms.md` |
| `TExitInterviewTemplate` | `HRMS-DATABASE/HRMS/TABLES/TExitInterviewTemplate.sql` | Template name (`Transid` is the combo value). `llm-wiki/reference/tables/hrms.md` |
| `TTemplateModule` | `HRMS-DATABASE/HRMS/TABLES/TTemplateModule.sql` | Template-to-module link |
| `TTemplateModuleCategory` | `HRMS-DATABASE/HRMS/TABLES/TTemplateModuleCategory.sql` | Section under a template module. The live-order join uses it |
| `TAssignedQuestions` | `HRMS-DATABASE/HRMS/TABLES/TAssignedQuestions.sql` | Question ids stored against a template. `llm-wiki/reference/tables/hrms.md` |
| `THrmsModules` | `HRMS-DATABASE/HRMS/TABLES/THrmsModules.sql` | Module name. The reload keeps Separation. `llm-wiki/reference/tables/hrms.md` |
| `TInterviewIssuedQuestionSequence` | `HRMS-DATABASE/HRMS/DDL/176763_InterviewTemplateSequence_DDL.sql` | Order frozen for one interview. This page's null interview type and source id do not match a row |

`TemModCategoryId` and `IsActive` on `TAssignedQuestions` are added in `HRMS-DATABASE/HRMS/DDL/77539_Alter Statement for TAssignedQuestions.sql`. `QuestionSequence` and `TTemplateModuleCategory.SectionSequence` are added in `HRMS-DATABASE/HRMS/DDL/176763_InterviewTemplateSequence_DDL.sql`. `IsScoringEnabled` and `MaxScore` on `TQuestionnaireMaster` are added in `HRMS-DATABASE/HRMS/DDL/172253 _DDL_Statement.sql`. `IsIntroductoryContentEnabled` on `TExitInterviewTemplate` is added in `HRMS-DATABASE/HRMS/DDL/114976.sql`. The list boxes bind `QuestionnaireId`, `QuestionnaireText`, `transid`, and `TemplateName` only.

## Table relationships

No foreign key is declared between the tables this page reads and writes. The edges below are the joins in `SP_SEP_GetExitInterviewTemplates`, `FN_GetInterviewTemplateLiveOrder`, and `FN_GetInterviewQuestionOrder`, plus the template id the insert stores. `TEmployeeExitInterviewDetails` has a declared foreign key to `TQuestionnaireMaster`. This page does not read that table.

```mermaid
erDiagram
  TExitInterviewTemplate {
    int Transid
    varchar TemplateName
    int employerid
    bit Isdeleted
    bit IsIntroductoryContentEnabled
  }
  TTemplateModule {
    int TemplateModuleId PK
    int TemplateId
    int ModuleId
    int EmployerId
  }
  THrmsModules {
    int ModuleId PK
    nvarchar ModuleName
  }
  TTemplateModuleCategory {
    int TemplateModuleCategoryId PK
    int TemplateModuleId
    int SectionSequence
    int EmployerId
  }
  TQuestionnaireMaster {
    int QuestionnaireId PK
    nvarchar QuestionnaireText
    bit IsActive
    int employerid
    bit IsScoringEnabled
  }
  TAssignedQuestions {
    int Transid
    int TemplateId
    int QuestionId
    int TemModCategoryId
    int QuestionSequence
    int createdby
  }
  TInterviewIssuedQuestionSequence {
    int IssuedQuestionSequenceId PK
    varchar InterviewType
    int SourceDetailId
    int TemplateId
    int QuestionId
  }
  TExitInterviewTemplate ||--o{ TTemplateModule : "Transid to TemplateId (no FK declared)"
  THrmsModules ||--o{ TTemplateModule : "ModuleId (no FK declared)"
  TTemplateModule ||--o{ TTemplateModuleCategory : "TemplateModuleId (no FK declared)"
  TTemplateModuleCategory ||--o{ TAssignedQuestions : "TemModCategoryId (no FK declared)"
  TQuestionnaireMaster ||--o{ TAssignedQuestions : "QuestionId (no FK declared)"
  TExitInterviewTemplate ||--o{ TAssignedQuestions : "TemplateId (no FK declared)"
  TExitInterviewTemplate ||--o{ TInterviewIssuedQuestionSequence : "TemplateId (no FK declared)"
  TQuestionnaireMaster ||--o{ TInterviewIssuedQuestionSequence : "QuestionId (no FK declared)"
```

## Known gaps

- Submit deletes every `TAssignedQuestions` row for the template, then inserts rows with a null `TemModCategoryId` and a null `QuestionSequence`. The template-change read keeps rows whose category module is Separation, so the saved rows stay out of **Selected Questions**. The same delete removes category rows that Set Interview Template stored for that template id.
- The template dropdown sends `ModuleId` as null. The procedure default `@ModuleId = 8` applies only when the parameter is omitted, so this page lists every active module. The selected-question read still keeps Separation.
- `SP_SEP_GetAssignedQuestions` calls `Sp_SEP_GetExitIntTempIdByEmpId` only when `@Employeeid > 0`. This page always passes 0. With a null interview type and source id, `FN_GetInterviewQuestionOrder` matches no `TInterviewIssuedQuestionSequence` row and uses the live order. The procedure's other branch (employee id and template id both not greater than 0) still inner-joins `TemModCategoryId` and `ModuleName = 'Separation'` and has no template-id filter. A selected template takes the live-order branch instead.
- Removing a question from **Available Questions** compares text after the last period (`QuestionTemplate.aspx.cs` around the `Split('.').Last()` check). A question whose text contains a period can remain in the available list.
- `QuestionnaireHelper` calls `SP_GetActiveQuestions` and `SP_InsertSelectedQuestion`. Those procedure files still replace `TAssignedQuestions` the same way. This page calls the `SP_AdminQB_*` names.
- The DAL sends `templateId` as `DbType.String`. The procedure parameter is `Int`.
- The llm-wiki catalog lists `TQuestionCategory` beside `TQuestionnaireMaster`. Inventoried `baseline-ddl-0050` adds `CategoryId` and `fk_TQuestionCategory_CategoryId`, and `baseline-ddl-0051` runs `DDL/104633/RollBack.sql`, which drops that column, that foreign key, and `TQuestionCategory`. These procedures do not read `CategoryId`.
- If `GetTabsByMenu(31)` returns tabs and none of them has `MenuId` 31, `FirstOrDefault` is null and reading `IsEditable` throws. An empty tab list hides Submit.
- SystemModel-2 does not document this page. Master Question Bank's usage API is a different screen. The DB repo has no `llm-wiki` folder; the catalog text was read from the Backstage mirror.

## Reference

Confidence is high because the aspx, the BLL and DAL methods, `SP_SEP_GetAssignedQuestions`, and both order functions were read. The category filter is what `FN_GetInterviewTemplateLiveOrder` does when the Separation module id is passed. Nothing was executed.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Settings/QuestionTemplate.aspx`
- `HRMS.Web/HRMS.Web/HRM/Settings/QuestionTemplate.aspx.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Masters/QuestionsAndTemplatesBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Masters/QuestionsAndTemplatesDAL.cs`
- `HRMS.Shared/HRMS.DataContract/Recruitment/SelectedQuestions.cs`
- `HRMS.Shared/HRMS.BusinessLayer/CommonBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/CommonDAL.cs`
- `HRMS.Shared/HRMS.BusinessLayer/Separation/ResignationBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Separation/ResignationDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/QuestionnaireHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/ActivityLog/ActivityLog.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `docs/SystemModels/SystemModel-2/` (no page for this screen)

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminQB_GetActiveQuestions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminQB_InsSelectedQuestion.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_GetAssignedQuestions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SEP_GetExitInterviewTemplates.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetActiveQuestions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertSelectedQuestion.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_SEP_GetExitIntTempIdByEmpId.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/FN_GetInterviewQuestionOrder.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/FN_GetInterviewTemplateLiveOrder.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Split.sql`
- `HRMS-DATABASE/HRMS/TABLES/TAssignedQuestions.sql`
- `HRMS-DATABASE/HRMS/TABLES/TQuestionnaireMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TExitInterviewTemplate.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTemplateModule.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTemplateModuleCategory.sql`
- `HRMS-DATABASE/HRMS/TABLES/THrmsModules.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeExitInterviewDetails.sql`
- `HRMS-DATABASE/HRMS/DDL/77539_Alter Statement for TAssignedQuestions.sql`
- `HRMS-DATABASE/HRMS/DDL/176763_InterviewTemplateSequence_DDL.sql`
- `HRMS-DATABASE/HRMS/DDL/172253 _DDL_Statement.sql`
- `HRMS-DATABASE/HRMS/DDL/114976.sql`
- `HRMS-DATABASE/HRMS/DDL/104633/2_Alter_TQuestionnaireMaster.sql`
- `HRMS-DATABASE/HRMS/DDL/104633/RollBack.sql`
- `HRMS-DATABASE/HRMS/DML/123448-Update Script to QA.sql` (menu id 31)
- `llm-wiki/reference/tables/hrms.md` (read from `apps/backstage/content/llm-wiki/reference/tables/hrms.md`)
