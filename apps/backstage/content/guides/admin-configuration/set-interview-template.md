---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Set Interview Template
---

# Set Interview Template

## Overview

An HR administrator needs one named questionnaire they can attach to a recruitment interview or to a separation exit interview. They open **Admin Configuration → Question Builder → Set Interview Template**. They type a template name, map it to **Recruitment** or **Separation**, pick active questions from the question bank, optionally group those questions into categories, and mark the template Active or Inactive. Create and copy post a new template. Update posts a change to that same template. Those saves are rejected before any row is written. Delete hides the header and removes its module, categories, and assigned questions.

The browser will not open edit or delete when the list says the template is already used. Usage for separation is a resignation or termination row that points at the template. Usage for recruitment is a candidate interview row that points at the template. Copy is not blocked by that check.

Questions themselves are not written on this screen. The picker reads active rows from `TQuestionnaireMaster`. The sibling Question Builder page is the one that authors those questions. This screen also does not collect interview scoring, introductory text, or a section order. The insert and update procedures require `@UDT_QuestionSequence`, and that table parameter has no default. The recruitment data layer does not pass it, so SQL Server rejects create and update before the procedure body runs. No template, category, question, or audit row is written. Delete does not use that parameter and still runs.

There is no `llm-wiki` domain page for this builder. Table blurbs for the header, the question bank, assigned questions, modules, resignation, termination, candidate interviews, and grid config are in `llm-wiki/reference/tables/hrms.md`. `TTemplateModule`, `TTemplateModuleCategory`, and `TInterviewTemplateSequenceAudit` are not in that catalog.

**Who's involved:**

- **HR administrator** — creates, copies, updates, and deletes templates for the employer in the query string, or for their own employer when that query is absent.
- **Recruitment and separation screens** — can open this page with `templateId` and a `RedirectUrl`, then send the administrator back. They do not own the save.
- **Interviewer or exiting employee** — never opens this page. Later screens read the template this page saved. Freezing that order onto one interview happens when the interview is initiated, not on this page.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration, Question Builder, Set Interview Template"] --> Host["InterviewTemplate.aspx"]
  Host --> React["SetInterviewTemplate"]
  React --> LoadQ["GET getQuestionFromQuestionBuilder"]
  React --> LoadL["GET getQuestionBuilderList"]
  React --> GridGet["GET getGridConfig"]
  LoadQ --> QSp["SP_AdminQB_GetActiveQuestions"]
  QSp --> QTbl["TQuestionnaireMaster"]
  LoadL --> LSp["SP_GetQuestionBuildersList"]
  LSp --> Header["TExitInterviewTemplate"]
  LSp --> Usage["Resignation, termination, and candidate interview rows"]
  React --> Create["POST insertQuestionBuilder"]
  React --> Copy["Copy fills the form, then Create"]
  Copy --> Create
  Create --> ISp["SP_InsertTQuestionBuilders"]
  ISp --> Reject["Rejected - sequence table was not supplied"]
  React --> Gate{"Used on an interview, resignation, or termination?"}
  Gate -->|yes| Block["Browser blocks edit and delete"]
  Gate -->|no| Update["POST updateQuestionBuilder"]
  Gate -->|no| Delete["POST deleteQuestionBuilderTemplate"]
  Update --> USp["SP_UpdateTQuestionBuilders"]
  USp --> Reject
  Delete --> DSp["SP_DeleteTemplateModule"]
  DSp --> Header
  React --> GridSet["POST setGridConfig"]
  GridGet --> GSp["SP_RRS_GetGridConfig"]
  GridSet --> SSp["SP_RRS_InsertGridConfig"]
  GSp --> Cfg["TRRSPageConfig"]
  SSp --> Cfg
