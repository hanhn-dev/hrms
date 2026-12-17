---
confidence: medium
last-analyzed: 2026-12-16
menu: LMS
submenu: Calendar
---

# Calendar

## Overview

An employee wants to see which of their courses fall in the month they are looking at. Classroom courses have a session date and a start and end time. Online courses and quizzes only have the day they were assigned. They open **LMS → Calendar** (`Tmenudetails` hierarchy value **1201**, page `TrainingCalendar.aspx`) and land on a full-screen grid. The toolbar title is **My Trainings Calendar** plus the range label from the calendar control. Classroom courses are drawn on each session date that falls in the loaded range. Online and quiz courses are drawn as all-day events on the assigned day. Clicking an event opens a small dialog with type, scheduled or enrolled date, and duration. **View Details** opens the shared course page. **Back** on that page returns here when the navigation state says the user came from the calendar.

This page does not create a course, enrol anyone, or change an assignment. The only database work for the grid is a date-range SELECT of **that employee's** rows in `TAssignment`. Month, week, day, and agenda are display modes of the same list.

**Who is involved:**

- **Employee** — the assignee. The grid is their own enrolments for the visible date range. Employee id and employer id come from the hidden fields stamped on the WebForms shell.
- **LMS coordinator, trainer, or manager** — no separate calendar role on this page. A coordinator who is also assigned a course sees that assignment the same way. Trainer names come back on the payload for the popup. There is no trainer-only view.

Core HRMS has tab rows **My Calendar** (TabId 526) and **Admin Calendar** (TabId 527) on menu 1201. This React page does not load those tabs. The toolbar always says My Trainings.

**LMS → Reports** has a separate **Training Calendar** grid (claim `TR032`, procedure `USP_Training_Calender_Report`). That screen is an exportable report. This menu item is the interactive calendar.

There is no `llm-wiki/domain` lifecycle page for LMS. Table names and declared foreign keys are in `llm-wiki/reference/tables/training.md`. The Training satellite database is listed in `llm-wiki/architecture/module-catalog.md`. Those pages do not describe this call chain.

Sibling left-nav items **Trainings**, **TNI Setup**, **Survey**, and **Reports** share the same React bundle. They are separate menu pages.

## Workflow

```mermaid
flowchart TD
  Nav["LMS left-nav Calendar"] --> Page["TrainingCalendar.aspx"]
  Page --> SPA["TrainingCalendar component"]
  SPA -->|"mount and date change"| Get["GET /trainingList/GetTrainingCalendarDetails"]
  Get --> Ctrl["trainingListController.GetTrainingCalendarDetails"]
  Ctrl --> DAL["TrainingListDAL.GetTrainingCalendarDetails"]
  DAL --> SP["USP_TR_EmployeeTrainingByDateRange"]
  SP --> TA[("TAssignment")]
  SP --> TT[("TTraining")]
  SP --> TSS[("TTrainingSession")]
  SP --> TRN[("TTrainers")]
  SP --> TL[("TLOOKUP")]
  DAL -->|"recordset 0 plus one TrainingInfo object from recordset 1"| Events["react-big-calendar events"]
  Events -->|"click event"| Modal["Training details dialog"]
  Modal -->|"View Details"| View["ViewTraining"]
  View --> ViewAPI["GET /training/viewTrainingDetails"]
  ViewAPI --> ViewBLL["trainingBLL.ViewTrainingDetails"]
  ViewBLL --> ViewSP["Sp_TR_ViewTrainingDetails and session, document, assignment procs"]
  View -->|"Back when onViewFrom is TrainingCalendar"| SPA
```

Training type codes on `TTraining.TrainingTypeCD` and in `AppConstants.js`: **4001** Online, **4002** Classroom, **4003** Quiz. The procedure places online and quiz rows on `TAssignment.CreatedOn` and classroom rows on a `TTrainingSession.SessionDate` inside `@StartDate`–`@EndDate`. It returns `IsCancelled` and waiting-list flags. It does not filter them out, and it does not filter `IsApproved`.

