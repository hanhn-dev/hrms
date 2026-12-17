---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Leave Management
---

# Leave Management

## Overview

An HR administrator opens **Admin Configuration → Leave Management** to set up leave for one organisation before anyone applies. The page is `LeaveSetupAndConfiguration.aspx` (`~/HRM/LeaveManagement/LeaveSetupAndConfiguration.aspx`). They pick the organisation in the global-access control, then work through a tab strip: which leave codes exist, how credit is calculated, when balances are truncated, and how comp-off and event leave are credited.

**Leave Policy** (React, tab id 522, `CreateLeave`) is the leave-type editor mounted on this host. Submit posts `POST /api/leave/CreateUpdateNewLeaveCode`. An add runs `USP_LA_LeaveType_Save`; an update runs `USP_LA_LeaveType_Update`. If a workflow is mapped for page title `CreateLeaveType`, the procedure files a pending admin-change through `SP_AddAdminChanges` and leaves the live master alone. With no workflow it inserts or updates `TLeaveTypeMaster` and the related policy rows.

The older **Create Leave Type** tab is still on the same page. It posts back through `LeaveManagementDAL` to `SP_AdminLM_AddNewLeaveType` / `SP_AdminLM_UpdNewLeaveType`, which use the same approval fork (a direct `TWorkflowManagement` lookup for `CreateLeaveType`).

The other tabs on this host:

- **Leave Credit Rules**, **Yearly Leave Truncation**, and **Leave Scheduler** stay WebForms postbacks (`SP_AdminLM_InsLeaveTypeRules` and siblings, `SP_AdminLM_TruncateLeaveBal`, `SP_MonthlyLeaveCredit` / `SP_QHYLeaveCredit`).
- **Leave Balance Adjustment** (tab id 534), **Create Comp-Off Rules** (tab id 444), and **Create Event Leave Rules** (tab id 586) mount the dashboard React bundle on `#root` and call Node `/api/leave` and `/api/compOff`.

**Who is involved:**

- **HR administrator** — maintains leave types, credit rules, truncation, scheduler test runs, balance adjustments, comp-off rules, and event-leave rules for the selected organisation.
- **Workflow approver** — when Create Leave Type, Leave Policy, credit rules, or event-leave rules are mapped in Workflow Management, the change waits in admin-change approvals (`ActionStatus` pending) until it is approved.
- **Employee** — does not open this screen. Later leave requests under Leave & Attendance use the types, balances, and rules configured here.

Leave-type shape, balance accounting, and the request lifecycle are canonical in `llm-wiki/domain/leave-lifecycle.md`. Admin-change approvals are canonical in `llm-wiki/domain/approval-workflow.md`. Those pages describe apply/approve and an older create procedure name; the call chain below is what this screen runs.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration → Leave Management"] --> Host["LeaveSetupAndConfiguration.aspx"]
  Host --> Tabs["RadTabStrip"]
  Tabs --> Policy["Leave Policy React tab 522"]
  Tabs --> Legacy["Create Leave Type WebForms"]
  Tabs --> Credit["Leave Credit Rules postback"]
  Tabs --> Trunc["Yearly Leave Truncation postback"]
  Tabs --> Sched["Leave Scheduler postback"]
  Tabs --> Lba["Leave Balance Adjustment React tab 534"]
  Tabs --> Comp["Create Comp-Off Rules React tab 444"]
  Tabs --> Evt["Create Event Leave Rules React tab 586"]
  Policy --> ApiSave["POST /api/leave/CreateUpdateNewLeaveCode"]
  ApiSave --> UspSave["USP_LA_LeaveType_Save or USP_LA_LeaveType_Update"]
  UspSave --> Wf{"CreateLeaveType workflow mapped"}
  Wf -->|yes| Admin["SP_AddAdminChanges"]
  Admin --> Pending["TAdminChangesApprovals"]
  Wf -->|no| Master["TLeaveTypeMaster and policy rows"]
  Legacy --> DalAdd["LeaveManagementDAL.AddNewLeaveTypeMaster"]
  DalAdd --> SpAdd["SP_AdminLM_AddNewLeaveType"]
  SpAdd --> Wf
  Credit --> SpRule["SP_AdminLM_InsLeaveTypeRules"]
  SpRule --> Rules["TLeaveTypeRules or pending approval"]
  Trunc --> SpTrunc["SP_AdminLM_TruncateLeaveBal"]
  SpTrunc --> Bal["tLeaveBalance and TLeaveBalanceLedger"]
  Sched --> SpCredit["SP_MonthlyLeaveCredit or SP_QHYLeaveCredit"]
  Lba --> LbaSplit{"Row has SelectedDates"}
  LbaSplit -->|yes| SpDebit["USP_LM_LBA_AllocateCompOffDebitByExpiry"]
  LbaSplit -->|no| SpLba["USP_LM_LBA_Adjustment_Save"]
  SpLba --> SpAdj["SP_AdminLM_LeaveAdjustment"]
  Comp --> SpComp["USP_CompOff_Rule_Save"]
  SpComp --> CompTbl["TCompOffRule and child rows"]
  Evt --> SpEvt["USP_LA_LeaveEvent_Save or Update"]
