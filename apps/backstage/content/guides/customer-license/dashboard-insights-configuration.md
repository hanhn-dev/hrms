---
confidence: high
last-analyzed: 2026-12-16
menu: Customer License
submenu: Dashboard Insights Configuration
---

# Dashboard Insights Configuration

## Overview

An administrator opens **Customer License → Dashboard Insights Configuration** to tune the eight thresholds that decide when the Customer License dashboard raises an AI insight. Usage rules cover a drop, a spike, low unique-user counts, and days with no activity. Subscription rules cover the expiry window, how many customers must sit in that window, how long after expiry a return counts as a reactivation, and how far back growth is compared. The left-nav item is menu id 1345 and opens `~/HRM/DashBoard_React/InsightConfiguration.aspx`.

The WebForms page records the visit, copies the signed-in user into hidden fields, and loads the React bundle. The form has two tabs, **Usage Rules** and **Subscription Rules**, taken from `RuleGroup` on `TLicenseInsightSetting`. One `GET` loads both tabs. Switching tabs does not call the API again. Save posts only the tab on screen. Reset asks for confirmation, then puts that tab’s fields back to each rule’s `DefaultValue` in the browser. Nothing is written until Save.

A non-administrator can open the page and read the rules. The inputs, Save, and Reset stay disabled, and `POST` is refused again on the server. A Super Admin token (`EID = -1`) skips the server role lookup.

SystemModel-2 has no page for this screen. The table catalog line is `llm-wiki/reference/tables/hrms.md` (`TLicenseInsightSetting`). The module slice is `llm-wiki/architecture/module-catalog.md` (License insights). Neither page has an ER diagram, so the diagram below is taken from the table script.

## Workflow

```mermaid
flowchart TD
  Nav["Customer License to Dashboard Insights Configuration"] --> Page["InsightConfiguration.aspx Page_Load"]
  Page --> Audit["Sp_InsertActivityLog writes TActivityLog type 477"]
  Page --> React["InsightConfiguration.js"]
  React --> Load["GET /api/license-insight-setting"]
  Load --> ListSp["USP_LicenseInsightSetting_List"]
  ListSp --> Rows["TLicenseInsightSetting both tabs"]
  Rows --> Tabs["Usage Rules and Subscription Rules"]
  Tabs --> Edit{"Administrator edits the active tab"}
  Edit --> Reset["Confirm then restore DefaultValue in the form"]
  Edit --> Save["POST /api/license-insight-setting"]
  Save --> AdminGate{"requireAdminRole"}
  AdminGate -->|refused| Refuse["ActionResult code 403"]
  AdminGate -->|allowed| SaveSp["USP_LicenseInsightSetting_SaveUpdate"]
  SaveSp --> Validate["Unknown key, range, and whole-number checks"]
  Validate --> Update["Update changed TLicenseInsightSetting rows"]
  Update --> Nested["Nested List result is discarded"]
  Save --> Refetch["UI GET again after success"]
```

`InsightRulesTab.validateRuleValue` checks required, numeric, whole-number when `decimalPlaces` is 0, and min/max before the post. The procedure raises `RAISERROR` for an unknown key, a value outside that rule’s bounds, and a fractional value on a non-Percent rule. Unchanged rows keep their previous `UpdatedBy` and `UpdatedWhen`.

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin as Administrator
  participant UI as InsightConfiguration.js
  participant API as Core API
  participant Save as USP_LicenseInsightSetting_SaveUpdate
  participant List as USP_LicenseInsightSetting_List
  participant DB as Database

  Note over Admin,DB: Start - administrator saves the active tab
  Admin->>UI: Save the active tab after client checks
  UI->>API: POST /api/license-insight-setting
  alt caller is not an Administrator
    API-->>UI: ActionResult code 403
    Note over Admin,DB: End - no setting row changes
  else caller is Administrator or Super Admin
    API->>Save: TVP UDT_LicenseInsightSetting and UpdatedBy
    Save->>DB: update changed TLicenseInsightSetting rows
    Save->>List: EXEC after the update
    List->>DB: read TLicenseInsightSetting
    API-->>UI: success message without the list payload
    UI->>API: GET /api/license-insight-setting
    API->>List: RuleGroup null
    List->>DB: read TLicenseInsightSetting
    Note over Admin,DB: End - form shows the persisted values
  end
