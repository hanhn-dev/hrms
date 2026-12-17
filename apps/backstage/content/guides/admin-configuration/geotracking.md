---
confidence: medium
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: GeoTracking
---

# GeoTracking

## Overview

An HR administrator turns mobile GPS tracking on for selected employees and later reviews where those employees went. They pick an organisation, choose people, and save a tracking mode: **Auto** (on the shift window, or a custom start and end), **Manual**, or **As Per Attendance** when that customer setting is on. The save upserts one `TGeoTrackingConfig` row per employee and writes an audit row to `TGeoTrackingConfig_History` (`Added` or `Updated`, with a JSON snapshot of the new mode). The employee never opens this screen. The mobile app later posts GPS points into `TMobileTracking`; the same administrator (or a manager, when the list is role-scoped) opens maps, a last-known-location overview, and a location report against those points.

Two left-nav hosts still exist for this work.

- **Menu 618, GeoTracking / GeoTracking Config**, under Admin Configuration, opens `~/HRM/Dashboard_React/GeoTracking.aspx`. The compiled WebForms page seeds session fields, logs activity type `GeoTracking` (349), and loads the `dashboard_react` bundle. React route `GEO_TRACKING` mounts `GeoTrack` with four tabs: Geo Tracking Config, Geo Tracking Reports, Tracking Maps, and Distance Traveled Report. Config delete is wired on this grid.
- **Menu 1299, Geo Tracking**, under Mobile Management (parent menu 1296, itself under Admin Configuration), opens `~/HRM/MobileManagement/MobileManagement.aspx?menuId=1299`. `MobileManagementShell` mounts `GeoTrackingHome`. Access Right Management shows up to four tabs: Configuration (533), Tracking Maps (544), Employees Location Overview (552), and Reports (616). Configuration uses `GeoTrackingConfigV2` (save, grid, and per-row history). This screen does not call the delete API.

`llm-wiki/domain/attendance-lifecycle.md` treats `TGeoTrackingConfig` and `TMobileTracking` as a background-ping subsystem, separate from punch coordinates on `TAttendanceTransaction`. Table blurbs are in `llm-wiki/reference/tables/hrms.md`. This checkout of TDG HRMS DB has no `llm-wiki` folder; those pages were read from the Backstage mirror.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration"] --> Host618["Menu 618 GeoTracking.aspx"]
  Nav --> MM["Menu 1299 Mobile Management"]
  Host618 --> Old["GeoTrack tabs"]
  MM --> Shell["MobileManagementShell"]
  Shell --> Home["GeoTrackingHome"]
  Home --> Cfg["Configuration"]
  Home --> Maps["Tracking Maps"]
  Home --> Live["Location Overview"]
  Home --> Rpt["Reports"]
  Old --> CfgOld["Geo Tracking Config"]
  Cfg --> Lookup["GET employee-list"]
  Lookup --> SpEmp["SP_Geo_GetEmployeeList"]
  Cfg --> Save["POST InsertTrackingConfiguration"]
  CfgOld --> Save
  Save --> SpIns["SP_InsertTrackingConfiguration"]
  SpIns --> CfgTbl[("TGeoTrackingConfig")]
  SpIns --> HistSp["SP_Geo_InsertTrackingConfigHistory"]
  HistSp --> HistTbl[("TGeoTrackingConfig_History")]
  Cfg --> HistGet["GET geo-tracking-config-history"]
  HistGet --> SpHist["SP_GetAllGeoTrackingConfigHistory"]
  SpHist --> HistTbl
  CfgOld --> Del["POST DeleteTrackingConfiguration"]
  Del --> SpDel["SP_Geo_TrackingConfig_Delete"]
  SpDel --> CfgTbl
  SpDel --> HistTbl
  Maps --> TripData["GET tracking-trips/trip-data"]
  TripData --> SpGet["SP_Geo_TrackingTrip_Get"]
  SpGet --> TripTbl[("TMobileTrackingTrip")]
  TripData --> SpRaw["Sp_Geo_GetEmpTrackingByTripID"]
  SpRaw --> Track[("TMobileTracking")]
  Live --> Last["GET last known location"]
  Last --> Track
  Rpt --> Loc["GET GetEmpTrackLocationRports"]
  Loc --> SpRpt["Sp_Geo_GetEmpTrackLocationRports"]
  SpRpt --> Track
  Old --> Dist["GET geoTrackingDistanceReport"]
  Dist --> SpDist["USP_GeoTrackingDistanceReport"]
  SpDist --> Track