```

## Request journey

### HR administrator — create a leave type on Leave Policy

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as LeaveSetupAndConfiguration.aspx
  participant App as leaveController / leaveBLL
  participant SP as USP_LA_LeaveType_Save
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a new leave type on Leave Policy
  Admin->>UI: Submit on the Leave Policy tab
  UI->>App: POST /api/leave/CreateUpdateNewLeaveCode action add
  App->>SP: leaveDAL.CreateNewLeaveCode
  alt CreateLeaveType workflow is mapped
    SP->>DB: SP_AddAdminChanges inserts TAdminChangesApprovals
    Note over Admin,DB: End - the change stays Pending and the live master is unchanged
  else No workflow is mapped
    SP->>DB: insert TLeaveTypeMaster then USP_LA_LeaveType_Policy_Save
    Note over Admin,DB: End - the leave type appears on the Leave Policy list
  end
```

The same submit with `action` `update` follows `USP_LA_LeaveType_Update` and the same approval fork. The legacy Create Leave Type **Submit** button reaches the same fork inside `SP_AdminLM_AddNewLeaveType` after a WebForms postback, using a direct `TWorkflowManagement` lookup for module page `CreateLeaveType`.

## Entry points

`showAttendanceTab` on this page maps React tab ids: 522 → `LeavePolicy`, 534 → `LeaveBalanceAdjustment`, 444 → `createCompoffRules`, 586 → `createEventLeaveRules`. Any other tab id is treated as a WebForms page view (`"DotNet tab"`). `radMenu_TabClick` still binds the WebForms grids for Create Leave Type (index 0), Leave Credit Rules (index 3), Yearly Leave Truncation (index 4), and Leave Scheduler (index 5).

`AttendanceManagement.aspx` sits in the same `LeaveManagement` folder and is the Attendance Management host. It is outside this menu item.

| UI page | Purpose |
|---|---|
| `HRM/LeaveManagement/LeaveSetupAndConfiguration.aspx` | Host. WebForms tabs plus `#root` for the React tabs |
| `HRM/DashBoard_React/Areas/LeaveAttendance/AttendanceRoutes.js` | Mounts `CreateLeave`, `LeaveBalanceAdjustmentNew`, `CompOffCreditRule`, `CreateEventLeaveRule` when `requestedPage` matches |
| `HRM/DashBoard_React/Areas/CreateLeaveType/container` | Leave Policy editor |
| `HRM/LeaveManagement/LeaveMasterListPopup.aspx` | Read-only location / business-unit / grade lists for a leave code |
| `HRM/LeaveManagement/LeaveRulePopup.aspx` | Calculation grid for a leave rule |
| `HRM/LeaveManagement/LeaveCreditRulePopup.aspx` | Credit-rule detail for one leave code |

## Code → database call chain

WebForms methods use Enterprise Library `DBHelper.m_returnDbObject` and the names in `DBConstant.cs`. React tabs use Node `mssql` `.execute`. Commented `.execute` lines in `leaveDAL.js` and `CompOffDAL.js` are the previous procedure names; the uncommented call is the one that runs.

