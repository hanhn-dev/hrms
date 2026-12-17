---
confidence: high
last-analyzed: 2026-12-16
menu: Customer License
submenu: Customer License Dashboard
---

# Customer License Dashboard

## Overview

A license operations user opens **Customer License → Customer License Dashboard** to see how customer subscriptions are aging and how those organisations use the product. Four insight cards sit at the top: High Expiry Risk, Expired Customers, Reactivated Customers, and Active Growth. The windows and the expiry-alert count come from values saved on the sibling screen **Dashboard Insights Configuration**; this page only reads them. Under the cards, **Customer Subscription Lifecycle** draws each active licence as a stacked bar (chart is the default) or as a grid. The page opens on **Expiry in next 3 Months**. The user can switch to **See All Customers**, or to **Customers Onboarded** and search a start-date range. Double-clicking a bar opens a licence-usage modal for that organisation (purchased count, buffer, active headcount by day). Double-clicking a day lists the employees who counted as active that day.

Further down, the same page embeds **Module Usage Analytics**. The user picks one organisation and a date range, then sees unique users, total visits, last usage, and an insight label (drop, spike, low engagement, inactive, or stable). An eye icon lists the employees behind one module. Switching to chart view pivots the same range into unique-user and total-visit charts. There is no approval step. The only write on open is an activity-log row.

`docs/SystemModels/SystemModel-2` has no workflow page for this screen. `domain/contexts/reporting.md` only notes that `ModuleUsageAnalytics.js` shows `TActivityLog.LoggedDate` in IST. License-insight tables are named in `llm-wiki/architecture/module-catalog.md` and `llm-wiki/reference/tables/hrms.md`. There is no domain lifecycle page, and `TLicence` / `TLicenceHistory` are absent from that table catalog.

## Workflow

```mermaid
flowchart TD
  Nav["Customer License menu"] --> Page["CustomerLicenseReport.aspx"]
  Page --> Log["CommonUtil.LogActivity type 456"]
  Log --> LogSP["Sp_InsertActivityLog"]
  LogSP --> Act["TActivityLog"]
  Page --> Bundle["dashboard_react bundle"]
  Bundle --> Cards["GET /api/license-insight-cards"]
  Cards --> SetList["USP_LicenseInsightSetting_List Subscription"]
  SetList --> SetTbl["TLicenseInsightSetting"]
  Cards --> CardsSP["SP_Employer_LicenseInsight_Cards"]
  CardsSP --> Lic["TLicence and TLicenceHistory"]
  Bundle --> Life["GET GetEmployerCompleteLicenseReport"]
  Life --> LifeSP["SP_Employer_LicenseDashboard"]
  LifeSP --> FnYMD["fn_DateDiff_YMD"]
  LifeSP --> LifeTbl["TEmployerDetails and TLicence"]
  LifeTbl --> Modal["Double-click bar"]
  Modal --> Detail["GET GetEmployerLicenseDetails"]
  Detail --> DetailSP["SP_Employer_LicenseDashboard_Detail"]
  Detail --> EmpList["GET GetEmployerLicenseActiveEmployeeListByDate"]
  EmpList --> EmpSP["SP_Employer_LicenseDashboard_Detail_Employees"]
  EmpSP --> FnName["Fn_GetEmployeeName"]
  Cards --> ViewDetails["View Details"]
  ViewDetails --> DetailAPI["GET /api/license-insight-detail"]
  DetailAPI --> SetList
  DetailAPI --> InsightDet["SP_Employer_LicenseInsight_Detail"]
  Bundle --> MUA["Embedded ModuleUsageAnalytics"]
  MUA --> Orgs["GET GetAllEmployers"]
  Orgs --> OrgSP["sp_GetAllEmployers"]
  MUA --> Insights["GET /api/license-module-usage-insights"]
  Insights --> InsightSP["USP_License_ModuleUsage_Insights"]
  InsightSP --> Act
  MUA --> Drill["Eye icon ReportType D"]
  Drill --> ReportSP["USP_License_ModuleUsageReport"]
  MUA --> ChartView["Chart view ReportType U and V"]
  ChartView --> ChartSP["USP_License_ModuleUsageChart"]
```

The host is WebForms. Charts and grids are Axios GETs. Activity logging uses Enterprise Library (`Database.GetStoredProcCommand`). Every other call in this feature uses the Node `mssql` driver (`.execute`).

