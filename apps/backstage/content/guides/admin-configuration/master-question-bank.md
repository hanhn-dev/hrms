---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Master Question Bank
---

# Master Question Bank

## Overview

An HR administrator keeps the questions the organisation will later attach to training and to surveys. They open **Admin Configuration → Master Question Bank**. The menu row (menu id 113) points at `~/HRM/MasterQuestionBank/MasterQuestionBankNew.aspx`. The WebForms page copies the signed-in user into hidden fields and loads `BuildJS/masterquestionbank.v<MQBVersionNumber>.min.js`. The React app reads those fields, calls `getUserSetupDetails`, then shows `QuestionMaster`.

The module dropdown lists the employer's active LMS module (id 5) and Survey module (id 17). Four tabs are permission-gated from menu 113:

- **Questionnaire** opens when the role or user has that tab, including view-only. The administrator filters the question grid, adds or edits question text and answer options (including emoji and feedback rating scales), bulk-imports from Excel, and deletes a question only when no active evaluation template still maps it. On Survey, eligible answer types can also store up to ten response categories on the same save.
- **Setup Options** appears only when that tab is editable. It maintains `tquestion_lookup` rows for the selected module.
- **Response Categories** appears only for Survey, and only when that tab is editable. The administrator adds, renames, activates, deactivates, and deletes named categories. Rename, status, and delete send the row's `EditedOn` so a stale edit is refused.
- **LMS Template** appears when LMS is selected, or when the URL is `?tab=lmstemplate&mode=edit&templateId=`. The administrator builds evaluation templates from existing questions and soft-deletes a template that trainings are not using.

Training and Survey screens consume what this page saved. This page does not assign questions to a training assessment or quiz. Those routes exist on the same `/masterquebank` router for other screens.

SystemModel-2 has no workflow page for this screen. `docs/SystemModels/SystemModel-2/architecture/adr/006-360-feedback-module-architecture.md` records that 360 Feedback does not reuse this bank. There is no `llm-wiki` domain page for these procedures. Question-bank blurbs for `TQuestion` and `TQuestionOption` are in `llm-wiki/reference/tables/training.md`. Lookup, module, tab, and customer-setting blurbs are in `llm-wiki/reference/tables/hrms.md`.

**Who's involved:**

- **HR administrator** — maintains questions, lookup values, Survey response categories, and LMS evaluation templates for the organisation in session.
- **Training and Survey screens** — read the saved questions later. They do not own this save.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration, Master Question Bank"] --> Host["MasterQuestionBankNew.aspx"]
  Host --> React["React SetupUser"]
  React --> Setup["GET getUserSetupDetails"]
  Setup --> SetupSp["Sp_MQB_GetUserSetupDetails"]
  React --> QM["QuestionMaster"]
  QM --> Tabs["USP_MQB_GetTabListTrainingMasterQuestion"]
  QM --> Mods["USP_MQB_GetEmployerModules"]
  QM --> QTab["Questionnaire"]
  QM --> SetupTab["Setup Options"]
  QM --> RcTab["Response Categories, Survey only"]
  QM --> LmsTab["LMS Template"]
  QTab --> List["Sp_MQB_GetQuestionList"]
  QTab --> Scale["Sp_MQB_GetFeedbackGlobalRating"]
  QTab --> Save["Insert or update question"]
  Save --> QSp["Sp_MQB_InsertQuestionDetails or Sp_MQB_UpdateQuestionDetails"]
  Save --> Opt["Sp_MQB_InsertQOptionDetails"]
  Save --> CatSave["Sp_MQB_SaveQuestionResponseCategories"]
  QTab --> Del["Sp_MQB_DeleteQuestionDetails"]
  QTab --> Usage["Sp_MQB_GetQuestionTemplateUsage"]
  SetupTab --> Lookup["Sp_MQB_GetQuestionLookupData"]
  SetupTab --> LookupWrite["Sp_MQB_INS_UPD_QUESTION_LOOKUP_DATA"]
  RcTab --> RcList["Sp_MQB_GetResponseCategories"]
  RcTab --> RcWrite["Insert, update, status, or delete category"]
  LmsTab --> Tpl["Insert, update, or delete evaluation template"]
  QSp --> Hist["USP_SaveHistory"]
  CatSave --> Hist
  RcWrite --> Hist
  Tpl --> Hist
