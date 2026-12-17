---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Add Questionnaire
---

# Add Questionnaire

## Overview

An HR administrator keeps the question bank that interview templates and exit interviews later assign. They open **Admin Configuration → Question Builder → Add Questionnaire**. The left-nav page is `~/HRM/Settings/AddQuestionnarie.aspx` (the file name spells Questionnarie). The breadcrumb on the screen is Home, Admin Configuration, Question Builder, Add Questionnaire. The WebForms page does not post questionnaire data back to a BLL. `Page_Load` records activity type `AddOrUpdateQuestionnaireMaster` and copies the logged-in user into hidden fields. The Question Builder React bundle mounts in `rmRoot`. `Routes.jsx` renders `AddQuestionnarie` for that same path. `QuestionBuilderSetupSlice` reads `hdnEmpId` and `hdnEmployerId` into `userInfo`.

On load the screen lists every question for the employer from `SP_GetQuestionnarie`. Submit and Update both post to `AddQuestionnaireDetails`, which runs `SP_AddQuestionnarieDeatils`. A new question is sent with `QuestionnaireId` 0. A selected row is sent with that row's id, and the procedure updates `TQuestionnaireMaster` when the id exists. Otherwise it inserts, unless the same question text already exists for the employer. Delete first checks the second result set of `SP_GetQuestionBuildersList` so a question already listed on a template category is not removed. If that check passes, `SP_DeleteQuestionnarieDeatils` still refuses the delete when `TAssignedQuestions` or `TEmployeeExitInterviewDetails` references the id.

The form captures question text (500 characters), mandatory, status, and answer type: Option Button, Check Box, Free Text, Star Rating, or Range 1-5. Option Button and Check Box collect choice values joined with `~`. Those types, plus the two rating types, can add a comment box and mark that comment mandatory. Status can be set to InActive only while one row is selected. The grid search, sort, and paging stay in the browser. This form does not send scoring fields. The v1 controller stores `IsScoringEnabled` 0, `ScoringMethod` null, and `MaxScore` 0 for that payload, and `SP_AddQuestionnarieDeatils` writes those three columns on insert and update.

SystemModel-2 has no page that names this screen. There is no llm-wiki domain page for Question Builder. The catalog at `apps/backstage/content/llm-wiki/reference/tables/hrms.md` describes `TQuestionnaireMaster` (related `TQuestionCategory`), `TEmployeeExitInterviewDetails` (related `TEmployee` and `TQuestionnaireMaster`), and `TAssignedQuestions` (no related tables listed). The declared foreign keys that match those catalog rows are in the table scripts below. `TQuestionCategory` is not read or written by the five procedures this page calls. The TDG HRMS DB repo has no `llm-wiki/` tree; the catalog above is the Backstage mirror.

**Who's involved:**

- **HR administrator** — adds, edits, and deletes questions for the organisation in the session.
- **Interview template and exit interview** — later screens assign these questions. This page only reads template category ids so it can block a delete. Maintaining templates is `InterviewTemplate.aspx`.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration → Question Builder → Add Questionnaire"] --> Host["AddQuestionnarie.aspx"]
  Host --> React["AddQuestionnarie"]
  React --> List["GET GetQuestionnaire"]
  React --> Active["GET GetActiveQuestions"]
  React --> Templates["GET getQuestionBuilderList"]
  List --> GetSp["SP_GetQuestionnarie"]
  GetSp --> Master["TQuestionnaireMaster"]
  Active --> ActiveSp["SP_AdminQB_GetActiveQuestions"]
  Templates --> ListSp["SP_GetQuestionBuildersList"]
  React --> Save["POST AddQuestionnaireDetails"]
  Save --> ScoreOff["Controller stores scoring off"]
  ScoreOff --> AddSp["SP_AddQuestionnarieDeatils"]
  AddSp --> Found{"Id exists on TQuestionnaireMaster"}
  Found -->|yes| Upd["UPDATE the row"]
  Found -->|no| Dup{"Same text for this employer"}
  Dup -->|no| Ins["INSERT TQuestionnaireMaster"]
  Dup -->|yes| Invalid["Return IsValid 0"]
  React --> Gate{"Id is in a template category"}
  Gate -->|yes| Block["Toast and do not call delete"]
  Gate -->|no| Del["POST DeleteQuestionnaireDetails"]
  Del --> DelSp["SP_DeleteQuestionnarieDeatils"]
  DelSp --> Tagged{"Assigned or used in an exit interview"}
  Tagged -->|no| Remove["DELETE TQuestionnaireMaster"]
  Tagged -->|yes| Keep["Return IsDelete 0"]
