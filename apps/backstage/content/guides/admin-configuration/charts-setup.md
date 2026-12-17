---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Charts Setup
---

# Charts Setup

## Overview

An HR administrator decides which dashboard charts a role or one employee may see. They open **Admin Configuration → Charts Setup**. The menu row is value `613` under Admin Configuration (`Tmenudetails DML.sql`). The host page is `~/HRM/DashBoard_React/SetupCharts.aspx` (page title **Setup Charts**). The React route is `/HRM/Dashboard_React/SetupCharts.aspx`. The shell title and breadcrumb are **Charts Setup**. The only live tab is **Charts Permissions**, split into **Role Wise** and **Employee Wise**. The Charts Configuration tab in the same file is commented out.

On Role Wise the administrator picks an organisation, a module, one or more charts, one role, and one or more dashboards (**Show Chart on**), then Submit or Update. The grid lists permission rows that have a role. Edit loads that row back into the form. Delete asks "Are you sure want to delete this activity?" and soft-deletes the ids on the row.

On Employee Wise they pick an organisation, a module, one employee, charts, and dashboards. Choosing the employee also loads that person's role so the chart list can drop charts already granted to the role. The grid lists rows that have a user id. Submit uses the same save API. The posted role list on this tab is empty, because the form has no role control.

There is no approval step. A successful submit reloads the grid and shows "Records Inserted Successfully." or "Records Updated Successfully." The toast follows the local edit flag. It does not read the procedure's `ErrorMessage`.

SystemModel-2 has no workflow or context page for this screen. Table catalog lines for `TChartPermissions`, `TCharts`, `TChartDashboards`, and `TRChartModules` are in `llm-wiki/reference/tables/hrms.md`. That catalog describes `TChartPermissions` as role access and lists no related tables. There is no domain `erDiagram` for these objects. `TDG HRMS DB` has no `llm-wiki` tree; the catalog text was read from the Backstage mirror of that path.

**Who's involved:**

- **HR administrator** — creates, updates, and soft-deletes chart permissions for organisations returned for their login.
- **Employee or role holder** — does not use this screen. The rows stored here are the permission list for charts and dashboards.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Charts Setup"] --> Aspx["SetupCharts.aspx"]
  Aspx --> Log["Sp_InsertActivityLog type 344"]
  Aspx --> React["SetupChartsSettings"]
  React --> Perm["Charts Permissions"]
  Perm --> Role["Role Wise"]
  Perm --> Emp["Employee Wise"]
  Role --> Lookups["Employers roles modules charts dashboards"]
  Emp --> EmpLook["Employers modules charts dashboards employees"]
  EmpLook --> RoleOfEmp["SP_GetRoleByEmployeeId"]
  Lookups --> Grid["SP_Get_ChartPermissions"]
  EmpLook --> Grid
  Role --> Save["POST SaveUpdateSetupChartDetails"]
  Emp --> Save
  Save --> Ins["SP_InsUpd_ChartPermissions"]
  Ins --> Rows["Insert TChartPermissions"]
  Role --> Del["POST DeleteChartPermissionRecord"]
  Emp --> Del
  Del --> Soft["SP_Delete_ChartPermissions IsDeleted 1"]
```

Role Wise keeps grid rows whose `RoleIds` is not null. Employee Wise keeps rows whose `UserIds` is not null. Client checks reject a blank organisation, module, chart, dashboard, or the tab's person field (role or employee). They also reject a duplicate combination inside the draft rows, a combination already on the grid, and a second row for the same module plus role (Role Wise) or module plus employee (Employee Wise). Save posts one TVP row per draft line. Chart ids and dashboard ids are comma-separated. Role Wise sends one role id and an empty user id. Employee Wise sends one user id and an empty role id. The procedure splits those lists and inserts combinations that are not already active for the same employer, module, chart, role, and user.

## Request journey

### HR administrator — save chart permissions

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as SetupCharts
  participant API as dashBoard API
  participant SP as SP_InsUpd_ChartPermissions
  participant DB as Database

  Note over Admin,DB: Start - administrator submits chart permissions
  alt Role Wise
    Admin->>UI: Submit organisation module charts role dashboards
    UI->>API: POST SaveUpdateSetupChartDetails with one RoleId and empty UserId
  else Employee Wise
    Admin->>UI: Submit organisation module employee charts dashboards
    UI->>API: POST SaveUpdateSetupChartDetails with one UserId and empty RoleId
  end
  API->>SP: udt_tChartPermissions and CreatedBy
  SP->>DB: insert TChartPermissions rows that are not already active
  Note over Admin,DB: End - grid reloads and the success toast is shown
```