```

LMS is module id 5 and Survey is module id 17 (`AppConstants.js`). Questionnaire is shown for view or edit. Setup Options and Response Categories render only when `IsEditable` is `Y`. LMS Template is shown for view, and create, edit, and delete follow `IsEditable`. Switching off Survey leaves Response Categories. Switching off LMS leaves LMS Template. A deep link locks the module dropdown until the administrator leaves that tab.

A Survey question save that includes `ResponseCategoryIds` writes the question, the category map, and the options in one BLL transaction. A non-zero category error code rolls that transaction back and the API answers HTTP 200 `{ ok: false, code, message }`. A successful question save still returns the question id or `true`, the same shape as before categories existed.

## Request journey

### HR administrator — save a question

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Questionnaire tab
  participant App as masterquebank API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a question
  Admin->>UI: Submit the question form
  UI->>App: POST insertQuestionDetails or updateQuestionDetails
  App->>SP: Sp_MQB_InsertQuestionDetails or Sp_MQB_UpdateQuestionDetails
  SP->>DB: Write TQuestion and TQuestion_Module
  opt Survey and ResponseCategoryIds is an array
    App->>SP: Sp_MQB_SaveQuestionResponseCategories
    SP->>DB: Replace rows in TQuestion_ResponseCategory
  end
  loop Each answer option
    App->>SP: Sp_MQB_InsertQOptionDetails
    SP->>DB: Write TQuestionOption
  end
  Note over Admin,DB: End - success returns and the question grid reloads
```

Insert and update both set `EmployeeId` from the authenticated user before the BLL starts the transaction. `ResponseCategoryIds` is omitted for LMS, and for Survey when the category lists failed to load, so existing mappings stay. An empty array clears them. Delete is a separate request: the grid calls `getQuestionTemplateUsage`, and soft-delete runs only when the question is not on an active template. The aspx host does not post back.

## Entry points

`Page_Load` writes the session user into `hdnEmpId`, `hdnEmployerId`, `hdnEmpRoleId`, and the other `hdn*` fields. `authReducer.js` seeds Redux from those fields before `SetupUser` loads claims. Menu id 113 was pointed at `MasterQuestionBankNew.aspx` by `DML_138683_Update_Statement.sql`. `HRM/Training/MasterQuestionBank.aspx` is still in the tree. `routeConstants.js` comments that older URL out and routes `TRAINING_QUESTIONMASTER` to the New page.

`docs/SystemModels/SystemModel-2` has no behavior or context page that names this URL.

| UI page | Purpose |
|---|---|
| `HRM/MasterQuestionBank/MasterQuestionBankNew.aspx` | Host, session hidden fields, React bundle |
| `HRM/MasterQuestionBank/index.jsx` and `setupUser.jsx` | Redux shell, then user setup |
| `HRM/MasterQuestionBank/Areas/routes.jsx` | Mounts `QuestionMaster` on the New aspx path |
| `Areas/QuestionMaster/Containers/questionMaster.jsx` | Module dropdown and the four tabs |
| `Areas/QuestionMaster/Containers/questionnaireTab.jsx` | Question grid, save, delete, bulk import, Survey category picker |
| `Areas/ResponseCategories/responseCategoriesTab.jsx` | Survey response-category maintenance |
| `Areas/ManageQuestionRefData/manageQuestionRefData.jsx` | Setup Options lookups |
| `Areas/LMSTemplate/Containers/LmsTemplate.jsx` | Evaluation template list and delete |
| Same URL with `tab=lmstemplate`, `mode=edit`, and `templateId` | Open one LMS template when that tab is editable |

## Code → database call chain

Live constants in `apiURLConstants.js` are the `/masterquebank/...` paths. The Version 2 block is line-commented and the Version 3 block is inside a block comment, so those later keys do not replace the live ones. `app.js` mounts `routeIndex` at `/api`, and `routeIndex.js` mounts `masterquestionbankRoutes.js` at `/masterquebank`. That file uses `masterQuestionBankController.js`. `masterQuestionBankRoutes_V2.js` and `masterQuestionBankRoutes_V3.js` are not mounted.

Insert and update of a question, and insert and update of an evaluation template, run in a BLL transaction (`mssql` `.execute`). Response-category maintenance calls the DAL directly. Category list and question-category reads return `{ ok, data }` or `{ ok: false, code, message }` with HTTP 200.

