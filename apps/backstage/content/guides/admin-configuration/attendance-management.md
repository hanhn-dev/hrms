---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Attendance Management
---

# Attendance Management

## Overview

An HR administrator opens **Admin Configuration → Attendance Management** to decide how this organisation turns punches into a working day. The address is `~/HRM/LeaveManagement/AttendanceManagement.aspx?q=dummy&HR=1` (`MenuPage.ATTENDANCE_MANAGEMENT`, page id 19). The page is one host with a tab strip. Which tabs appear depends on the role's tab rights. A user with global access can switch organisation in the page header; the hidden field `hdnDynamicEmployerid` is what the React tabs read as the employer.

The story this guide follows is creating a shift, because that is still a WebForms postback. The administrator names the shift, sets the effective date, start and end, full-day and half-day hours, and the grace rules, then submits. `SP_AdminAM_InsertShift` looks for a live workflow on module page `ShiftMaster`. When one is mapped, the shift does not land yet: the procedure files a pending row through `SP_AddAdminChanges`. When none is mapped, it inserts `TShiftMaster`, `TShiftAttendanceConfig`, and `TShiftGracePeriodRules` immediately, and the new shift shows on the grid.

Other tabs on the same host are a different shape. Tab ids 14, 15, 16, and 18 (Set Shifts, Set Attendance Categories, Temporary Card Allocation, Set IP Address) stay on the WebForms multi-page. Tab 17 (Freeze Attendance) and the later tabs hide that multi-page and mount the dashboard React bundle. Those React saves go to the Core API. Employees never open this screen. Their punches, regularisation, and the daily register later consume the shift, the freeze date, the capture mode, and the office IP list.

The punch pipeline after this configuration is documented in `llm-wiki/domain/attendance-lifecycle.md` (Backstage mirror; this database checkout has no `llm-wiki` folder). That page does not cover these admin setup tables. `docs/SystemModels/SystemModel-2/domain/contexts/attendance-leave.md` is not in this SourceCode checkout.

**Who's involved:**

- **HR administrator** — maintains shifts, regularisation categories, temporary cards, office IPs, freeze, capture mode, shift groups, overtime rules, on-duty and work-from-home limits, roster patterns, continuous-absence rules, recalculation, and biometric devices.
- **Workflow approver** — when `ShiftMaster` or `AttendanceCategory` is mapped in Workflow Management, the change waits in admin-change approvals instead of writing the master row.
- **Employee** — does not open this screen. A later punch uses the shift, the freeze, and the capture mode set here.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration then Attendance Management"] --> Host["AttendanceManagement.aspx"]
  Host --> Split{"showAttendanceTab tab id"}
  Split -->|"14, 15, 16, 18"| Web["WebForms postback"]
  Split -->|"17 and later admin tabs"| React["React root via AttendanceRoutes"]
  Web --> Shift["Set Shifts Submit"]
  Shift --> ShiftDal["AttendanceManagementDAL.AddShiftMaster"]
  ShiftDal --> ShiftSp["SP_AdminAM_InsertShift"]
  ShiftSp --> Wf{"Workflow on ShiftMaster"}
  Wf -->|mapped| Pending["SP_AddAdminChanges then TAdminChangesApprovals"]
  Wf -->|not mapped| Masters["TShiftMaster, TShiftAttendanceConfig, TShiftGracePeriodRules"]
  Web --> Cat["Attendance category Submit"]
  Cat --> CatSp["SP_AdminAM_InsAttendanceCategory"]
  Web --> Card["Temporary card Submit"]
  Card --> CardSp["Sp_AdminAM_InsTempCardDet"]
  CardSp --> Punch["TAttendanceTransaction and SP_UpdateDailyRegisterNew"]
  Web --> Ip["Set IP Address Submit"]
  Ip --> IpSp["SP_AdminAM_InsIPBasedAccess"]
  IpSp --> IpTbl["TIPBasedAccess"]
  React --> Frz["Freeze Attendance save"]
  Frz --> FrzSp["USP_FreezeAttendance_SaveUpdate"]
  FrzSp --> FrzTbl["TFreezeAttendance"]
  React --> Mode["Assign Attendance Mode save"]
  Mode --> ModeSp["SP_ChangeEmployeeAttedanceMethod"]
  ModeSp --> Emp["TEmployeeInfo.AttendanceCaptureType"]