Delete is a separate request. The confirm dialog posts `DeleteChartPermissionRecord` with `EmployerId`, `ModuleId`, `UpdatedBy`, and `ChartPermissionsIds`. `SP_Delete_ChartPermissions` sets `IsDeleted = 1` on those ids. The grid then reloads.

Opening the page is a lookup, not a second request type. `Page_Load` writes activity type `SetupCharts` (344). The React tab then loads employers, modules, charts, dashboards, and the permission grid.

## Entry points

SystemModel-2 does not name this page. The compiled React route in `Areas/routes.js` mounts `SetupChartsSettings` on `RouteConstants.SETUP_CHARTS`. `DashBoardRoutes_V2.js` and `DashBoardRoutes_V3.js` repeat some of the same HTTP paths. `routeIndex.js` mounts `DashBoardRoutes.js` at `/dashBoard`. The controller constructs `dashBoardDAL.js`, not the V2 or V3 DAL files.

| UI page / route | Purpose |
|---|---|
| `HRM/DashBoard_React/SetupCharts.aspx` | WebForms host. Session user is written into the page. URL `~/HRM/DashBoard_React/SetupCharts.aspx` |
| `Areas/routes.js` (`SETUP_CHARTS`) | React Router path to `SetupChartsSettings` |
| `Areas/SetupCharts/SetupChartsSettings.js` | Shell. Breadcrumb Home → Admin Configuration → Charts Setup. Tab **Charts Permissions** |
| `Areas/SetupCharts/SetupCharts.js` | **Role Wise** and **Employee Wise** tabs |
| `Areas/SetupCharts/SetupChartsRoleBased.js` | Role Wise form, grid, save, delete |
| `Areas/SetupCharts/SetupChartsEmployee.js` | Employee Wise form, grid, save, delete |

The aspx has no `WebMethod`. Save, delete, and lookups are Core API calls under `/dashBoard`.

## Code → database call chain

