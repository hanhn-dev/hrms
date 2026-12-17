---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Manage Scheduler
---

# Manage Scheduler

## Overview

An HR administrator needs background jobs to run on a timetable for one organisation, so they open **Admin Configuration → Manage Scheduler**. The live menu row (`TMenuDetails` menu id 84) opens `~/HRM/Settings/Scheduler.aspx`. The page is a tab strip. **Running Schedulers** lists jobs that are already under way, and from that grid the administrator can skip the next occurrence, stop, or resume. **Schedule\Run Scheduler** picks a job from the master catalogue, sets dates, times, a time zone, and a frequency, then submits a pending row. The same tab lists pending rows so they can be edited or deleted, and it can run a job immediately in the web process. **Schedulers Dashboard** shows finished application runs and database runs. **Scheduler Configuration** edits the key-value settings those jobs read.

Submitting a schedule does not run the job. It writes `TSchedulers` with status `PENDING` through `SP_CreateScheduler`. A separate Windows service, `HRMS.Scheduler`, later selects due rows with `SP_GetSchedulersToExecute` and sleeps for the configured `SCHEDULER_DELAYTIME` between passes. Some jobs are separate executables and never appear on this screen. An employee does not open this screen. They see the effects of the jobs (leave credit, reminders, and similar), not the schedule row.

**Who's involved:**

- **HR administrator** — creates, edits, deletes, stops, resumes, and skips schedules for the organisation selected in the page header. A global-access user can switch organisation, which reloads this URL with the selected tab.
- **Scheduler service** — does not open this screen. `HRMS.Scheduler` polls due `TSchedulers` rows.
- **Employee** — sees the effects of the jobs, not the schedule row.

Table blurbs for `TSchedulers`, `TJobSchedulerMaster`, `TJobSchedulerConfiguration`, and `TSchedulerTransactions` are in `content/llm-wiki/reference/tables/hrms.md`. There is no llm-wiki domain page for this screen. `docs/SystemModels/SystemModel-2` no longer contains a scheduler workflow page (only the 360-feedback ADR remains).

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration → Manage Scheduler"] --> Host["Scheduler.aspx"]
  Host --> Running["Running Schedulers"]
  Host --> Schedule["Schedule or Run Scheduler"]
  Host --> Dash["Schedulers Dashboard"]
  Host --> Config["Scheduler Configuration"]
  Running --> ListSp["SP_GetSchedulers"]
  Running --> SkipSp["SP_SkipNextSchedulerOccurance"]
  SkipSp --> Txn["execution detail and transaction"]
  Running --> StopSp["SP_StopOrResumeScheduler"]
  Running --> Logs["SchedulerLogs.aspx"]
  Schedule --> Master["SP_AdminMS_GetJobSchedulerMaster"]
  Schedule --> Check["SP_GetSchedulersForValidation"]
  Check --> SaveSp["SP_CreateScheduler"]
  SaveSp --> Pending["TSchedulers status PENDING"]
  Schedule --> Upcoming["SP_GetUpComingSchedulers"]
  Upcoming --> Detail["SP_GetSchedulerDetail or SP_DeleteScheduler"]
  Schedule --> RunNow["Run now"]
  RunNow --> SaveSp
  RunNow --> Engine["SchedulerExecution.ExecuteScheduler"]
  Dash --> Done["SP_GetCompletedSchedulers"]
  Dash --> DbRuns["SP_GetDatabaseSchedulers"]
  Logs --> LogSp["SP_GetSchedulerLogs"]
  Config --> Keys["SP_GetSchedulerConfigurationsByEmployerId"]
  Config --> Upd["Sp_UpdateJobSchedulerConfigByEmployer"]
  Upd --> Cfg["TJobSchedulerConfiguration"]