```

## Request journey

### HR administrator — save geo tracking configuration

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as GeoTrackingConfigV2
  participant App as App / API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator saves tracking settings for selected employees
  Admin->>UI: Choose organisation, employees, and Auto, Manual, or As Per Attendance
  UI->>App: POST /api/geoTracking/InsertTrackingConfiguration
  loop each selected employee
    App->>SP: SP_InsertTrackingConfiguration
    alt employee already has a config row
      SP->>DB: update TGeoTrackingConfig
      SP->>DB: insert TGeoTrackingConfig_History as Updated
    else first configuration for that employee
      SP->>DB: insert TGeoTrackingConfig
      SP->>DB: insert TGeoTrackingConfig_History as Added
    end
  end
  Note over Admin,DB: End - toast Record Saved or Updated Successfully
```

The older `GeoTrackingConfig` tab on menu 618 posts the same body to the same route. `ActionByEmployeeId` is the logged-in `req.EID`, written onto the history row.

## Entry points

Menu 618 is the Admin Configuration item named GeoTracking. Menu 1299 is a later Geo Tracking child of Mobile Management, still under Admin Configuration. Both are compiled. `HRM/GeoTracking/GeoTracking.aspx` is absent from `HRMS.Web.csproj`.

| UI page | Purpose |
|---|---|
| `HRM/MobileManagement/MobileManagement.aspx?menuId=1299` | Current host. `MobileManagement.aspx.cs` seeds session fields. `MobileManagementShell.js` renders `GeoTrackingHome` when `menuId` is 1299. |
| `HRM/MobileManagement/Areas/GeoTracking/Containers/GeoTrackingHome.js` | Tabs 533, 544, 552, 616, filtered by Access Right Management. |
| `HRM/DashBoard_React/GeoTracking.aspx` | Menu 618 host. Title GeoTracking Config. Logs activity 349 and loads `dashboard_react.*.min.js`. |
| `HRM/DashBoard_React/Areas/GeoTRacking/Containers/GeoTrack.js` | Four-tab container on route `GEO_TRACKING` (`routeConstants.js` path `/HRM/Dashboard_React/GeoTracking.aspx`). |
| `HRM/DashBoard_React/Areas/LeaveAttendance/AttendanceRoutes.js` | Reuses `GeoTrackingMapSearch` (`page=trackingMaps`) and `GeoTrackingDistanceReports` (`page=DistanceTraveledReport`) inside Leave & Attendance. |

## Code → database call chain

Mounted API is `app.js` → `router.use("/api", routeIndex)` → `routeIndex.js` `router.use('/geoTracking', GeoTrackingRoutes)` and `router.use('/mobileManagement', MobileManagementRoutes)`. `GeoTrackingController.js` uses `GeoTrackingDAL.js`. `GeoTrackingRoutes_V2.js` and `GeoTrackingRoutes_V3.js` are not mounted.