## Request journey

The everyday request is **loading the calendar**. It ends as SELECT rows painted on the grid. **View Details** is the same employee opening the shared course page. That page also fires evaluation and enrolment lookups after it mounts. Those extra GETs belong to the course screen. The journey below stops at the `viewTrainingDetails` call the calendar navigation starts.

```mermaid
sequenceDiagram
  autonumber
  actor Employee
  participant UI as TrainingCalendar.aspx
  participant App as Training API v1
  participant SP as Stored procedure
  participant DB as Training database

  Note over Employee,DB: Start - employee opens LMS Calendar
  Employee->>UI: open Calendar for the visible month
  UI->>App: GET /trainingList/GetTrainingCalendarDetails
  App->>SP: USP_TR_EmployeeTrainingByDateRange
  SP->>DB: SELECT TAssignment joined to TTraining and sessions
  DB-->>SP: assignment rows plus session rows
  SP-->>App: two recordsets
  App-->>UI: assignments with one TrainingInfo object each
  UI-->>Employee: month week day or agenda events
  opt employee clicks an event then View Details
    Employee->>UI: View Details
    UI->>App: GET /training/viewTrainingDetails
    App->>SP: Sp_TR_ViewTrainingDetails
    App->>SP: USP_TrainingAssignments
    App->>SP: Sp_TR_GetEmployeeSessionDetails
    App->>SP: Sp_TR_GetTrainingSessionDetails
    App->>SP: Sp_TR_GetTrainingDocDetails
    SP->>DB: course session document and assignment reads
    Note over Employee,DB: End - View Training screen, Back returns to Calendar
  end
  Note over Employee,DB: End - events on My Trainings Calendar
```

There is no approve, reject, or write path on this menu item.

## Entry points

> `TrainingCalendar.aspx` is the live LMS → Calendar shell. It loads the same Training React bundle as Trainings, Reports, and TNI Setup (`TrainingBuildAssets`). `RouteConstants.TRAINING_CALENDAR` is `/HRM/Training/TrainingCalendar.aspx`. The Calendar route in `Areas/routes.js` is not wrapped in `Authorization([...])`. Reports is wrapped and requires claim `TR021`. Page reachability is the HRMS left-nav mapping. `claimConstants.js` has no claim that gates this route. `TR032` is the Reports tab named Training Calendar.

| UI page / route | Purpose |
|---|---|
| `/HRM/Training/TrainingCalendar.aspx` | LMS → Calendar. `Page_Load` copies the logged-in employee onto hidden fields (`hdnEmpId`, `hdnEmployerId`, role, customer). Hosts `react-big-calendar` (month, week, day, custom agenda). |
| `/HRM/Training/ViewTraining` | Course detail opened from the event dialog (`state.onViewFrom = 'TrainingCalendar'`). Back navigates to the calendar route when that flag is set (`viewTrainingDetails.js`). |

`CustomToolbar` renders **My Trainings Calendar -** plus the control's range label. Redux `TrainingCalendarFilterCriteria` exists on `authReducer` and no calendar component reads or writes it.

## Code → database call chain

Live SPA constants are **v1** (`/trainingList/…`, `/training/…`). The v3 block in `apiURLConstants.js` is inside a comment (`/*` at line 503 through `*/` at line 750). The calendar page calls the v1 constant at line 166.