| Entry | Method | Stored procedure |
|---|---|---|
| Leave Policy list | `leaveDAL.GetAllLeaveCodesCreated` (`leaveDAL.js:281`) via `GET /api/leave/GetAllLeaveCodesCreated` | `USP_LA_LeaveType_GetList` |
| Leave Policy load | `leaveDAL.GetLeaveCodeDetails` (`leaveDAL.js:1452`) via `GET /api/leave/GetLeaveCodeDetails` | `USP_LA_LeaveType_GetById` |
| Leave Policy masters | `GetMasterData` (`leaveController.js:207`) → `leaveDAL` master switch | `USP_LA_LeaveType_GetMasterValues` and lookup procs (`SP_EC_GetGender`, `SP_GetMaritalStatus`, `SP_GetCalendarMaster`) |
| Leave Policy save (add) | `CreateUpdateNewLeaveCode` (`leaveController.js:273`) → `leaveBLL.CreateUpdateNewLeaveCode` (`leaveBLL.js:39`) → `leaveDAL.CreateNewLeaveCode` (`leaveDAL.js:757`) | `USP_LA_LeaveType_Save` |
| Leave Policy save (update) | same controller and BLL → `leaveDAL.UpdateLeaveCode` (`leaveDAL.js:1099`) | `USP_LA_LeaveType_Update` |
| Leave Policy reason list | `leaveDAL.GetLeaveReasonList` (`leaveDAL.js:1500`) | `USP_LA_LeaveType_Reason_GetList` |
| Payroll-cycle preview on frequency change | `leaveDAL.GetPayrollCyclePreview` (`leaveDAL.js:2441`) | `USP_GetCycleDateRangeByFrequency` |
| Create Leave Type grid | `bindLeaveTypeMasterGrid` (`LeaveSetupAndConfiguration.aspx.cs:1456`) → `GetAllLeaveTypeMaster` (`LeaveManagementDAL.cs:224`) | `SP_AdminLM_GetAllLeaveTypeDet` |
| Create Leave Type Submit | `addLeaveType` (`LeaveSetupAndConfiguration.aspx.cs:1304`) → `AddNewLeaveTypeMaster` (`LeaveManagementDAL.cs:18`) | `SP_AdminLM_AddNewLeaveType` |
| Create Leave Type Update | `addLeaveType` (`LeaveSetupAndConfiguration.aspx.cs:1313`) → `UpdateLeaveTypeMaster` (`LeaveManagementDAL.cs:35`) | `SP_AdminLM_UpdNewLeaveType` |
| Create Leave Type edit load | `GetLeaveTypeMasterDetailsByTransactionId` (`LeaveManagementDAL.cs:248`) | `SP_AdminLM_GetLeaveTypeDetById` |
| Grades list | `GetAllGrades` (`LeaveManagementDAL.cs:236`) | `SP_AdminLM_GetAllGradeDet` |
| Leave details popup | `GetDataWithColumnByLeaveTransactionId` | `SP_AdminLM_GetDataWithColByLeaveTransId` |
| Leave rule popup calculation grid | `GetCalculationGridData` (`LeaveManagementDAL.cs:301`) | `SP_AdminLM_GetCalculationDataByTransId` |
| Credit rules grid | `GetLeaveTypeRules(employerId)` (`LeaveManagementDAL.cs:328`) | `SP_GetLeaveTypeRules` |
| Credit rules by leave code | `GetLeaveTypeRules(leaveCode, employerId)` (`LeaveManagementDAL.cs:315`) | `SP_AdminLM_GetLeaveTypeRules` |
| Credit rules insert | `AddLeaveAdjustment(LeaveCreditDebitDetails)` (`LeaveManagementDAL.cs:486`) from `LeaveSetupAndConfiguration.aspx.cs:8045` | `SP_AdminLM_InsLeaveTypeRules` |
| Credit rules update | `UpdateLeaveAdjustment` (`LeaveManagementDAL.cs:500`) | `SP_AdminLM_UpdLeaveTypeRules` |
| Credit rules delete | `DeleteLeaveTypeRules` (`LeaveManagementDAL.cs:560`) | `SP_AdminLM_DeleteLeaveTypeRules` |
| Credit next-run date | `GetLeaveTypeRulesNextRunDate` (`LeaveManagementDAL.cs:572`) | `SP_AdminLM_GetLeaveTypeRules_NextRunDate` |
| Day-based leave codes (credit popup) | `GetDayBasedLeaveCodes` (`LeaveManagementDAL.cs:591`) | `SP_AdminLM_GetDayBasedLeaveCodes` |
| Yearly truncation | `InvokeLeaveTruncation` (`LeaveManagementDAL.cs:606`) from `LeaveSetupAndConfiguration.aspx.cs:9358` | `SP_AdminLM_TruncateLeaveBal` |
| Scheduler date edit | `UpdateSchedularDate` (`LeaveManagementDAL.cs:641`) | `SP_AdminLM_SchedularUpdateDate` |
| Scheduler monthly run | `RunSchedular` (`LeaveManagementDAL.cs:677`) from `LeaveSetupAndConfiguration.aspx.cs:9924` | `SP_MonthlyLeaveCredit` |
| Scheduler quarter / half-year / year run | `RunQuarterHalfYearAndYearlySchedular` (`LeaveManagementDAL.cs:689`) from `LeaveSetupAndConfiguration.aspx.cs:9926` | `SP_QHYLeaveCredit` |
| Leave Balance Adjustment leave types | `GetLeaveBalanceAdjLeaveTypes` (`leaveDAL.js:1566`) | `USP_LM_LBA_GetLeaveTypes` |
| Leave Balance Adjustment employee list / template | `DownloadLeaveBalanceAdjTemplate` (`leaveDAL.js:1633`) and `GetLeaveBalanceEmployeeList` (`leaveDAL.js:2209`) | `USP_LM_LBA_EmployeesByLeaveType` |
| Leave Balance Adjustment upload | `UploadLeaveBalanceAdjTemplate` (`leaveDAL.js:2160`) | `USP_LM_LBA_Adjustment_Upload` |
| Leave Balance Adjustment preview calc | `GetLeaveBalanceAdjCalcDetails` (`leaveDAL.js:2189`) | `USP_LM_LBA_CalculateBalance` |
| Leave Balance Adjustment activity log | `GetLeaveBalanceAdjActivityLog` (`leaveDAL.js:2235`) | `USP_LM_LBA_Adjustment_List` |
| Leave Balance Adjustment submit (no SelectedDates) | `SubmitLeaveBalanceAdjustment` (`leaveController.js:1035`) → `leaveDAL.SubmitLeaveBalanceAdjustment` (`leaveDAL.js:2174`) | `USP_LM_LBA_Adjustment_Save` (calls `SP_AdminLM_LeaveAdjustment`) |
| Leave Balance Adjustment comp-off debit (SelectedDates) | `SubmitCompOffDebitByExpiry` (`leaveDAL.js:1613`) | `USP_LM_LBA_AllocateCompOffDebitByExpiry` |
| Comp-off worked-on dates on LBA | `leaveDAL` (`leaveDAL.js:1589`, `1605`) | `USP_CompOff_GetWorkedOnDate_DropDown`, `USP_CompOff_GetEligibleDays_ForAdjustment` |
| Comp-off rule list | `CompOffDAL.GetCompOffSettingList` (`CompOffDAL.js:94`) | `USP_CompOff_Rule_List` |
| Comp-off rule save | `POST /api/compOff/SaveUpdateCompOffSetting` → `compOffBLL.SaveUpdateCompOffSetting` → `CompOffDAL.SaveUpdateCompOffSetting` (`CompOffDAL.js:32`) | `USP_CompOff_Rule_Save` |
| Comp-off rule delete | `CompOffDAL.DeleteCompOffRule` (`CompOffDAL.js:116`) | `USP_CompOff_Rule_Delete` |
| Event leave rule save | `SaveUpdateLeaveEventRule` (`leaveController.js:1555`) → `leaveDAL.SaveUpdateLeaveEventRule` (`leaveDAL.js:2592`) | `USP_LA_LeaveEvent_Save` |
| Event leave rule update | `UpdateLeaveEventRule` (`leaveController.js:1572`) → `leaveDAL.UpdateLeaveEventRule` (`leaveDAL.js:2583`) | `USP_LA_LeaveEvent_Update` |
| Event leave rule list / load / history | `GetLeaveEventRuleList` / `GetLeaveEventRuleByID` / `GetLeaveEventRuleHistory` (`leaveDAL.js:2608`, `2622`, `2636`) | `USP_LA_LeaveEvent_List`, `USP_LA_LeaveEvent_GetByID`, `USP_LA_LeaveEvent_History_GetList` |