```

## Request journey

### HR administrator — save a schedule

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Scheduler.aspx
  participant App as SchedularDAL
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a schedule
  Admin->>UI: Submit on Schedule
  UI->>App: validateNewSchedulerInstance
  App->>SP: SP_GetSchedulersForValidation
  SP->>DB: read TSchedulers
  UI->>App: SaveSchduler
  App->>SP: SP_CreateScheduler
  SP->>DB: insert or update TSchedulers as PENDING
  Note over Admin,DB: End - success message and the pending grid reloads
```

When the hidden schedule id is already set, `SP_CreateScheduler` updates that row only while its status is `PENDING`. A new submit inserts the row, leaves last-executed and next-execution empty, and returns the new id. After a successful insert or update the page sends a schedule email. That mail reads `TJobSchedulerConfiguration` through `SP_GetJobSchedulerConfigurations` and does not change the schedule row.

Run now uses the same save procedure with type `IMMEDIATE`, then marks the row `EXECUTING`, calls `SchedulerExecution.ExecuteScheduler` in the web process, and writes a manual execution transaction. That job switch is a different path from this journey.

## Entry points

`TMenuDetails` menu id 84, **Manage Scheduler**, stores `NavigateURL` `~\HRM\Settings\Scheduler.aspx` and `PageName` `Scheduler.aspx` (confirmed on the dev database for every employer row returned). `Page_Load` wires the organisation picker and, on the first load, fills the job dropdown, the time-zone list, and the configuration dropdown. Grids load through RadGrid `NeedDataSource`. Changing the organisation redirects to the same page with `selectedTab`. A row click on the running, completed, or database grid opens `SchedulerLogs.aspx` in a popup.

`ManageScheduler.aspx` is still compiled and still redirects to `~/HRM/Settings/ManageScheduler.aspx`. It is not the menu target.

| UI page | Purpose |
|---|---|
| `HRM/Settings/Scheduler.aspx` | Manage Scheduler tabs for one organisation |
| `HRM/Settings/SchedulerLogs.aspx` | Popup of one schedule's detail and log, opened from a grid row click |

## Code → database call chain

List and save do not go through a BLL class. The page calls the static `SchedularDAL` methods, which execute the procedure names in `DBConstant.cs`. Reads use Enterprise Library `DBHelper.m_returnDbObject`. Writes use a raw `SqlCommand` on `HrmsConnectionString`. Run now is the exception after the save: it calls `SchedulerExecution.ExecuteScheduler` in `HRMS.BusinessLayer.Scheduler`.

