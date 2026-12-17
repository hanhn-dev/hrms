---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Setup Masters
---

# Setup Masters

## Overview

An HR administrator keeps the organisation's reference lists in one place before anyone is hired or a holiday year is published. They open **Admin Configuration → Setup Masters** (`MasterSetup.aspx?Id=1`). The same WebForms host also serves Separation Management when `Id=2`. For Setup Masters the page title is "Setup Masters", and `bindMasterControls` loads the master grids and hides the separation tabs (indexes 4 through 9) plus the separation panel. The markup opens on **Calendars**. `showHideTab` then keeps only tabs registered for menu `SETUP_MASTER` (menu id 15).

A calendar is a named holiday and weekly-off schedule for one organisation. The administrator enters a name, a description, whether it is active, whether a holiday may fall on a weekly off, which of those wins, and whether weekly off applies at all. Submitting it calls `SP_AdminMstr_AddCalendar`. That procedure looks up a workflow for module page `CalendarMaster` through `SP_GetWorkflowTreeXmlDetailsByPageTitle`. When one is mapped, the calendar is not inserted yet. The procedure files a pending admin change through `SP_AddAdminChanges`. When none is mapped, it inserts `TCalendarMaster` and asks `USP_SaveHistory` to copy the row. The grid then reloads through `SP_AdminMstr_GetCalendar`. Turning weekly off off on an existing calendar is refused while that calendar still has weekly-off rows.

A holiday is a date on one or more of those calendars. Submit first calls `USP_AdminMstr_Holiday_Validation`. That procedure rejects a date inside a frozen attendance period, a duplicate date or half-day, and a holiday that lands on a weekly off when the calendar does not allow it. Only a valid row continues to `SP_AdminMstr_AddHoliday` (or `SP_AdminMstr_UpdHoliday` on edit). A compulsory holiday (`IsOptional = N`) that is inserted immediately also queues an attendance recalculation.

The same host posts several other masters the same way. This guide follows the calendar save and load, the holiday validate-and-save path, then the insert and list path for weekly offs, locations, employment types, grades, designations, and banks. Each of those inserts stops for approval when a workflow is mapped to that master's module page. Calendar, designation, and bank look the workflow up with `SP_GetWorkflowTreeXmlDetailsByPageTitle`. Holiday, weekly off, location, employment type, and grade read `TWorkflowManagement` by module page name. Employees do not open this screen. Their employment record later points at the calendar, location, grade, designation, and employment type created here.

SystemModel-2 has no workflow or context page for this screen. Table descriptions live in `llm-wiki/reference/tables/hrms.md`. `llm-wiki/domain/overview.md` names `TGrade` and `TLocation` in the organisation taxonomy. There is no domain page with an ER diagram for these masters.

**Who's involved:**

- **HR administrator** — maintains the master lists for the selected organisation. A global-access user can switch organisation in the page header.
- **Workflow approver** — when the master's module page is mapped in Workflow Management, the change waits in admin-change approvals.
- **Employee** — does not open this screen. Later records use the calendar, location, grade, designation, employment type, and bank created here.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration → Setup Masters"] --> Host["MasterSetup.aspx Id=1"]
  Host --> Tabs["RadTabStrip"]
  Tabs --> Cal["Calendars postback"]
  Tabs --> Hol["Holiday postback"]
  Tabs --> Wk["Weekly off postback"]
  Tabs --> Loc["Locations postback"]
  Tabs --> Emp["Employment Types postback"]
  Tabs --> Grd["Grades postback"]
  Tabs --> Des["Designations postback"]
  Tabs --> Bnk["Bank Details postback"]
  Tabs --> Other["Other SETUP_MASTER tabs on the same host"]
  Cal --> CalDal["SetupMasterDAL.AddCalendarMaster"]
  CalDal --> CalSp["SP_AdminMstr_AddCalendar"]
  CalSp --> Wf{"Workflow for CalendarMaster"}
  Wf -->|yes| Admin["SP_AddAdminChanges"]
  Admin --> Pending["TAdminChangesApprovals"]
  Wf -->|no| CalTbl["TCalendarMaster"]
  Hol --> HolVal["SetupMasterDAL.ValidateHolidayMaster"]
  HolVal --> HolValSp["USP_AdminMstr_Holiday_Validation"]
  HolValSp --> HolOk{"IsValid"}
  HolOk -->|no| HolStop["Warning and no insert"]
  HolOk -->|yes| HolSp["SP_AdminMstr_AddHoliday"]
  HolSp --> HolTbl["THolidayMaster"]
  Wk --> WkSp["SP_AdminMstr_AddWeeklyOff"]
  WkSp --> WkTbl["TWeeklyOffMaster"]
  Loc --> LocSp["SP_AdminMstr_AddLocation"]
  LocSp --> LocTbl["TLocation"]
  Emp --> EmpSp["SP_AdminMstr_AddEmploymentType"]
  EmpSp --> EmpTbl["TMEmploymentTypes"]
  Grd --> GrdSp["SP_AdminMstr_AddGrade"]
  GrdSp --> GrdTbl["TGrade"]
  Des --> DesSp["SP_AdminMstr_AddTitle"]
  DesSp --> DesTbl["TTitle"]
  Bnk --> BnkSp["SP_AdminMstr_AddNewBank"]
  BnkSp --> BnkTbl["TBank"]