`LeaveManagementDAL.AddLeaveAdjustment(LeaveAdjustment)` (`LeaveManagementDAL.cs:385`) still calls `SP_AdminLM_LeaveAdjustment` for the hidden WebForms balance page view (`RadPageViewLeaveBalanceAdjustment` is `Visible="false"`). Tab 534 is the mounted path.

## API endpoints

React tabs call Core API. The Express app mounts `routeIndex` at `/api` (`app.js`), and that router mounts `LeaveRoutes` at `/leave` and `CompOffRoutes` at `/compOff`. Dashboard constants in `apiURLConstants.js` are the path after an `API_URL` that already ends in `/api`.

Create Leave Type, Leave Credit Rules, Yearly Leave Truncation, and Leave Scheduler are WebForms postbacks and do not call this API.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/leave/GetAllLeaveCodesCreated` | `employerId` (query, required) | List leave types for Leave Policy | `LeaveRoutes.js:22`, `leaveController.js:244` |
| GET | `/api/leave/GetLeaveCodeDetails` | `leaveTransactionId` (query, required); `policyId`, `GetDataFrom` (query, optional) | Load one leave type | `LeaveRoutes.js:24`, `leaveController.js:324` |
| GET | `/api/leave/GetMasterData` | `employerId`, `requestType` (query, required; validated) | Dropdown masters on Leave Policy | `LeaveRoutes.js:21`, `leaveController.js:207` |
| GET | `/api/leave/GetLeaveReasonList` | `employerId`, `leaveTransId` (query) | Leave reasons for a type | `LeaveRoutes.js:29` |
| GET | `/api/leave/GetPolicyHistory` | `policyId` (query) | Policy history | `LeaveRoutes.js:25` |
| GET | `/api/leave/GetPayrollCyclePreview` | `employerId`, `frequency` (query, required); `referenceDate`, `pageName`, custom cycle fields (query, optional) | Read-only cycle dates when frequency changes | `LeaveRoutes.js:98`, `leaveController.js:1413` |
| POST | `/api/leave/CreateUpdateNewLeaveCode` | JSON body: `action` (`add` or `update`, required), `employerId` (required, access-checked), leave-type and `policyDetails` fields. `createdBy` and `updatedBy` are set from JWT `EID`, not the body | Save Leave Policy | `LeaveRoutes.js:23`, `leaveController.js:273` |
| GET | `/api/leave/GetLeaveBalanceAdjLeaveTypes` | `employerId` (query, required) | Leave codes on the adjustment tab | `LeaveRoutes.js:39` |
| GET | `/api/leave/GetLeaveBalanceEmployeeList` | `LoginEmployeeId`, `EmployerID`, `LeaveTransactionId`, filter ids, `SearchText` (query) | Employees for an adjustment | `LeaveRoutes.js:51` |
| POST | `/api/leave/DownloadLeaveBalanceAdjTemplate` | JSON body: `EmployerID` (access-checked), `leaveTransactionId`, optional org/location/status filters | Download adjustment template | `LeaveRoutes.js:41` |
| POST | `/api/leave/UploadLeaveBalanceAdjTemplate` | JSON body: uploaded adjustment rows | Validate an uploaded template | `LeaveRoutes.js:43` |
| POST | `/api/leave/PreviewLeaveBalanceAdjustment` | JSON body: `EmployerID` (access-checked) and preview filters | Preview balances before submit | `LeaveRoutes.js:45`, `leaveController.js:1023` |
| GET | `/api/leave/GetLeaveBalanceAdjCalcDetails` | `EmployeeID`, `LeaveCode`, `AdjustmentType`, `IsOpeningBalance`, `CurrentBalance`, `SetBalance`, `NoofDay` (query) | Show the calculated balance | `LeaveRoutes.js:47` |
| GET | `/api/leave/GetLeaveBalanceAdjActivityLog` | `employerId`, `loggedInEmployeeId` (query) | Adjustment history | `LeaveRoutes.js:50` |
| POST | `/api/leave/SubmitLeaveBalanceAdjustment` | JSON array. Each row carries adjustment fields. `LoginEmployeeId` is set from JWT. Rows with `SelectedDates` are comp-off debits | Submit the adjustment | `LeaveRoutes.js:49`, `leaveController.js:1035` |
| GET | `/api/leave/GetCompOffWorkedOnDateDropDown` | `employerId`, `employeeId`, `leaveCode` (query) | Worked-on dates for a comp-off debit | `LeaveRoutes.js:15` |
| GET | `/api/leave/GetCompOffEligibleDaysForAdjustment` | `employerId`, `employeeId`, `leaveCode`, worked-on date (query) | Eligible debit days | `LeaveRoutes.js:16` |
| POST | `/api/leave/SaveUpdateLeaveEventRule` | JSON body: `employerId` (access-checked), `leaveTransactionId`, `policyName`, `effectiveFrom`, rule JSON. `createdBy` from JWT | Insert an event-leave rule | `LeaveRoutes.js:73`, `leaveController.js:1555` |
| POST | `/api/leave/UpdateLeaveEventRule` | Same body plus `policyId`. `updatedBy` from JWT | Update an event-leave rule | `LeaveRoutes.js:74`, `leaveController.js:1572` |
| GET | `/api/leave/GetLeaveEventRuleList` | `employerId`, `policyId` (query) | Event-rule list | `LeaveRoutes.js:75` |
| GET | `/api/leave/GetLeaveEventRuleByID` | `leaveTransactionId`, `employerId`, optional `policyId` (query) | Load one event rule | `LeaveRoutes.js:76` |
| GET | `/api/leave/GetLeaveEventRuleHistory` | `policyId` (query) | Event-rule history | `LeaveRoutes.js:77` |
| GET | `/api/compOff/GetCompOffSettingList` | `employerId`, `LeaveTransactionID`, optional `compOffRuleID`, `GetDataFrom` (query) | Comp-off rule list | `CompOffRoutes.js:9` |
| POST | `/api/compOff/SaveUpdateCompOffSetting` | JSON body: `employerId` (access-checked), `leaveTransactionId`, `leaveCode`, `ruleName`, `effectiveDate`, applicable-on and mapping payloads. `loggedInUserId` from JWT | Save a comp-off rule | `CompOffRoutes.js:10`, `comoOffController.js:29` |
| POST | `/api/compOff/DeleteCompOffRule` | JSON body: `CompOffRuleID`, `UserID` | Delete a comp-off rule | `CompOffRoutes.js:11` |

`POST /api/leave/CreateUpdateNewLeaveCode` returns HTTP 200 with `status: false` when the leave code already exists or the lapse frequency is not allowed for that leave category (`leaveController.js:276`).

## Stored procedures & tables involved

`llm-wiki/domain/approval-workflow.md` documents the admin-change fork from `SP_AddNewLeaveTypeMaster` (direct `TWorkflowManagement` lookup on module page `CreateLeaveType`, then `SP_AddAdminChanges`, otherwise a direct write to `TLeaveTypeMaster`). This screen's WebForms tab calls **`SP_AdminLM_AddNewLeaveType`**, which uses that same lookup (`SP_AdminLM_AddNewLeaveType.sql:220`) and the same `SP_AddAdminChanges` call (`:1322`), then inserts `TLeaveTypeMaster` only in the `ELSE` (`:1332`). The React Leave Policy path does not call `SP_AddNewLeaveTypeMaster`. `USP_LA_LeaveType_Save` resolves the workflow with `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` for page title `CreateLeaveType` (`USP_LA_LeaveType_Save.sql:368-386`). A non-null workflow id files `SP_AddAdminChanges` (`:553`) and returns `Status = 'Pending'` (`:795`). No workflow inserts `TLeaveTypeMaster` (`:806`) and then calls `USP_LA_LeaveType_Policy_Save` (`:1288`).

The truncation button on this page runs `SP_AdminLM_TruncateLeaveBal` (ledger insert and `tLeaveBalance` update). `llm-wiki/domain/leave-lifecycle.md` documents the year-end job `SP_AdminLM_TruncateLeave` as the lapse / encash / carry-forward procedure. Both files exist; this screen's button is the `*Bal` procedure.

Comp-off save on this tab executes `USP_CompOff_Rule_Save`. `USP_CreateUpdateCompOffRule` remains in source as a commented call (`CompOffDAL.js:55`).

| Object | File | Purpose |
|---|---|---|
| `USP_LA_LeaveType_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveType_Save.sql` | Insert a leave type from Leave Policy, or file it for approval |
| `USP_LA_LeaveType_Update` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveType_Update.sql` | Update a leave type from Leave Policy, same approval fork |
| `USP_LA_LeaveType_GetList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveType_GetList.sql` | Leave Policy list |
| `USP_LA_LeaveType_GetById` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveType_GetById.sql` | Leave Policy detail sets |
| `USP_LA_LeaveType_Policy_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveType_Policy_Save.sql` | Nested policy save from leave-type save |
| `USP_LA_LeaveType_GetMasterValues` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveType_GetMasterValues.sql` | Leave Policy master values |
| `SP_CM_GetWorkflowTreeXmlDetailsByPageTitle` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CM_GetWorkflowTreeXmlDetailsByPageTitle.sql` | Workflow lookup used by `USP_LA_LeaveType_Save` |
| `SP_AdminLM_AddNewLeaveType` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_AddNewLeaveType.sql` | WebForms insert, or pending admin change |
| `SP_AdminLM_UpdNewLeaveType` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_UpdNewLeaveType.sql` | WebForms update |
| `SP_AdminLM_GetAllLeaveTypeDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_GetAllLeaveTypeDet.sql` | WebForms leave-type grid |
| `SP_AdminLM_GetLeaveTypeDetById` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_GetLeaveTypeDetById.sql` | WebForms edit load |
| `SP_AdminLM_GetAllGradeDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_GetAllGradeDet.sql` | Grade list |
| `SP_AdminLM_InsLeaveTypeRules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_InsLeaveTypeRules.sql` | Insert a credit rule, or file it for approval |
| `SP_AdminLM_UpdLeaveTypeRules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_UpdLeaveTypeRules.sql` | Update a credit rule |
| `SP_AdminLM_DeleteLeaveTypeRules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_DeleteLeaveTypeRules.sql` | Delete a credit rule |
| `SP_GetLeaveTypeRules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetLeaveTypeRules.sql` | Credit-rule grid for the employer |
| `SP_AdminLM_GetLeaveTypeRules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_GetLeaveTypeRules.sql` | Credit rules for one leave code |
| `SP_AdminLM_TruncateLeaveBal` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_TruncateLeaveBal.sql` | Truncation button. Writes `TLeaveBalanceLedger` and `tLeaveBalance` |
| `SP_MonthlyLeaveCredit` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_MonthlyLeaveCredit.sql` | Monthly credit run from Leave Scheduler |
| `SP_QHYLeaveCredit` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_QHYLeaveCredit.sql` | Quarter, half-year, and yearly credit run |
| `USP_LM_LBA_Adjustment_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LM_LBA_Adjustment_Save.sql` | React adjustment save. Calls `SP_AdminLM_LeaveAdjustment` |
| `USP_LM_LBA_AllocateCompOffDebitByExpiry` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LM_LBA_AllocateCompOffDebitByExpiry.sql` | Comp-off debit rows that carry `SelectedDates` |
| `USP_CompOff_Rule_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_CompOff_Rule_Save.sql` | Insert or update `TCompOffRule` and applicable-on / mapping / preference rows |
| `USP_LA_LeaveEvent_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveEvent_Save.sql` | Event-leave rule save. May call `SP_AddAdminChanges` or `USP_LA_LeaveType_Policy_Save` |
| `USP_LA_LeaveEvent_Update` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveEvent_Update.sql` | Event-leave rule update |
| `SP_AddAdminChanges` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddAdminChanges.sql` | Pending row in `TAdminChangesApprovals` when a workflow is mapped |