| Entry | Method | Stored procedure |
|---|---|---|
| App boot | `fetchAndSetupUser` (`setupUser.jsx:73`) → `GetUserSetupDetails` (`masterQuestionBankController.js:309`) → `GetUserSetupDetails` (`masterQuestionBankDAL.js:378`) | `Sp_MQB_GetUserSetupDetails` |
| Tab permissions | `GetTabListTrainingMasterQuestion` (`questionMaster.jsx:117`) → controller `19` → DAL `19` | `USP_MQB_GetTabListTrainingMasterQuestion` |
| Module dropdown | `fetchModules` (`questionMaster.jsx:85`) → controller `32` → DAL `36` | `USP_MQB_GetEmployerModules` |
| Question grid | list load (`questionnaireTab.jsx:1553`) → controller `45` → DAL `50` | `Sp_MQB_GetQuestionList` |
| Feedback rating scale | load (`questionnaireTab.jsx:309`) → controller `609` → DAL `730` | `Sp_MQB_GetFeedbackGlobalRating` |
| Open a question | (`questionnaireTab.jsx:1718`, `1745`) → BLL `GetQuestionDetails` (`89`) → DAL `178` | `Sp_MQB_GetQuestionDetails` |
| Mapped trainings | (`questionnaireTab.jsx:1007`) → BLL `104` → DAL `194` | `Sp_MQB_GetQuestionTrainingsList` |
| Insert question | `postQuestionSave` (`questionnaireTab.jsx:1133`) and bulk import (`bulkUploadHelper.js`) → BLL `InsertQuestionDetails` (`33`) → DAL `76`, then options DAL `102` | `Sp_MQB_InsertQuestionDetails`, `Sp_MQB_InsertQOptionDetails` |
| Survey categories on that save | same BLL method → `saveQuestionCategories` (`masterQuestionBankBLL.js:15`) → DAL `717` | `Sp_MQB_SaveQuestionResponseCategories` |
| Update question | same `postQuestionSave` when `QuestionId` is greater than 0 → BLL `UpdateQuestionDetails` (`112`) → DAL `208`, then options DAL `102` | `Sp_MQB_UpdateQuestionDetails`, `Sp_MQB_InsertQOptionDetails` |
| Delete option rows | `answerSelector.jsx:306` → BLL `DeleteQuestionOptionDetails` (`211`) → DAL `165` | `Sp_MQB_DeleteQuestionOptionDetails` |
| Delete question | (`questionnaireTab.jsx:1598`) after usage (`1675`) → controller `129` → DAL `150` | `Sp_MQB_DeleteQuestionDetails`, usage via `Sp_MQB_GetQuestionTemplateUsage` |
| Emoji defaults | get (`questionnaireTab.jsx:519`) and post (`610`) → DAL `121` and `136` | `USP_MQB_GetEmployerEmojiRating`, `USP_MQB_SaveEmployerEmojis` |
| Question category map | (`questionnaireTab.jsx:252`, `2113`) → controller `569` → DAL `685` | `Sp_MQB_GetQuestionResponseCategories` |
| Submitted surveys using a question | (`questionnaireTab.jsx:265`) → controller `581` → DAL `694` | `Sp_MQB_GetQuestionSurveyUsage` |
| Category history on a question | (`questionnaireTab.jsx:1788`) → controller `595` → DAL `706` | `Sp_MQB_GetQuestionResponseCategoryHistory` |
| Lookup lists | Questionnaire, Setup Options, criteria → controller `247` → DAL `290` | `Sp_MQB_GetQuestionLookupData` |
| Bulk columns | `getTemplateStructureData` (`bulkUploadHelper.js:17`) → DAL `311` | `USP_MQB_GetImportTemplateFields` |
| Save lookup | `refDataAddEdit.jsx:179` → DAL `325` | `Sp_MQB_INS_UPD_QUESTION_LOOKUP_DATA` |
| Delete lookup | `manageQuestionRefData.jsx:294` after is-in-use (`247`) → DAL `347` and `364` | `Sp_MQB_Delete_QuestionLookup`, `SP_MQB_GetMasterDataIsInUse` |
| Response category list | `loadCategories` (`responseCategoriesTab.jsx:51`) → controller `468` → DAL `623` | `Sp_MQB_GetResponseCategories` |
| Add category | (`responseCategoriesTab.jsx:87`) → controller `479` → DAL `631` | `Sp_MQB_InsertResponseCategory` |
| Rename category | (`responseCategoriesTab.jsx:140`) → controller `496` → DAL `644` | `Sp_MQB_UpdateResponseCategory` |
| Activate or deactivate | (`responseCategoriesTab.jsx:166`) → controller `520` → DAL `659` | `Sp_MQB_SetResponseCategoryStatus` |
| Delete category | (`responseCategoriesTab.jsx:195`) → controller `547` → DAL `673` | `Sp_MQB_DeleteResponseCategory` |
| Custom labels | LMS and Setup → DAL `395` | `USP_MQB_GetCustomizeLabel` |
| Rating config | `TemplateBuilder.jsx:270` → DAL `410` | `Sp_MQB_GetCustomerRatingConfig` |
| Template list and details | `LmsTemplate.jsx:127`, `149` → DAL `427` and BLL `369` → DAL `440` | `Sp_MQB_GetEvaluationTemplateList`, `Sp_MQB_GetEvaluationTemplateDetails` |
| Insert template | `TemplateBuilder.jsx:213` → BLL `235` → DAL insert template, section, question | `Sp_MQB_InsertEvaluationTemplate`, `Sp_MQB_InsertEvaluationTemplateSection`, `Sp_MQB_InsertEvaluationTemplateQuestion` |
| Update template | `TemplateBuilder.jsx:212` → BLL `300` | `Sp_MQB_UpdateEvaluationTemplate`, `Sp_MQB_DeleteEvaluationTemplateSections`, then insert section and question |
| Delete template | `LmsTemplate.jsx:243` after in-use (`225`) → DAL `541` and `596` | `Sp_MQB_DeleteEvaluationTemplate`, `Sp_MQB_GetTemplateInUse` |
| Template history and mapped trainings | `LmsTemplate.jsx:264`, `278` → DAL `583`, `570` | `Sp_MQB_GetTemplateChangeHistory`, `Sp_MQB_GetTemplateMappedTrainings` |