```

## Request journey

### HR administrator — submit a new question

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as AddQuestionnarie
  participant App as Recruitment API
  participant SP as SP_AddQuestionnarieDeatils
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a new question
  Admin->>UI: Submit
  UI->>App: POST AddQuestionnaireDetails with QuestionnaireId 0
  App->>SP: execute with scoring stored off
  SP->>DB: insert TQuestionnaireMaster when the text is new for the employer
  SP-->>App: IsValid and Message
  App-->>UI: JSON recordset
  Note over Admin,DB: End - the screen reloads the question list
```

The screen then calls `GetQuestionnaire` again, which runs `SP_GetQuestionnarie`. Update posts the same URL with the selected `QuestionnaireId`. Delete posts `DeleteQuestionnaireDetails` only after the template-category check. The host page does not post back.

## Entry points

The menu target is `HRM/Settings/AddQuestionnarie.aspx`. `Page_Load` (`AddQuestionnarie.aspx.cs:26`) records activity type `AddOrUpdateQuestionnaireMaster` through `CommonUtil.LogActivity` and writes session values into hidden fields (`hdnEmpId`, `hdnEmployerId`, and the other `hdn*` inputs). The React slice (`QuestionBuilderSetupSlice.jsx:6`) reads those fields into `userInfo`. List, save, and the template-category check send `employerId`. Delete sends only the question id. The component reads `employeeId` (`AddQuestionnarie.jsx:24`) and does not send it.

| UI page | Purpose |
|---|---|
| `HRM/Settings/AddQuestionnarie.aspx` | Host, session hidden fields, React bundle |
| `HRM/QuestionBuilder_React/AddQuestionnarie.jsx` | Question form, list, save, and delete |
| `HRM/QuestionBuilder_React/Routes.jsx` | Maps `/HRM/Settings/AddQuestionnarie.aspx` to that component |

## Code → database call chain

| Entry | Method | Stored procedure |
|---|---|---|
| List on load and after save or delete | `fetchData` (`AddQuestionnarie.jsx:63`) → `GetQuestionnaire` (`recruitmentController.js:5071`) → `GetQuestionnaire` (`recruitmentDAL.js:9968`) | `SP_GetQuestionnarie` |
| Submit | `handleInsert` (`AddQuestionnarie.jsx:136`) → `AddQuestionnaireDetails` (`recruitmentController.js:5092`) → `AddQuestionnaireDetails` (`recruitmentDAL.js:9987`) | `SP_AddQuestionnarieDeatils` |
| Update | `handleUpdate` (`AddQuestionnarie.jsx:179`) → same controller and DAL methods | `SP_AddQuestionnarieDeatils` |
| Delete | `handleDeleteWithId` (`AddQuestionnarie.jsx:227`) → `DeleteQuestionnaireDetails` (`recruitmentController.js:5080`) → `DeleteQuestionnaireDetails` (`recruitmentDAL.js:10014`) | `SP_DeleteQuestionnarieDeatils` |
| Template categories used to block delete | `getQuestionBuilderList` (`AddQuestionnarie.jsx:218`) → `GetQuestionBuilderList` (`recruitmentController.js:5140`) → `GetQuestionBuilderList` (`recruitmentDAL.js:10075`) | `SP_GetQuestionBuildersList` |
| Active questions on load | `getActiveQuestions` (`AddQuestionnarie.jsx:263`) → `GetActiveQuestions` (`recruitmentController.js:5114`) → `GetActiveQuestions` (`recruitmentDAL.js:10027`) | `SP_AdminQB_GetActiveQuestions` |

Route constants are the unversioned block in `apiURLConstants.js:229` and `apiURLConstants.js:237`. `routeIndex.js:45` mounts the recruitment router, and `app.js:31` mounts that under `/api`.

## API endpoints