| Entry | Method | Stored procedure |
|---|---|---|
| Page open | `Page_Load` (`SetupCharts.aspx.cs:29`) → `CommonUtil.LogActivity` (`Common.cs:52`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:36`) | `Sp_InsertActivityLog` |
| Organisation list and employer-id CSV | `populateOrganization` / `getChartPermissionsGridDataEmployerIds` (`SetupChartsRoleBased.js:149`, `:163`; Employee Wise `:181`, `:162`) → `GetGlobalAccessEmployerList` (`dashBoardDAL.js:827`) | `SP_GetGlobalAccessEmployerList` |
| Role dropdown | `populateRoles` (`SetupChartsRoleBased.js:182`; Employee Wise `:200`) → `GetAllRoles` (`dashBoardDAL.js:3195`) | `Sp_TR_GetAllRoles` (HRMS synonym to Training) |
| Module dropdown | `getModuleList` (`SetupChartsRoleBased.js:246`; Employee Wise `:264`) → `GetChartModuleList` (`dashBoardDAL.js:3208`) | `uspGetEmployerModule` |
| Chart name dropdown | `populateChartNames` (`SetupChartsRoleBased.js:226`; Employee Wise `:243`) → `GetChartNameList` (`dashBoardDAL.js:3222`) | `uspGetCharts` |
| Show Chart on | `getChartOnDropdownList` (`SetupChartsRoleBased.js:265`; Employee Wise `:283`) → `GetDashboardList` (`dashBoardDAL.js:3235`) | `uspGetChartDashboards` |
| Employee dropdown | `getEmployeeList` (`SetupChartsRoleBased.js:200`; Employee Wise `:218`) → `GetEmployeeListByOrgSetupCharts` (`dashBoardDAL.js:3998`) | `Sp_employeeListByEmployerId` |
| Employee role (Employee Wise) | `getEmpRoles` (`SetupChartsEmployee.js:408`) → `GetRoleDetails` (`dashBoardDAL.js:4768`) | `SP_GetRoleByEmployeeId` |
| Permission grid | `getChartPermissionsGridData` (`SetupChartsRoleBased.js:280`; Employee Wise `:298`) → `GetChartPermissionsGridData` (`dashBoardDAL.js:3293`) | `SP_Get_ChartPermissions` |
| Submit / Update | `saveUpdateSetupChartDetails` (`SetupChartsRoleBased.js:386`; Employee Wise `:513`) → `SaveUpdateSetupChartDetails` (`dashBoardDAL.js:3246`) | `SP_InsUpd_ChartPermissions` |
| Delete | `deleteChartPermissionRecord` (`SetupChartsRoleBased.js:530`; Employee Wise `:663`) → `DeleteChartPermissionRecord` (`dashBoardDAL.js:3307`) | `SP_Delete_ChartPermissions` |

Role Wise calls `getEmployeeList` only while editing a grid row. The Role Wise form does not show an employee field. Employee Wise calls `populateRoles` while editing. The Employee Wise form does not show a role field. `getEmpRoles` stores the role id in a local variable used to filter chart names. That role id is not the `RoleId` posted on save.

## API endpoints

This page does not post form fields back to WebForms. Lookups and mutations are Core API calls from the React bundle. Handlers live on the legacy `dashboardController.js`. They return HTTP 200 and the recordset JSON. They do not use the newer `ActionResult` envelope.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/dashBoard/GetGlobalAccessEmployerList` | Client query `employeeId`. The handler ignores that query and passes `req.EID` | Employers the signed-in user may administer | Client constant (`apiURLConstants.js:116`). Route `getGlobalAccessEmployerList` (`DashBoardRoutes.js:61`, `Authorize`). Controller `dashboardController.js:807` |
| `GET` | `/dashBoard/GetAllRoles` | query `employerId` | Role dropdown | `DashBoardRoutes.js:169`, `dashboardController.js:2194` |
| `GET` | `/dashBoard/GetChartModuleList` | query `employerId` | Modules that have charts enabled for the root employer | `DashBoardRoutes.js:170`, `dashboardController.js:2203` |
| `GET` | `/dashBoard/GetChartNameList` | query `employerId`, `moduleId` | Charts mapped to the module | `DashBoardRoutes.js:171`, `dashboardController.js:2213` |
| `GET` | `/dashBoard/GetDashboardList` | none | Active **Show Chart on** values | `DashBoardRoutes.js:172`, `dashboardController.js:2223` |
| `GET` | `/dashBoard/GetChartPermissionsGridData` | query `employerId`, `moduleId`, `employerIDs`. Route middleware is `guards` | Permission grid. The screen sends `moduleId` 0 and the employer id CSV | `DashBoardRoutes.js:174`, `dashboardController.js:2242` |
| `POST` | `/dashBoard/SaveUpdateSetupChartDetails` | body `setupDetails[]` (`EmployerId`, `ModuleId`, `ChartId`, `RoleId`, `Dashboard`, `UserId`, `isGlobalAccess`, `ChartPermissionId`), `createdBy` | Insert combinations. A new row sends `ChartPermissionId` 0. Edit sends the grid's id list | `DashBoardRoutes.js:173`, `dashboardController.js:2233`. TVP built in `createChartDetailsTable` (`dashBoardDAL.js:3265`) |
| `POST` | `/dashBoard/DeleteChartPermissionRecord` | body `EmployerId`, `ModuleId`, `UpdatedBy`, `ChartPermissionsIds` | Soft-delete the selected ids | `DashBoardRoutes.js:175`, `dashboardController.js:2252` |
| `GET` | `/dashBoard/GetEmployeeListByOrgSetupCharts` | query `EmployerId`. `Authorize` | Active employees for the organisation | `DashBoardRoutes.js:241`, `dashboardController.js:2693` |
| `GET` | `/dashBoard/GetRoleDetails` | query `employeeId`. `Authorize`. The same path is registered again at `DashBoardRoutes.js:385` | Role of the selected employee, used to filter chart names | `DashBoardRoutes.js:311`, `dashboardController.js:3634` |

`GetChartTypeList`, `GetChartConfigData`, and the chart-configuration routes sit on the same router. The Charts Permissions UI does not call them.

## Stored procedures & tables involved

`SP_Get_ChartPermissions` is the grid reader. A search of `HRMS-DATABASE` for `TChartPermissions` / `tChartPermissions` finds that reader, `SP_InsUpd_ChartPermissions`, `SP_Delete_ChartPermissions`, and a data-retention script. No other procedure in that tree selects the permission rows for a dashboard render.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-open activity log, type 344 | — |
| `SP_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Organisation list from `tUsers`, `TUserEmployee`, `temployerdetails` | `llm-wiki/reference/tables/hrms.md` |
| `Sp_TR_GetAllRoles` | `HRMS-DATABASE/HRMS/SYNONYMS/Sp_TR_GetAllRoles.sql` → `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetAllRoles.sql` | Active or default roles for the employer from Training `TRoles` | — |
| `uspGetEmployerModule` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/uspGetEmployerModule.sql` | Chart-enabled modules for the root employer | `llm-wiki/reference/tables/hrms.md` |
| `uspGetCharts` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/uspGetCharts.sql` | Active charts for a module via `TRChartModules` and `TCharts` | `llm-wiki/reference/tables/hrms.md` |
| `uspGetChartDashboards` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/uspGetChartDashboards.sql` | Active rows in `TChartDashboards` | `llm-wiki/reference/tables/hrms.md` |
| `Sp_employeeListByEmployerId` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_employeeListByEmployerId.sql` | Active employees for one employer | — |
| `SP_GetRoleByEmployeeId` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetRoleByEmployeeId.sql` | Role through `TUserEmployee`, `TUsers`, `TRoles` | — |
| `SP_Get_ChartPermissions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_ChartPermissions.sql` | Permission grid. Non-deleted rows, optional module and employer-id filters | `llm-wiki/reference/tables/hrms.md` |
| `SP_InsUpd_ChartPermissions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsUpd_ChartPermissions.sql` | Split the TVP lists and insert `TChartPermissions` | `llm-wiki/reference/tables/hrms.md` |
| `SP_Delete_ChartPermissions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Delete_ChartPermissions.sql` | Set `IsDeleted = 1` for the id list | `llm-wiki/reference/tables/hrms.md` |
| `Sp_OpenEncryptionKeys` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_OpenEncryptionKeys.sql` | Nested from the dashboard list and the employee list | — |
| `SP_CloseEncryptionKey` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_CloseEncryptionKey.sql` | Nested close after the dashboard list | — |
| `Fn_GetEmployeeName` | `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName.sql` | Employee display name on the grid and the employee list | — |
| `udt_tChartPermissions` | `HRMS-DATABASE/HRMS/UDT/udt_tChartPermissions.sql` | Save payload. `ChartId`, `RoleId`, `DashboardId`, and `UserId` are varchar lists | — |

Primary tables: `TChartPermissions`, `TCharts`, `TChartDashboards`, `TRChartModules`, `THrmsModules`, `TEmployerModule`, `TEmployerDetails`, `TRoles`, `TEmployee`, `TEmployeeInfo`, `TORGChart`, `TUsers`, `TUserEmployee`.

`uspGetEmployerModule` keeps modules `18, 1, 12, 9, 8, 10, 7, 13, 17, 20` when the root employer's `TEmployerModule` row is active. `uspGetCharts` filters `TRChartModules.ModuleId` and active flags. It accepts `@pEmployerId` and does not use it. `SP_Get_ChartPermissions` turns `RoleId` 0 and `UserId` 0 into nulls, so the two tabs can split one result set. Chart names are grouped by user when `RoleId` is 0, and by role otherwise. The dashboard-name list in that procedure is scoped to employer and module, not to the role or the user.

## Table relationships

`TABLES/TChartPermissions.sql` declares a clustered primary key on `ChartPermissionId` and no foreign keys. `UserId` is added by `DDL/72267_Alter_statement_for_TChartPermissions.sql`. `TCharts`, `TChartDashboards`, `TRChartModules`, `THrmsModules`, `TEmployerModule`, and `TRoles` also declare no foreign key to one another. `llm-wiki/reference/tables/hrms.md` lists no related tables for the chart objects. The procedure joins are on `ChartId`, `ModuleId`, `DashboardId` / `ChartDashboardId`, `RoleId`, `EmployerId`, `HrmsModuleID`, and `UserId`. Those joins are not declared constraints.

```mermaid
erDiagram
  TChartPermissions {
    int ChartPermissionId PK
    int EmployerId "no FK declared"
    int ModuleId "no FK declared"
    int ChartId "no FK declared"
    int RoleId "no FK declared"
    int DashboardId "no FK declared"
    int UserId "no FK declared"
    bit IsDeleted
    int ChartPermissionGroupingId
  }
  TCharts {
    int ChartId PK
    varchar ChartName
    bit IsActive
  }
  TChartDashboards {
    int ChartDashboardId PK
    varchar DashboardName
    bit IsActive
  }
  TRChartModules {
    int ChartModuleId PK
    int ChartId "no FK declared"
    int ModuleId "no FK declared"
    bit IsActive
  }
  THrmsModules {
    int ModuleId PK
    nvarchar ModuleName
  }
  TEmployerModule {
    int EmployerModuleID PK
    int HrmsModuleID "no FK declared"
    int EmployerId "no FK declared"
  }
  TRoles {
    int RoleID PK
    varchar RoleName
    int Employerid "no FK declared"
  }
```

## Known gaps

- The client calls `/dashBoard/GetGlobalAccessEmployerList`. `DashBoardRoutes.js` registers `getGlobalAccessEmployerList`. The handler uses `req.EID` and ignores the `employeeId` query (comment on `dashboardController.js:809`, PBI 169409).
- Role Wise posts `UserId` as `""` because `employees` stays `0` and the empty list is stringified. Employee Wise posts `RoleId` as `""` because that form never sets `role`. `SP_InsUpd_ChartPermissions` inner-joins the chart, role, dashboard, and user splits, and those split targets are `INT`. An empty CSV can fail the int conversion or insert no rows. This guide did not execute the procedure.
- `IF EXISTS (SELECT COUNT(1) FROM TChartPermissions WHERE ...)` is true whenever the `COUNT` returns a row, which it always does. `@IsUpdate` is therefore set on every call, including a new row whose `ChartPermissionId` is `0`. The `DELETE` still only removes ids present in that list. The SQL message is "Record Updated Successfully" when an identity is generated. The React toast does not read that message.
- The delete-then-insert path has no SQL transaction.
- `TABLES/TChartPermissions.sql` omits `UserId`. The column is added in `DDL/72267_Alter_statement_for_TChartPermissions.sql`.
- `uspGetCharts` accepts `@pEmployerId` and does not filter on it.
- `uspGetEmployerModule.sql` starts with `USE [HRM-CL-Prod]` and a fixed module-id list.
- Dashboard names on the grid are concatenated for the whole employer and module. Chart names are concatenated per role or per user.
- `GetRoleDetails` is registered twice on `DashBoardRoutes.js` (`:311` and `:385`). `GET_EMPLOYEE_LIST_BY_ORG_Setup_Charts` is declared twice in `apiURLConstants.js` (`:406` and `:421`) with the same URL.
- Charts Configuration UI and `GetChartTypeList` / `GetChartConfigData` are in the codebase and are not wired on this screen.
- No other `HRMS-DATABASE` procedure was found that reads `TChartPermissions` to decide which chart a dashboard renders.
- `DashBoardRoutes_V2.js`, `DashBoardRoutes_V3.js`, `dashBoardDAL_V2.js`, and `dashBoardDAL_V3.js` contain the same chart methods. They are not the `/dashBoard` mount.
- SystemModel-2 does not name `SetupCharts.aspx`.
- The visible forms do not edit `globalAccess`. Save still sends `isGlobalAccess` from that field, which stays false unless edit code sets it.

## Reference

Confidence is high for the live path: `SetupCharts.aspx` → `SetupChartsSettings` → Role Wise / Employee Wise → `DashBoardRoutes.js` → `dashBoardDAL.js` → the chart permission procedures. The empty-CSV insert result was read from the SQL text and was not executed.

### SourceCode

- `docs/SystemModels/SystemModel-2/` was searched. No workflow or context page covers Charts Setup or `TChartPermissions`.
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/SetupCharts.aspx`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/SetupCharts.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/SetupCharts/SetupChartsSettings.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/SetupCharts/SetupCharts.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/SetupCharts/SetupChartsRoleBased.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/SetupCharts/SetupChartsEmployee.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/routeConstants.js`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`SetupCharts = 344`)
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (`TChartPermissions`, `TCharts`, `TChartDashboards`, `TRChartModules`). No domain page covers these tables. The DB repo has no `llm-wiki` folder; the catalog was read from the Backstage mirror.
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (Admin Configuration, Charts Setup value 613)
- `HRMS-DATABASE/HRMS/TABLES/TChartPermissions.sql`
- `HRMS-DATABASE/HRMS/TABLES/TCharts.sql`
- `HRMS-DATABASE/HRMS/TABLES/TChartDashboards.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRChartModules.sql`
- `HRMS-DATABASE/HRMS/TABLES/THrmsModules.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployerModule.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRoles.sql`
- `HRMS-DATABASE/HRMS/DDL/72267_Alter_statement_for_TChartPermissions.sql`
- `HRMS-DATABASE/HRMS/UDT/udt_tChartPermissions.sql`
- `HRMS-DATABASE/HRMS/SYNONYMS/Sp_TR_GetAllRoles.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsUpd_ChartPermissions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Delete_ChartPermissions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Get_ChartPermissions.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/uspGetCharts.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/uspGetChartDashboards.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/uspGetEmployerModule.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_employeeListByEmployerId.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetRoleByEmployeeId.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetAllRoles.sql`