Primary tables: `TLeaveTypeMaster`, targeting tables `TLeaveBusinessUnit`, `TLeaveLocation`, `TLeaveGrade`, `TLeaveEmployeeStatus`, `TLeaveClubWith`, `TLeaveTypeRules`, `tLeaveBalance`, `TLeaveBalanceLedger`, `TCompOffRule`, `TCompOffRuleApplicableOn`, `TCompOffRuleApplicableOnTier`, `TAdminChangesApprovals`, `TAdminChangesApprovalDetails`, `TWorkflowManagement`.

## Table relationships

Leave-type targeting edges are reused from `llm-wiki/domain/leave-lifecycle.md` (no foreign keys on those tables). The admin-change detail edge is the declared foreign key in `llm-wiki/domain/approval-workflow.md` (`TAdminChangesApprovalDetails.sql:11`). `TLeaveTypeRules` and `tLeaveBalance` declare no primary key and no foreign key. `TCompOffRule` has a primary key on `CompOffRuleID` and no foreign key on `LeaveTransactionId` or `LeaveCode`. `TCompOffRuleApplicableOnTier.ApplicableOnID` references `TCompOffRuleApplicableOn.ApplicableOnID`.

```mermaid
erDiagram
  TLeaveTypeMaster ||--o{ TLeaveBusinessUnit : "LeaveCode (no FK declared)"
  TLeaveTypeMaster ||--o{ TLeaveLocation : "LeaveCode (no FK declared)"
  TLeaveTypeMaster ||--o{ TLeaveGrade : "LeaveCode (no FK declared)"
  TLeaveTypeMaster ||--o{ TLeaveEmployeeStatus : "LeaveCode (no FK declared)"
  TLeaveTypeMaster ||--o{ TLeaveClubWith : "LeaveCode (no FK declared)"
  TLeaveTypeMaster ||--o{ TLeaveTypeRules : "LeaveCode Employerid (no FK declared)"
  TLeaveTypeMaster ||--o{ tLeaveBalance : "LeaveCode as leavetype (no FK declared)"
  tLeaveBalance ||--o{ TLeaveBalanceLedger : "balance movements (no FK declared)"
  TCompOffRule ||--o{ TCompOffRuleApplicableOn : "CompOffRuleID (no FK confirmed on parent)"
  TCompOffRuleApplicableOn ||--o{ TCompOffRuleApplicableOnTier : "ApplicableOnID FK"
  TAdminChangesApprovals ||--o{ TAdminChangesApprovalDetails : "ChangeRequestID FK"
```