The questionnaire screen does not post back to `AddQuestionnarie.aspx`. `APIHelper` sends `Authorization` from `localStorage` (`apiHelper.js:11`). Each route below is registered with `Authorize`. The live URLs are unversioned. Commented v2 and v3 URL blocks in `apiURLConstants.js` are not what this bundle calls. The v3 controller (`recruitmentController_V3.js:5040`) passes the body through with no scoring clamp. This screen hits the v1 controller, which does clamp scoring.

The same five handlers are registered again at `RecruitmentRoutes.js:376`. Express keeps the first registration (`RecruitmentRoutes.js:360`).

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/recruitment/GetQuestionnaire` | `employerId` query, int, required by the procedure. `questionnaireId` query is accepted by the controller and not bound by the DAL. | List questions for the employer | `recruitmentController.js:5071` |
| POST | `/api/recruitment/AddQuestionnaireDetails` | Body. `QuestionnaireId` int (0 inserts). `QuestionnaireText` nvarchar(500). `ControlType` nvarchar(50). `IsActive` bit. `IsMandatory` bit. `Employerid` int. `NoOfChoices` int, optional, DAL default 0. `NoOfChoicesText` nvarchar(4000), optional, DAL default empty. `AddCommentBox` bit, optional, DAL default 0. `IsCommentMandatory` bit, optional, DAL default 0. `IsScoringEnabled` bit, `ScoringMethod` nvarchar(50), `MaxScore` int — this form omits them. Unless `ControlType` is `Star Rating` or `Range 1-5` and `IsScoringEnabled` is set, the controller forces scoring off (`recruitmentController.js:5089`). When scoring is on, `MaxScore` must be 5 or the handler returns HTTP 400. | Insert when `QuestionnaireId` is 0, otherwise update | `recruitmentController.js:5092`, `recruitmentDAL.js:9987` |
| POST | `/api/recruitment/DeleteQuestionnaireDetails` | `questionnaireId` query, int, required | Delete when the question is not tagged | `recruitmentController.js:5080` |
| GET | `/api/recruitment/getQuestionBuilderList` | `employerId` query, int, required by the procedure | Template rows and category question ids. This page keeps the second result set (`data[1]`) | `recruitmentController.js:5140` |
| GET | `/api/recruitment/GetActiveQuestions` | `employerId` query, int, required by the procedure | Active questions | `recruitmentController.js:5114` |

## Stored procedures & tables involved

`SP_GetQuestionnarie`, `SP_AddQuestionnarieDeatils`, `SP_DeleteQuestionnarieDeatils`, and `SP_AdminQB_GetActiveQuestions` do not execute another procedure or function. `SP_GetQuestionBuildersList` does. Its header records changes on 04-12-2026 (introductory content) and PBIs 176759 and 173487 (section and question counts, created-by display, sequence). It calls `Sp_OpenEncryptionKeys`, `FN_GetInterviewTemplateEmployeeDisplay`, and `SP_CloseEncryptionKey`. This page still uses only `CategoryQuestion` on the second result set. The new columns are returned for the interview-template screen.

| Object | File | Purpose |
|---|---|---|
| `SP_GetQuestionnarie` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetQuestionnarie.sql` | List `TQuestionnaireMaster` for an employer, including scoring columns, ordered by text |
| `SP_AddQuestionnarieDeatils` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddQuestionnarieDeatils.sql` | Update by id, or insert when the text is new for the employer. Writes scoring columns |
| `SP_DeleteQuestionnarieDeatils` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DeleteQuestionnarieDeatils.sql` | Delete when the id is unused, otherwise return `IsDelete` 0 |
| `SP_GetQuestionBuildersList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetQuestionBuildersList.sql` | Three result sets of templates, categories, and candidate-interview usage. Nested encryption and display calls |
| `SP_AdminQB_GetActiveQuestions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminQB_GetActiveQuestions.sql` | Active questions for an employer, including `IsScoringEnabled` and `MaxScore` |
| `TQuestionnaireMaster` | `HRMS-DATABASE/HRMS/TABLES/TQuestionnaireMaster.sql` | Question bank. Catalog: `apps/backstage/content/llm-wiki/reference/tables/hrms.md` |
| `TEmployeeExitInterviewDetails` | `HRMS-DATABASE/HRMS/TABLES/TEmployeeExitInterviewDetails.sql` | Exit-interview answers. Delete counts rows by `QuestionnaireId`. Same catalog page |
| `TAssignedQuestions` | `HRMS-DATABASE/HRMS/TABLES/TAssignedQuestions.sql` | Questions on a template. Delete counts rows by `QuestionId`. Same catalog page |
| `TQuestionCategory` | `HRMS-DATABASE/HRMS/DDL/104633/1_Create_TQuestionCategory.sql` | Declared parent of `TQuestionnaireMaster.CategoryId`. Not used by these five procedures |