## Request journey

Reads, plus the page-open insert into `TActivityLog`. Configuration writes live on **Dashboard Insights Configuration**.

### Open the dashboard

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as CustomerLicenseReport.aspx React
  participant App as Node Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user opens Customer License Dashboard
  User->>UI: Open CustomerLicenseReport.aspx
  UI->>App: Page_Load
  App->>SP: Sp_InsertActivityLog activity 456
  SP->>DB: Insert TActivityLog
  UI->>App: GET /api/license-insight-cards
  App->>SP: USP_LicenseInsightSetting_List RuleGroup Subscription
  SP->>DB: Read TLicenseInsightSetting
  App->>SP: SP_Employer_LicenseInsight_Cards
  SP->>DB: Aggregate TLicence and TLicenceHistory
  App->>UI: ActionResult cards
  UI->>App: GET GetEmployerCompleteLicenseReport Flag B
  App->>SP: SP_Employer_LicenseDashboard
  SP->>DB: Active TLicence rows ending within 3 months
  App->>UI: Stacked bar and grid rows
  opt View Details on a card
    User->>UI: View Details
    UI->>App: GET /api/license-insight-detail
    App->>SP: USP_LicenseInsightSetting_List RuleGroup Subscription
    SP->>DB: Read TLicenseInsightSetting
    App->>SP: SP_Employer_LicenseInsight_Detail
    SP->>DB: Return typed drill-down rows
    App->>UI: ActionResult rows and windowDays
  end
  opt Double-click a lifecycle bar
    User->>UI: Open licence usage modal
    UI->>App: GET GetEmployerLicenseDetails
    App->>SP: SP_Employer_LicenseDashboard_Detail
    SP->>DB: Daily purchased buffer and active counts
    App->>UI: Overlay bar chart
    User->>UI: Double-click one day
    UI->>App: GET GetEmployerLicenseActiveEmployeeListByDate
    App->>SP: SP_Employer_LicenseDashboard_Detail_Employees
    SP->>DB: Active employees for that day
    App->>UI: Employee grid
  end
  Note over User,DB: End - cards and Expiry in next 3 Months lifecycle shown
```

### Module usage search

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as ModuleUsageAnalytics embed
  participant App as Node Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over User,DB: Start - user picks one organisation and a date range
  User->>UI: Search
  UI->>App: GET /api/license-module-usage-insights
  App->>SP: USP_License_ModuleUsage_Insights
  SP->>DB: Classify module usage from TActivityLog
  App->>UI: Rows and summary counts
  opt Eye icon on a module row
    User->>UI: Open drill-down
    UI->>App: GET GetModuleUsageAnalyticsgridWise ReportType D
    App->>SP: USP_License_ModuleUsageReport
    SP->>DB: Per-employee visits for that module
    App->>UI: Drill-down grid
  end
  opt Chart view
    User->>UI: Switch to chart
    UI->>App: GET GetModuleUsageAnalyticschartWise ReportType U and V
    App->>SP: USP_License_ModuleUsageChart
    SP->>DB: Pivoted module counts
    App->>UI: Unique-user and total-visit charts
  end
  Note over User,DB: End - usage grid employee drill-down or chart shown
```

## Entry points

`docs/SystemModels/SystemModel-2/domain/contexts/reporting.md` does not name this menu leaf. The compiled route and MenuId 1252 both point at `CustomerLicenseReport.aspx`. `CustomerLicenseTabularReport.aspx` declares a code-behind that is not in this tree.

| Entry | Purpose |
|---|---|
| `~/HRM/DashBoard_React/CustomerLicenseReport.aspx` | Menu leaf **Customer License Dashboard** (MenuId 1252). WebForms host. Page title is "Customer License Report"; the React H1 is **Customer License Dashboard**. |
| React route `RouteConstants.CUSTOMERLICENSEREPORT_CONFIG` | Same path. Mounts `CustomerLicenseReport`, which embeds `ModuleUsageAnalytics`. |
| `~/HRM/DashBoard_React/CustomerLicenseTabularReport.aspx` | Orphan ASPX in the same folder. Not this menu leaf. |
| `~/HRM/DashBoard_React/ModuleUsageAnalytics.aspx` | Standalone host for the same React container. Not this menu leaf. The embed on this dashboard is in scope. |
| `~/HRM/DashBoard_React/ModuleWiseUsabilityReport.aspx` | Sibling route `ModuleWiseUsabilityReport`. Not this page. |
| `~/HRM/DashBoard_React/InsightConfiguration.aspx` | Sibling submenu **Dashboard Insights Configuration**. Out of scope. |