## Known gaps

- `docs/SystemModels/SystemModel-2` in this checkout has no attendance or leave context page. Live versus previous procedure names were taken from the uncommented `.execute` calls in `leaveDAL.js` and `CompOffDAL.js`.
- `llm-wiki/domain/approval-workflow.md` cites `SP_AddNewLeaveTypeMaster` for the create-leave-type approval fork. This page's WebForms tab calls `SP_AdminLM_AddNewLeaveType`. The React tab calls `USP_LA_LeaveType_Save`. `SP_AddNewLeaveTypeMaster` is not in the call chain above.
- `llm-wiki/domain/leave-lifecycle.md` treats `SP_AdminLM_TruncateLeave` as the year-end lapse job. The truncation button calls `SP_AdminLM_TruncateLeaveBal`. Whether the button's procedure nests the year-end job was not walked.
- Leave Scheduler helpers `SP_AdminLM_GetLeaveBal`, `SP_AdminLM_GetLeaveRuleConfig`, `SP_AdminLM_UpdateLeaveTypeRule`, and `SP_AdminLM_GetLeaveTypeRule` are still referenced from `LeaveManagementDAL` and are not expanded here. `SP_MonthlyLeaveCredit` / `SP_QHYLeaveCredit` nested credit trees were not expanded.
- Comp-off validate (`USP_CompOff_Rule_Validate`) and history (`USP_CompOff_Rule_History_Save`) are called from the save path or a sibling DAL method. Their table lists were not fully read. A foreign key from `TCompOffRuleApplicableOn` back to `TCompOffRule` was not found in the scripts checked.
- The hidden WebForms Leave Balance Adjustment page view remains in the aspx (`Visible="false"`) and the DAL method `AddLeaveAdjustment(LeaveAdjustment)` still calls `SP_AdminLM_LeaveAdjustment`. Tab id 534 is the React screen.
- `AttendanceManagement.aspx`, `ShiftMaster.aspx`, and `ViewAttendanceCategory.aspx` share the `HRM/LeaveManagement` folder and belong to other Admin Configuration items.
- Employee apply, approve, cancel, and pullback procedures in `leave-lifecycle.md` are out of scope for this menu item.