```

Weekly off, location, employment type, grade, designation, and bank inserts use the same approval fork as the calendar. The flowchart shows the table they write when no workflow is mapped. A compulsory holiday that inserts immediately also queues an attendance recalculation.

## Request journey

### HR administrator — add a calendar

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as MasterSetup.aspx
  participant App as SetupMasterDAL
  participant SP as SP_AdminMstr_AddCalendar
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a new calendar
  Admin->>UI: Submit on Calendars
  UI->>App: AddCalendarMaster
  App->>SP: execute
  alt workflow mapped to CalendarMaster
    SP->>DB: pending row through SP_AddAdminChanges
  else no workflow
    SP->>DB: insert TCalendarMaster
  end
  Note over Admin,DB: End - calendar is saved or waiting for approval
```

The page checks the returned dataset. `ErrorCode` 1 shows the procedure message. Any other returned row shows "Calendar changes sent for approval." An empty result on Submit shows "Calendar details added successfully." The grid then reloads with `SP_AdminMstr_GetCalendar`.

## Entry points

`~/HRM/MasterSetup/MasterSetup.aspx?Id=1` is the Setup Masters host. `Page_Load` sets the title from `Id`. `Id=1` calls `bindMasterControls`. `Id=2` is Separation Management on the same file and is outside this guide. SystemModel-2 does not name a different live page.

The tab strip in `MasterSetup.aspx` lists Calendars (selected in markup), Locations, Employment Types, Bank Details, Resignation Reasons, Termination Reasons, Separation type, Clearance Approver (Secondary), Clearance Categories, Clearance Activities, Setup Exit Interview, Setup Clearance Form, Exit Interview Template, Grades, Designations, Skill Categories, Add Skills, Add Domain, News Announcement and Events, Additional Info, Employee Search Purpose, Background Verification Category, Temporary Access Card Reason, Asset Category, Employee Role, Document Categories, Relationships, Helpdesk Category, Cost Center, Separation Configuration Setup, Notice Period, Deactivation Validation Setup, and Blacklist Reasons. Two tabs are `Visible="false"` in markup (Clearance Approver and Exit Interview Template). `bindMasterControls` hides tab indexes 4 through 9 (Resignation Reasons through Clearance Activities). When customer setting `IsCelebrationHubEnabled` is true, News, Announcement & Events is hidden.

`radMenu_TabClick` calls `showAssetTab` with `block` for Termination Reasons, Asset Category, Setup Exit Interview, and Deactivation Validation Setup. Those tabs mount a React surface on this host. Termination Reasons is already hidden for `Id=1`. The masters in the call chain below stay on WebForms postback.

| UI page | Purpose |
|---|---|
| `HRM/MasterSetup/MasterSetup.aspx` | Host and WebForms master tabs |
| `HRM/MasterSetup/MasterSetup.aspx?Id=1` | Setup Masters title, master-grid bind, separation tabs hidden |
| `HRM/MasterSetup/MasterSetup.aspx?Id=2` | Separation Management on the same host |

## Code → database call chain

`SetupMasterDAL` calls Enterprise Library through `DBHelper.m_returnDbObject`. The DAL constant names in `DBConstant.cs` are not the procedure names. `SP_AddCalendarMaster` executes `SP_AdminMstr_AddCalendar`. Older scripts such as `SP_AddCalendarMaster.sql` are not what this page runs.