```

The module radios are fixed values: Recruitment is module id 8, Separation is module id 13. The on-screen label for Separation is spelled `Sepration`. The module radio is disabled while a template is open for edit. Column order for grid id `setInterviewQuestion_Grid` is a separate save on `TRRSPageConfig`. The grid itself still shows only template name, mapped module, status, and actions. The list procedure also returns section count, question count, created by, created on, and mapped interview count, and this grid does not bind those columns.

When `@UDT_QuestionSequence` is supplied, `SP_InsertTQuestionBuilders` and `SP_UpdateTQuestionBuilders` write the header, `TTemplateModule`, `TTemplateModuleCategory`, and `TAssignedQuestions`, then `SP_ApplyInterviewTemplateSequence` numbers `SectionSequence` and `QuestionSequence` and inserts `TInterviewTemplateSequenceAudit` when the order JSON changes. This screen's data layer does not supply that table, so those writes do not run.

## Request journey

### HR administrator — create a template

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Set Interview Template
  participant App as Recruitment API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator saves a new template
  Admin->>UI: Name, Recruitment or Separation, questions, Active or Inactive, Create
  UI->>App: POST /api/recruitment/insertQuestionBuilder
  App->>SP: SP_InsertTQuestionBuilders
  SP-->>App: required sequence parameter was not sent
  Note over Admin,DB: End - no template row is written and the grid is unchanged
```

The success handler never runs, so there is no success toast and no navigation back through `RedirectUrl`. The catch only logs the error. Update takes the same path through `SP_UpdateTQuestionBuilders` and stops the same way. Delete calls `SP_DeleteTemplateModule`, which sets `TExitInterviewTemplate.Isdeleted` and removes the child rows. The browser skips edit and delete when the list marks the template as used. Copy fills the form, clears the name and template ids, and posts the same create call, which is rejected the same way.

## Entry points

`InterviewTemplate.aspx` is a host. Its markup loads `QuestionBuilder_React/BuildJS/questionbuilder.min.js` and leaves a `div#rmRoot`. `Routes.jsx` matches `/HRM/Settings/InterviewTemplate.aspx` and renders `InterviewTemplate.jsx`, which renders `SetInterviewTemplate.jsx`. Every method in `InterviewTemplate.aspx.cs` is commented out, so the page does not post back to those WebForms handlers.

`docs/SystemModels/SystemModel-2` has no workflow or context page for this URL. The breadcrumb on the React screen is Home, Admin Configuration, Question Builder, Set Interview Template.

| UI page | Purpose |
|---|---|
| `HRM/Settings/InterviewTemplate.aspx` | Host for the React screen |
| `HRM/QuestionBuilder_React/Areas/InterviewTemplate/SetInterviewTemplate.jsx` | Template form, grid, create, copy, update, delete |
| Same URL with `templateId`, `EmployerId`, `TabName`, `mode`, and `RedirectUrl` | Open one template from a recruitment or separation screen, then return |

## Code → database call chain

The exported API constants are the unversioned `/recruitment/...` paths at the bottom of `apiURLConstants.js`. Earlier `/v2` and `/v3` copies of the same keys sit inside a block comment. `app.js` mounts `routeIndex` at `/api`, and `routeIndex.js` mounts the unversioned recruitment router. That router uses `recruitmentDAL.js`.

| Entry | Method | Stored procedure |
|---|---|---|
| Question picker | `getQuestionFromQuestionBuilder` (`SetInterviewTemplate.jsx:355`) → `GetQuestionFromQuestionBuilder` (`recruitmentController.js:5131`) → `recruitmentDAL.js:10056` | `SP_AdminQB_GetActiveQuestions` |
| Template grid | `getQuestionBuilderList` (`SetInterviewTemplate.jsx:362`) → `GetQuestionBuilderList` (`recruitmentController.js:5140`) → `recruitmentDAL.js:10075` | `SP_GetQuestionBuildersList`, which executes `Sp_OpenEncryptionKeys` and `SP_CloseEncryptionKey` and calls `FN_GetInterviewTemplateEmployeeDisplay` |
| Create and copy | `handleSubmit` (`SetInterviewTemplate.jsx:795`) → `InsertQuestionBuilder` (`recruitmentController.js:5168`) → `recruitmentDAL.js:10097` | `SP_InsertTQuestionBuilders`. The body would execute `SP_ApplyInterviewTemplateSequence`. This call does not enter the body |
| Update | `handleUpdate` (`SetInterviewTemplate.jsx:879`) → `UpdateQuestionBuilder` (`recruitmentController.js:5182`) → `recruitmentDAL.js:10153` | `SP_UpdateTQuestionBuilders`. The body would call `FN_GetInterviewTemplateSequenceJson` and execute `SP_ApplyInterviewTemplateSequence`. This call does not enter the body |
| Delete | `handleDeleteTemplate` (`SetInterviewTemplate.jsx:973`) → `DeleteQuestionBuilderTemplate` (`recruitmentController.js:5196`) → `recruitmentDAL.js:10209` | `SP_DeleteTemplateModule` |
| Column order load | `getGridFormat` (`SetInterviewTemplate.jsx:1000`) → `GetGridConfig` (`recruitmentController.js:2525`) → `recruitmentDAL.js:6642` | `SP_RRS_GetGridConfig` |
| Column order save | `Grid.onSaveGrid` (`grid.jsx:2180`) → `SetGridConfig` (`recruitmentController.js:2534`) → `recruitmentDAL.js:6657` | `SP_RRS_InsertGridConfig` |