| Entry | Method | Stored procedure |
|---|---|---|
| Running grid | `bindGridSchedulers` (`Scheduler.aspx.cs:203`) → `GetRunningSchedulers` (`SchedulerDAL.cs:242`) | `SP_GetSchedulers` |
| Job dropdown | `bindSchedulers` (`Scheduler.aspx.cs:192`) → `GetJobScheduler` (`SchedulerDAL.cs:91`) | `SP_AdminMS_GetJobSchedulerMaster` |
| Submit duplicate check | `validateNewSchedulerInstance` (`Scheduler.aspx.cs:371`) → `SP_GetSchedulersForValidation` (`SchedulerDAL.cs:695`) | `SP_GetSchedulersForValidation` |
| Submit and pending edit save | `SaveScheduler` (`Scheduler.aspx.cs:439`) → `SaveSchduler` (`SchedulerDAL.cs:186`) | `SP_CreateScheduler` |
| Schedule email after save | `SendSchedulerScheduleEmailAlert` (`FormatEmails.cs:4684`) → `GetEmailAletConfigurationValues` (`FormatEmails.cs:4850`) → `GetJobSchedulerConfiguration` (`DBHelper.cs:3094`) | `SP_GetJobSchedulerConfigurations` |
| Pending grid | `getPendingSchedulers` (`Scheduler.aspx.cs:1061`) → `GetUpcomingSchedulers` (`SchedulerDAL.cs:293`) | `SP_GetUpComingSchedulers` |
| Edit pending row | `getSchedulerDetail` (`Scheduler.aspx.cs:1172`) → `GetSchedulerDetail` (`SchedulerDAL.cs:530`) | `SP_GetSchedulerDetail` |
| Delete pending rows | `deleteScheduler` (`Scheduler.aspx.cs:1110`) → `Delete` (`SchedulerDAL.cs:650`) | `SP_DeleteScheduler` |
| Skip next | `grdSchedulers_ItemCommand` (`Scheduler.aspx.cs:97`) → `SkipNextOccurance` (`SchedulerDAL.cs:484`) | `SP_SkipNextSchedulerOccurance` |
| Skip execution row | same command (`Scheduler.aspx.cs:110`) → `AddSchedulerExecutionTransaction` (`SchedulerDAL.cs:400`) | `SP_UpdateSchedulerExecutionDetails`, then `SP_AddSchedulerExecutionTransaction` |
| Stop | `stopScheduler` (`Scheduler.aspx.cs:720`) → `Stop` (`SchedulerDAL.cs:546`) | `SP_StopOrResumeScheduler` with `STOP` |
| Resume | `resumeScheduler` (`Scheduler.aspx.cs:713`) → `Resume` (`SchedulerDAL.cs:574`) | `SP_StopOrResumeScheduler` with `RESUME` |
| Run now save | `RunSchedulerNow` (`Scheduler.aspx.cs:602`) → `SaveSchduler` (`SchedulerDAL.cs:186`) | `SP_CreateScheduler` |
| Run now status | `RunSchedulerNow` (`Scheduler.aspx.cs:649` and `:658`) → `UpdateSchedulerExecutionStatus` (`SchedulerDAL.cs:326`) | `SP_UpdateSchedulerExecutionStatus` |
| Run now body | `ExecuteScheduler` (`SchedulerExecution.cs:186`) | Job-specific procedures inside the switch. Not listed here. |
| Run now log | `RunSchedulerNow` (`Scheduler.aspx.cs:684`) → `AddSchedulerExecutionTransaction` (`SchedulerDAL.cs:400`) | `SP_UpdateSchedulerExecutionDetails`, then `SP_AddSchedulerExecutionTransaction` |
| Dashboard application runs | `bindGridCompletedSchedulers` (`Scheduler.aspx.cs:220`) → `GetCompletedSchedulers` (`SchedulerDAL.cs:260`) | `SP_GetCompletedSchedulers` |
| Dashboard database runs | `bindGridDatabaseSchedulers` (`Scheduler.aspx.cs:213`) → `GetDatabaseSchedulers` (`SchedulerDAL.cs:277`) | `SP_GetDatabaseSchedulers` |
| Log popup detail | `BindSchedulerDetail` (`SchedulerLogs.aspx.cs:24`) → `GetSchedulerDetail` (`SchedulerDAL.cs:530`) | `SP_GetSchedulerDetail` |
| Log popup grid | `BindSchedulerLogs` (`SchedulerLogs.aspx.cs:44`) → `GetSchedulerLogs` (`SchedulerDAL.cs:513`) | `SP_GetSchedulerLogs` |
| Configuration job list | `bindSchedulerByEmployerId` (`Scheduler.aspx.cs:761`) → `GetJobSchedulerForConfiguration` (`SchedulerDAL.cs:103`) | `Sp_Admin_GetJobSchedulerMstr` |
| Configuration keys | `bindConfigurationKeysBySchedulerName` (`Scheduler.aspx.cs:769`) → `GetSchedulerConfigurationByEmployerId` (`SchedulerDAL.cs:604`) | `SP_GetSchedulerConfigurationsByEmployerId` |
| Configuration save | `btnSaveConfiguration_Click` (`Scheduler.aspx.cs:903`) → `UpdateSchedulerConfigurationByEmployer` (`SchedulerDAL.cs:621`) | `Sp_UpdateJobSchedulerConfigByEmployer` |
| Configuration history | `getSchedulerHistoryForConfiguration` (`Scheduler.aspx.cs:933`) → `getSchedulerHistoryForConfiguration` (`SchedulerDAL.cs:139`) | `Sp_Admin_GetJobSchedulerDet` |