| Entry point | DAL / BLL method (`file:line`) | Stored procedure |
|---|---|---|
| Calendar load / date change | `GetTrainingCalendarDetails` (`trainingListDAL.js:299`) via `trainingListController.js:123` | `USP_TR_EmployeeTrainingByDateRange` |
| View Details — course row | `ViewTrainingDetails` (`trainingDAL.js:841`) via `trainingBLL.js:177` and `trainingController.js:325` | `Sp_TR_ViewTrainingDetails` |
| View Details — assignment list on that course row | same `ViewTrainingDetails` (`trainingDAL.js:856`) | `USP_TrainingAssignments` |
| View Details — employee sessions | `GetEmployeeSessionDetails` (`trainingDAL.js:301`) via `trainingBLL.js:182` | `Sp_TR_GetEmployeeSessionDetails` |
| View Details — session, trainer, nomination, feedback recordsets | `GetTrainingSessionDetails` (`trainingDAL.js:285`) via `trainingBLL.js:183` | `Sp_TR_GetTrainingSessionDetails` |
| View Details — documents | `GetTrainingDocsDetail` (`trainingDAL.js:147`) via `trainingBLL.js:184` | `Sp_TR_GetTrainingDocDetails` |

The calendar GET has no BLL. The controller calls the DAL. The DAL binds `EmployeeId`, `EmployerId`, `StartDate`, and `EndDate` by name (the procedure declares `@EmployerId` first). It then builds a `Map` of `TrainingId` → one object from the second recordset and stores that object as `TrainingInfo`. The commented code above that map used to attach every matching session as an array.

v3 `trainingListController_v3.js:149` still exists (`req.EID` from JWT, gated by `GetIsEmployer_CustNoisValidAccess`). The Calendar page does not call it while the v3 constants stay commented.

## API endpoints

The Training Node app mounts three generations under one router (`routeIndex.js`: `/trainingList`, `/v2/trainingList`, `/v3/trainingList`, and the matching `/training` mounts). `app.js` mounts that router at `/`. The SPA's webpack `API_URL` already ends in `/api`, so the browser path is `/api` plus the constant. This feature's live constants are **v1**.

There is no WebForms postback that queries training data. `TrainingCalendar.aspx.cs` only stamps session onto hidden fields.

v1 `authMiddleware.js` does not verify JWT. The `jwt.verify` block is commented and the middleware always calls `next()`. Employee id is taken from the query string (`EmpId`), which the SPA fills from Redux `userInfo` (populated from `hdnEmpId`).