```

## Request journey

### HR administrator — create a shift

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as AttendanceManagement.aspx
  participant App as AttendanceManagementDAL
  participant SP as SP_AdminAM_InsertShift
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a new shift
  Admin->>UI: Submit on Set Shifts
  UI->>App: submitShift then AddShiftMaster
  App->>SP: execute
  alt Workflow mapped to ShiftMaster
    SP->>DB: SP_AddAdminChanges writes TAdminChangesApprovals
  else No workflow mapped
    SP->>DB: insert TShiftMaster, TShiftAttendanceConfig, TShiftGracePeriodRules
  end
  Note over Admin,DB: End - pending admin-change row, or the shift on the grid
```

When the procedure returns no result set, the page shows "Shift details added successfully." or "Shift details updated successfully." When the approval result set is present, it shows "Shift detail changes sent for approval." (`AttendanceManagement.aspx.cs:1293`). An update uses `UpdateShiftMaster` and `SP_AdminAM_UpdShift`, which has the same workflow fork and, on a direct write, calls `USP_Cal_AttendanceDataRecalculate`. Delete calls `SP_AdminAM_DelShift`. That procedure copies the row to `TSHIFTMASTER_History` and sets `IsActive = 0` only when no `TEmployeeInfo.ShiftType` uses the shift.

## Entry points

`Page_Load` binds tabs from `TabRegistryHelper.Bind` for menu page `ATTENDANCE_MANAGEMENT`, then `showHideTab` applies role visibility. `showAttendanceTab` in the page script maps a numeric tab id to a React page key and hides the WebForms multi-page. Any id that is not in that map, including Set Shifts (14), becomes `"DotNet tab"` and the React root stays hidden. `AttendanceRoutes` renders an empty fragment for `setShifts`, so the shift editor on this menu is the WebForms form.

QA `TTabDetails` matches those ids: 14 Set Shifts, 15 Set Attendance Categories, 16 Temporary Card Allocation, 17 Freeze Attendance, 18 Set IP Address, 313 Assign Attendance Mode, 315 Create Group, 343 Set Over Time Rule, 428 OT Management, 519 Attendance Re-calculation, 520 Configurations, 542 Create Roster Pattern, 547 On Duty Setup, 560–562 and 565 biometric tabs, 634 Work From Home Setup. `PageTabEnums.AttendanceManagement.RosterConfig` is not one of those rows.

| UI page | Purpose |
|---|---|
| `HRM/LeaveManagement/AttendanceManagement.aspx` | Host, tab registry, and the four WebForms tabs |
| `DashBoard_React/Areas/LeaveAttendance/AttendanceRoutes.js` | React tabs on the same URL. Leave, geo, and employee-roster keys in this file are other menus |

## Code → database call chain

WebForms methods use Enterprise Library `DBHelper.m_returnDbObject`. Node methods use `mssql` `request.execute`.