`DBConstant.SP_GetJobSchedulerMaster` is the string `SP_AdminMS_GetJobSchedulerMaster`. `DBConstant.SP_SaveSchedulerDetails` is the string `SP_CreateScheduler`. `DBConstant.SP_GetUpcomingSchedulers` is the string `SP_GetUpComingSchedulers`.

## API endpoints

This screen is WebForms postback. It does not call `HRMS.CoreAPI`.

The actions that reach the database are `btnSubmit_Click`, `btnRunNow_Click`, `btnSaveConfiguration_Click`, `deleteScheduler`, the running-grid commands `SKIP_SCHEDULER`, `STOP`, and `RESUME`, and the RadGrid `NeedDataSource` handlers named in the call-chain table. A row click opens the logs popup. The popup's own `Page_Load` runs `SP_GetSchedulerDetail` and `SP_GetSchedulerLogs`.

`HRM/DashBoard_React/Common/apiURLConstants.js` defines dashboard routes `InsertUpdateJobSchedulerConfiguration` and `ListJobSchedulerConfiguration`. Those routes are not called by `Scheduler.aspx`. `CompensationConstantsClient.js` calls `/scheduler/startScheduler` and `/scheduler/getSchedulerByEmployerCtrler`. Those routes live on `SchedulerRoutes.js` and persist compensation cron rows through `SP_TCompensationSchedulerAuditLog_*`. They are a different screen.

## Stored procedures & tables involved

Every procedure below is one this page or its log popup executes. None of them call another procedure or function. Explain pages exist for [SP_CreateScheduler](/docs/database/hrms/SP_CreateScheduler), [SP_GetSchedulers](/docs/database/hrms/SP_GetSchedulers), and [SP_GetUpComingSchedulers](/docs/database/hrms/SP_GetUpComingSchedulers).

| Object | File | Purpose |
|---|---|---|
| `SP_GetSchedulers` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulers.sql` | Running grid. Status outside `PENDING`, `COMPLETED`, and `RUN_WITH_ERRORS`. |
| `SP_AdminMS_GetJobSchedulerMaster` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMS_GetJobSchedulerMaster.sql` | Job dropdown. Scheduler id under 100, shared rows plus the employer. |
| `SP_GetSchedulersForValidation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulersForValidation.sql` | Rows whose end date is already in the past and whose start time matches. |
| `SP_CreateScheduler` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CreateScheduler.sql` | Insert a schedule, or update one that is still `PENDING`. |
| `SP_GetJobSchedulerConfigurations` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetJobSchedulerConfigurations.sql` | Email addresses after a successful schedule save. |
| `SP_GetUpComingSchedulers` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetUpComingSchedulers.sql` | Pending grid. `Status = PENDING`. |
| `SP_GetSchedulerDetail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulerDetail.sql` | One row for the pending edit form and the log popup header. |
| `SP_DeleteScheduler` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DeleteScheduler.sql` | Delete selected pending rows by id. |
| `SP_SkipNextSchedulerOccurance` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SkipNextSchedulerOccurance.sql` | Move `NextExecutionDate` forward one occurrence. |
| `SP_StopOrResumeScheduler` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_StopOrResumeScheduler.sql` | Set `IsStopped`. |
| `SP_UpdateSchedulerExecutionStatus` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateSchedulerExecutionStatus.sql` | Run now sets `EXECUTING`, then `COMPLETED` and the execution dates. |
| `SP_UpdateSchedulerExecutionDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateSchedulerExecutionDetails.sql` | Write status, count, error, and who ran it. |
| `SP_AddSchedulerExecutionTransaction` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddSchedulerExecutionTransaction.sql` | Insert `TSchedulerTransactions` and bump attempts. |
| `SP_GetCompletedSchedulers` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCompletedSchedulers.sql` | Dashboard application runs. |
| `SP_GetDatabaseSchedulers` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetDatabaseSchedulers.sql` | Dashboard rows with execution type `DB`. |
| `SP_GetSchedulerLogs` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulerLogs.sql` | Log popup grid from `TSchedulerTransactions`. |
| `Sp_Admin_GetJobSchedulerMstr` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Admin_GetJobSchedulerMstr.sql` | Configuration tab job names that have keys for the employer. |
| `SP_GetSchedulerConfigurationsByEmployerId` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulerConfigurationsByEmployerId.sql` | Keys for the selected job and employer. |
| `Sp_UpdateJobSchedulerConfigByEmployer` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_UpdateJobSchedulerConfigByEmployer.sql` | Update one configuration value. |
| `Sp_Admin_GetJobSchedulerDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Admin_GetJobSchedulerDet.sql` | Configuration history grid. |