## Table relationships

Declared foreign keys on the tables this page reads or writes:

- `FK_TEmployeeExitInterviewDetails_TQuestionnaireMaster` — `TEmployeeExitInterviewDetails.QuestionnaireId` references `TQuestionnaireMaster.QuestionnaireId` (`TABLES/TEmployeeExitInterviewDetails.sql`).
- `FK_TEmployeeExitInterviewDetails_TEmployee` — `EmployeeId` references `TEmployee`. The delete procedure counts rows by `QuestionnaireId` and does not join `TEmployee`.
- `fk_TQuestionCategory_CategoryId` — `TQuestionnaireMaster.CategoryId` references `TQuestionCategory.CategoryId` (`DDL/104633/2_Alter_TQuestionnaireMaster.sql`). That matches the llm-wiki related column. These procedures do not select or set `CategoryId`.

`TAssignedQuestions` has no foreign key in its create script. `TemModCategoryId` is added in `DDL/77539_Alter Statement for TAssignedQuestions.sql` with no foreign key. `TTemplateModule`, `TExitInterviewTemplate`, and `THrmsModules` declare no foreign key to each other. `TResignationDetails.ExitInterviewTemplateId` and `TTerminationDetail.ExitInterviewTemplateId` are not foreign keys to `TExitInterviewTemplate`. `TRRSCandidateInterview.TemplateId` is not a foreign key to the template. `SP_GetQuestionBuildersList` still joins or filters on those columns. Scoring columns on `TQuestionnaireMaster` come from `DDL/172253 _DDL_Statement.sql`. `NoOfChoicesText` is widened to `nvarchar(4000)` in `DDL/169401.sql`. Comment-box columns come from `DDL/113414/Alter_Table_TQuestionnaireMaster.sql`.

```mermaid
erDiagram
  TQuestionnaireMaster {
    int QuestionnaireId
    nvarchar QuestionnaireText
    int employerid
    int CategoryId
    bit IsScoringEnabled
    nvarchar ScoringMethod
    int MaxScore
  }
  TQuestionCategory {
    int CategoryId
    nvarchar CategoryName
  }
  TEmployeeExitInterviewDetails {
    int ExitInterviewDetailId
    int EmployeeId
    int QuestionnaireId
  }
  TEmployee {
    int EmployeeId
  }
  TAssignedQuestions {
    int QuestionId
    int TemModCategoryId
    int TemplateId
  }
  TTemplateModuleCategory {
    int TemplateModuleCategoryId
    int TemplateModuleId
  }
  TTemplateModule {
    int TemplateModuleId
    int TemplateId
    int ModuleId
  }
  TExitInterviewTemplate {
    int Transid
    varchar TemplateName
    int employerid
  }
  THrmsModules {
    int ModuleId
    nvarchar ModuleName
  }
  TResignationDetails {
    int ResignationDetailId
    int ExitInterviewTemplateId
  }
  TTerminationDetail {
    int TerminationDetailId
    int ExitInterviewTemplateId
  }
  TRRSCandidateInterview {
    int Interviewid
    int TemplateId
  }
  TQuestionCategory ||--o{ TQuestionnaireMaster : "fk_TQuestionCategory_CategoryId"
  TQuestionnaireMaster ||--o{ TEmployeeExitInterviewDetails : "FK_TEmployeeExitInterviewDetails_TQuestionnaireMaster"
  TEmployee ||--o{ TEmployeeExitInterviewDetails : "FK_TEmployeeExitInterviewDetails_TEmployee"
  TQuestionnaireMaster ||--o{ TAssignedQuestions : "QuestionId (no FK declared)"
  TTemplateModuleCategory ||--o{ TAssignedQuestions : "TemModCategoryId (no FK declared)"
  TExitInterviewTemplate ||--o{ TTemplateModule : "TemplateId (no FK declared)"
  THrmsModules ||--o{ TTemplateModule : "ModuleId (no FK declared)"
  TExitInterviewTemplate ||--o{ TResignationDetails : "ExitInterviewTemplateId (no FK declared)"
  TExitInterviewTemplate ||--o{ TTerminationDetail : "ExitInterviewTemplateId (no FK declared)"
  TExitInterviewTemplate ||--o{ TRRSCandidateInterview : "TemplateId (no FK declared)"
```