The Express route string is lowercase `/getTrainingCalendarDetails`. The SPA requests `/GetTrainingCalendarDetails`. `app.js` does not set case-sensitive routing.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/trainingList/GetTrainingCalendarDetails` | query `EmpId` (int, required by the procedure), `EId` (int, required — employer), `StartDate` (date, required), `EndDate` (date, required). The action does not check that they are present. | Assignments and sessions in range for that employee | `trainingListController.js:123`, constant `apiURLConstants.js:166`, route `trainingListRoutes.js:17` |
| `GET` | `/training/viewTrainingDetails` | query `TRId` (int, required), `EmpId` (int, required), `EmployerId` (int, sent by the SPA and accepted by the controller). The BLL signature takes `employerId` and the method body does not read it. | Course page after View Details. Fans out to the five procedures in the call-chain table. | `trainingController.js:325`, constant `apiURLConstants.js:32`, route `trainingRoutes.js:10` |

`GET_TEAM_TRAINING_CALENDAR_LIST` (`/trainingList/getTeamTrainingCalendarDetails`) is declared in `apiURLConstants.js` on v1 (line 174) and inside the commented v3 block. No route, controller, or DAL method exists under `HRMS.Training.WebAPI.Node`, and `trainingCalendar.js` never calls it.

Master Question Bank's copy of `apiURLConstants.js` also declares `GET_ALL_TRAINING_CALENDAR_LIST` and `GET_Tablist_Training_CALENDAR`. Those URLs are not used by this Calendar page.

## Stored procedures & tables involved

> Live calendar data comes from **`USP_TR_EmployeeTrainingByDateRange`** in the Training database. `USP_TR_GetTabListTrainingCalendar` lives in **core HRMS**. It resolves `@MenuId` from `tmenudetails` where `NavigateURL` is `~/HRM/Training/TrainingCalendar.aspx`, then returns role and user tab rows (`TRoleTabDetails`, `TUserTabDetails`, `TTabDetails`). No Training Calendar UI caller was found. `DML/122536_DML Insert statement.sql` inserts tabs **My Calendar** and **Admin Calendar** on MenuId 1201. The React page does not read them. Table `Training Calendar 2019` is a 2019 import leftover and is not read by the live procedure.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TAssignment` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/TAssignment.sql` | Employee enrolment. Online and quiz date filter uses `CreatedOn`. `IsMandatory` drives the legend. | `llm-wiki/reference/tables/training.md` |
| `TTraining` | `…/TTraining.sql` | Course name, type (`4001` / `4002` / `4003`), duration, cancel flag, assessment windows. | same |
| `TTrainingSession` | `…/TTrainingSession.sql` | Classroom session date and time. Second result set. | same |
| `TTrainers` | `…/TTrainers.sql` | Concatenated trainer names on the first result set. | same |
| `TLOOKUP` | `…/TLOOKUP.sql` | Category and skill labels (`TraningCategoryCD`, `SkillLevelCD`), scoped by `RootEmployerid`. No FK declared. | same |
| `TTrainingDocuments` | `…/TTrainingDocuments.sql` | Thumbnail fields and the non-thumbnail count used for `EnablePostAssessment`. | same |
| `TOnlineTrainingCompletion` | `…/TOnlineTrainingCompletion.sql` | Completed-document count compared with the document count. | same |
| `TAttendance` | `…/TAttendance.sql` | `ShowWaiver` and `IsAttendanceMarkedForAll`. | same |
| `TWaiver` | `…/TWaiver.sql` | `isWaiverSubmitted`. | same |
| `TEmployerDetails` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployerDetails.sql` | Synonym to `[HRM-CL-Prod].dbo.TEmployerDetails` for `RootEmployerID`. | core employer in `llm-wiki/reference/tables/hrms.md` |
| `USP_TR_EmployeeTrainingByDateRange` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/USP_TR_EmployeeTrainingByDateRange.sql` | Two result sets: assignment cards, then sessions. Read only. | — |
| `Sp_TR_ViewTrainingDetails` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_ViewTrainingDetails.sql` | Course row for View Details (`TTraining` plus assignment, lookup, trainer, attendance, feedback, quiz, and assessment subqueries). | — |
| `USP_TrainingAssignments` | `…/USP_TrainingAssignments.sql` | Assignment list attached inside `ViewTrainingDetails`. | — |
| `Sp_TR_GetEmployeeSessionDetails` | `…/Sp_TR_GetEmployeeSessionDetails.sql` | Employee session recordsets for the course page. | — |
| `Sp_TR_GetTrainingSessionDetails` | `…/Sp_TR_GetTrainingSessionDetails.sql` | Trainer, session, nomination, and feedback recordsets. The BLL also reads recordset index 5 as `AssignmentsData` when that recordset is present. | — |
| `Sp_TR_GetTrainingDocDetails` | `…/Sp_TR_GetTrainingDocDetails.sql` | Documents. The BLL drops thumbnail rows for the course page. | — |
| `USP_TR_GetTabListTrainingCalendar` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TR_GetTabListTrainingCalendar.sql` | Core-HRMS tab list for the Calendar menu URL. Not called from this SPA. | — |
| `TTabDetails` rows 526 and 527 | `HRMS-DATABASE/HRMS/DML/122536_DML Insert statement.sql` | My Calendar and Admin Calendar on MenuId 1201. Not read by this SPA. | — |
| `Training Calendar 2019` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/Training Calendar 2019.sql` | Unused year-2019 import table. | `llm-wiki/reference/tables/training.md` |
| `TCLAIM` / `TCLAIM_ASSIGNMENT` | Training DB | LMS claims `TR001`–`TR036`. None of them gate this Calendar route. `TR032` is the Reports tab. | same |

## Table relationships