| Entry | Method | Stored procedure |
|---|---|---|
| Menu 618 page open | `Page_Load` (`GeoTracking.aspx.cs:29`) → `CommonUtil.LogActivity` | `Sp_InsertActivityLog` |
| V2 employee picker | `getEmployeeLookup` (`geoTrackingConfigService.js:36`) → `getGeoEmployeeList` (`mobileManagementController.js:216`) → `mobileManagementDAL.js:88` | `SP_Geo_GetEmployeeList` |
| Menu 618 employee picker | `getEmployeeList` (`GeoTrackingConfig.js:213`) → `GetAllActiveEmployee` (`GeoTrackingDAL.js:513`) | `SP_BGV_GetAllActiveEmployee` |
| Config grid | `getTrackingConfig` (`geoTrackingConfigService.js:40`) → `GetAllTrackingConfigurations` (`GeoTrackingController.js:214`, `GeoTrackingDAL.js:526`) | `Sp_GetAllTrackingConfigurations` (calls `USP_GeoTracking_EmployeeList`) |
| Config save | `insertTrackingConfig` (`GeoTrackingConfigV2.js:410`) → `InsertTrackingConfiguration` (`GeoTrackingController.js:223`, `GeoTrackingDAL.js:539`) | `SP_InsertTrackingConfiguration` then `SP_Geo_InsertTrackingConfigHistory` |
| Config history | `getTrackingConfigHistory` (`geoTrackingConfigService.js:52`) → `getGeoTrackingConfigHistory` (`mobileManagementController.js:155`, `mobileManagementDAL.js:26`) | `SP_GetAllGeoTrackingConfigHistory` |
| Config delete (menu 618 grid only) | `confirmDelete` (`GeoTrackingConfigTable.js:177`) → `DeleteTrackingConfiguration` (`GeoTrackingController.js:233`, `GeoTrackingDAL.js:567`) | `SP_Geo_TrackingConfig_Delete` |
| Business-unit filter | `GET_BUSINESS_UNITS_BY_EMPLOYEE_ACCESS` (`TrackingLocationSearch.js`, `GeoTrackingReportsSearch.js`, `LiveLocationOverview.js`) → `mobileManagementDAL.js:99` | `Sp_Geo_GetBusinessUnitsByEmployeeAccess` |
| Location report | `getReports` (`geoTrackingReportsService.js:47`) → `GetEmpTrackLocationRports` (`GeoTrackingController.js:187`, `GeoTrackingDAL.js:481`) | `Sp_Geo_GetEmpTrackLocationRports` |
| Trip list for maps | `fetchEmpTrackingIds` (`trackingTripService.js:125`) → `GetEmpTrackingIds` (`GeoTrackingController.js:259`, `GeoTrackingDAL.js:580`) | `Sp_Geo_GetEmpTrackingIDs` |
| Optimised map path | `fetchOptimisedTripPath` (`trackingTripService.js:184`) → `getTripData` (`geoTrackingTripController.js:268`, `geoTrackingTripBLL.js:203`) | `SP_Geo_TrackingTrip_Get`; missing trip backfills from `Sp_Geo_GetEmpTrackingByTripID` then `SP_Geo_TrackingTrip_Insert` or `SP_Geo_TrackingTrip_Update` |
| Last known location | `LiveLocationOverview.js:1041` → `GetAllEmployeesLastKnownLocation` (`GeoTrackingDAL.js:82`) or `GetReporteesLastKnownLocation` (`GeoTrackingDAL.js:67`) | `Sp_Geo_GetAllEmployeesLastKnownLocation` or `Sp_Geo_GetReporteesLastKnownLocation` |
| Distance report (menu 618 and Leave & Attendance) | `GeoTrackingDistanceReports.js:183` → `GeoTrackingDistanceReport` (`GeoTrackingController.js:295`, `GeoTrackingDAL.js:640`) | `USP_GeoTrackingDistanceReport` |
| Mobile GPS ingest (same router, not this screen) | `TrackLocation` / `TrackLocationBulk` (`GeoTrackingController.js:78`, `:87`) | `SP_Geo_InsertTrackingData` / `SP_Geo_InsertTrackingDataBulk` (read `TGeoTrackingConfig`) |

## API endpoints

These pages do not post back. Feature data goes through Core API with `Authorize`. Paths below are under `/api`.