## Known gaps

- `getActiveQuestions` runs on load and returns the rows to the caller. The component does not store them.
- Submit and Update show a success toast whenever the HTTP body is truthy. `SP_AddQuestionnarieDeatils` returns `IsValid` 0 and `Question Already exist for the given Employer` without inserting, and that recordset is still truthy.
- The controller and `SP_AddQuestionnarieDeatils` persist `IsScoringEnabled`, `ScoringMethod`, and `MaxScore`. This form never sends them, so each save from this screen stores scoring off.
- `GetQuestionnaire` in the controller accepts `questionnaireId`, and `recruitmentDAL.GetQuestionnaire` only binds `@Employerid`.
- The shared activity logger started from `Page_Load` is not traced to a procedure here.
- `SetInterviewTemplate` uses `SP_GetQuestionBuildersList` to maintain templates. That screen is a different menu URL (`InterviewTemplate.aspx`).
- `RecruitmentRoutes.js` registers the five handlers twice. The second block at line 376 does not run.
- `TABLES/TQuestionnaireMaster.sql` still declares `NoOfChoicesText` as `NVARCHAR(1000)`. `DDL/169401.sql` widens it to `nvarchar(4000)`, which matches the procedure parameter and the DAL.
- Other questionnaire modules are out of scope for this menu item: 360 Feedback (`HRM/360Feedback`), Training `ManageQuestionnaireRefData.aspx`, PMS nine-box procedures, and survey `Sp_SV_GetSurveyQuestionnaire`.

## Reference

Confidence is high because the host page, the React calls, the live unversioned v1 controller and DAL, and the five procedure bodies were read on 2026-12-16. SystemModel-2 does not describe this screen. No llm-wiki domain page covers these tables, so the relationship diagram is taken from declared foreign keys and from joins in `SP_GetQuestionBuildersList`.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Settings/AddQuestionnarie.aspx`
- `HRMS.Web/HRMS.Web/HRM/Settings/AddQuestionnarie.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/Routes.jsx`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/AddQuestionnarie.jsx`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/Areas/QuestionBuilderSetupSlice.jsx`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/QuestionBuilder_React/Common/apiHelper.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/RecruitmentRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/recruitmentController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/recruitmentDAL.js`
- `apps/backstage/content/llm-wiki/reference/tables/hrms.md`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetQuestionnarie.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddQuestionnarieDeatils.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DeleteQuestionnarieDeatils.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetQuestionBuildersList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminQB_GetActiveQuestions.sql`
- `HRMS-DATABASE/HRMS/TABLES/TQuestionnaireMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeExitInterviewDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TAssignedQuestions.sql`
- `HRMS-DATABASE/HRMS/TABLES/TExitInterviewTemplate.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTemplateModule.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTemplateModuleCategory.sql`
- `HRMS-DATABASE/HRMS/TABLES/THrmsModules.sql`
- `HRMS-DATABASE/HRMS/DDL/104633/1_Create_TQuestionCategory.sql`
- `HRMS-DATABASE/HRMS/DDL/104633/2_Alter_TQuestionnaireMaster.sql`
- `HRMS-DATABASE/HRMS/DDL/77539_Alter Statement for TAssignedQuestions.sql`
- `HRMS-DATABASE/HRMS/DDL/113414/Alter_Table_TQuestionnaireMaster.sql`
- `HRMS-DATABASE/HRMS/DDL/169401.sql`
- `HRMS-DATABASE/HRMS/DDL/172253 _DDL_Statement.sql`