## Code → database call chain

| Entry | Method | Database |
|---|---|---|
| Page load, `CustomerLicenseReport.aspx.cs:29` | `CommonUtil.LogActivity` (`Common.cs:52`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:33`) | `Sp_InsertActivityLog`. Activity type `CustomerLicenseDashboard` = 456 (`Enums.cs:399`). |
| Mount, `CustomerLicenseReport.js:64` | `getInsightCards` → `GET_LICENSE_INSIGHT_CARDS` → `InsightCards/Controller.List:11` → `listInsightCards` (`Service.js:69`) | `USP_LicenseInsightSetting_List` with `RuleGroup` `Subscription` (`LicenseInsightSettingDAL.js:25`) then `SP_Employer_LicenseInsight_Cards` (`LicenseInsightCardsDAL.js:22`). |
| Mount / radio, `CustomerLicenseReport.js:204` | `getDetails` → `getCompleteLicenseDetails:128` → `GET_CUSTOMER_LICENSE_COMPLETE_DETAILS` → `dashboardController.GetEmployerCompleteLicenseReport:2936` → `dashBoardDAL.GetEmployerCompleteLicenseReport:4976` | `SP_Employer_LicenseDashboard`. Nested `fn_DateDiff_YMD`. Flag `A` all, `B` next 3 months (default), `C` start date between the picked range. Employer id is sent empty, so the procedure loads every employer. |
| Card View Details, `CustomerLicenseReport.js:85` | `GET_LICENSE_INSIGHT_DETAIL` → `InsightDetail/Controller.List:11` → `listInsightDetail` (`Service.js:103`) | `USP_LicenseInsightSetting_List` then `SP_Employer_LicenseInsight_Detail` (`LicenseInsightDetailDAL.js:24`). |
| Lifecycle modal, `CustomerLicenseDetailReport.js:72` | `GET_EMPLOYEE_LICENSE_DETAILS` → `GetEmployerLicenseDetails:3821` → `dashBoardDAL.GetEmployerLicenseDetails:5042` | `SP_Employer_LicenseDashboard_Detail`. |
| Modal day drill, `CustomerLicenseDetailReport.js:131` | `GET_CUSTOMER_LICENSE_ACTIVE_EMPLOYEE_LIST_BY_DATE` → `GetEmployerLicenseActiveEmployeeListByDate:3887` → `dashBoardDAL:5198` | `SP_Employer_LicenseDashboard_Detail_Employees`. Nested `Fn_GetEmployeeName`. A second identical method at `dashBoardDAL.js:5542` overrides the first in the class. |
| Module Usage org list, `ModuleUsageAnalytics.js:33` | `GET_ALL_CUSTOMER_LIST()` → `GetAllEmployers:845` → `dashBoardDAL.GetAllEmployers:885` | `sp_GetAllEmployers`. Query `superId` omitted becomes `0`. `EmployeeID` is `req.EID`, not a query parameter. |
| Module Usage grid, `ModuleUsageAnalytics.js:196` | `GET_LICENSE_MODULE_USAGE_INSIGHTS` → `ModuleUsageInsights/Controller.List:17` → `listModuleUsageInsights` (`Service.js:62`) | `USP_License_ModuleUsage_Insights` (`ModuleUsageInsightsDAL.js:22`). Thresholds are read inside the procedure from `TLicenseInsightSetting`. |
| Module Usage eye, `ModuleUsageAnalytics.js:126` | `GET_MODULE_USAGE_ANALYTICS_GRID_WISE('D',…)` → `GetModuleUsageAnalyticsgridWise:3829` → `dashBoardDAL:5062` | `USP_License_ModuleUsageReport`. Nested `Fn_GetEmployeeName` on ReportType `D`. |
| Module Usage chart, `ModuleUsageAnalyticsChart.js:30` and `:84` | `GET_MODULE_USAGE_ANALYTICS_CHART_WISE` with `U` then `V` → `GetModuleUsageAnalyticschartWise:3838` → `dashBoardDAL:5085` | `USP_License_ModuleUsageChart`. The procedure builds SQL and runs `EXECUTE(@SQL)`. |

## API endpoints

`API_URL` already ends in `/api` (`DashBoard_React/package.json` webpack env). Route constants are paths under that base. `routeIndex.js` mounts the dashboard router at `/dashBoard`. Express case-sensitive routing is off, so the client paths `/dashboard/...` and `/dashBoard/GetAllEmployers` hit the same router. License feature routers use `Authorize`. `GetEmployerLicenseDetails`, the module-usage grid and chart, and the active-employee list are registered without `Authorize` in `DashBoardRoutes.js`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/license-insight-cards` | none | Four subscription insight cards. `ActionResult` with `data.cards`. | `InsightCards/routes.js:23` |
| GET | `/api/license-insight-detail` | `insightType` string, required, one of `ExpiryRisk`, `Expired`, `Reactivated`, `Growth` | Card drill-down. `data.rows`, `data.windowDays`. Unknown type returns HTTP 200 with `code` 400. | `InsightDetail/routes.js:31`, `Controller.js:16` |
| GET | `/api/dashBoard/GetEmployerCompleteLicenseReport` | `Flag` `A`/`B`/`C` (UI always sends one); `EmployerID`, `FromDate`, `ToDate` optional (empty on A and B) | Lifecycle chart and grid. Default open uses `Flag=B`. | `DashBoardRoutes.js:264`, `apiURLConstants.js:445` |
| GET | `/api/dashBoard/GetEmployerLicenseDetails` | `EmployerID`; `FromDate` and `ToDate` optional (empty on first open of the modal) | Per-day purchased, buffer, and active counts. | `DashBoardRoutes.js:391` |
| GET | `/api/dashBoard/GetEmployerLicenseActiveEmployeeListByDate` | `employerId` int, `date` date | Active employees for one report day. | `DashBoardRoutes.js:394` |
| GET | `/api/dashBoard/GetAllEmployers` | `superId` optional query (omitted → 0). `EmployeeID` taken from the token as `req.EID` | Organisation tree. The synthetic "All" node is disabled; the picker is single-select. | `DashBoardRoutes.js:64`, `ModuleUsageAnalytics.js:59` |
| GET | `/api/license-module-usage-insights` | `fromDate` date required `YYYY-MM-DD`; `toDate` date required, must not precede `fromDate`; `employerIds` required comma-separated numeric ids | Module usage grid plus insight counts. | `ModuleUsageInsights/routes.js:35`, `Controller.js:17` |
| GET | `/api/dashBoard/GetModuleUsageAnalyticsgridWise` | `ReportType` (UI sends `D`); `FromDate`; `ToDate`; `EmployerIDs`; `Module` (empty becomes null) | Employee drill-down for one module. | `DashBoardRoutes.js:392` |
| GET | `/api/dashBoard/GetModuleUsageAnalyticschartWise` | `ReportType` `U` (unique users) or `V` (total visits); `FromDate`; `ToDate`; `EmployerIDs` | Module usage chart. Loaded only when the embed is in chart view and an organisation plus dates are set. | `DashBoardRoutes.js:393`, `ModuleUsageAnalyticsChart.js:24` |

## Stored procedures & tables involved

`SP_Employer_LicenseInsight_Cards` and `SP_Employer_LicenseInsight_Detail` read `TLicenseInsightSetting` for window fallbacks. Node service comments still name `TLicenseInsightConfig`; that name does not appear in these procedure scripts. The services also pass the saved Subscription values in, so the cards and the drill-down share the same windows.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-access insert. Also reads `TRoles`, `TUsers`, `TUserEmployee` for the role name. | `llm-wiki/reference/tables/hrms.md` (`TActivityLog`) |
| `USP_LicenseInsightSetting_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LicenseInsightSetting_List.sql` | Saved windows and thresholds. Called with `RuleGroup` `Subscription`. | `llm-wiki/reference/tables/hrms.md` (`TLicenseInsightSetting`) |
| `SP_Employer_LicenseInsight_Cards` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseInsight_Cards.sql` | Four card metrics from `TLicence`, `TLicenceHistory`, `TEmployerDetails`, and `TLicenseInsightSetting`. | `llm-wiki/architecture/module-catalog.md` |
| `SP_Employer_LicenseInsight_Detail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseInsight_Detail.sql` | Per-card customer rows. Same tables as the cards procedure. | `llm-wiki/architecture/module-catalog.md` |
| `SP_Employer_LicenseDashboard` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseDashboard.sql` | Lifecycle series. Flag `B` keeps active licences whose `EndPeriod` falls from today through today plus 3 months. | — (`TLicence` not catalogued) |
| `fn_DateDiff_YMD` | `HRMS-DATABASE/HRMS/FUNCTIONS/fn_DateDiff_YMD.sql` | Passed, remaining, and expired duration text. The React grid reformats that string to `1Y 2M 15D`. | — |
| `SP_Employer_LicenseDashboard_Detail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseDashboard_Detail.sql` | Daily purchased, buffer, and active counts from `TLicence`, `TEmployee`, `TEmployeeInfo`, `TEmployerDetails`. | — |
| `SP_Employer_LicenseDashboard_Detail_Employees` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseDashboard_Detail_Employees.sql` | Active employee list for one day. | — |
| `Fn_GetEmployeeName` | `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName.sql` | Display name on employee grids. | — |
| `sp_GetAllEmployers` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetAllEmployers.sql` | Licensed active employers for the picker (`TEmployerDetails`, `TLicence`, `TEmployee`). | `llm-wiki/reference/tables/hrms.md` (`TEmployerDetails`) |
| `USP_License_ModuleUsage_Insights` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_License_ModuleUsage_Insights.sql` | Module usage plus insight codes from `TActivityLog`, `TActivityLogTypes`, `TEmployeeInfo`, `TEmployerDetails`, `TLicenseInsightSetting`. | `llm-wiki/reference/tables/hrms.md` |
| `USP_License_ModuleUsageReport` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_License_ModuleUsageReport.sql` | Summary (`S`) or employee-level (`D`) usage. This page calls `D` only. | `llm-wiki/reference/tables/hrms.md` (`TActivityLog`) |
| `USP_License_ModuleUsageChart` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_License_ModuleUsageChart.sql` | Pivoted module chart via dynamic SQL. | `llm-wiki/reference/tables/hrms.md` (`TActivityLog`) |
| `TLicence`, `TLicenceHistory` | No `TABLES/` script. Column adds only in `HRMS-DATABASE/HRMS/DDL/TLicence_119819.sql` | Subscription periods and history snapshots. | Missing from `llm-wiki/reference/tables/hrms.md` |
| `TLicenseInsightSetting` | `HRMS-DATABASE/HRMS/TABLES/TLicenseInsightSetting.sql` | Configurable rule values. Primary key and unique `SettingKey`. No foreign key. | `llm-wiki/reference/tables/hrms.md` |
| `TEmployerDetails`, `TEmployee`, `TEmployeeInfo`, `TActivityLog`, `TActivityLogTypes`, `TTitle`, `TorgHierarchyDetails` | matching `TABLES/` scripts | Org, headcount, and activity joins. | catalogued in `llm-wiki/reference/tables/hrms.md` where a row exists |

Notification generators (`USP_LicenseInsight_GenerateExpiry`, `USP_LicenseInsight_GenerateUsage`, `USP_LicenseInsight_GenerateGrowth`, `USP_LicenseInsight_Run`, `USP_LicenseInsight_Dispatch`) and `TLicenseInsight` / `TLicenseInsightNotification` are the scheduler job path. This page does not call them. `HRMS.LicenseAPI` and `TCustomerLicensedUserDetails` are a separate licence-user product and are not on this call chain.

## Table relationships

No domain page supplies an `erDiagram` for these tables. Declared foreign keys below are taken from `CREATE TABLE` scripts. `TLicence` and `TLicenceHistory` have no create script in this tree, so their links are unlabeled joins the procedures use.

```mermaid
erDiagram
  TEmployerDetails ||--o{ TLicence : "EmployerID no FK declared"
  TLicence ||--o{ TLicenceHistory : "LicenceID no FK declared"
  TEmployeeInfo }o--|| TEmployee : "EmployeeId"
  TEmployeeInfo }o--|| TEmployerDetails : "EmployerID"
  TEmployeeInfo }o--|| TTitle : "Title"
  TEmployeeInfo }o--o| TorgHierarchyDetails : "BusinessUnitId no FK declared"
  TActivityLog }o--o| TActivityLogTypes : "ActivityTypeId no FK declared"
  TActivityLog }o--o| TEmployeeInfo : "EmployeeId no FK declared"
  TLicenseInsightSetting {
    int SettingID PK
    varchar SettingKey UK
  }