```

Opening the page is a separate visit write (`Sp_InsertActivityLog`), shown on the workflow. It is not part of this save.

## Entry points

| UI page | Purpose |
|---|---|
| `HRM/DashBoard_React/InsightConfiguration.aspx` | Host page. The page title and the React heading are Dashboard Insight Configuration. The menu name is Dashboard Insights Configuration. URL `~/HRM/DashBoard_React/InsightConfiguration.aspx` |
| React route `RouteConstants.INSIGHT_CONFIGURATION` | Lazy route to the `InsightConfiguration` container (`Areas/routes.js`) |

`Page_Load` calls `CommonUtil.LogActivity` with `ActivityDescription.InsightConfiguration` (477), then copies `LoggedInUser` into hidden fields and resolves `dashboard_react.*.min.js`. The comment under that call still says logging is left off. The call on the line above it is what runs.

SystemModel-2 does not name this aspx. The menu script and `TMenuDetails` / `TMenuHierarchy` (menu id 1345, parent Customer License) are the live nav entry.

## Code → database call chain

Page-visit logging uses Enterprise Library (`Database.GetStoredProcCommand`). List and save use the raw `mssql` driver because `USP_LicenseInsightSetting_SaveUpdate` takes a table-valued parameter.

| Entry | Method | Stored procedure |
|---|---|---|
| Page open | `Page_Load` (`InsightConfiguration.aspx.cs:29`) → `CommonUtil.LogActivity` (`Common.cs:52`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` |
| First paint, Retry, and refetch after save | `loadSettings` (`InsightConfiguration.js:69`, called again at `:183`) → `APIHelper.get` (`apiHelper.js:108`) → `Controller.List` (`Controller.js:11`) → `listInsightSettings` (`Service.js:42`) → `LicenseInsightSettingDAL.list` (`LicenseInsightSettingDAL.js:25`) | `USP_LicenseInsightSetting_List` |
| Save active tab | `handleSave` (`InsightConfiguration.js:157`) → `APIHelper.post` (`apiHelper.js:145`) → `requireAdminRole` (`routes.js:41`) → `Controller.SaveUpdate` (`Controller.js:46`) → `saveInsightSettings` (`Service.js:60`) → `LicenseInsightSettingDAL.saveUpdate` (`LicenseInsightSettingDAL.js:41`) | `USP_LicenseInsightSetting_SaveUpdate` |
| Nested after a successful save | end of `USP_LicenseInsightSetting_SaveUpdate.sql` (`:102`) | `USP_LicenseInsightSetting_List` |

`APIHelper` declares `static get` twice. The method at `apiHelper.js:108` replaces the one at `:71`, so list calls use line 108.

`requireAdminRole` resolves the role with `EmployeeRepository.getEmployeeInfo` (`EmployeeRepository.js:24`), a Sequelize `TEmployee` `findByPk` that includes `Users.Role`. That lookup is not a stored procedure. `EID = -1` skips it. A missing `EID`, a missing employee row, or a role other than `ADMINISTRATOR` returns `ActionResult` code 403 and never reaches the save procedure.

URL builders are `GET_LICENSE_INSIGHT_SETTINGS` and `SAVE_LICENSE_INSIGHT_SETTINGS` (`apiURLConstants.js:452–453`). The feature router is mounted at `/license-insight-setting` (`routeIndex.js:245`) under `/api` (`app.js:35`).

## API endpoints

