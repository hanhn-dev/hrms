---
confidence: low
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Messaging & Notifications
---

# Messaging & Notifications

## Overview

An HR administrator opens **Admin Configuration → Messaging & Notifications** when that item is on their menu. The live URL is `~/HRM/MSGMesh/MsgMesh.aspx` (menu id **1183**, `PageName` `MsgMesh.aspx`). In the dynamic-menu XML the node sits directly under **Admin Configuration** (menu id **3**). `TMenuHierarchy` stores the same parent (`ParentMenuId` 3). `DML/20261022_Delete_MSGMesh_Admin_Config_Employer_Menus.sql` sets the employer-0 `tMenuDetails.MenuName` to **Messaging & Notifications**. Older scripts still insert or snapshot the label **MSGMesh Admin Config**.

`MsgMesh.aspx` is a thin WebForms host. On every load it records activity type `MSGMeshAdminConfig` (351), sends the browser to `Login.aspx` when the session has no `LoggedInUser`, and sends it to `unauthorized.aspx` when `sp_GetDynamicMenuItems` does not return a URL containing `MsgMesh.aspx`. When both checks pass, the page writes employee, employer, customer, role, and user values into hidden inputs and loads `Build/assets/index.js` into `#root`.

That `Build/` tree is not in this SourceCode checkout. The host never posts messaging settings to a BLL, DAL, or Core API controller. Channel and module switches for MSGMesh live in the **MSG-MESH** database (`NotificationModuleSetting`, `NotificationChannelSetting`), which `fn_IsNotificationAllowed` reads. Those tables are not created under `HRMS-DATABASE/HRMS`, and this aspx does not call the function.

Leave, attendance, and the push scheduler also talk to MSGMesh, from other modules. Those paths do not start on this screen.

`docs/SystemModels/SystemModel-2` has no workflow or context page for this menu. The host tables are catalogued in `llm-wiki/reference/tables/hrms.md`. There is no `llm-wiki/domain` page for MSGMesh.

**Who is involved:**

- **HR administrator** — opens the left-nav item when their menu includes `MsgMesh.aspx`. The host proves session and menu access, then hands the browser a React mount point whose screens are not in this checkout.
- **Employee** — does not open this screen. Messages they receive are produced by other modules that call MSGMesh.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Messaging and Notifications"] --> Host["MsgMesh.aspx Page_Load"]
  Host --> Log["CommonUtil.LogActivity type 351"]
  Log --> Act["ActivityHelper.LogActivity"]
  Act --> LogSp["Sp_InsertActivityLog"]
  LogSp --> TLog[("TActivityLog via TUserEmployee TUsers TRoles")]
  Host --> Session{"LoggedInUser present"}
  Session -->|no| Login["Redirect Login.aspx"]
  Session -->|yes| Menu["DashboardBLL.GetMenuItems"]
  Menu --> MenuSp["sp_GetDynamicMenuItems"]
  MenuSp --> MenuTables[("TUsers TMenuHierarchy tMenuDetails TRolePagesMapping TUSerPagesMapping")]
  Menu --> Hub["Inline SELECT TCustomerSettings"]
  Menu --> Gate{"URL contains MsgMesh.aspx"}
  Gate -->|no| Deny["Redirect unauthorized.aspx"]
  Gate -->|yes| Hiddens["Hidden employee employer customer role fields"]
  Hiddens --> React["Build/assets/index.js into root"]
  React --> Missing["React source and MSG-MESH settings writes are outside this checkout"]
```

## Request journey

### HR administrator — open the page

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as MsgMesh.aspx
  participant App as WebForms helpers
  participant SP as Host stored procedures
  participant DB as Database

  Note over Admin,DB: Start - administrator opens Messaging and Notifications
  Admin->>UI: Left nav to MsgMesh.aspx
  UI->>App: CommonUtil.LogActivity 351
  App->>SP: Sp_InsertActivityLog
  SP->>DB: Insert TActivityLog
  alt No LoggedInUser
    UI->>UI: Redirect Login.aspx
  else Session present
    UI->>App: DashboardBLL.GetMenuItems
    App->>SP: sp_GetDynamicMenuItems
    SP->>DB: Read menu rows for the user and employer
    App->>DB: Read Celebration Hub employers from TCustomerSettings
    alt Menu URL does not contain MsgMesh.aspx
      UI->>UI: Redirect unauthorized.aspx
    else Access allowed
      UI->>UI: Fill hidden fields and load Build/assets/index.js
    end
  end
  Note over Admin,DB: End - host gate finished React feature calls are not in this checkout
```

The page does not post a save, list, or delete of messaging configuration. Activity logging is queued with `BeginInvoke` before the session check, so a missing session still attempts an insert with employee id 0 and then redirects to login.

## Entry points