No domain page supplies an `erDiagram` for Training. The edges below are the `FOREIGN KEY` constraints declared on the tables `USP_TR_EmployeeTrainingByDateRange` reads. They match the "Depends on" column in `llm-wiki/reference/tables/training.md`. Tables with no `FOREIGN KEY` are labelled that way. View Details procedures read a wider course graph (feedback, quiz, assessment, documents). Those extra edges are the shared course page, not this menu's grid, and they are not drawn here.

```mermaid
erDiagram
  TTraining ||--o{ TAssignment : "TrainingID (FK_TAssignment_TrainingID)"
  TTraining ||--o{ TTrainingSession : "TrainingID (FK_TTrainingSession_TrainingID)"
  TTraining ||--o{ TTrainers : "TrainingId (FK_TTrainers_TrainingID)"
  TTraining ||--o{ TTrainingDocuments : "TrainingId (FK_TTrainingDocuments_TrainingID)"
  TTraining ||--o{ TAttendance : "TrainingId (FK_TAttendance_TrainingId)"
  TTraining ||--o{ TWaiver : "TrainingId (FK_TWaiver_TrainingId)"
  TTraining ||--o{ TOnlineTrainingCompletion : "TrainingID (FK_TOnlineTrainingCompletion_TrainingID)"
  TTrainingSession ||--o{ TAttendance : "SessionId (FK_TAttendance_SessionId)"
  TTrainingSession ||--o{ TWaiver : "SessionID (FK_TWaiver_SessionID)"
  TTrainingDocuments ||--o{ TOnlineTrainingCompletion : "TrainingDocumentID (FK_TOnlineTrainingCompletion_TrainingDocumentID)"
  TTraining ||--o{ TLOOKUP : "TraningCategoryCD SkillLevelCD (no FK declared)"
  TAssignment ||--o{ TEmployerDetails : "EmployerId via synonym (no FK declared)"
```

## Known gaps

- **No SystemModel-2 page** for LMS Calendar, and **no** `llm-wiki/domain` lifecycle page. The behaviour above is from SourceCode plus the procedure scripts. The DB repo has no `llm-wiki` tree; the cited pages were read from the Backstage mirror.
- **SPA talks v1, not v3.** Calendar URLs in the v3 block of `apiURLConstants.js` are commented out. v1 `authMiddleware.js` has JWT verification commented out. `EmpId` is a query parameter.
- **Route casing.** The SPA requests `GetTrainingCalendarDetails`. `trainingListRoutes.js` registers `getTrainingCalendarDetails`. `app.js` does not set case-sensitive routing.
- **`TrainingInfo` is one object, the UI expects an array.** The live DAL keeps a `Map` of `TrainingId` to a single session (`trainingListDAL.js:316–327`). When the second recordset has several sessions for one course, later rows overwrite earlier ones. The older filter-to-array code is commented. `trainingCalendar.js` treats `TrainingInfo` as an array (`trainingData.length` and `.map`) before plotting timed classroom events. A single object has no `.length`, so classroom courses fall through to the all-day `AssignedOn` branch.
- **Date range on navigate.** `onNavigate` calls `onCalDateChange(date)` without `view`. When `view` is unset, start and end stay the navigated day rather than `startOf` / `endOf` month or week. Initial mount still uses `moment().startOf` / `endOf('month')`. Switching view does not pass an `onView` handler, so the loaded range stays whatever the last navigate stored.
- **Toolbar previous / next.** `CustomToolbar.js` declares a local `navigate` function that shadows the imported `{ navigate }` constants. The click handlers pass `navigate.PREVIOUS`, `navigate.NEXT`, and `navigate.TODAY` on that function, which does not have those properties, so the action argument is `undefined`.
- **No `IsApproved` / `IsCancelled` filter** in `USP_TR_EmployeeTrainingByDateRange`. Pending, rejected, waitlisted, and cancelled assignments in range still return. `IsCancelled` is selected and shown only as a column.
- **`GET_TEAM_TRAINING_CALENDAR_LIST`** has no server route. **`USP_TR_GetTabListTrainingCalendar`** and the My Calendar / Admin Calendar tab rows are unused by this page. Master Question Bank constants `GetAllTrainingCalendarDetails` and `GetTabListTrainingCalendar` are unused by this page.
- **CSS class names** `mandatory` / `nonMandatory` are swapped relative to `IsMandatory` (`trainingCalendar.js` `eventStyleGetter`). Legend colours still match because `.nonMandatory:after` is the red swatch (`#c11d30`) used for Mandatory Training and `.mandatory:after` is the orange swatch (`#ff9b01`) used for Optional Training (`Styles/Training.min.css`).
- **`Training Calendar 2019`** is catalogued in the Training table wiki and is not on the live call chain.
- Core HRMS `TCalendarMaster` and holiday calendars are leave and attendance calendars, not this LMS menu item.