## Reference

Confidence is medium. Leave Policy save, WebForms leave-type and credit-rule methods, the comp-off save procedure switch, the leave-balance debit split, and the primary procedure bodies for save, truncation, and comp-off insert were read. Scheduler internals and the year-end truncation job were not fully traced.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/LeaveManagement/LeaveSetupAndConfiguration.aspx`
- `HRMS.Web/HRMS.Web/HRM/LeaveManagement/LeaveSetupAndConfiguration.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/LeaveManagement/LeaveMasterListPopup.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/LeaveManagement/LeaveRulePopup.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/LeaveManagement/LeaveCreditRulePopup.aspx.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/LeaveAttendanceARWFH/LeaveManagementDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Constants.cs` (`URL_LEAVE_MANAGEMENT`)
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/LeaveAttendance/AttendanceRoutes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/LeaveRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/CompOffRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/leaveController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/comoOffController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/leaveBLL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/leaveDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/CompOffDAL.js`

### TDG HRMS DB

- `llm-wiki/domain/leave-lifecycle.md` — leave-type master, balance tables, and the year-end `SP_AdminLM_TruncateLeave` job
- `llm-wiki/domain/approval-workflow.md` — admin-change approvals and the declared `TAdminChangesApprovalDetails` foreign key
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveType_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveType_Update.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_AddNewLeaveType.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_InsLeaveTypeRules.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminLM_TruncateLeaveBal.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LM_LBA_Adjustment_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_CompOff_Rule_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LA_LeaveEvent_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddAdminChanges.sql`
- `HRMS-DATABASE/HRMS/TABLES/TLeaveTypeMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TLeaveTypeRules.sql`
- `HRMS-DATABASE/HRMS/TABLES/tLeaveBalance.sql`
- `HRMS-DATABASE/HRMS/TABLES/TAdminChangesApprovals.sql`
- `HRMS-DATABASE/HRMS/TABLES/TAdminChangesApprovalDetails.sql`
- `HRMS-DATABASE/HRMS/DDL/113234/TCompOffRule.sql`
- `HRMS-DATABASE/HRMS/DML/170723/01_Migration_TCompOffRuleApplicableOnTier.sql`