The left-nav URL is `~/HRM/MSGMesh/MsgMesh.aspx` (`PageName` `MsgMesh.aspx`, menu id 1183, parent menu id 3). `Page_Load` is the only server entry. `HRM/MSGMesh` has no sibling aspx. SystemModel-2 does not name a different live page.

| UI page | Purpose |
|---|---|
| `HRM/MSGMesh/MsgMesh.aspx` | Activity log, session gate, menu gate, hidden identity fields, React mount point |
| `HRM/MSGMesh/Build/assets/index.js` | Module script the host loads. The file is not in this checkout |

## Code → database call chain

The host does not use a MSGMesh BLL or DAL. Activity logging goes through `CommonUtil` into `TDG.ActivityAuditLog`. The menu gate uses `DashboardBLL` / `DashboardDAL`. Celebration Hub filtering inside `GetMenuItems` is an inline `SELECT` on `TCustomerSettings`. Both stored procedures are invoked through Enterprise Library (`Database.GetStoredProcCommand` / `DBHelper.m_returnDbObject`).

| Entry | Method | Stored procedure |
|---|---|---|
| Page visit | `Page_Load` (`MsgMesh.aspx.cs:28`) → `CommonUtil.LogActivity` (`Common.cs:53`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` with `@ActivityTypeId` 351 |
| Menu gate | `Page_Load` (`MsgMesh.aspx.cs:38`) → `DashboardBLL.GetMenuItems` (`DashboardBLL.cs:23`) → `DashboardDAL.GetMenuItems` (`DashboardDAL.cs:241`) | `sp_GetDynamicMenuItems` (`DBConstant.cs:52`) |
| Celebration Hub filter | `GetMenuItems` (`DashboardBLL.cs:39`) → `DBHelper.IsCelebrationHubEnabled` (`DBHelper.cs:3438`) → `GetCelebrationHubEmployerIds` (`DBHelper.cs:3443`) | None. Inline `SELECT EmployerId FROM dbo.TCustomerSettings WHERE ISNULL(IsCelebrationHubEnabled, 0) = 1` |

`ActivityDescription.MSGMeshAdminConfig` is `351` in `Enums.cs:294`. `GetMenuItems` names its second parameter `employeeId`. This page passes `loggedInUser.EmployerId`. The DAL parameter and the Celebration Hub filter both treat that value as an employer id.

## API endpoints

This screen is a WebForms page load. It does not post back messaging configuration, and the aspx does not call `HRMS.CoreAPI`.

The module script `Build/assets/index.js` is the intended client. That build and its HTTP routes are not in this checkout, so no feature API table can be listed from the menu page.

Other code posts to the MSGMesh base URL in `Web.config` / `appSettings.json` (`MSGMesh:BaseUrl`, staging host `hrm-staging-whatsappapi.thedigitalgroup.com`). Those callers are leave and attendance publishers, not this page. They are listed under Known gaps.

## Stored procedures & tables involved

The host executes the two procedures below. Neither calls another procedure. Pages for both already exist under `/docs/database/hrms/`.

| Object | File | Purpose |
|---|---|---|
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Inserts the visit. Reads `TRoles`, `TUsers`, and `TUserEmployee` to fill `UserRole`, then inserts `TActivityLog`. Page at [Sp_InsertActivityLog](/docs/database/hrms/Sp_InsertActivityLog) |
| `sp_GetDynamicMenuItems` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetDynamicMenuItems.sql` | Menu rows for the access check. Reads `TUsers`, `TMenuHierarchy`, `tMenuDetails`, `TRolePagesMapping`, and `TUSerPagesMapping`. Page at [sp_GetDynamicMenuItems](/docs/database/hrms/sp_GetDynamicMenuItems) |

The Celebration Hub filter also reads `TCustomerSettings` with inline SQL.

`llm-wiki/reference/tables/hrms.md` lists these tables. Its "Depends on" column records a declared foreign key only for `TUsers` → `TRoles`. The others show no declared FK. There is no domain page for this menu.

## Table relationships

Declared foreign keys come from the table scripts and from the "Depends on" column in `llm-wiki/reference/tables/hrms.md`. Join columns used by the two procedures are drawn where no FK exists. `TCustomerSettings` is read by employer id and has no FK to this set.

```mermaid
erDiagram
  TUserEmployee {
    int EmployeeID
    int UserID
  }
  TUsers {
    int UserID
    int RoleID
    int Employerid
  }
  TRoles {
    int RoleID
    varchar RoleName
  }
  TActivityLog {
    int ActivityTypeId
    int EmployeeId
    varchar UserRole
  }
  TMenuHierarchy {
    int MenuID
    int ParentMenuid
    int Employerid
  }
  tMenuDetails {
    int MenuId
    varchar MenuName
    varchar NavigateUrl
    varchar PageName
    int Employerid
  }
  TRolePagesMapping {
    int RoleID
    int PageId
    int Employerid
  }
  TUSerPagesMapping {
    int UserId
    int PageId
    int Employerid
  }
  TCustomerSettings {
    int EmployerId
    bit IsCelebrationHubEnabled
  }
  TUsers }o--|| TRoles : "RoleID FK"
  TUserEmployee }o--|| TUsers : "UserID (no FK declared)"
  TActivityLog }o--o| TUserEmployee : "EmployeeId (no FK declared)"
  TRolePagesMapping }o--|| TUsers : "RoleID Employerid (no FK declared)"
  TRolePagesMapping }o--|| TMenuHierarchy : "PageId MenuID (no FK declared)"
  TMenuHierarchy ||--|| tMenuDetails : "MenuID (no FK declared)"
  TUSerPagesMapping }o--|| TUsers : "UserId Employerid (no FK declared)"
  TUSerPagesMapping }o--|| TMenuHierarchy : "PageId MenuID (no FK declared)"
```

## Known gaps

- `HRM/MSGMesh/Build/` is missing from this SourceCode checkout. List, save, and delete of messaging settings, and any HTTP routes inside `index.js`, cannot be traced from the left-nav page.
- `NotificationModuleSetting` and `NotificationChannelSetting` are described only in `HRMS-DATABASE/HRMS/FUNCTIONS/fn_IsNotificationAllowed.sql`, which runs in the MSG-MESH database. This checkout has no `CREATE TABLE` for them, and `MsgMesh.aspx` does not call `fn_IsNotificationAllowed`.
- `HRMS.CoreAPI` has no controller whose route is this admin screen. `HRMS.Core.WebAPI.Node/Utils/leavePushPublisher.js` and `HRMS.DataAccessLayer/LeaveAttendanceARWFH/LeavePushPublisher.cs` call `USP_MSGMesh_GetLeavePushEvent` and `POST api/v1/messages/push-notifications/events` after a leave or attendance action commits. `USP_MSGMesh_BuildLeavePush` and `USP_MSGMesh_ClearDeadPushTokens` are for the MSGMesh push worker. None of those are invoked by `MsgMesh.aspx`.
- `HRMS.Scheduler.PushNotification/WhatsAppNotification.cs` and `PushNotificationDataClient.cs` send WhatsApp payloads (`API_URL` + `whatsapp/media`) and comment on MSGMesh skip responses. That scheduler is not this menu.
- Rewards and Recognition tables that store `MsgMeshReference` are not read or written by this aspx.
- `docs/SystemModels/SystemModel-2` has no Messaging & Notifications or MSGMesh admin page. The TDG HRMS DB repo has no `llm-wiki/` tree; the table catalog used here is the Backstage mirror of that wiki.
- `DashboardBLL.GetMenuItems` names its second parameter `employeeId` while this page passes `EmployerId`.
- Employer rows still named `MSGMesh Admin Config` can remain where the 20261022 delete hit a foreign key. The host matches URL text, not the menu label. Dynamic-menu XML snapshots in older DML still use the text `MSGMesh Admin Config`. The original insert in `DML/109351/TMenuDetails.sql` uses `Employerid` 10. The rename updates `Employerid` 0 only.

## Reference

Confidence is low because the WebForms host, its two procedures, the menu DML, and the adjacent MSGMesh publisher files were read, while the React admin UI and the MSG-MESH settings tables are not in these checkouts.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/MSGMesh/MsgMesh.aspx`
- `HRMS.Web/HRMS.Web/HRM/MSGMesh/MsgMesh.aspx.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/ActivityLog/ActivityLog.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Shared/HRMS.BusinessLayer/DashboardBLL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DashboardDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/LeaveAttendanceARWFH/LeavePushPublisher.cs` (adjacent, not this page)
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Utils/leavePushPublisher.js` (adjacent, not this page)
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Config/appSettings.json`
- `HRMS.Scheduler/HRMS.Scheduler.PushNotification/WhatsAppNotification.cs` (adjacent, not this page)

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (`TActivityLog`, `tMenuDetails`, `TMenuHierarchy`, `TRolePagesMapping`, `TUSerPagesMapping`, `TUserEmployee`, `TUsers`, `TRoles`, `TCustomerSettings`). No `llm-wiki/domain` page covers this menu. `TUsers.sql` declares `RoleID` → `TRoles`.
- `HRMS-DATABASE/HRMS/DML/20261022_Delete_MSGMesh_Admin_Config_Employer_Menus.sql`
- `HRMS-DATABASE/HRMS/DML/109351/TMenuDetails.sql`
- `HRMS-DATABASE/HRMS/DML/109351/TMenuHierarchy.sql`
- `HRMS-DATABASE/HRMS/DML/109351/TDynamicMenuHierarchy.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetDynamicMenuItems.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/fn_IsNotificationAllowed.sql` (MSG-MESH database; not called by this page)
- `HRMS-DATABASE/HRMS/TABLES/TActivityLog.sql`
- `HRMS-DATABASE/HRMS/TABLES/TUsers.sql`