Rules are not saved by a WebForms postback. List and save are Core API. Both routes run `Authorize` first. Business failures return HTTP 200 with `ActionResult` (`isSuccess` false, `code` 400 or 403). SQL `RAISERROR` number 50000 is mapped to code 400 with the procedure message (`Service.js:64–65`).

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/license-insight-setting` | Optional query `ruleGroup` (string). Allowed values `Usage` and `Subscription`. Omit or send empty to return both tabs. An unknown value is rejected in the controller before the procedure | Return insight rules for the screen | `InsightSetting/routes.js:91`, `Controller.js:11`, `LicenseInsightSettingDAL.js:31` executes `USP_LicenseInsightSetting_List` |
| `POST` | `/api/license-insight-setting` | Body `settings` (array, required, at least one item). Each item requires `settingKey` (non-empty string) and `settingValue` (finite number). Duplicate keys are rejected. `UpdatedBy` is `req.EID`, not a body field. `Authorize`, then `requireAdminRole` | Persist the active tab. The procedure updates only rows whose value changed | `InsightSetting/routes.js:126`, `Controller.js:46`, `LicenseInsightSettingDAL.js:56` executes `USP_LicenseInsightSetting_SaveUpdate` |

The screen does not call `/api/license-insight-cards`, `/api/license-insight-detail`, or `/api/license-module-usage-insights`. Those siblings read the same `TLicenseInsightSetting` rows when the dashboard runs.

## Stored procedures & tables involved

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `USP_LicenseInsightSetting_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LicenseInsightSetting_List.sql` | List one rule group or both, with `IsModified` and `DecimalPlaces` | `llm-wiki/reference/tables/hrms.md` |
| `USP_LicenseInsightSetting_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LicenseInsightSetting_SaveUpdate.sql` | Validate the TVP, update changed settings, then `EXEC` List | `llm-wiki/reference/tables/hrms.md` |
| `UDT_LicenseInsightSetting` | `HRMS-DATABASE/HRMS/UDT/UDT_LicenseInsightSetting.sql` | TVP columns `SettingKey`, `SettingValue` for SaveUpdate | — |
| `TLicenseInsightSetting` | `HRMS-DATABASE/HRMS/TABLES/TLicenseInsightSetting.sql` | Eight admin-configurable insight rules | `llm-wiki/reference/tables/hrms.md` |
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-open visit. Inserts `TActivityLog` after reading `TUserEmployee`, `TUsers`, and `TRoles` for the role name | — |

Seed rows and later metadata refreshes live in `HRMS-DATABASE/HRMS/DML/Customer License Dashboard/TLicenseInsightSetting DML.sql`. A follow-up script, `HRMS-DATABASE/HRMS/DML/TLicenseInsightSetting Update.sql`, rewrites the help text for `USAGE_DROP_PCT` and `USAGE_SPIKE_PCT`. Visit type 477 is seeded by `HRMS-DATABASE/HRMS/DML/PageVisitTracking/001_DML_TActivityLogTypes_PageVisits.sql` into `TActivityLogTypes`.

The eight keys, in `DisplaySort` order, are `USAGE_DROP_PCT`, `USAGE_SPIKE_PCT`, `LOW_ENGAGEMENT_USERS`, `INACTIVE_DAYS`, `EXPIRY_WINDOW_DAYS`, `EXPIRY_ALERT_COUNT`, `REACTIVATION_WINDOW_DAYS`, and `GROWTH_COMPARISON_DAYS`.

## Table relationships

`TABLES/TLicenseInsightSetting.sql` declares a clustered primary key on `SettingID` and a unique key on `SettingKey`. Check constraints limit `RuleGroup`, `UnitType`, and the value bounds. It declares no foreign key. `CreatedBy` and `UpdatedBy` are integers with no FK script in this folder. `UDT_LicenseInsightSetting` is a table type, not a table. SaveUpdate joins it to `TLicenseInsightSetting` on `SettingKey`. `Sp_InsertActivityLog` writes `TActivityLog` and reads `TUserEmployee`, `TUsers`, and `TRoles`. None of those audit tables declare a foreign key to `TLicenseInsightSetting`.

`llm-wiki/reference/tables/hrms.md` lists `TLicenseInsightSetting` with no related tables. `llm-wiki/architecture/module-catalog.md` names the license-insight slice and does not draw an ER diagram. The diagram below follows the table script.

```mermaid
erDiagram
  TLicenseInsightSetting {
    int SettingID PK
    varchar SettingKey UK
    varchar RuleGroup
    varchar DisplayName
    varchar RuleDefinition
    varchar HelpTooltip
    varchar UnitType
    varchar UsedIn
    decimal SettingValue
    decimal DefaultValue
    decimal MinValue
    decimal MaxValue
    int DisplaySort
    int CreatedBy "no FK declared"
    datetime CreatedWhen
    int UpdatedBy "no FK declared"
    datetime UpdatedWhen
  }
  UDT_LicenseInsightSetting {
    varchar SettingKey PK
    decimal SettingValue
  }
  TActivityLog {
    int ActivityTypeId "no FK to TLicenseInsightSetting"
    int EmployeeId "no FK declared"
  }