| Entry | Method | Stored procedure |
|---|---|---|
| Calendars grid | `bindCaledarMaster` (`MasterSetup.aspx.cs:2066`) → `GetCalendarMasterDetails` (`SetupMasterDAL.cs:20`) | `SP_AdminMstr_GetCalendar` (`DBConstant.cs:833`) |
| Calendars Submit | `btnCalendarSubmit_Click` (`MasterSetup.aspx.cs:1653`) → `submitCalendar` (`MasterSetup.aspx.cs:1855`) → `AddCalendarMaster` (`SetupMasterDAL.cs:31`) | `SP_AdminMstr_AddCalendar` (`DBConstant.cs:835`) |
| Calendars Update | `submitCalendar` (`MasterSetup.aspx.cs:1883`) → `UpdateCalendarMaster` (`SetupMasterDAL.cs:49`) | `SP_AdminMstr_UpdCalendar` (`DBConstant.cs:836`) |
| Calendars Delete | `btnCalendarDelete_Click` (`MasterSetup.aspx.cs:1689`) → `deleteCalendar` (`MasterSetup.aspx.cs:1907`) → `DeleteCalendarMaster` (`SetupMasterDAL.cs:67`) | `SP_AdminMstr_DelCalendarById` (`DBConstant.cs:837`) |
| Holiday grid | `bindHolidayMaster` (`MasterSetup.aspx.cs:2692`) → `GetHolidayMasterDetails` (`SetupMasterDAL.cs:141`) | `SP_AdminMstr_GetHoliday` (`DBConstant.cs:839`) |
| Holiday validate | `validateHolidayFromDb` (`MasterSetup.aspx.cs:2394`) → `ValidateHolidayMaster` (`SetupMasterDAL.cs:153`) | `USP_AdminMstr_Holiday_Validation` (`DBConstant.cs:843`) |
| Holiday Submit | `btnHolidaySubmit_Click` (`MasterSetup.aspx.cs:2154`) → `submitValidHoliday` (`MasterSetup.aspx.cs:2495`) → `AddHolidayMaster` (`SetupMasterDAL.cs:177`), called at `MasterSetup.aspx.cs:2515` | `SP_AdminMstr_AddHoliday` (`DBConstant.cs:840`) |
| Holiday Update | `submitValidHoliday` (`MasterSetup.aspx.cs:2521`) → `UpdateHolidayMaster` (`SetupMasterDAL.cs:200`) | `SP_AdminMstr_UpdHoliday` (`DBConstant.cs:841`) |
| Weekly off grid | `bindWeeklyOffMaster` (`MasterSetup.aspx.cs:3553`) → `GetWeeklyOffMasterDetails` (`SetupMasterDAL.cs:317`) | `SP_AdminMstr_GetWeeklyOff` (`DBConstant.cs:854`) |
| Weekly off Submit | `btnWeeklyOffSubmit_Click` (`MasterSetup.aspx.cs:3166`) → `AddWeeklyOffMaster` (`SetupMasterDAL.cs:339`), called at `MasterSetup.aspx.cs:3392` | `SP_AdminMstr_AddWeeklyOff` (`DBConstant.cs:856`) |
| Locations grid | `loadLocationGirdCoulmns` (`MasterSetup.aspx.cs:4136`) → `GetAllLocations` (`SetupMasterDAL.cs:380`) | `SP_AdminMstr_GetAllLocations` (`DBConstant.cs:859`) |
| Locations Submit | `btnLocationSubmit_Click` (`MasterSetup.aspx.cs:3662`) → `AddLocation` (`SetupMasterDAL.cs:402`), called at `MasterSetup.aspx.cs:3928` | `SP_AdminMstr_AddLocation` (`DBConstant.cs:862`) |
| Employment Types grid | `bindEmploymentType` (`MasterSetup.aspx.cs:4552`) → `GetAllEmploymentTypeList` (`SetupMasterDAL.cs:450`) | `SP_AdminMstr_GetAllEmploymentTypeList` (`DBConstant.cs:865`) |
| Employment Types Submit | `btnEmploymentTypeSubmit_Click` (`MasterSetup.aspx.cs:4167`) → `AddEmploymentType` (`SetupMasterDAL.cs:463`), called at `MasterSetup.aspx.cs:4417` | `SP_AdminMstr_AddEmploymentType` (`DBConstant.cs:866`) |
| Grades grid | `loadGradeGirdCoulmns` (`MasterSetup.aspx.cs:5718`) → `getGradeDetails` (`MasterSetup.aspx.cs:5624`) → `GetGrades` (`SetupMasterDAL.cs:624`) | `SP_AdminMstr_GetGrades` (`DBConstant.cs:876`) |
| Grades Submit | `btnGradeSubmit_Click` (`MasterSetup.aspx.cs:5387`) → `AddGradeMaster` (`SetupMasterDAL.cs:579`), called at `MasterSetup.aspx.cs:5560` | `SP_AdminMstr_AddGrade` (`DBConstant.cs:873`) |
| Designations grid | `bindDesignationGrid` (`MasterSetup.aspx.cs:5991`) → `GetAllTitleList` (`SetupMasterDAL.cs:701`) | `SP_AdminMstr_GetAllTitle` (`DBConstant.cs:882`) |
| Designations Submit | `btnDesignationSubmit_Click` (`MasterSetup.aspx.cs:5732`) → `AddTitle` (`SetupMasterDAL.cs:650`), called at `MasterSetup.aspx.cs:5953` | `SP_AdminMstr_AddTitle` (`DBConstant.cs:879`) |
| Banks grid | `getBankList` (`MasterSetup.aspx.cs:4901`) → `GetBankNames` (`SetupMasterDAL.cs:884`) | `SP_AdminMstr_GetBankName` (`DBConstant.cs:904`) |
| Banks Submit | `btnSubmitBank_Click` (`MasterSetup.aspx.cs:4685`) → `AddBank` (`SetupMasterDAL.cs:906`), called at `MasterSetup.aspx.cs:4889` | `SP_AdminMstr_AddNewBank` (`DBConstant.cs:899`) |