`GET_ALL_EMPLOYER_LIST` on Setup Options (`manageQuestionRefData.jsx:93`) calls `/Employee/GetGlobalAccessEmployerList`. `setEvaluationTemplateStatus` is on the router and in `apiURLConstants.js`. No Master Question Bank JSX calls it.

## API endpoints

`APIHelper` sends `Authorization` from storage and prefixes `API_URL`, which ends in `/api`. Routes below use `Authorize` in `masterquestionbankRoutes.js`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/masterquebank/getUserSetupDetails` | Query `roleId`, `EId`, `EmpId`. The handler passes `roleId`, `EId`, and `req.EID` | Claims, lookups, root employer, and flags | `masterquestionbankRoutes.js:29`, `masterQuestionBankController.js:309` |
| GET | `/api/masterquebank/GetTabListTrainingMasterQuestion` | Query `employerId`, `employeeId`. The handler passes `employerId` and `req.EID` | Editable tabs for menu 113 | routes `7`, controller `19` |
| GET | `/api/masterquebank/getModuleList` | Query `EId` | Active LMS and Survey modules | routes `8`, controller `32` |
| GET | `/api/masterquebank/GetQuestionList` | Query `REId`, `QuesCategoryId`, `QuestionaireTypeId`, `ModuleId` | Question grid | routes `10`, controller `45` |
| GET | `/api/masterquebank/GetQuestionDetails` | Query `QId`, `moduleId` | Question header and options | routes `11`, controller `153` |
| GET | `/api/masterquebank/getMappedTrainingsByQuestion` | Query `QuestionText` | Trainings that use that question text | routes `12`, controller `165` |
| POST | `/api/masterquebank/InsertQuestionDetails` | JSON body. The screen sends `QuestionId`, `QuesTypeCD`, `QuestionCategoryCD`, `QuestionaireTypeCD`, `TrainingTypeCD`, `AnswerTypeCD`, `QuestionComplexityCD`, `QuestionText`, `EmployerId`, `QuestionOptions`, `RatingLevel`, `RatingTypeId`, `IsTrainerScore`, `ModuleId`. `EmployeeId` is replaced with `req.EID`. `ResponseCategoryIds` is optional. When present it must be an array of positive ids | Insert the question, then options, and Survey categories when that array is present | routes `13`, controller `60` |
| POST | `/api/masterquebank/UpdateQuestionDetails` | Same body. `QuestionId` selects update | Update the question in the same transaction shape | routes `14`, controller `177` |
| DELETE | `/api/masterquebank/deleteQuestionDetails` | Query `QId`. The screen may also send `deletedBy`. The handler passes only `QId` | Soft-delete the question | routes `15`, controller `129` |
| DELETE | `/api/masterquebank/deleteQuestionOptionDetails` | Query `QId`, `QOptionId` | Remove option ids | routes `16`, controller `141` |
| GET | `/api/masterquebank/getDefaultEmployerEmojis` | Query `employerId` | Emoji rating defaults | routes `22`, controller `102` |
| POST | `/api/masterquebank/insertDefaultEmployerEmojis` | JSON body. Handler sets `CreatedBy` from `req.EID` | Save emoji defaults | routes `21`, controller `115` |
| GET | `/api/masterquebank/getFeedbackGlobalRating` | Query `employerId` | `FeedbackRatingTypeId` and `FeedbackRatingValue` from `TCustomerSettings` | routes `44`, controller `609` |
| GET | `/api/masterquebank/GetQuestionLookupData` | Query `REId`, `ModuleId` | Lookup rows | routes `24`, controller `247` |
| GET | `/api/masterquebank/GetTemplateStructure` | Query `ModuleId` | Bulk-import columns | routes `25`, controller `262` |
| POST | `/api/masterquebank/SaveQuestionLookupData` | JSON body. Handler sets `CreatedBy` from `req.EID` | Insert or update a lookup | routes `26`, controller `272` |
| DELETE | `/api/masterquebank/DeleteQuestionLookupItem` | Query `lookupId`, `employerId` | Delete a lookup | routes `27`, controller `286` |
| GET | `/api/masterquebank/getMasterDataIsInUse` | Query `employerId`, `LookupId`, `LookupText` | Block lookup delete when the value is in use | routes `28`, controller `299` |
| GET | `/api/masterquebank/getLabelDetails` | Query `EmployerId` | Custom labels | routes `30`, controller `323` |
| GET | `/api/masterquebank/getRatingTypeAndValue` | Query `EmployerId` | Customer rating type and value | routes `31`, controller `334` |
| GET | `/api/masterquebank/getEvaluationTemplateList` | Query `rootEmployerId` | LMS template grid | routes `34`, controller `345` |
| GET | `/api/masterquebank/getEvaluationTemplateDetails` | Query `templateId` | Template, sections, and questions | routes `35`, controller `354` |
| POST | `/api/masterquebank/insertEvaluationTemplate` | JSON body with template fields and `sections` | Insert header, then sections and mapped questions | routes `36`, controller `363` |
| POST | `/api/masterquebank/updateEvaluationTemplate` | JSON body for an existing template | Update header, replace sections and questions | routes `37`, controller `372` |
| DELETE | `/api/masterquebank/deleteEvaluationTemplate` | Query `templateId`, `deletedBy` | Soft-delete a template that is not in use | routes `38`, controller `381` |
| GET | `/api/masterquebank/getTemplateMappedTrainings` | Query `templateId` | Trainings mapped to the template | routes `40`, controller `406` |
| GET | `/api/masterquebank/getTemplateChangeHistory` | Query `templateId` | Template history | routes `41`, controller `415` |
| GET | `/api/masterquebank/getTemplateInUse` | Query `templateId` | Whether trainings still use the template | routes `42`, controller `424` |
| GET | `/api/masterquebank/getQuestionTemplateUsage` | Query `questionId` | Whether an active template still maps the question | routes `43`, controller `433` |
| GET | `/api/masterquebank/getResponseCategories` | Query `EmployerId`, required | Category list. Body is `{ ok, data }` | routes `47`, controller `468` |
| POST | `/api/masterquebank/insertResponseCategory` | JSON `EmployerId`, `Name`, optional `Description` | Insert `TResponseCategory` | routes `48`, controller `479` |
| POST | `/api/masterquebank/updateResponseCategory` | JSON `EmployerId`, `ResponseCategoryId`, `Name`, `Description`, `EditedOn` | Rename when `EditedOn` still matches | routes `49`, controller `496` |
| POST | `/api/masterquebank/setResponseCategoryStatus` | JSON `EmployerId`, `ResponseCategoryId`, `IsActive` boolean, `EditedOn`, optional `Name` | Activate or deactivate | routes `50`, controller `520` |
| POST | `/api/masterquebank/deleteResponseCategory` | JSON `EmployerId`, `ResponseCategoryId`, `EditedOn`, optional `Name` | Delete when nothing uses the category | routes `51`, controller `547` |
| GET | `/api/masterquebank/getQuestionResponseCategories` | Query `EmployerId` required, `QuestionId` optional | Categories on one question, or all for the employer | routes `52`, controller `569` |
| GET | `/api/masterquebank/getQuestionSurveyUsage` | Query `EmployerId`, `QuestionId` | Count of submitted surveys that include the question | routes `53`, controller `581` |
| GET | `/api/masterquebank/getQuestionResponseCategoryHistory` | Query `EmployerId`, `QuestionId` | Add and remove history for that question | routes `54`, controller `595` |

`QuestionOptions` items send `Answer`, `QuesOptionID`, `IsOptionSelected`, and often `Weightage`. Route name casing is mixed (`GetQuestionList` versus `getUserSetupDetails`). The constants match what Express registers.

The same router also registers `getAssignedQuestionList`, `getQuizAssignedQuestions`, `insertAssessmentQuestions`, `insertQuizQuestions`, and `setEvaluationTemplateStatus`. This page's `Areas/routes.jsx` does not mount the assessment or quiz screens that call the first four.

## Stored procedures & tables involved

Procedures this screen reaches, plus the history helper those scripts call:

| Object | File | Purpose |
|---|---|---|
| `Sp_MQB_GetUserSetupDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetUserSetupDetails.sql` | Multi-result setup for the React shell |
| `USP_MQB_GetTabListTrainingMasterQuestion` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_MQB_GetTabListTrainingMasterQuestion.sql` | Role and user tabs for menu id 113 |
| `USP_MQB_GetEmployerModules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_MQB_GetEmployerModules.sql` | Active LMS (5) and Survey (17) modules. `TEmployerModule` and `THrmsModules` are in `llm-wiki/reference/tables/hrms.md` |
| `Sp_MQB_GetQuestionList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetQuestionList.sql` | Question grid. Opens encryption keys and calls `Fn_GetEmployeeName`. `TQuestion` is in `llm-wiki/reference/tables/training.md` |
| `Sp_MQB_GetQuestionDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetQuestionDetails.sql` | Question header and options |
| `Sp_MQB_GetQuestionTrainingsList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetQuestionTrainingsList.sql` | Trainings mapped by question text |
| `Sp_MQB_InsertQuestionDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_InsertQuestionDetails.sql` | Insert `TQuestion` and `TQuestion_Module`, then `USP_SaveHistory`. Refuses a creator whose root employer differs from the target |
| `Sp_MQB_UpdateQuestionDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_UpdateQuestionDetails.sql` | Update the question and write history |
| `Sp_MQB_InsertQOptionDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_InsertQOptionDetails.sql` | Insert or update option rows. `TQuestionOption` is in `llm-wiki/reference/tables/training.md` |
| `Sp_MQB_DeleteQuestionDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_DeleteQuestionDetails.sql` | Soft-delete. Blocks the delete while an active template still maps the question, and clears the question from inactive templates |
| `Sp_MQB_DeleteQuestionOptionDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_DeleteQuestionOptionDetails.sql` | Delete options and call `USP_SaveHistory_MultiID` |
| `Sp_MQB_GetFeedbackGlobalRating` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetFeedbackGlobalRating.sql` | Feedback rating columns from `TCustomerSettings` (`llm-wiki/reference/tables/hrms.md`) |
| `Sp_MQB_SaveQuestionResponseCategories` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_SaveQuestionResponseCategories.sql` | Replace `TQuestion_ResponseCategory` for one Survey question. At most ten ids. Does not open its own transaction |
| `Sp_MQB_GetResponseCategories` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetResponseCategories.sql` | Category list for the root employer |
| `Sp_MQB_InsertResponseCategory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_InsertResponseCategory.sql` | Insert `TResponseCategory` |
| `Sp_MQB_UpdateResponseCategory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_UpdateResponseCategory.sql` | Rename when `EditedOn` matches |
| `Sp_MQB_SetResponseCategoryStatus` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_SetResponseCategoryStatus.sql` | Activate or deactivate. Activation fails when another active row already has that name |
| `Sp_MQB_DeleteResponseCategory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_DeleteResponseCategory.sql` | Delete only when questions, surveys, and answers do not use the category |
| `Sp_MQB_GetQuestionResponseCategories` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetQuestionResponseCategories.sql` | Question-to-category rows |
| `Sp_MQB_GetQuestionSurveyUsage` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetQuestionSurveyUsage.sql` | Count of submitted, non-deleted surveys (`TSurveyQuestions`, `TSurvey`) |
| `Sp_MQB_GetQuestionResponseCategoryHistory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetQuestionResponseCategoryHistory.sql` | History of category adds and removes |
| `Sp_MQB_GetQuestionLookupData` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetQuestionLookupData.sql` | Lookup rows. `tquestion_lookup` is in `llm-wiki/reference/tables/hrms.md` |
| `USP_MQB_GetImportTemplateFields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_MQB_GetImportTemplateFields.sql` | Bulk-import column metadata |
| `Sp_MQB_INS_UPD_QUESTION_LOOKUP_DATA` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_INS_UPD_QUESTION_LOOKUP_DATA.sql` | Insert or update a lookup and write history |
| `Sp_MQB_Delete_QuestionLookup` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_Delete_QuestionLookup.sql` | Soft-delete a lookup |
| `SP_MQB_GetMasterDataIsInUse` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_MQB_GetMasterDataIsInUse.sql` | Lookup in-use check |
| `USP_MQB_GetEmployerEmojiRating` / `USP_MQB_SaveEmployerEmojis` | matching files under `STOREPROCEDURE/` | Employer emoji defaults |
| `USP_MQB_GetCustomizeLabel` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_MQB_GetCustomizeLabel.sql` | Custom label text |
| `Sp_MQB_GetCustomerRatingConfig` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_GetCustomerRatingConfig.sql` | Rating type and value from customer settings |
| `Sp_MQB_GetEvaluationTemplateList`, `Details`, insert, section, question, update, delete sections, delete, mapped trainings, change history, in use, question usage | matching `Sp_MQB_*` files under `STOREPROCEDURE/` | LMS evaluation template lifecycle. Headers, sections, and questions are reached through synonyms in `HRMS-DATABASE/HRMS/SYNONYMS/135321_EvaluationTemplate_Synonym.sql` |
| `USP_SaveHistory` | no inventoried `CREATE PROCEDURE` under `HRMS-DATABASE/HRMS` | Nested history writer |
| `USP_SaveHistory_MultiID` / `USP_SaveHistory_MultiFilter` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_SaveHistory_MultiID.sql`, `USP_SaveHistory_MultiFilter.sql` | Nested multi-row history |
| `TResponseCategory` | `HRMS-DATABASE/HRMS/DDL/142774_TResponseCategory.sql` | Survey response categories. No foreign key. Unique active name per root employer |
| `TQuestion_ResponseCategory` | `HRMS-DATABASE/HRMS-TRAINING/DDL/142774_TQuestion_ResponseCategory.sql` | Question default categories. Foreign key from `QuestionId` to `TQuestion.QuestionID`. `ResponseCategoryId` has no foreign key |

`TRoleTabDetails` and `TTabDetails` (tab permissions) are in `llm-wiki/reference/tables/hrms.md`. `TQuestion` and `TQuestionOption` are also reached through HRMS synonyms into Training. `TQuestion_Module` is referenced by the insert procedure. A `CREATE TABLE` for it was not found in this tree. A Survey synonym exists at `HRMS-DATABASE/HRMS-SURVEY/SYNONYMS/TQuestion_Module.sql`.

## Table relationships

`llm-wiki/reference/tables/training.md` lists `TQuestion` and `TQuestionOption` with no foreign keys, which matches `HRMS-TRAINING/TABLES/TQuestion.sql` and `TQuestionOption.sql` (primary keys and defaults only). `tquestion_lookup` in `llm-wiki/reference/tables/hrms.md` also has no foreign key. The only declared foreign key in the tables this page writes for response categories is `TQuestion_ResponseCategory.QuestionId` → `TQuestion.QuestionID`. `ResponseCategoryId` is not a foreign key because the category row lives in the HRMS database and the map lives in Training. The other edges below are joins and insert targets in the `Sp_MQB_*` scripts, not declared keys.

```mermaid
erDiagram
  TEmployerDetails {
    int EmployerId
    int RootEmployerID
  }
  THrmsModules {
    int ModuleId
    nvarchar ModuleName
  }
  TEmployerModule {
    int EmployerId
    int HrmsModuleID
  }
  TQuestion {
    int QuestionID
    varchar QuestionText
    int RootEmployerID
    bit IsDeleted
  }
  TQuestion_Module {
    int QuestionId
    int ModuleId
    int RootEmployerId
  }
  TQuestionOption {
    int QuesOptionID
    int QuestionID
    nvarchar OptionText
  }
  tquestion_lookup {
    int Lookup_ID
    int Lookup_Parent_ID
    int RootEmployerid
  }
  TResponseCategory {
    int ResponseCategoryId
    int RootEmployerId
    nvarchar Name
    bit IsActive
    datetime EditedOn
  }
  TQuestion_ResponseCategory {
    int QuestionResponseCategoryId
    int QuestionId
    int ResponseCategoryId
    int RootEmployerId
  }
  TEvaluationTemplate {
    int EvaluationTemplateId
    nvarchar TemplateName
    int RootEmployerID
    bit IsActive
  }
  TEvaluationTemplateSection {
    int EvaluationTemplateSectionId
    int EvaluationTemplateId
  }
  TEvaluationTemplateQuestion {
    int EvaluationTemplateQuestionId
    int EvaluationTemplateSectionId
    int QuestionId
  }
  TCustomerSettings {
    int EmployerId
    int FeedbackRatingTypeId
    int FeedbackRatingValue
  }
  TQuestion ||--o{ TQuestion_ResponseCategory : "QuestionId FK"
  TResponseCategory ||--o{ TQuestion_ResponseCategory : "ResponseCategoryId no FK"
  TEmployerDetails ||--o{ TQuestion : "RootEmployerID no FK"
  TEmployerDetails ||--o{ TResponseCategory : "RootEmployerId no FK"
  TEmployerDetails ||--o{ TCustomerSettings : "EmployerId no FK"
  TQuestion ||--o{ TQuestion_Module : "QuestionId no FK"
  THrmsModules ||--o{ TQuestion_Module : "ModuleId no FK"
  TQuestion ||--o{ TQuestionOption : "QuestionID no FK"
  TEmployerDetails ||--o{ TEmployerModule : "root employer filter no FK"
  THrmsModules ||--o{ TEmployerModule : "HrmsModuleID no FK"
  TQuestion ||--o{ TEvaluationTemplateQuestion : "QuestionId no FK"
  TEvaluationTemplate ||--o{ TEvaluationTemplateSection : "EvaluationTemplateId no FK"
  TEvaluationTemplateSection ||--o{ TEvaluationTemplateQuestion : "section id no FK"
  TEmployerDetails ||--o{ TEvaluationTemplate : "RootEmployerID no FK"
```

## Known gaps

- `setEvaluationTemplateStatus` is registered and has a DAL method. No Master Question Bank component calls it.
- `getAssignedQuestionList`, `getQuizAssignedQuestions`, `insertAssessmentQuestions`, and `insertQuizQuestions` are on the same router. `assignQuestion.jsx` and `manageQuiz.jsx` sit in this React tree, and `Areas/routes.jsx` does not mount them. Training screens call those assignment routes.
- `masterQuestionBankController_V2.js`, `masterQuestionBankController_V3.js`, and the matching route files exist. `routeIndex.js` mounts only `masterquestionbankRoutes.js`.
- `Sp_MQB_ApplyGlobalRatingScaleToFeedbackQuestions`, `Sp_MQB_ApplyGlobalRatingScaleToEvaluationQuestions`, `Sp_MQB_GetImpactedFeedbackQuestionsCount`, and `Sp_MQB_GetImpactedEvaluationQuestionsCount` are called from Employer Settings and the dashboard, not from this page.
- `USP_SaveHistory` is executed by the mutating `Sp_MQB_*` scripts. No `CREATE PROCEDURE` body for it is inventoried under `HRMS-DATABASE/HRMS`.
- `TEvaluationTemplate`, `TEvaluationTemplateSection`, and `TEvaluationTemplateQuestion` are synonyms to Training. No `CREATE TABLE` for them was found in this tree. `TQuestion_Module` is the same: the insert procedure writes it, and a Survey synonym exists, with no table script found here.
- `HRMS-TRAINING/TABLES/TQuestion.sql` does not declare `RatingLevel` or `RatingTypeId`. `Sp_MQB_InsertQuestionDetails` inserts both columns.
- Delete sends `deletedBy` on the query string. `DeleteQuestionDetails` passes only `QId`.
- When `Sp_MQB_GetFeedbackGlobalRating` returns no row, the DAL substitutes `{ IsUsedInTemplate: false, TemplateCount: 0 }`.
- SystemModel-2 does not document this screen's workflow. The 360 ADR only explains why that module keeps its own question tables.
- No `llm-wiki` domain page covers this bank. The table catalog entries that do exist do not include `TResponseCategory`, `TQuestion_ResponseCategory`, or the evaluation-template tables.

## Reference

Confidence is high. The aspx host, React tabs, v1 controller, BLL, DAL, routes, and the procedure and DDL scripts listed above were read. Nothing was executed against a database.

This pass adds the Survey Response Categories tab and the category save inside the question transaction. The 2026-11-09 page stopped at Questionnaire, Setup Options, and LMS Template.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/MasterQuestionBankNew.aspx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/MasterQuestionBankNew.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/setupUser.jsx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Areas/routes.jsx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Areas/QuestionMaster/Containers/questionMaster.jsx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Areas/QuestionMaster/Containers/questionnaireTab.jsx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Areas/ResponseCategories/responseCategoriesTab.jsx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Areas/ManageQuestionRefData/manageQuestionRefData.jsx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Areas/LMSTemplate/Containers/LmsTemplate.jsx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Areas/LMSTemplate/Components/TemplateBuilder.jsx`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/MasterQuestionBank/Common/AppConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/masterquestionbankRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/masterQuestionBankController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/masterQuestionBankBLL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/masterQuestionBankDAL.js`
- `docs/SystemModels/SystemModel-2/architecture/adr/006-360-feedback-module-architecture.md`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MQB_*.sql` and `USP_MQB_*.sql` listed above
- `HRMS-DATABASE/HRMS/DDL/142774_TResponseCategory.sql`
- `HRMS-DATABASE/HRMS-TRAINING/DDL/142774_TQuestion_ResponseCategory.sql`
- `HRMS-DATABASE/HRMS/SYNONYMS/135321_EvaluationTemplate_Synonym.sql`
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TQuestion.sql`
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TQuestionOption.sql`
- `HRMS-DATABASE/HRMS/TABLES/tquestion_lookup.sql`
- `HRMS-DATABASE/HRMS/DML/DML_138683_Update_Statement.sql`
- `llm-wiki/reference/tables/training.md`
- `llm-wiki/reference/tables/hrms.md`

No `llm-wiki/domain` page covers this feature. Relationships were taken from the declared foreign key on `TQuestion_ResponseCategory` and from the joins and insert targets in the procedures this screen calls.