### Called by the admin screens

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/geoTracking/GetAllTrackingConfigurations` | query `EmployerId`, `EmployeeId` (login user) | Config grid, scoped by role and location-BU | `GeoTrackingRoutes.js:28`, `GeoTrackingController.js:214` |
| `POST` | `/geoTracking/InsertTrackingConfiguration` | body `EmployerId`, `EmployeeIds[]` (`ID`), `IsActive`, `TrackingInterval`, `DistanceFilter`, `IsAuto`, `TrackingOnShift`, `startTime`, `endTime`, `IsAttendanceBasedTrackingEnabled`; `ActionByEmployeeId` set from `req.EID` | Upsert one config per employee | `GeoTrackingRoutes.js:29`, `GeoTrackingController.js:223` |
| `POST` | `/geoTracking/DeleteTrackingConfiguration` | body `EmployerId` required, `GeoTrackingConfigIds` required (array or comma string) | History then delete. Called from the menu 618 grid | `GeoTrackingRoutes.js:30`, `GeoTrackingController.js:233` |
| `GET` | `/geoTracking/GetAllActiveEmployee` | query `EmployerId`, `EmployeeId` | Menu 618 employee picker | `GeoTrackingRoutes.js:27`, `GeoTrackingController.js:205` |
| `GET` | `/geoTracking/GetEmployeeListByOrgAndBU` | query `EmployerId`, `BusinessUnitIds`, `EmployeeId` | Menu 618 report and map filters | `GeoTrackingRoutes.js:26`, `GeoTrackingController.js:196` |
| `GET` | `/geoTracking/GetEmpTrackLocationRports` | query `EmployerId`, `TrackingFromDate`, `TrackingToDate`, `BusinessUnitIds`, `EmployeeIds`, `EmployeeId` | Location report rows | `GeoTrackingRoutes.js:25`, `GeoTrackingController.js:187` |
| `GET` | `/geoTracking/GetEmpTrackingIds` | query `EmployerId`, `TrackingDate`, `EmployeeId`, `TimeZoneOffsetMinutes` | Trip UDIDs for a local date | `GeoTrackingRoutes.js:31`, `GeoTrackingController.js:259` |
| `GET` | `/geoTracking/GetEmpTrackingByTripID` | query `EmployerId`, `TrackingFromDate`, `EmployeeIds`, `trackingIds`, `EmployeeId` | Raw points. Menu 618 maps call this directly; V2 maps reach it through trip-data backfill | `GeoTrackingRoutes.js:32`, `GeoTrackingController.js:268` |
| `GET` | `/geoTracking/geoTrackingDistanceReport` | query `Startdate`, `EndDate`, `EmployerID`, `LoginEmployeeId`, `BusinessUnitIds`, `EmployeeIds`, `ReportType` | Distance grid on menu 618 and Leave & Attendance | `GeoTrackingRoutes.js:35`, `GeoTrackingController.js:295` |
| `GET` | `/geoTracking/GetAllEmployeesLastKnownLocation` | query `employerId` | Location overview for an administrator | `GeoTrackingRoutes.js:11`, `GeoTrackingController.js:48` |
| `GET` | `/geoTracking/GetReporteesLastKnownLocation` | query `employerId`, `employeeId` | Location overview for a non-administrator | `GeoTrackingRoutes.js:10`, `GeoTrackingController.js:36` |
| `GET` | `/geoTracking/tracking-trips/trip-data` | query `employerId`, `employeeId`, `tripUDID`, `trackingDate`; optional `isTripLive`, `deviceUDID`, `trackingTimeZone`, `minDistMeters`, `epsilonMeters` | Optimised path. Completed trip returns `TMobileTrackingTrip` when present, otherwise builds it from raw points | `GeoTrackingTripRoutes.js:7`, `geoTrackingTripController.js:268` |
| `GET` | `/mobileManagement/geo-tracking-config-history` | query `employerId`, `employeeIds`; optional `startDate`, `endDate` | Per-employee config audit for the V2 grid | `MobileManagementRoutes.js:11`, `mobileManagementController.js:155` |
| `GET` | `/mobileManagement/lookup/employee-list` | query `employerId`, `employeeId`; optional `isAdmin`, `businessUnitIds` | V2 employee picker | `MobileManagementRoutes.js:15`, `mobileManagementController.js:216` |
| `GET` | `/mobileManagement/lookup/business-units-by-employee-access` | query `employerId`, `employeeId` | BU filter on maps, reports, and overview | `MobileManagementRoutes.js:16`, `mobileManagementController.js:233` |

### Same `/geoTracking` router, not called by these screens

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `POST` | `/geoTracking/TrackLocation` | body tracking point | Single GPS insert | `GeoTrackingRoutes.js:15`, `GeoTrackingController.js:78` |
| `POST` | `/geoTracking/TrackLocationBulk` | body array, `{ trackingData }`, or `{ location: [...] }` envelope | Bulk GPS insert | `GeoTrackingRoutes.js:16`, `GeoTrackingController.js:87` |
| `GET` | `/geoTracking/GetTrackingConfiguration` | query `employerId`, `employeeId`, `TrackingDate` | Mobile read of one employee's mode | `GeoTrackingRoutes.js:17`, `GeoTrackingController.js:115` |
| `GET` | `/geoTracking/GetUserSetupDetails` | query `employerId`, `employeeId`, `roleId` | Mobile setup | `GeoTrackingRoutes.js:7`, `GeoTrackingController.js:7` |
| `GET` | `/geoTracking/GetMyTrackingData` | query `EmployerId`, `EmployeeId`, `StartTime`, `EndTime` | Employee's own points | `GeoTrackingRoutes.js:8`, `GeoTrackingController.js:17` |
| `GET` | `/geoTracking/GetReporteesList` | query `employerId`, `employeeId` | Reportee list | `GeoTrackingRoutes.js:9`, `GeoTrackingController.js:27` |
| `GET` | `/geoTracking/GetSubmittedTrackingData` | query `employerId`, `employeeId`, `date` | Submitted points | `GeoTrackingRoutes.js:12`, `GeoTrackingController.js:59` |
| `POST` | `/geoTracking/UpdateTrackingDetails` | body | Update a tracking row | `GeoTrackingRoutes.js:13`, `GeoTrackingController.js:69` |
| `GET` | `/geoTracking/GetEmpTrackingDetails` | query `EmployerId`, `TrackingFromDate`, `EmployeeId` | Tracking detail | `GeoTrackingRoutes.js:33`, `GeoTrackingController.js:277` |
| `GET` | `/geoTracking/GetEmpTrackingTripByLastLoc` | query `EmployerId`, `TrackingFromDate`, `EmployeeId`, `trackingId` | Trip near a last location | `GeoTrackingRoutes.js:34`, `GeoTrackingController.js:286` |
| `GET` | `/geoTracking/getSessionsDDL` | query `employerId` | Geo-attendance sessions | `GeoTrackingRoutes.js:18`, `GeoTrackingController.js:124` |
| `GET` | `/geoTracking/getEmployeeSession` | query `employerId`, `employeeId` | Employee session | `GeoTrackingRoutes.js:19`, `GeoTrackingController.js:132` |
| `POST` | `/geoTracking/insertGeoAttendance` | body | Geo attendance request | `GeoTrackingRoutes.js:20`, `GeoTrackingController.js:142` |
| `GET` | `/geoTracking/getGeoAttendanceRequestList` | query `employeeId` | Request list | `GeoTrackingRoutes.js:21`, `GeoTrackingController.js:151` |
| `GET` | `/geoTracking/getGeoAttendanceRequestDetails` | query `attendanceId` | Request detail | `GeoTrackingRoutes.js:22`, `GeoTrackingController.js:160` |
| `POST` | `/geoTracking/approveRejectGeoAttendanceRequest` | body | Approve or reject | `GeoTrackingRoutes.js:23`, `GeoTrackingController.js:169` |
| `GET` | `/geoTracking/getEmployeeRequestList` | query `employeeId` | Employee requests | `GeoTrackingRoutes.js:24`, `GeoTrackingController.js:178` |
| `GET` | `/geoTracking/tracking-trips` | query `employerId`, `employeeId` or `loginEmployeeId`, optional `tripUDID`, `trackingDate`, `trackingFromDate`, `trackingToDate`, `isComplete`, `includePath` | List `TMobileTrackingTrip` | `GeoTrackingTripRoutes.js:10`, `geoTrackingTripController.js:312` |
| `GET` | `/geoTracking/tracking-trips/:id` | path `id`; query `employerId`, `employeeId`, `includePath` | One trip | `GeoTrackingTripRoutes.js:11`, `geoTrackingTripController.js:161` |
| `POST` | `/geoTracking/tracking-trips` | body employer, employee, trip UDID, start/end time and coordinates, `path[]`, optional device, timezone, distance, addresses, `isComplete` | Insert a trip | `GeoTrackingTripRoutes.js:12`, `geoTrackingTripController.js:106` |
| `PUT` | `/geoTracking/tracking-trips/:id` | path `id` plus the same body fields, each optional except ids | Update a trip | `GeoTrackingTripRoutes.js:13`, `geoTrackingTripController.js:122` |
| `DELETE` | `/geoTracking/tracking-trips/:id` | path `id`; query or body `employerId`, `employeeId` | Delete a trip | `GeoTrackingTripRoutes.js:14`, `geoTrackingTripController.js:139` |
| `POST` | `/geoTracking/tracking-trips/finalize` | body `employerId`, `employeeId`, `tripUDID`, `trackingDate` required, optional device, timezone, optimization, `forceReFinalize`, `isComplete` | Persist an optimised path | `GeoTrackingTripRoutes.js:9`, `geoTrackingTripController.js:293` |
| `GET` | `/geoTracking/tracking-trips/optimization-config` | none | Optimizer defaults, no procedure | `GeoTrackingTripRoutes.js:6`, `geoTrackingTripController.js:284` |
| `GET` | `/geoTracking/tracking-trips/mobile-tracking` | query `employerId`, `employeeIds`, `fromDate`, `toDate`; optional `isComplete` | Trip rows from `SP_GetMobileTrackingTrip` | `GeoTrackingTripRoutes.js:8`, `geoTrackingTripController.js:253` |

## Stored procedures & tables involved

`STOREPROCEDURE/Sp_Geo_GetEmpTrackingByTripID.sql` creates `Sp_Geo_GetEmpTrackingByTripID_Opt`. The DAL still executes `Sp_Geo_GetEmpTrackingByTripID`. Sibling files `_Opt.sql` and `_OptV2.sql` exist.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `Sp_GetAllTrackingConfigurations` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetAllTrackingConfigurations.sql` | Config grid. Joins `TGeoTrackingConfig`, `TEmployee`, `TEmployeeInfo`, `TEmployerDetails`, and `FN_LocationBU_GetEmployeeDetails` | `llm-wiki/reference/tables/hrms.md` |
| `SP_InsertTrackingConfiguration` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertTrackingConfiguration.sql` | Upsert one employee. Modes Auto, Manual, As Per Attendance | same |
| `SP_Geo_InsertTrackingConfigHistory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_InsertTrackingConfigHistory.sql` | Insert `TGeoTrackingConfig_History` | same |
| `SP_Geo_TrackingConfig_Delete` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_TrackingConfig_Delete.sql` | Copy then delete `TGeoTrackingConfig` | same |
| `SP_GetAllGeoTrackingConfigHistory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAllGeoTrackingConfigHistory.sql` | History list for the V2 grid | same |
| `USP_GeoTracking_EmployeeList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GeoTracking_EmployeeList.sql` | Role-scoped employee ids used by the config list and distance report | same |
| `SP_Geo_GetEmployeeList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_GetEmployeeList.sql` | V2 picker. Reads `TEmployee`, `TEmployeeInfo`, `TORGChart`, `TEmployerDetails` | same |
| `Sp_Geo_GetBusinessUnitsByEmployeeAccess` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Geo_GetBusinessUnitsByEmployeeAccess.sql` | BU filter | — |
| `Sp_Geo_GetEmpTrackLocationRports` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Geo_GetEmpTrackLocationRports.sql` | Location report from `TMobileTracking` | `llm-wiki/reference/tables/hrms.md` |
| `Sp_Geo_GetEmpTrackingIDs` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Geo_GetEmpTrackingIDs.sql` | Trip UDIDs from `TMobileTracking` | same |
| `Sp_Geo_GetEmpTrackingByTripID` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Geo_GetEmpTrackingByTripID.sql` | File creates `_Opt`. DAL name is `Sp_Geo_GetEmpTrackingByTripID`. Reads `TMobileTracking` | same |
| `USP_GeoTrackingDistanceReport` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GeoTrackingDistanceReport.sql` | Distance aggregation from `TMobileTracking` | same |
| `SP_Geo_TrackingTrip_Get` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_TrackingTrip_Get.sql` | Read `TMobileTrackingTrip` | — |
| `SP_Geo_TrackingTrip_Insert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_TrackingTrip_Insert.sql` | Insert `TMobileTrackingTrip` | — |
| `SP_Geo_TrackingTrip_Update` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_TrackingTrip_Update.sql` | Update `TMobileTrackingTrip` | — |
| `SP_Geo_TrackingTrip_Delete` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_TrackingTrip_Delete.sql` | Delete `TMobileTrackingTrip` | — |
| `SP_GetMobileTrackingTrip` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetMobileTrackingTrip.sql` | Trip list by employee and date | — |
| `SP_Geo_InsertTrackingData` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_InsertTrackingData.sql` | Mobile single-point insert into `TMobileTracking`, reading `TGeoTrackingConfig` | `llm-wiki/domain/attendance-lifecycle.md` |
| `SP_Geo_InsertTrackingDataBulk` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_InsertTrackingDataBulk.sql` | Mobile bulk insert | same |
| `TGeoTrackingConfig` | `HRMS-DATABASE/HRMS/TABLES/TGeoTrackingConfig.sql` plus `DDL/alter table.sql` and `DDL/Alter_TGeoTrackingConfig_IsAttendanceBasedTrackingEnabled.sql` | Per-employee interval, distance filter, mode, window, enable flag | `llm-wiki/reference/tables/hrms.md` |
| `TGeoTrackingConfig_History` | `HRMS-DATABASE/HRMS/TABLES/TGeoTrackingConfig_History.sql` plus audit and attendance alters | Audit mirror, including `ActionType`, `ConfigJson`, `ActionByEmployeeId` | same |
| `TMobileTracking` | `HRMS-DATABASE/HRMS/TABLES/TMobileTracking.sql` plus `DDL/alter table.sql` and `DDL/TMobileTracking_NewTrackingColumns.sql` | GPS points. `CreatedOn` renamed to `TrackingDate` | same |
| `TMobileTrackingTrip` | `HRMS-DATABASE/HRMS/TABLES/TMobileTrackingTrip.sql` plus `DDL/TMobileTrackingTrip_DistanceAddress.sql` | Stored path JSON, start/end, distance, addresses | — |

## Table relationships

`CREATE TABLE` scripts for these four tables declare no foreign keys. `TGeoTrackingConfig` has a clustered primary key on `GeoTrackingConfigId`. `TMobileTracking` and `TMobileTrackingTrip` have clustered primary keys. The history script declares `HGeoTrackingConfigId` as `IDENTITY` and does not declare a primary key. Employee, employer, and trip links below are column conventions.

The attendance-lifecycle diagram does not include these tables. It only records that `TGeoTrackingConfig` has no declared foreign key and is outside the punch pipeline.

```mermaid
erDiagram
  TGeoTrackingConfig {
    int GeoTrackingConfigId PK
    int EmployerId
    int EmployeeId
    int TrackingInterval
    int DistanceFilter
    bit IsActive
    bit TrackingIsAuto
    bit TrackingOnShift
    varchar startTime
    varchar endTime
    bit IsAttendanceBasedTrackingEnabled
  }
  TGeoTrackingConfig_History {
    int HGeoTrackingConfigId
    int GeoTrackingConfigId
    int EmployerId
    int EmployeeId
    varchar ActionType
    nvarchar ConfigJson
    int ActionByEmployeeId
  }
  TMobileTracking {
    int MobileTrackingId PK
    int EmployerId
    int EmployeeId
    varchar TripUDID
    decimal Latitude
    decimal Longitude
    datetime TrackingDate
  }
  TMobileTrackingTrip {
    int MobileTrackingTripId PK
    int EmployerId
    int EmployeeId
    varchar TripUDID
    nvarchar PathJson
    bit IsComplete
  }
  TEmployee {
    int EmployeeId PK
    int Employerid
  }
  TGeoTrackingConfig ||--o{ TGeoTrackingConfig_History : "GeoTrackingConfigId (no FK declared)"
  TEmployee ||--o{ TGeoTrackingConfig : "EmployeeId (no FK declared)"
  TEmployee ||--o{ TMobileTracking : "EmployeeId (no FK declared)"
  TEmployee ||--o{ TMobileTrackingTrip : "EmployeeId (no FK declared)"
  TMobileTracking ||--o{ TMobileTrackingTrip : "TripUDID (no FK declared)"
```

## Known gaps

- Two live menus. 618 is Admin Configuration **GeoTracking** on `DashBoard_React`. 1299 is **Geo Tracking** under Mobile Management. This guide keeps the published submenu GeoTracking and includes both hosts.
- `HRM/GeoTracking/GeoTracking.aspx` is not in `HRMS.Web.csproj`. `HRMS.Shared` `GeoTrackingBLL` / `GeoTrackingDAL` (Enterprise Library, `InsertTrackingConfiguration` / `UpdateTrackingConfiguration` / `GetAllTrackingConfigurations`) are only referenced from commented code in `EmployeeRemoteLocation.aspx.cs`.
- `GeoTrackingRoutes_V2.js`, `GeoTrackingRoutes_V3.js`, `GeoTrackingDAL_V2.js`, and `GeoTrackingDAL_V3.js` duplicate the V1 surface. `routeIndex.js` mounts V1 only.
- `GeoTrackingConfigService.deleteTrackingConfig` has no caller under Mobile Management. Delete remains on `GeoTrackingConfigTable.js`.
- Inventoried `Sp_Geo_GetEmpTrackingByTripID.sql` creates `Sp_Geo_GetEmpTrackingByTripID_Opt`. Callers still execute `Sp_Geo_GetEmpTrackingByTripID`.
- `USP_GeoTrackingDistanceReport` calls `TFN_DateRangeByReportType`. That object is a synonym script under `DML/72154/` aimed at `HRM_CL_TIMEPORT`, with no function body in this repo.
- `DML/DML_GeoTracking_TabDetails_Configuration.sql` checks `TTabModuleMapping.Tabid = 552` before inserting the tab 616 module row.
- Bulk remote-location import (`uspRemoteLocationGeoTracking`, `SSIS_Temp_RemoteLocationGeoTracking`) and `SP_TGeoTrackingConfig_DeleteByEmployee` are in the database and are not called by these screens.
- On-disk folder is `DashBoard_React`; menu URL and `routeConstants.js` use `Dashboard_React`. The area folder is `GeoTRacking`.
- SystemModel-2 has no GeoTracking workflow page. TDG HRMS DB has no `llm-wiki` directory in this checkout.

## Reference

Confidence is medium. The Mobile Management and menu 618 React paths, the mounted `/api/geoTracking` and `/api/mobileManagement` routes, and the procedure names in `GeoTrackingDAL.js` and `geoTrackingTripDAL.js` were read from source. The trip-by-id script name mismatch, and the split between menu 618 and menu 1299, keep this below high.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/MobileManagement/MobileManagement.aspx`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/MobileManagement.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/MobileManagementShell.js`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/Common/menuIds.js`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/Common/apiConstants/geoTrackingEndpoints.js`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/Areas/GeoTracking/Containers/GeoTrackingHome.js`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/Areas/GeoTracking/Components/GeoTrackingConfigV2.js`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/Areas/GeoTracking/services/geoTrackingConfigService.js`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/Areas/GeoTracking/services/geoTrackingReportsService.js`
- `HRMS.Web/HRMS.Web/HRM/MobileManagement/Areas/GeoTracking/services/trackingTripService.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/GeoTracking.aspx`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/GeoTracking.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/GeoTRacking/Containers/GeoTrack.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/GeoTRacking/Components/GeoTrackingConfig.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/GeoTRacking/Components/GeoTrackingConfigTable.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/GeoTrackingRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/GeoTrackingTripRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/MobileManagementRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/GeoTrackingController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/geoTrackingTripController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/GeoTrackingDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/geoTrackingTripDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/mobileManagementDAL.js`
- `HRMS.Shared/HRMS.BusinessLayer/GeoTrackingBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/GeoTrackingDAL.cs`

### TDG HRMS DB

- `llm-wiki/domain/attendance-lifecycle.md` (Backstage mirror; DB repo folder absent)
- `llm-wiki/reference/tables/hrms.md` (`TGeoTrackingConfig`, `TGeoTrackingConfig_History`, `TMobileTracking`)
- `HRMS-DATABASE/HRMS/DDL/NewSubmenuAdditionForMobileManagement_GeoTracking_1299.sql`
- `HRMS-DATABASE/HRMS/DML/Insert Tmenu.sql` (menu 618)
- `HRMS-DATABASE/HRMS/DML/DML_GeoTracking_TabDetails_Configuration.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertTrackingConfiguration.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_InsertTrackingConfigHistory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_TrackingConfig_Delete.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_GetAllTrackingConfigurations.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAllGeoTrackingConfigHistory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Geo_GetEmpTrackLocationRports.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Geo_GetEmpTrackingByTripID.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GeoTrackingDistanceReport.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_TrackingTrip_Insert.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Geo_TrackingTrip_Get.sql`
- `HRMS-DATABASE/HRMS/TABLES/TGeoTrackingConfig.sql`
- `HRMS-DATABASE/HRMS/TABLES/TGeoTrackingConfig_History.sql`
- `HRMS-DATABASE/HRMS/TABLES/TMobileTracking.sql`
- `HRMS-DATABASE/HRMS/TABLES/TMobileTrackingTrip.sql`