Before an update that turns weekly off off, `btnCalendarSubmit_Click` also reads weekly offs (`MasterSetup.aspx.cs:1672`) and refuses the update when that calendar still has weekly-off rows. Holiday submit only reaches `AddHolidayMaster` after `validateHolidayFromDb` returns valid.

## API endpoints

The masters in the call chain are WebForms postbacks. They do not call `HRMS.CoreAPI`.

`Id` is a query-string flag on the page URL, not an API route. Termination Reasons, Asset Category, Setup Exit Interview, and Deactivation Validation Setup set `showAssetTab` to `block` and are not traced here.

## Stored procedures & tables involved

Holiday insert and calendar insert were read in full. The other insert procedures were checked for which workflow lookup they use and which table they write when no workflow is mapped.

| Object | File | Purpose |
|---|---|---|
| [`SP_AdminMstr_GetCalendar`](/docs/database/hrms/SP_AdminMstr_GetCalendar) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetCalendar.sql` | List calendars for an employer |
| [`SP_AdminMstr_AddCalendar`](/docs/database/hrms/SP_AdminMstr_AddCalendar) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddCalendar.sql` | Insert a calendar, or file it for approval |
| [`SP_AdminMstr_UpdCalendar`](/docs/database/hrms/SP_AdminMstr_UpdCalendar) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_UpdCalendar.sql` | Update a calendar, same approval fork |
| [`SP_AdminMstr_DelCalendarById`](/docs/database/hrms/SP_AdminMstr_DelCalendarById) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_DelCalendarById.sql` | Delete a calendar that nothing else uses |
| `USP_AdminMstr_Holiday_Validation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminMstr_Holiday_Validation.sql` | Reject a holiday that is frozen, duplicated, or blocked by weekly-off policy |
| [`SP_AdminMstr_GetHoliday`](/docs/database/hrms/SP_AdminMstr_GetHoliday) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetHoliday.sql` | List active holidays with calendar name |
| [`SP_AdminMstr_AddHoliday`](/docs/database/hrms/SP_AdminMstr_AddHoliday) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddHoliday.sql` | Insert a holiday, or file it for approval |
| [`SP_AdminMstr_GetWeeklyOff`](/docs/database/hrms/SP_AdminMstr_GetWeeklyOff) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetWeeklyOff.sql` | List weekly offs with calendar name |
| [`SP_AdminMstr_AddWeeklyOff`](/docs/database/hrms/SP_AdminMstr_AddWeeklyOff) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddWeeklyOff.sql` | Insert weekly offs, or file them for approval |
| [`SP_AdminMstr_GetAllLocations`](/docs/database/hrms/SP_AdminMstr_GetAllLocations) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetAllLocations.sql` | List locations with country name |
| [`SP_AdminMstr_AddLocation`](/docs/database/hrms/SP_AdminMstr_AddLocation) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddLocation.sql` | Insert a location, or file it for approval |
| [`SP_AdminMstr_GetAllEmploymentTypeList`](/docs/database/hrms/SP_AdminMstr_GetAllEmploymentTypeList) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetAllEmploymentTypeList.sql` | List employment types and club-with names |
| [`SP_AdminMstr_AddEmploymentType`](/docs/database/hrms/SP_AdminMstr_AddEmploymentType) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddEmploymentType.sql` | Insert an employment type, or file it for approval |
| [`SP_AdminMstr_GetGrades`](/docs/database/hrms/SP_AdminMstr_GetGrades) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetGrades.sql` | List grades for an employer |
| [`SP_AdminMstr_AddGrade`](/docs/database/hrms/SP_AdminMstr_AddGrade) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddGrade.sql` | Insert a grade, or file it for approval |
| [`SP_AdminMstr_GetAllTitle`](/docs/database/hrms/SP_AdminMstr_GetAllTitle) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetAllTitle.sql` | List designations with level and grade text |
| [`SP_AdminMstr_AddTitle`](/docs/database/hrms/SP_AdminMstr_AddTitle) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddTitle.sql` | Insert a designation, or file it for approval |
| [`SP_AdminMstr_GetBankName`](/docs/database/hrms/SP_AdminMstr_GetBankName) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetBankName.sql` | List banks for an employer |
| [`SP_AdminMstr_AddNewBank`](/docs/database/hrms/SP_AdminMstr_AddNewBank) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddNewBank.sql` | Insert a bank, or file it for approval |
| [`SP_AddAdminChanges`](/docs/database/hrms/SP_AddAdminChanges) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddAdminChanges.sql` | Pending admin-change request when a workflow is mapped |
| [`SP_GetWorkflowTreeXmlDetailsByPageTitle`](/docs/database/hrms/SP_GetWorkflowTreeXmlDetailsByPageTitle) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetWorkflowTreeXmlDetailsByPageTitle.sql` | Workflow id for calendar, designation, and bank |
| [`usp_GetWorkflowPartialErrorMessage`](/docs/database/hrms/usp_GetWorkflowPartialErrorMessage) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/usp_GetWorkflowPartialErrorMessage.sql` | Bank insert stops when the workflow is partial |
| [`USP_Cal_AttendanceDataRecalculate`](/docs/database/hrms/USP_Cal_AttendanceDataRecalculate) | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Cal_AttendanceDataRecalculate.sql` | Queue attendance rebuild after a compulsory holiday |
| [`Split`](/docs/database/hrms/Split) | `HRMS-DATABASE/HRMS/FUNCTIONS/Split.sql` | Split calendar, weekday, and club-with id lists |
| `USP_FreezeAttendance_ValidateRequestDate` | called from `USP_AdminMstr_Holiday_Validation` | Block a holiday date that falls in frozen attendance |
| `FN_Get_EmployeeWeeklyOffDayDetails` | called from `USP_AdminMstr_Holiday_Validation` | Weekly-off half for the holiday date and calendar |