## Reference

Confidence is **medium**. The Calendar page was traced to a v1 DAL `file:line` and `USP_TR_EmployeeTrainingByDateRange`, whose two result sets and table list come from the procedure script. View Details was traced through `trainingBLL.ViewTrainingDetails` to the five procedures that method actually executes. There is no domain `erDiagram` to reuse. Relationships are the declared foreign keys from the table scripts, which match `llm-wiki/reference/tables/training.md`. The v1-versus-v3 finding is from the current `apiURLConstants.js` comment fences. The `TrainingInfo` shape mismatch and the toolbar `navigate` shadow are from reading the current components. They were not executed in a browser for this pass.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Training/TrainingCalendar.aspx` and `TrainingCalendar.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TrainingCalendar/trainingCalendar.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TrainingCalendar/CustomToolbar.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TrainingCalendar/constants.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TrainingCalendar/CustomAgenda.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/ManageTraining/Containers/viewTrainingDetails.js` (Back when `onViewFrom == 'TrainingCalendar'`, and the `VIEW_TRAINING_DETAILS` call)
- `HRMS.Web/HRMS.Web/HRM/Training/Common/apiURLConstants.js`, `routeConstants.js`, `claimConstants.js`, `AppConstants.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Styles/Training.min.css` (legend swatches)
- `HRMS.Web/HRMS.Web/HRM/Training/Store/Reducers/authReducer.js` (`TrainingCalendarFilterCriteria`, unused by this page)
- `HRMS.Training/HRMS.Training.WebAPI.Node/app.js`, `Routes/routeIndex.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Routes/trainingListRoutes.js`, `trainingRoutes.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Controllers/trainingListController.js`, `trainingController.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/DataAccessLayer/trainingListDAL.js`, `trainingDAL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/BusinessLogicLayer/trainingBLL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Middlewares/authMiddleware.js`
- v3 twins (not the live SPA path): `trainingListRoutes_v3.js`, `trainingListController_v3.js`, `trainingListDAL_v3.js`

### TDG HRMS DB

- `llm-wiki/architecture/module-catalog.md` — `HRMS-TRAINING` / database `Training` (read from the Backstage mirror; the DB repo has no `llm-wiki` folder)
- `llm-wiki/reference/tables/training.md` — table catalog and declared-FK "Depends on" list (no domain lifecycle page and no `erDiagram` to reuse)
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` — LMS node **Calendar**, value 1201
- `HRMS-DATABASE/HRMS/DML/122536_DML Insert statement.sql` — tabs My Calendar and Admin Calendar
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TAssignment.sql`, `TTraining.sql`, `TTrainingSession.sql`, `TTrainers.sql`, `TTrainingDocuments.sql`, `TAttendance.sql`, `TWaiver.sql`, `TOnlineTrainingCompletion.sql`
- `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployerDetails.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/USP_TR_EmployeeTrainingByDateRange.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_ViewTrainingDetails.sql`, `USP_TrainingAssignments.sql`, `Sp_TR_GetEmployeeSessionDetails.sql`, `Sp_TR_GetTrainingSessionDetails.sql`, `Sp_TR_GetTrainingDocDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_TR_GetTabListTrainingCalendar.sql` (unused by this SPA)