Delete and the grid-config write begin a SQL transaction in the DAL and commit it after the procedure returns. Create and update begin a transaction, the procedure call fails, and the DAL rolls it back. The question and list reads do not use a transaction.

`InsertQuestionBuilder` and `UpdateQuestionBuilder` pass the category table, scoring flag, and cutoff. They do not pass `@UDT_QuestionSequence`. That parameter is required and has no default, so the procedure is not entered. Inside the body, `SP_ApplyInterviewTemplateSequence` would call `FN_GetInterviewTemplateSequenceJson` and insert `TInterviewTemplateSequenceAudit` when the order JSON changed. An empty sequence table would skip the builder-order update and then number sections and questions `1..n`. This screen never sends that empty table.

## API endpoints

All of these routes use `Authorize` in `RecruitmentRoutes.js`. The five question-builder routes are registered twice in that file (lines 366 and 382). Both registrations call the same controller methods. `routeIndex.js` does not mount `RecruitmentRoutes_V2.js` or `RecruitmentRoutes_V3.js`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/recruitment/getQuestionFromQuestionBuilder` | `employerId` query, required by the procedure | Active questions for the picker, including `IsScoringEnabled` and `MaxScore` | `RecruitmentRoutes.js:366`, `recruitmentController.js:5131` |
| GET | `/api/recruitment/getQuestionBuilderList` | `employerId` query, required by the procedure | Three result sets: templates, categories in section order, and candidate-interview usage | `RecruitmentRoutes.js:367`, `recruitmentController.js:5140` |
| POST | `/api/recruitment/insertQuestionBuilder` | JSON body. Screen sends `TemplateName`, `CreatedBy`, `ModuleId`, `EmployerId`, `IsActive`, `UDT_QuestionCategory`, `TemplateId`, `TemplateModuleId`. `CreatedBy`, `ModuleId`, `EmployerId`, `IsActive`, and the category table are required by the procedure. `TemplateName`, `TemplateId`, and `TemplateModuleId` are optional. `IsIntroductoryContentEnabled` defaults to 0 and `IntroductoryContent` defaults to null. `UDT_QuestionSequence` is required and has no default. `IsInterviewScoringEnabled` and `CutoffScore` have no default | Create a template when `TemplateId` is null | `RecruitmentRoutes.js:368`, `recruitmentController.js:5168` |
| POST | `/api/recruitment/updateQuestionBuilder` | Same body. `TemplateName`, `TemplateId`, and `TemplateModuleId` are required by the update procedure. `IsIntroductoryContentEnabled` defaults to null, which leaves the stored introductory text unchanged | Update the live template | `RecruitmentRoutes.js:369`, `recruitmentController.js:5182` |
| POST | `/api/recruitment/deleteQuestionBuilderTemplate` | JSON `TemplateId` and `EmployerId` | Soft-delete the header and delete child rows | `RecruitmentRoutes.js:370`, `recruitmentController.js:5196` |
| GET | `/api/recruitment/getGridConfig` | Query `employerId`, `employeeId`, `gridId`. The handler passes `employerId`, `req.EID`, and `gridId` | Saved column order | `RecruitmentRoutes.js:214`, `recruitmentController.js:2525` |
| POST | `/api/recruitment/setGridConfig` | JSON `EmployerId`, `EmployeeId`, `PageName`, `ConfigType`, `Config`. This screen sends `PageName` `setInterviewQuestion_Grid` and `ConfigType` `GridFormat` | Insert or update column order | `RecruitmentRoutes.js:215`, `recruitmentController.js:2534` |

`UDT_QuestionCategory` on the wire is an array of `{ category, questionIds, TemplateModuleCategoryId, IsDeleted }`. The DAL splits `questionIds` on commas into one `UDT_TQuestionCategory` row per question before it calls the procedure. The DAL also sends `IsInterviewScoringEnabled` and `CutoffScore`. When scoring is omitted or false, the controller clears the cutoff. When scoring is true, the cutoff must be a number from 1 to 100 or the handler returns HTTP 400. This screen does not send either field, so the DAL would store scoring off and a null cutoff if the procedure ran. It does not send introductory content or `UDT_QuestionSequence`. Introductory content has a default. The sequence table does not, and that is what rejects the call.

The first list result set flags `IsTemplateUsed` when a resignation or termination row points at the template. The third result set is one row per template that appears on `TRRSCandidateInterview`. Edit and delete treat a matching third-set row as "already used in Interview section" and a first-set `IsTemplateUsed` of 1 as "already used in Seperation section". An Active template then asks for delete confirmation. An Inactive template deletes immediately.

## Stored procedures & tables involved

This screen's create and update calls do not enter `SP_InsertTQuestionBuilders` or `SP_UpdateTQuestionBuilders`, because `@UDT_QuestionSequence` is required and is not passed. The rows below describe what those scripts do when that table is supplied. Pages for the procedures that have a database article are under `/docs/database/hrms/`. The list procedure, and the insert and update bodies, call other procedures and functions. Delete and the two grid procedures do not.

| Object | File | Purpose |
|---|---|---|
| [`SP_AdminQB_GetActiveQuestions`](/docs/database/hrms/SP_AdminQB_GetActiveQuestions) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminQB_GetActiveQuestions.sql` | Active question-bank rows for one employer, including scoring columns. `TQuestionnaireMaster` is described in `llm-wiki/reference/tables/hrms.md` |
| [`SP_GetQuestionBuildersList`](/docs/database/hrms/SP_GetQuestionBuildersList) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetQuestionBuildersList.sql` | Template grid, ordered categories, and which templates already appear on a candidate interview. Opens encryption keys so `FN_GetInterviewTemplateEmployeeDisplay` can read `Fn_GetEmployeeName` and `TEmployeeInfo`. `TExitInterviewTemplate` and `TAssignedQuestions` are in `llm-wiki/reference/tables/hrms.md` |
| [`SP_InsertTQuestionBuilders`](/docs/database/hrms/SP_InsertTQuestionBuilders) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertTQuestionBuilders.sql` | Insert header, module map, categories, and assigned questions, then call `SP_ApplyInterviewTemplateSequence` |
| [`SP_UpdateTQuestionBuilders`](/docs/database/hrms/SP_UpdateTQuestionBuilders) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateTQuestionBuilders.sql` | Update the header and reconcile categories and questions, then call `SP_ApplyInterviewTemplateSequence`. Does not change `TTemplateModule.ModuleId` |
| [`SP_DeleteTemplateModule`](/docs/database/hrms/SP_DeleteTemplateModule) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DeleteTemplateModule.sql` | Mark the header deleted and remove child rows |
| `SP_ApplyInterviewTemplateSequence` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ApplyInterviewTemplateSequence.sql` | Number `SectionSequence` and `QuestionSequence`, then insert `TInterviewTemplateSequenceAudit` when `FN_GetInterviewTemplateSequenceJson` changed |
| `FN_GetInterviewTemplateSequenceJson` | `HRMS-DATABASE/HRMS/FUNCTIONS/FN_GetInterviewTemplateSequenceJson.sql` | JSON of section order and question ids for one template module |
| `FN_GetInterviewTemplateEmployeeDisplay` | `HRMS-DATABASE/HRMS/FUNCTIONS/FN_GetInterviewTemplateEmployeeDisplay.sql` | Creator display text `Name (EmploymentNumber)` for the list |
| [`SP_RRS_GetGridConfig`](/docs/database/hrms/SP_RRS_GetGridConfig) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetGridConfig.sql` | Read `TRRSPageConfig`. That table is in `llm-wiki/reference/tables/hrms.md` |
| [`SP_RRS_InsertGridConfig`](/docs/database/hrms/SP_RRS_InsertGridConfig) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_InsertGridConfig.sql` | Insert or update one grid-format row |

`THrmsModules`, `TResignationDetails`, `TTerminationDetail`, and `TRRSCandidateInterview` are read by the list procedure and are also in that table catalog. The catalog's related columns for those four tables are other parents (`TEmployee`, `TRRSCandidate`, and so on). This page joins them by template id, and those template columns have no foreign key in the table scripts.

## Table relationships

No foreign key in the table scripts links `TExitInterviewTemplate` to its module, categories, questions, sequence audit, resignation rows, termination rows, or candidate interviews. `TRRSCandidateInterview` does declare a foreign key from `CandidateId` to `TRRSCandidate`. That key is not how this page finds a template. `TResignationDetails` and `TTerminationDetail` declare foreign keys to the employee and to separation or termination reason, and `ExitInterviewTemplateId` is not one of those keys. `TInterviewTemplateSequenceAudit` has a primary key and no foreign key.

```mermaid
erDiagram
  TExitInterviewTemplate {
    int Transid
    varchar TemplateName
    int IsActive
    int employerid
    bit Isdeleted
    bit IsInterviewScoringEnabled
    decimal CutoffScore
    bit IsIntroductoryContentEnabled
    nvarchar IntroductoryContent
    datetime CreatedDate
  }
  TTemplateModule {
    int TemplateModuleId
    int TemplateId
    int ModuleId
    int EmployerId
  }
  THrmsModules {
    int ModuleId
    nvarchar ModuleName
  }
  TTemplateModuleCategory {
    int TemplateModuleCategoryId
    varchar CategoryName
    int TemplateModuleId
    int SectionSequence
    int EmployerId
  }
  TAssignedQuestions {
    int Transid
    int TemplateId
    int QuestionId
    int TemModCategoryId
    int QuestionSequence
  }
  TQuestionnaireMaster {
    int QuestionnaireId
    nvarchar QuestionnaireText
    nvarchar ControlType
    int employerid
  }
  TInterviewTemplateSequenceAudit {
    int SequenceAuditId
    int TemplateId
    int TemplateModuleId
    varchar ActionType
    nvarchar OldSequence
    nvarchar NewSequence
  }
  TResignationDetails {
    int ExitInterviewTemplateId
  }
  TTerminationDetail {
    int ExitInterviewTemplateId
  }
  TRRSCandidateInterview {
    int TemplateId
    int CandidateId
  }
  TRRSPageConfig {
    int ConfigId
    varchar PageName
    int EmployerId
    int EmployeeId
  }
  TExitInterviewTemplate ||--o{ TTemplateModule : "TemplateId (no FK declared)"
  THrmsModules ||--o{ TTemplateModule : "ModuleId (no FK declared)"
  TTemplateModule ||--o{ TTemplateModuleCategory : "TemplateModuleId (no FK declared)"
  TExitInterviewTemplate ||--o{ TAssignedQuestions : "TemplateId (no FK declared)"
  TTemplateModuleCategory ||--o{ TAssignedQuestions : "TemModCategoryId (no FK declared)"
  TQuestionnaireMaster ||--o{ TAssignedQuestions : "QuestionId (no FK declared)"
  TExitInterviewTemplate ||--o{ TInterviewTemplateSequenceAudit : "TemplateId (no FK declared)"
  TExitInterviewTemplate ||--o{ TResignationDetails : "ExitInterviewTemplateId (no FK declared)"
  TExitInterviewTemplate ||--o{ TTerminationDetail : "ExitInterviewTemplateId (no FK declared)"
  TExitInterviewTemplate ||--o{ TRRSCandidateInterview : "TemplateId (no FK declared)"
```

`IsInterviewScoringEnabled` and `CutoffScore` come from `DDL/172253 _DDL_Statement.sql`. `IsIntroductoryContentEnabled` and `IntroductoryContent` come from `DDL/114976.sql`. `SectionSequence`, `QuestionSequence`, the `CreatedDate` widening to `DATETIME`, and `TInterviewTemplateSequenceAudit` come from `DDL/176763_InterviewTemplateSequence_DDL.sql`. `TemModCategoryId` comes from `DDL/77539_Alter Statement for TAssignedQuestions.sql`. The baseline `CREATE TABLE` scripts for those tables do not list the later columns. `TRRSPageConfig` is the grid-layout table and has no foreign key to the template.

## Known gaps

- `InterviewTemplate.aspx.cs` is commented out. The live screen is the Question Builder React bundle.
- `HRM/recruitmentmanagement_react/src/features/InterviewTemplate/SetInterviewTemplate.js` is a second client. This aspx does not load it. Its route in `recruitmentmanagement_react/src/Routes.js` is commented out.
- `docs/SystemModels/SystemModel-2` does not name this screen. The file `domain/contexts/hr-core.md` cited by the 2026-11-06 guide is not in the tree.
- The create and update payloads from this screen omit `IsInterviewScoringEnabled` and `CutoffScore`. The DAL would store scoring off and a null cutoff if the procedure ran.
- The same payloads omit `IsIntroductoryContentEnabled`, `IntroductoryContent`, and `UDT_QuestionSequence`. Introductory content has a default. `@UDT_QuestionSequence` does not. Create and update are rejected before any row is written. The success path that navigates with `RedirectUrl` does not run. The catch only writes the error to the console.
- `SP_InsertTQuestionBuilders` writes only when `@TemplateId` is null, and only after the sequence table is accepted. A create call that already has a template id returns without inserting.
- The list procedure returns section count, question count, created by, created on, introductory-content flags, and `MappedInterviewCount`. The React grid does not define columns for them.
- `SP_DeleteTemplateModule` does not read resignation, termination, or candidate-interview usage, and its `@EmployerId` parameter is unused. The browser is what blocks a used template. Copy does not use that block.
- `SP_UpdateTQuestionBuilders` does not update `TTemplateModule.ModuleId`. The module radios are disabled during edit. It also does not change `CreatedBy` or `CreatedDate`. Those update rules apply only after the sequence table is accepted.
- The create success handler evaluates `redirectUrl.replace` with no empty check, then navigates. That handler is not reached while the sequence parameter is missing. The catch only writes the error to the console.
- The third list result set's own `IsTemplateUsed` column counts resignation rows only, while the set itself is an inner join to `TRRSCandidateInterview`. The screen ignores that column and uses whether a row exists.
- `SP_RRS_GetGridConfig` and `SP_RRS_InsertGridConfig` serve other recruitment grids as well. This page uses `setInterviewQuestion_Grid`. The get handler passes `req.EID` into `@EmployeeId` and does not pass the query-string `employeeId`.
- V2 and V3 copies of these routes exist in source. The exported URL constants that this screen uses are unversioned, and `routeIndex.js` mounts the unversioned recruitment router only.
- `TInterviewIssuedQuestionSequence` freezes order when an interview is initiated. This page does not write it.
- `TTemplateModule`, `TTemplateModuleCategory`, `TInterviewTemplateSequenceAudit`, and `TInterviewIssuedQuestionSequence` have no row in `llm-wiki/reference/tables/hrms.md`. The `llm-wiki` tree was not present under the database repo in this workspace. The citations above are the Backstage mirror of that catalog.

## Reference

Confidence is high because the host page, the React save path, the unversioned recruitment controller and DAL, and the procedure and function scripts named below were read.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Settings/InterviewTemplate.aspx`
- `HRMS.Web/HRMS.Web/HRM/Settings/InterviewTemplate.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/Routes.jsx`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/Areas/InterviewTemplate/InterviewTemplate.jsx`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/Areas/InterviewTemplate/SetInterviewTemplate.jsx`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/SharedComponent/Grid/grid.jsx`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/recruitmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/recruitmentDAL.js`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (read from the Backstage mirror `apps/backstage/content/llm-wiki/reference/tables/hrms.md`; no domain page covers this builder)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminQB_GetActiveQuestions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetQuestionBuildersList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertTQuestionBuilders.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateTQuestionBuilders.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DeleteTemplateModule.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ApplyInterviewTemplateSequence.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_GetGridConfig.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_RRS_InsertGridConfig.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/FN_GetInterviewTemplateSequenceJson.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/FN_GetInterviewTemplateEmployeeDisplay.sql`
- `HRMS-DATABASE/HRMS/UDT/UDT_TQuestionCategory.sql`
- `HRMS-DATABASE/HRMS/UDT/UDT_TQuestionCategorySequence.sql`
- `HRMS-DATABASE/HRMS/TABLES/TExitInterviewTemplate.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTemplateModule.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTemplateModuleCategory.sql`
- `HRMS-DATABASE/HRMS/TABLES/TAssignedQuestions.sql`
- `HRMS-DATABASE/HRMS/TABLES/TQuestionnaireMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSPageConfig.sql`
- `HRMS-DATABASE/HRMS/DDL/172253 _DDL_Statement.sql`
- `HRMS-DATABASE/HRMS/DDL/114976.sql`
- `HRMS-DATABASE/HRMS/DDL/176763_InterviewTemplateSequence_DDL.sql`
- `HRMS-DATABASE/HRMS/DDL/77539_Alter Statement for TAssignedQuestions.sql`