Table notes in `llm-wiki/reference/tables/hrms.md` cover `TCalendarMaster`, `THolidayMaster`, `TWeeklyOffMaster`, `TLocation`, `TCOUNTRY`, `TMEmploymentTypes`, `TEmploymentTypeClubWith`, `TGrade`, `TTitle`, `TBank`, and `TEmployerDetails`. `llm-wiki/domain/overview.md` places `TGrade` and `TLocation` in the organisation taxonomy.

## Table relationships

Declared foreign keys in the table scripts read for this page:

- `THolidayMaster.CalendarId` → `TCalendarMaster.CalendarId`
- `TWeeklyOffMaster.CalendarId` → `TCalendarMaster.CalendarId`
- `TLocation.CountryId` → `TCOUNTRY.ID`
- `TBank.EmployerId` → `TEmployerDetails.Employerid`
- `TBankBranchDetails.BankId` → `TBank.BankId`

`TGrade`, `TTitle`, `TMEmploymentTypes`, and `TEmploymentTypeClubWith` declare no foreign key. `TAdminChangesApprovals` declares no foreign key to the master tables. No domain page supplies an ER diagram for this set, so the diagram below is taken from those declared keys.

```mermaid
erDiagram
  TCalendarMaster {
    int CalendarId
    nvarchar CalendarName
    int Employerid
  }
  THolidayMaster {
    int HolidayId
    int CalendarId
    datetime HolidayDate
  }
  TWeeklyOffMaster {
    int WeeklyOffId
    int CalendarId
    nvarchar WeekDay
  }
  TLocation {
    int LocationId
    int CountryId
    nvarchar LocationName
  }
  TCOUNTRY {
    int ID
  }
  TBank {
    int BankId
    int EmployerId
    varchar BankName
  }
  TBankBranchDetails {
    int BankId
  }
  TEmployerDetails {
    int Employerid
  }
  TGrade {
    int GradeId
    nvarchar GradeName
  }
  TTitle {
    int ID
    varchar Title
  }
  TMEmploymentTypes {
    int EmploymentTypeID
    varchar EmploymentType
  }
  TEmploymentTypeClubWith {
    int TransId
    int EmploymentTypeId
  }
  TCalendarMaster ||--o{ THolidayMaster : "CalendarId"
  TCalendarMaster ||--o{ TWeeklyOffMaster : "CalendarId"
  TCOUNTRY ||--o{ TLocation : "CountryId"
  TEmployerDetails ||--o{ TBank : "EmployerId"
  TBank ||--o{ TBankBranchDetails : "BankId"
```