| Entry | Method | Stored procedure |
|---|---|---|
| Set Shifts grid | `GetShiftDetailsList` (`AttendanceManagementDAL.cs:15`) | `SP_AdminAM_GetShiftMaster` |
| Set Shifts Submit | `btnSubmit_Click` (`AttendanceManagement.aspx.cs:595`) → `submitShift` (`:1236`) → `AddShiftMaster` (`AttendanceManagementDAL.cs:26`) | `SP_AdminAM_InsertShift`, then `SP_AddAdminChanges` when a `ShiftMaster` workflow exists |
| Set Shifts update | `UpdateShiftMaster` (`AttendanceManagementDAL.cs:40`) | `SP_AdminAM_UpdShift` |
| Set Shifts delete | `DeleteShiftMasterByShiftId` (`AttendanceManagementDAL.cs:133`) | `SP_AdminAM_DelShift` |
| Category save | `AddAttendanceCategory` (`AttendanceManagementDAL.cs:180`), called from `AttendanceManagement.aspx.cs:3520` | `SP_AdminAM_InsAttendanceCategory`, then `SP_AddAdminChanges` when an `AttendanceCategory` workflow exists |
| Category update | `UpdateAttendanceCategory` (`AttendanceManagementDAL.cs:244`) | `SP_AdminAM_UpdAttendanceCategory` |
| Category list | `GetAttendanceCategory` (`AttendanceManagementDAL.cs:309`) | `SP_AdminAM_GetAttendanceCategory` |
| Category frequency | `GetAttendanceCategoryFrequency` (`AttendanceManagementDAL.cs:321`) | `USP_ARCategoryFrequency_List` |
| Temporary card save | `SaveTemporaryCardDetails` (`AttendanceManagementDAL.cs:377`), called from `AttendanceManagement.aspx.cs:4821` | `Sp_AdminAM_InsTempCardDet` |
| Temporary card list | `GetTemporaryCardSummaryDetails` (`AttendanceManagementDAL.cs:363`) | `Sp_AdminAM_GetTempCardDet` |
| Temporary card delete | `RemoveTCAFromList` (`AttendanceManagementDAL.cs:351`) | `Sp_AdminAM_DelTempCardDet` |
| IP insert | `AddIPBasedAccess` (`AttendanceManagementDAL.cs:431`), called from `AttendanceManagement.aspx.cs:5463` | `SP_AdminAM_InsIPBasedAccess` |
| IP update | `UpdateIPBasedAccess` (`AttendanceManagementDAL.cs:445`) | `SP_AdminAM_UpdIPBasedAccess` |
| IP list | `GetIPBasedAccessDetails` (`AttendanceManagementDAL.cs:460`) | `SP_AdminAM_GetIPBasedAddressDet` |
| Freeze Attendance save | `CreateFreezeAttendanceRecord.js:195` → `POST /api/attendanceManagement/CreateFreezeAttendance` | `USP_FreezeAttendance_SaveUpdate` (`AttendanceManagementDAL.js:78`) |
| Freeze list | `GET /api/attendanceManagement/GetFreezeAttendanceList` | `USP_FreezeAttendance_List` (`AttendanceManagementDAL.js:21`) |
| Assign Attendance Mode save | `AssignAttendanceMethod.js:257` → `POST /api/dashBoard/ChangeEmployeeAttedanceMethod` | `SP_ChangeEmployeeAttedanceMethod` (`dashBoardDAL.js:1839`) |
| Capture-mode list | `GET /api/dashBoard/GetAttendanceModesByEmployer` | `USP_GET_tAttendanceCaptureMode` (`dashBoardDAL.js:1853`) |
| Create Group save | `CreateShiftGroup.js:562` → `POST /api/attendance/InsertUpdateShiftGroup` | `USP_InsUpdDelShiftGroupMasterMapping` (`AttendanceDAL.js:180`) |
| Create Group delete | `POST /api/attendance/DeleteShiftGroup` | `USP_ShiftGroupDelete` (`AttendanceDAL.js:458`) |
| Set Over Time Rule save | `OTRuleInput.js:334` → `POST /api/overTime/SaveUpdateOverTimeRule` | `USP_AttendanceOverTimeRule_SaveUpdate` (`OverTimeDAL.js:123`) |
| OT Management settings | `OTManagement.js:613` → `POST /api/overTime/SaveUpdatePreOTConfig` | `USP_OT_Settings_SaveUpdate` (`OverTimeDAL.js:394`) |
| OT Management claim rule | `ClaimOTComponent.js:967` → `POST /api/overTime/SaveUpdateOTManagementData` | `USP_OT_Rule_SaveUpdate` (`OverTimeDAL.js:1275`) |
| On Duty Setup save | `POST /api/attendance/SaveOnDutyConfig` | `USP_SaveOnDutyConfig` (`AttendanceDAL.js:4113`) |
| Work From Home Setup save | `POST /api/attendance/SaveWFHLimitSetup` | `USP_WFHLimit_Save` (`AttendanceDAL.js:4158`) |
| Configurations save | `ContinuousAbsenceRule.js:236` → `POST /api/attendance/SaveContinuousAbsenseRule` | `Sp_ContinuousAbsenseRule_config` (`AttendanceDAL.js:3297`) |
| Attendance Re-calculation | `AttendanceReCalculation.js:408` → `POST /api/attendance/AttendanceReCalculationRequest` | `sp_AddAttendanceRecalculation` (`AttendanceDAL.js:3624`) |
| Recalculation revoke | `POST /api/attendance/RevokeReCalculationRequest` | `sp_CancelAttendanceRecalculation` (`AttendanceDAL.js:3640`) |
| Create Roster Pattern save | `POST /api/attendance/CreateUpdateRosterPattern` | `USP_RosterPattern_Save` (`AttendanceDAL.js:3997`) |
| Biometric device create | `POST /api/biometric-devices` | `SP_BiometricDevice_Insert` (`BiometricDeviceDAL.js:38`) |
| Exception reprocess | `POST /api/biometric-exceptions/:id/reprocess` | `SP_BiometricPunchLog_RequestReprocess` (`BiometricExceptionDAL.js:44`) |
| Sync monitoring list | `AttendanceSyncDAL.js:87` | `SP_BiometricSyncLog_GetList` |
| Reconciliation list | `BiometricReconciliationDAL.js:20` | `SP_BiometricPunchLog_GetReconciliation` |