```

## Known gaps

- `InsightConfiguration.aspx.cs` calls `LogActivity(477)` and the next comment says activity logging is left off. The activity-type seed exists. Its module and menu text say Admin Configuration, while the live parent menu is Customer License.
- `TDataCatalog_DML.sql` names `USP_LicenseInsightSetting_Reset` among the procedures that touch `TLicenseInsightSetting`. No script with that name exists under `HRMS-DATABASE`. Reset on this screen only changes React state.
- `USP_LicenseInsightSetting_List` comments that `IsModified` lets the screen enable Reset. `InsightConfiguration.js` enables Reset by comparing the form to `defaultValue`, and the comment there says `isModified` is deliberately not used.
- `USP_LicenseInsightSetting_SaveUpdate` ends with `EXEC USP_LicenseInsightSetting_List`. `LicenseInsightSettingDAL.saveUpdate` does not read that result set. After a successful save the React screen calls `GET` again.
- The Save button is shown when the hidden session role name is `ADMINISTRATOR`. The API also allows Super Admin `EID = -1` without that name. If those two identities differ, the button stays disabled for a caller the API would accept.
- `APIHelper` can leave a network-level failure promise unsettled. The screen wraps list and save in `withTimeout` (30 seconds).
- The role check reads Sequelize `TEmployee` / `Users.Role`, not a JWT role claim.
- SystemModel-2 does not name `InsightConfiguration.aspx` or `TLicenseInsightSetting`.
- TDG HRMS DB has no `llm-wiki` tree. The citations above are the Backstage mirror. There is no domain page with an ER diagram for this table.
- No database page was written for `UDT_LicenseInsightSetting` (a type, not a procedure) or for `Sp_InsertActivityLog` from this feature.
- Dashboard card, detail, and generator procedures (`SP_Employer_LicenseInsight_Cards`, `SP_Employer_LicenseInsight_Detail`, `USP_License_ModuleUsage_Insights`, `USP_LicenseInsight_GenerateUsage`, `USP_LicenseInsight_GenerateExpiry`, `USP_LicenseInsight_GenerateGrowth`, `USP_LicenseInsight_Dispatch`) read `TLicenseInsightSetting` and are not called by this page.

## Reference

Confidence is high for the page-open audit, the React list/save path, and the two `USP_LicenseInsightSetting_*` procedures. The role gate, the discarded List result, and the client-only Reset are in the same files.

### SourceCode

- `docs/SystemModels/SystemModel-2/` was searched. No page covers Dashboard Insights Configuration or `TLicenseInsightSetting`.
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/InsightConfiguration.aspx`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/InsightConfiguration.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerLicenseReport/Container/InsightConfiguration.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerLicenseReport/Components/InsightRulesTab.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/routeConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/apiHelper.js`
- `HRMS.Web/HRMS.Web/HRM/DashBoard_React/Common/utilities.js`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/ActivityLog/ActivityLog.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/License/InsightSetting/routes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/License/InsightSetting/Controller.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/License/InsightSetting/Service.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/License/InsightSetting/LicenseInsightSettingDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Repositories/EmployeeRepository.js`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (`TLicenseInsightSetting`) — Backstage mirror; no `llm-wiki` folder in the DB repo
- `llm-wiki/architecture/module-catalog.md` (License insights slice) — same mirror; no ER diagram
- `HRMS-DATABASE/HRMS/TABLES/TLicenseInsightSetting.sql`
- `HRMS-DATABASE/HRMS/UDT/UDT_LicenseInsightSetting.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LicenseInsightSetting_List.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_LicenseInsightSetting_SaveUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql`
- `HRMS-DATABASE/HRMS/DML/Customer License Dashboard/TLicenseInsightSetting DML.sql`
- `HRMS-DATABASE/HRMS/DML/Customer License Dashboard/TMenuDetails DML.sql`
- `HRMS-DATABASE/HRMS/DML/TLicenseInsightSetting Update.sql`
- `HRMS-DATABASE/HRMS/DML/PageVisitTracking/001_DML_TActivityLogTypes_PageVisits.sql`