## Known gaps

- Skill categories, skills, domain, news, additional info, employee search purpose, background verification, temporary access cards, employee role, document categories, relationships, helpdesk, cost center, notice period, and blacklist are tabs that can remain visible for `Id=1`. Their postbacks are not in the call chain above. `bindMasterControls` does load several of those grids.
- Asset Category, Setup Exit Interview, and Deactivation Validation Setup hand off to `showAssetTab`. Their React saves are not traced. Termination Reasons uses the same handoff and is hidden for `Id=1`.
- Update and delete for weekly off, location, employment type, grade, designation, and bank are posted by this page and are not given database pages in this pass. Calendar and holiday update, and calendar delete, are included.
- Optional-holiday year setup and bank-branch mapping post through `SetupMasterDAL` (`AddBankBranchDetails` at `SetupMasterDAL.cs:945`, called from `MasterSetup.aspx.cs:5231`) and are not expanded here.
- `SP_AdminMstr_GetHolidayAdjustment` and `USP_AdminMstr_HolidayAdjustment_Save` describe a Holiday Adjustment list under Setup Masters calendars. No caller in SourceCode references those names.
- `USP_SaveHistory` is executed by the calendar insert. No `USP_SaveHistory.sql` exists under `HRMS-DATABASE/HRMS/STOREPROCEDURE` (only `USP_SaveHistory_MultiID` and `USP_SaveHistory_MultiFilter`), so this pass does not write a page for it.
- `THolidayMaster.sql` does not declare the half-day and minimum-attendance columns that `SP_AdminMstr_AddHoliday` inserts. `TTitle.sql` does not declare `Gradeid`, which `SP_AdminMstr_AddTitle` inserts.
- `CommonUtil.LogActivity` runs after several successful saves. That helper was not traced to a procedure.
- `dbo.Split` is used by weekly off and employment type and by more than 200 other scripts. Its page lists the Setup Masters callers from this pass.

## Reference

Confidence is medium because the calendar save and load, the holiday validation and save, and the insert and list procedures for the seven representative masters were read from `STOREPROCEDURE`. The rest of the tab strip was not.

### SourceCode

- `docs/SystemModels/SystemModel-2` (no Setup Masters workflow or context page)
- `HRMS.Web/HRMS.Web/HRM/MasterSetup/MasterSetup.aspx`
- `HRMS.Web/HRMS.Web/HRM/MasterSetup/MasterSetup.aspx.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Masters/SetupMasterDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`MenuPage.SETUP_MASTER`, `PageTabEnums.MasterSetupTab`)

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md`
- `llm-wiki/domain/overview.md`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddCalendar.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetCalendar.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_UpdCalendar.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_DelCalendarById.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminMstr_Holiday_Validation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddHoliday.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetHoliday.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddWeeklyOff.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetWeeklyOff.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddLocation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetAllLocations.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddEmploymentType.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetAllEmploymentTypeList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddGrade.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetGrades.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddTitle.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetAllTitle.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_AddNewBank.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetBankName.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddAdminChanges.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetWorkflowTreeXmlDetailsByPageTitle.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/usp_GetWorkflowPartialErrorMessage.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Cal_AttendanceDataRecalculate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminMstr_GetHolidayAdjustment.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminMstr_HolidayAdjustment_Save.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Split.sql`
- `HRMS-DATABASE/HRMS/TABLES/TCalendarMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/THolidayMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TWeeklyOffMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TLocation.sql`
- `HRMS-DATABASE/HRMS/TABLES/TBank.sql`
- `HRMS-DATABASE/HRMS/TABLES/TBankBranchDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TGrade.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTitle.sql`
- `HRMS-DATABASE/HRMS/TABLES/TMEmploymentTypes.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmploymentTypeClubWith.sql`