`SaveFreezeAttendanceDetails` (`AttendanceManagementDAL.cs:411` → `SP_AdminAM_InsFreezeAttendanceDet`) is still called from `AttendanceManagement.aspx.cs:5284`. Tab 17 hides that multi-page, so the visible freeze save is the React procedure above.

## API endpoints

Tabs 14, 15, 16, and 18 are WebForms postbacks. They do not call `HRMS.CoreAPI`. The React tabs do. The server mounts `routeIndex` at `/api` (`app.js`). Client paths are relative to `process.env.API_URL` (`apiHelper.js`). The table uses the Express path.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| POST | `/api/dashBoard/ChangeEmployeeAttedanceMethod` | Body `EmployerId` int, `Ids` varchar, `Type` char, `EffectiveDate` date. `ModifiedBy` int is set from the logged-in employee | Set capture mode on the selected employees | `DashBoardRoutes.js:85`, `dashBoardDAL.js:1834` |
| GET | `/api/dashBoard/GetAttendanceModesByEmployer` | Query `employerId` int. This route has no `Authorize` middleware | List capture modes for the employer | `DashBoardRoutes.js:87`, `dashBoardDAL.js:1852` |
| POST | `/api/attendance/InsertUpdateShiftGroup` | Body includes `EmployerID` (employer-access check) plus shift-group and grace fields the DAL reads | Create or update a shift group | `AttendanceRoutes.js:20`, `AttendanceDAL.js:56` |
| POST | `/api/attendance/DeleteShiftGroup` | Body `Employerid` int, `ShiftGroupMasterId` int, `UpdatedBy` int | Delete a shift group | `AttendanceRoutes.js:22`, `AttendanceDAL.js:453` |
| POST | `/api/attendanceManagement/CreateFreezeAttendance` | Body `employerId` (employer-access check), `freezeType`, `employeeFreeze`, `approverFreeze`, `comments`, `actionBy`, `isUnfreeze` (default 0), `isRefreeze` (default 0), `freezeId` (default 0), `noActionBehavior`, `reminderFrequency` | Save, unfreeze, or refreeze attendance | `AttendanceManagementRoutes.js:12`, `AttendanceManagementDAL.js:28` |
| GET | `/api/attendanceManagement/GetFreezeAttendanceList` | Query `employerId` int | List freeze rows | `AttendanceManagementRoutes.js:8`, `AttendanceManagementDAL.js:20` |
| GET | `/api/attendanceManagement/GetFreezeAttendanceStatusHistory` | Query `transId` int, bound as `FreezeId` | Freeze history | `AttendanceManagementRoutes.js:9`, `AttendanceManagementDAL.js:92` |
| POST | `/api/overTime/SaveUpdateOverTimeRule` | Body includes `EmployerID`, `OverTimeRuleID`, `OverTimeRuleName`, `EffectiveDate`, shift and applicability id lists, duration and workflow fields | Save an overtime rule | `OverTimeRoutes.js:58`, `OverTimeDAL.js:103` |
| POST | `/api/overTime/SaveUpdatePreOTConfig` | Body `employerId` (employer-access check) plus OT settings fields | Save employer OT settings | `OverTimeRoutes.js:60`, `OverTimeDAL.js:361` |
| POST | `/api/overTime/SaveUpdateOTManagementData` | Body `ruleId`, `effectiveDate`, `ruleName`, `ruleStatus`, `employerID`, `loggedInUserId`, claim-rule table parameters | Save a claim OT rule | `OverTimeRoutes.js:71`, `OverTimeDAL.js:1244` |
| POST | `/api/attendance/SaveOnDutyConfig` | Body `EmployerID` (employer-access check). `CreatedBy` is set from the logged-in employee | Save on-duty configuration | `AttendanceRoutes.js:139`, `AttendanceDAL.js:4037` |
| POST | `/api/attendance/SaveWFHLimitSetup` | Body `EmployerId` (employer-access check). `UserId` is set from the logged-in employee | Save a work-from-home limit | `AttendanceRoutes.js:143`, `AttendanceDAL.js:4146` |
| POST | `/api/attendance/SaveContinuousAbsenseRule` | Body `EmployerID` (employer-access check), applicability lists, `EffectiveDate`, threshold and action fields, `Action`. `UpdatedBy` is set from the logged-in employee | Save a continuous-absence rule | `AttendanceRoutes.js:88`, `AttendanceDAL.js:3274` |
| POST | `/api/attendance/AttendanceReCalculationRequest` | Body `employerId`, `ruleScope`, `applicableTo`, `fromDate`, `toDate`, `status` (default `InProgress`), `isScheduled`, `scheduledDate`. `createdBy` is set from the logged-in employee | Queue an attendance recalculation | `AttendanceRoutes.js:116`, `AttendanceDAL.js:3611` |
| POST | `/api/attendance/RevokeReCalculationRequest` | `ModifiedBy` is set from the logged-in employee | Cancel a recalculation | `AttendanceRoutes.js:120`, `AttendanceDAL.js:3640` |
| POST | `/api/attendance/CreateUpdateRosterPattern` | Body `employerId` (employer-access check) plus pattern fields the DAL passes into `USP_RosterPattern_Save` | Create or update a roster pattern | `AttendanceRoutes.js:136`, `AttendanceDAL.js:3976` |
| POST | `/api/biometric-devices` | JSON body for a new device. Requires the Biometric Devices tab right | Insert a biometric device | `Features/BiometricDevice/routes.js:26`, `BiometricDeviceDAL.js:38` |
| PUT | `/api/biometric-devices/:id` | Path `id`, JSON body | Update a device | `Features/BiometricDevice/routes.js:32`, `BiometricDeviceDAL.js:70` |
| DELETE | `/api/biometric-devices/:id` | Path `id`, query `employerId`, optional `updatedBy` | Delete a device | `Features/BiometricDevice/routes.js:36`, `BiometricDeviceDAL.js:82` |