Tables those scripts touch: `TSchedulers`, `TJobSchedulerMaster`, `TSchedulerTransactions`, `TJobSchedulerConfiguration`. `TEmployerDetails` appears only as the declared parent of `TSchedulers.EmployerId`. Catalog blurbs are in `content/llm-wiki/reference/tables/hrms.md`.

## Table relationships

Declared foreign keys were read from the table scripts. `TJobSchedulerConfiguration` declares none. The configuration procedures match `SchedulerName` and `employerid` without a foreign key. `TJobSchedulerMaster.EmployerId` is also declared without a foreign key. `content/llm-wiki/reference/tables/hrms.md` lists the same parents for `TSchedulers` and `TSchedulerTransactions`, and an em dash for `TJobSchedulerConfiguration` and `TJobSchedulerMaster`.

```mermaid
erDiagram
  TEmployerDetails ||--o{ TSchedulers : EmployerId
  TJobSchedulerMaster ||--o{ TSchedulers : SchedulerMasterId
  TSchedulers ||--o{ TSchedulerTransactions : SchedulerId
  TEmployerDetails {
    int Employerid
  }
  TJobSchedulerMaster {
    int SchedulerId
    varchar SchedulerName
    varchar SchedulerDescription
    int EmployerId
  }
  TSchedulers {
    int Id
    int SchedulerMasterId
    int EmployerId
    nvarchar Status
    nvarchar Type
    bit IsStopped
  }
  TSchedulerTransactions {
    int Id
    int SchedulerId
    nvarchar Status
    nvarchar ExecutionType
  }
  TJobSchedulerConfiguration {
    int ConfigId
    varchar SchedulerName
    varchar ConfigKey
    int employerid
  }
```

## Known gaps