```

`TEmployeeInfo` declares foreign keys to `TEmployee`, `TEmployerDetails` (`FK_TEmployeeInfo_Employerid`), and `TTitle`. `TActivityLog` declares none. `TLicenseInsightSetting` declares a primary key and a unique key only.

## Known gaps

- **No SystemModel-2 workflow** for Customer License Dashboard. `domain/contexts/reporting.md` only records the IST display of `LoggedDate` on `ModuleUsageAnalytics.js`.
- **`TLicence` / `TLicenceHistory` have no `CREATE TABLE` script and no catalog row** in `llm-wiki/reference/tables/hrms.md`. The repo only alters extra contact columns (`DDL/TLicence_119819.sql`).
- **`CustomerLicenseTabularReport.aspx`** points at a code-behind that is not in this checkout and is not MenuId 1252.
- **`dashBoardDAL.js` defines `GetEmployerLicenseActiveEmployeeListByDate` twice** (`5198` and `5542`). The bodies match. The later definition is the one the class keeps.
- **`SP_Employer_LicenseDashboard_Detail_Employees`** selects `@RootEmployerId` and then filters `ED.RootEmployerID = @EmployerID`. The selected root id is unused. A non-root employer id returns no rows.
- **Flag C empty dates** toast "Please select organization" (`CustomerLicenseReport.js:220`) even though the check is on the date strings.
- **Several `/dashBoard` licence GETs omit `Authorize`** (`GetEmployerLicenseDetails`, module-usage grid, module-usage chart, active-employee list).
- **`USP_License_ModuleUsageChart` concatenates module names into dynamic SQL** and runs `EXECUTE(@SQL)`.
- **Service comments still say `TLicenseInsightConfig`.** The live procedures and `USP_LicenseInsightSetting_List` read `TLicenseInsightSetting`.
- **Insight Configuration saves and the licence-insight notification job** are not this page.
- **`HRMS.License` / `TCustomerLicensedUserDetails`** is a different licence-user API. It is not called from `CustomerLicenseReport`.
- **TDG HRMS DB has no `llm-wiki/` tree in this checkout.** Wiki citations were read from the Backstage mirror `apps/backstage/content/llm-wiki/`.

## Reference

Confidence is **high** for the React host, the Core API `Features/License` and `dashBoardDAL` paths, and the procedure and function scripts listed above. Foreign keys are only those declared on table scripts. Subscription tables have no create script in-repo.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/CustomerLicenseReport.aspx`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/CustomerLicenseReport.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/CustomerLicenseTabularReport.aspx`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerLicenseReport/Container/CustomerLicenseReport.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerLicenseReport/Components/CustomerLicenseDetailReport.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerLicenseReport/Components/AiInsightCards.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerLicenseReport/Container/ModuleUsageAnalytics.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerLicenseReport/Components/ModuleUsageAnalyticsChart.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/License/InsightCards/`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/License/InsightDetail/`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/License/ModuleUsageInsights/`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/License/InsightSetting/LicenseInsightSettingDAL.js`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/ActivityLog/ActivityLog.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `docs/SystemModels/SystemModel-2/domain/contexts/reporting.md`

### TDG HRMS DB

- `llm-wiki/architecture/module-catalog.md` (License insights bullet; read from the Backstage mirror)
- `llm-wiki/reference/tables/hrms.md` (`TLicenseInsightSetting`, `TLicenseInsight`, `TActivityLog`)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseDashboard.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseDashboard_Detail.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseDashboard_Detail_Employees.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseInsight_Cards.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Employer_LicenseInsight_Detail.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LicenseInsightSetting_List.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_License_ModuleUsage_Insights.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_License_ModuleUsageReport.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_License_ModuleUsageChart.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetAllEmployers.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/fn_DateDiff_YMD.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName.sql`
- `HRMS-DATABASE/HRMS/TABLES/TLicenseInsightSetting.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeInfo.sql`
- `HRMS-DATABASE/HRMS/TABLES/TActivityLog.sql`
- `HRMS-DATABASE/HRMS/DDL/TLicence_119819.sql`
- `HRMS-DATABASE/HRMS/DML/74266_DML_QA.sql`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql`