## Stored procedures & tables involved

`USP_SaveOnDutyConfig` is called by the Node DAL. In this database checkout the script sits under `STOREPROCEDURE/130135_RELATED_SP_QA/`, not the root procedure folder. `llm-wiki/domain/attendance-lifecycle.md` covers the punch, regularisation, and daily-register pipeline, including `TAttendanceRegularizeCategory` as the parent of an AR request. It does not describe the admin shift, freeze, IP, or biometric setup.

| Object | File | Purpose |
|---|---|---|
| `SP_AdminAM_InsertShift` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_InsertShift.sql` | Insert a shift, or file it for approval when `TWorkflowManagement` maps `ShiftMaster` |
| `SP_AddAdminChanges` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AddAdminChanges.sql` | Pending admin-change request |
| `SP_AdminAM_InsAttendanceCategory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_InsAttendanceCategory.sql` | Insert an AR category, or file it when `AttendanceCategory` is mapped |
| `Sp_AdminAM_InsTempCardDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminAM_InsTempCardDet.sql` | Allocate a temporary card, retag punches, and recalculate the day |
| `SP_AdminAM_InsIPBasedAccess` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_InsIPBasedAccess.sql` | Insert an office IP |
| `SP_AdminAM_InsFreezeAttendanceDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_InsFreezeAttendanceDet.sql` | Older freeze write still reachable from the WebForms handler |
| `USP_FreezeAttendance_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_FreezeAttendance_SaveUpdate.sql` | Live freeze save, update, unfreeze, and history |
| `SP_ChangeEmployeeAttedanceMethod` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ChangeEmployeeAttedanceMethod.sql` | Write `TEmployeeInfo.AttendanceCaptureType` and a history row |
| `USP_InsUpdDelShiftGroupMasterMapping` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_InsUpdDelShiftGroupMasterMapping.sql` | Insert `TShiftGroupMaster` and `TShiftGroupMapping` |
| `USP_AttendanceOverTimeRule_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AttendanceOverTimeRule_SaveUpdate.sql` | Overtime rule plus shift, grade, designation, business unit, employment type, and location rows |
| `USP_OT_Settings_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_OT_Settings_SaveUpdate.sql` | Employer OT settings and history |
| `USP_OT_Rule_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_OT_Rule_SaveUpdate.sql` | Claim OT rule and its child parameter tables |
| `USP_WFHLimit_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_WFHLimit_Save.sql` | `TWFHLimitSetup` and `TWFHLimitSetupValue` |
| `USP_RosterPattern_Save` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_RosterPattern_Save.sql` | `TRosterPatternMaster` plus cycle and weekly detail |
| `Sp_ContinuousAbsenseRule_config` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_ContinuousAbsenseRule_config.sql` | `TContinuousAbsenseRule` and history |
| `sp_AddAttendanceRecalculation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_AddAttendanceRecalculation.sql` | `tAttendanceRecalculation` and `tAttendanceRecalculationDetails` |
| `SP_BiometricDevice_Insert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BiometricDevice_Insert.sql` | Insert `TBiometricDevice` |
| `SP_BiometricPunchLog_RequestReprocess` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BiometricPunchLog_RequestReprocess.sql` | Reprocess one exception-queue punch |
| `SP_BiometricSyncLog_GetList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BiometricSyncLog_GetList.sql` | Sync-monitoring list |
| `SP_AdminAM_DelShift` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_DelShift.sql` | History row, then `IsActive = 0` when no employee uses the shift |
| `SP_AdminAM_UpdShift` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_UpdShift.sql` | Update a shift, same approval fork, then `USP_Cal_AttendanceDataRecalculate` |
| `SP_UpdateDailyRegisterNew` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_UpdateDailyRegisterNew.sql` | Called by the temporary-card procedure. See the lifecycle page |

## Table relationships

`TIPBasedAccess.Employerid` and `TBiometricDevice.EmployerId` declare foreign keys to `TEmployerDetails`. `TBiometricDevice.WorkLocationId` declares a foreign key to `TLocation`. The `CREATE TABLE` scripts read for `TShiftMaster`, `TShiftAttendanceConfig`, `TAttendanceRegularizeCategory`, `TFreezeAttendance`, `TTemporaryCardUsageDet`, and `TShiftGroupMaster` declare no foreign key. `TShiftMaster.sql` also declares no primary key. `TShiftGracePeriodRules` has no `TABLES/*.sql` script in this checkout. Its create script is `DDL/82210/1_TShiftGracePeriodRules.sql`. The shift procedure still inserts it and joins it by `ShiftId`.

```mermaid
erDiagram
  TEmployerDetails ||--o{ TIPBasedAccess : "Employerid"
  TEmployerDetails ||--o{ TBiometricDevice : "EmployerId"
  TLocation ||--o{ TBiometricDevice : "WorkLocationId"
  TShiftMaster ||--o{ TShiftAttendanceConfig : "ShiftId (no FK declared)"
  TShiftMaster ||--o{ TShiftGracePeriodRules : "ShiftId (no FK declared)"
  TWorkflowManagement ||--o{ TAdminChangesApprovals : "WorkflowId (no FK declared)"
  TTemporaryCardMstr ||--o{ TTemporaryCardUsageDet : "Cardid (no FK declared)"
  TShiftGroupMaster ||--o{ TShiftGroupMapping : "ShiftGroupMasterID (no FK declared)"
  TFreezeAttendance ||--o{ TFreezeAttendance_History : "FreezeId (no FK declared)"
```

## Known gaps

- `PageTabEnums.AttendanceManagement.RosterConfig` is in the C# react-tab set, and `radMenu_TabClick` treats that name as a React tab, but QA `TTabDetails` has no row named Roster Config and `showAttendanceTab` has no id for it.
- `reactTabNames` includes Set Shifts, so an organisation change still calls `showAttendanceTab` for that tab. The script then treats tab 14 as a WebForms tab. The React `setShifts` branch renders nothing.
- The WebForms freeze handler and `SP_AdminAM_InsFreezeAttendanceDet` remain in the code-behind. The visible Freeze Attendance tab is the React save.
- `AttendanceRoutes.js` also renders leave, geo-tracking, employee roster, and claim pages. Those keys are used from other hosts. They are not tabs of this admin page.
- `USP_SaveOnDutyConfig` is only present under `STOREPROCEDURE/130135_RELATED_SP_QA/` in this checkout.
- `TABLES/TShiftMaster.sql` stops before columns the insert procedure writes (`SinglePunchInRule`, `ConsiderShiftIn`, and the shift-duration flags). Those columns come from later alters.
- Lookup GETs inside overtime, biometric sync monitoring, exception reprocess, and roster-pattern preview are not each listed above.
- `GET /api/dashBoard/GetAttendanceModesByEmployer` is registered without `Authorize`.

## Reference

Confidence is high for the host split, the shift postback, and the React save that each admin tab actually posts. It is not a catalogue of every lookup those screens fire on load.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/LeaveManagement/AttendanceManagement.aspx`
- `HRMS.Web/HRMS.Web/HRM/LeaveManagement/AttendanceManagement.aspx.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`PageTabEnums.AttendanceManagement`)
- `HRMS.Shared/HRMS.DataContract/Common/Constants.cs` (`URL_ATTENDANCE_MANAGEMENT`)
- `HRMS.Shared/HRMS.DataAccessLayer/LeaveAttendanceARWFH/AttendanceManagementDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/LeaveAttendance/AttendanceRoutes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerSetting/Components/AssignAttendanceMethod.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/LeaveAttendance/CreateShiftGroup.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/FreezeAttendance/Components/CreateFreezeAttendanceRecord.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/OT/Components/OTRuleInput.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/OTManagement/components/OTManagement.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/Configurations/ContinuousAbsenceRule/ContinuousAbsenceRule.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/LeaveAttendance/AttendanceReCalculation/AttendanceReCalculation.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/AttendanceRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/AttendanceManagementRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/OverTimeRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/BiometricDevice/routes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/AttendanceDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/AttendanceManagementDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/OverTimeDAL.js`

### TDG HRMS DB

- QA `TTabDetails` rows for the tab ids above
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_InsertShift.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_InsAttendanceCategory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminAM_InsTempCardDet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_InsIPBasedAccess.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminAM_InsFreezeAttendanceDet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_FreezeAttendance_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ChangeEmployeeAttedanceMethod.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_InsUpdDelShiftGroupMasterMapping.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AttendanceOverTimeRule_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_OT_Settings_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_OT_Rule_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_WFHLimit_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_RosterPattern_Save.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_ContinuousAbsenseRule_config.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_AddAttendanceRecalculation.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_BiometricDevice_Insert.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/130135_RELATED_SP_QA/USP_SaveOnDutyConfig.sql`
- `HRMS-DATABASE/HRMS/TABLES/TShiftMaster.sql`
- `HRMS-DATABASE/HRMS/TABLES/TIPBasedAccess.sql`
- `HRMS-DATABASE/HRMS/TABLES/TBiometricDevice.sql`
- `HRMS-DATABASE/HRMS/TABLES/TFreezeAttendance.sql`
- `llm-wiki/domain/attendance-lifecycle.md` (Backstage mirror at `apps/backstage/content/llm-wiki/domain/attendance-lifecycle.md`)