- `SchedulerExecution.ExecuteScheduler` switches on `SchedulerName` and calls job helpers. Those procedures were not expanded. Run now on this page invokes that switch inside the web process (`HRMS.BusinessLayer.Scheduler`). The Windows service `HRMS.Scheduler` has a second `ExecuteScheduler` and polls with `SP_GetSchedulersToExecute`. Its `UpdateExecutionStatus` calls `UpdateSchedulerExecutionStatus` with two arguments. The DAL method in `SchedulerDAL.cs` takes next date, status, and id.
- `loadPageData` assigns `getSelectedTabQueryString()` straight to `SelectedIndex`. `getSelectedTabIndex` maps tab values `3` and `4` onto page indexes `2` and `3`, and nothing on `Scheduler.aspx` calls it. An organisation change stores `RadTab.Value` (`0`, `1`, `3`, or `4`) in session and redirects with that number.
- `SchedulerLogs.aspx` `Page_Load` binds the log grid with a local `schedulerId` from the query string. `grdSchedulerLogs_NeedDataSource` calls `BindSchedulerLogs` with the page field, which `Page_Load` never assigns.
- `SP_GetSchedulersForValidation` returns rows only when the current time is already at or past `EndDate` and the start time matches. The page rejects a submit when the new start date is on or before that `EndDate` and the start times match. A future pending row is outside that result.
- `SaveScheduler` never assigns `CreatedBy`. The DAL sends the default `0` into non-null `TSchedulers.CreatedBy`.
- The pending grid and the completed grid bind `StartTimeCharValue` and `EndTimeCharValue`. `SP_GetUpComingSchedulers` and `SP_GetCompletedSchedulers` return `StartTime` and `EndTime` and do not return those character columns. The running and database procedures do.
- Skip calls `SP_SkipNextSchedulerOccurance`, which moves `NextExecutionDate`. It does not set the `SkipNext` bit. The follow-up transaction uses execution type `System` because the skip command does not pass `Manual`.
- `SP_DeleteScheduler` deletes by id with no status predicate. The button is on the pending grid only.
- `SP_UpdateSchedulerExecutionDetails` assigns `Passed`, `Failed`, and `Skipped` to `@SchedulerStatus` and never writes that variable. The update stores the incoming status string.
- The schedule email calls `GetJobSchedulerConfiguration` without the employer id, so `SP_GetJobSchedulerConfigurations` takes the branch that does not filter `employerid`.
- `ManageScheduler.aspx` still calls `InsertJobScheduler`, `UpdateJobScheduler`, `getSchedulerHistory`, `GetJobSchedulerForManageScheduler`, `GetConfigKeyForSchedulerConfiguration`, and `UpdateJobSchedulerConfiguration`. Those methods are not called by `Scheduler.aspx`.
- React routes in `apiURLConstants.js` and the compensation `/scheduler` routes are different screens. `SchedulerRoutes.js` is not mounted from `app.js`.
- `TSCHEDULERCONFIGURATION` and `TJobSchedulerDetails` are not read or written by the procedures this page executes. `TJobSchedulerDetails` declares a foreign key to `TJobSchedulerMaster`.

## Reference

Confidence is medium. The WebForms list, save, pending edit, configuration save, log popup, menu URL, and the procedure bodies for those calls were read. The Run now job switch and the Windows service loop were sampled, not mapped job by job. `d:\TDG HRMS DB` has no `llm-wiki` tree; the table catalog cited here is the Backstage mirror.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Settings/Scheduler.aspx`
- `HRMS.Web/HRMS.Web/HRM/Settings/Scheduler.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Settings/SchedulerLogs.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Settings/ManageScheduler.aspx.cs`
- `HRMS.Web/HRMS.Web/Common/BasePage.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/SchedulerDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Scheduler/Scheduler.cs`
- `HRMS.Shared/HRMS.Common/FormatEmails.cs`
- `HRMS.Scheduler/HRMS.BusinessLayer.Scheduler/Service/SchedulerExecution.cs`
- `HRMS.Scheduler/HRMS.Scheduler/SchedulerExecution.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/SchedulerRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/SchedulerBLL.js`

### TDG HRMS DB

- `content/llm-wiki/reference/tables/hrms.md`
- `HRMS-DATABASE/HRMS/TABLES/TSchedulers.sql`
- `HRMS-DATABASE/HRMS/TABLES/TSchedulerTransactions.sql`
- `HRMS-DATABASE/HRMS/TABLES/TJobSchedulerMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TJobSchedulerConfiguration.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CreateScheduler.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulers.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulersForValidation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMS_GetJobSchedulerMaster.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetUpComingSchedulers.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulerDetail.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DeleteScheduler.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_SkipNextSchedulerOccurance.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_StopOrResumeScheduler.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateSchedulerExecutionStatus.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateSchedulerExecutionDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddSchedulerExecutionTransaction.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetCompletedSchedulers.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetDatabaseSchedulers.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulerLogs.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetJobSchedulerConfigurations.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Admin_GetJobSchedulerMstr.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetSchedulerConfigurationsByEmployerId.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_UpdateJobSchedulerConfigByEmployer.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Admin_GetJobSchedulerDet.sql`
