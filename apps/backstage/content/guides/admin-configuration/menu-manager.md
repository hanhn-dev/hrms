---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Menu Manager
---

# Menu Manager

## Overview

An HR administrator keeps the left-nav tree that every organisation inherits. They open **Admin Configuration → Menu Manager** (`~/HRM/MenuManager_React/MenuMaster.aspx`). The WebForms host only stamps hidden session fields and logs activity type `MenuManager` (348). The React app in `BuildJS/MenuManager.js` does the work against Core API `/api/menuManagement/*`.

On the **Menu Manager** tab they edit the **base organisation** tree (`EmployerId` 0) in memory: add, edit, move, and delete menu nodes, and optionally map a node to an HRMS module. Nothing reaches the database until they select one or more organisations and press Save on the sticky Action Bar. Save posts the full tree plus pending changes to `POST /api/menuManagement/menuConfiguration`, which writes `TMenuDetails`, `TMenuHierarchy`, `TDynamicMenuHierarchy`, and `TModuleMenuMapping` for employer 0 (with history copies), inserts a new default access-rights template version when there are pending edits, then copies the base menu into each selected organisation. Ticking **Apply existing menu only (ignore pending changes)** skips pending edits and calls `POST /api/menuManagement/updateOrganizationMenus` instead. Organisations whose licensed modules do not include a menu are left out of that copy (`skippedMenus`).

On the **Tab Manager** tab they pick a base-org page, tab, and default role, then grant or revoke that tab for organisations that already have the page. Save posts to `POST /api/menuManagement/tabAccess`, which runs `Sp_InsRoleTabDetail`, `Sp_InsRolePagesMapping` (the page plus ancestor menus), and `Sp_DelRoleTabDetail`, then tries to refresh tab rows on the default access-rights template.

**Who is involved:**

- **HR administrator / Super Admin** — edits the base menu tree, applies it to organisations, and grants tab access by role. Super Admin is stamped as user id `-1`.
- **End users** — never open this screen. Their left nav is the copied `TDynamicMenuHierarchy` / `TMenuDetails` rows for their employer, filtered by role page and tab grants.

There is no domain lifecycle page for this screen. Table purposes are in `llm-wiki/reference/tables/hrms.md`. Runtime page and tab checks are described in `llm-wiki/architecture/auth-flow.md`.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Menu Manager"] --> Page["MenuMaster.aspx"]
  Page --> React["Menu Manager React"]
  React --> Tab{"Screen tab"}
  Tab -->|Menu Manager| Tree["GET baseOrganizationMenuTree"]
  Tree --> TreeSp["sp_GetDynamicMenuHierarchy employer 0"]
  TreeSp --> Xml["TDynamicMenuHierarchy"]
  Tab -->|Menu Manager| Orgs["GET organizations"]
  Orgs --> OrgSp["SP_GetEmployerDetails"]
  OrgSp --> Emp["TEmployerDetails"]
  Tab -->|Menu Manager| Mods["GET WorkflowCategory"]
  Mods --> ModSp["SP_AdminWM_GetHRMSModules"]
  Tab -->|Menu Manager| Save{"Action Bar Save"}
  Save -->|pending changes| Cfg["POST menuConfiguration"]
  Cfg --> Inline["Inline SQL for employer 0"]
  Inline --> MenuTables["TMenuDetails TMenuHierarchy TDynamicMenuHierarchy TModuleMenuMapping"]
  Inline --> Template["TAccessRightsTemplateDefault"]
  Save -->|apply existing only| Apply["POST updateOrganizationMenus"]
  Apply --> ReadBase["sp_GetDynamicMenuHierarchy employer 0"]
  Cfg --> Copy["Copy base menu to each selected employer"]
  ReadBase --> Copy
  Copy --> Lic["SP_AdminWM_GetHRMSModules per employer"]
  Lic --> OrgRows["Replace that employer menu rows"]
  Tab -->|Tab Manager| Lookups["GET tabs roles menuAccess tabAccess"]
  Lookups --> Grant["POST tabAccess"]
  Grant --> InsTab["Sp_InsRoleTabDetail"]
  Grant --> InsPage["Sp_InsRolePagesMapping"]
  Grant --> DelTab["Sp_DelRoleTabDetail"]
  Grant --> SyncTabs["TAccessRightsTemplateDefault"]
```

## Request journey

### HR administrator — save menu configuration

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Menu Manager
  participant App as Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator saves the menu for selected organisations
  Admin->>UI: Select organisations and press Save
  alt pending changes
    UI->>App: POST menuConfiguration
    App->>DB: inline SQL writes employer 0 menu rows and history
  else apply existing menu only
    UI->>App: POST updateOrganizationMenus
    App->>SP: sp_GetDynamicMenuHierarchy
    SP->>DB: read TDynamicMenuHierarchy for employer 0
  end
  App->>SP: SP_AdminWM_GetHRMSModules
  SP->>DB: read licensed modules for each organisation
  App->>DB: replace each selected employer menu from the base tree
  Note over Admin,DB: End - base tree saved and copied where the organisation is licensed
```

### HR administrator — save tab access

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Tab Manager
  participant App as Core API
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator grants or revokes a tab
  Admin->>UI: Choose page tab role and organisations then Save
  UI->>App: POST tabAccess
  alt grant
    App->>SP: Sp_InsRoleTabDetail
    SP->>DB: insert TRoleTabDetails when missing
    App->>SP: Sp_InsRolePagesMapping
    SP->>DB: insert TRolePagesMapping for the page and ancestors
  else revoke
    App->>SP: Sp_DelRoleTabDetail
    SP->>DB: history then delete TRoleTabDetails
  end
  App->>DB: insert a new TAccessRightsTemplateDefault version
  Note over Admin,DB: End - role tab access updated for those organisations
```

## Entry points

`docs/SystemModels/SystemModel-2/` has no workflow or context page for Menu Manager, so the live host is the compiled page below. `updateMenuItem` and `assignMenuTree` in the React store post to routes that `MenuManagerRoutes.js` does not register. No component dispatches those thunks. The live save paths are `menuConfiguration` and `updateOrganizationMenus`.

| UI page | Purpose |
|---|---|
| `HRM/MenuManager_React/MenuMaster.aspx` | Host page. Title in the page directive is MenuManager. URL `~/HRM/MenuManager_React/MenuMaster.aspx` |
| React bundle `BuildJS/MenuManager.js` | Menu Manager and Tab Manager tabs mounted on `#root` |

There is no WebForms postback for menu edits. Session context is passed through hidden inputs (`hdnEmpId`, `hdnEmployerId`, and related fields).

## Code → database call chain

Page open uses Enterprise Library (`Database.GetStoredProcCommand`). Every Menu Manager API call uses the Node `mssql` driver (`.execute` for procedures, `.query` for inline SQL).

| Entry | Method | Stored procedure or SQL |
|---|---|---|
| Page open | `Page_Load` (`MenuMaster.aspx.cs:28`) → `CommonUtil.LogActivity` (`Common.cs:52`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` |
| Load base tree | `fetchTreeData` (`treeSlice.js:8`) → `GET baseOrganizationMenuTree` (`MenuManagerController.js:16`) → `getBaseOrganizationMenuTree` (`MenuManagerBLL.js:27`) → `fetchOrganizationMenuTree` (`MenuManagerDAL.js:34`) | `sp_GetDynamicMenuHierarchy` |
| Load organisations | `fetchOrganizations` (`organizationSlice.js:6`) → `GET organizations` (`MenuManagerController.js:7`) → `getOrganizations` (`MenuManagerBLL.js:53`) → `getAllOrganizations` (`MenuManagerDAL.js:15`) | `SP_GetEmployerDetails` |
| Menu details | `fetchMenuDetails` (`menuDetailsSlice.js:38`) → `GET menuDetails` (`MenuManagerController.js:25`) → `getMenuItemDetails` (`MenuManagerBLL.js:40`) → `getMenuItemDetails` (`MenuManagerDAL.js:48`) | Inline `SELECT` on `TMenuDetails` with `EmployerId` 0 |
| Modules dropdown | `fetchModules` (`modulesSlice.js:6`) → `GET /dashBoard/WorkflowCategory` (`dashboardController.js:863`) → `WorkflowCategory` (`dashBoardDAL.js:924`) | `SP_AdminWM_GetHRMSModules` |
| Module mappings | `fetchModuleMenuMappings` (`modulesSlice.js:28`) → `GET moduleMenuMappings` (`MenuManagerController.js:642`) → `getAllModuleMenuMappings` (`MenuManagerBLL.js:278`) → `getAllModuleMenuMappings` (`MenuManagerDAL.js:520`) | Inline `SELECT` on `TModuleMenuMapping` |
| Save configuration | `submitMenuConfiguration` (`assignTreeSlice.js:65`) → `POST menuConfiguration` (`MenuManagerController.js:475`) → `processMenuConfiguration` (`MenuManagerBLL.js:289`) → DAL insert/update/delete helpers, then `_syncDefaultAccessRightsTemplate` (`MenuManagerBLL.js:807`) → `createDefaultAccessRightsTemplate` (`AccessRightsManagementDAL.js:238`) | Inline SQL (no SP) on the menu tables and `TAccessRightsTemplateDefault` |
| Apply only | `applyToOrganizations` (`assignTreeSlice.js:100`) → `POST updateOrganizationMenus` (`MenuManagerController.js:559`) → `updateOrganizationMenus` (`MenuManagerBLL.js:373`) → `fetchOrganizationMenuTree` then `_copyToOrganizations` (`MenuManagerBLL.js:1190`) | `sp_GetDynamicMenuHierarchy`, then `SP_AdminWM_GetHRMSModules`, then inline SQL |
| Organisation copy filter | `_copyMenuConfiguration` (`MenuManagerBLL.js:1208`) → `WorkflowCategory` (`dashBoardDAL.js:924`) | `SP_AdminWM_GetHRMSModules` |
| Tab list | `fetchBaseTabs` (`tabManagerSlice.js:9`) → `GET tabs` (`MenuManagerController.js:167`) → `getTabs` (`MenuManagerBLL.js:88`) → `getTabs` (`MenuManagerDAL.js:418`) | Inline `SELECT` on `TTabDetails` / `TMenuDetails` |
| Roles | `fetchRoles` (`tabManagerSlice.js:22`) → `GET roles` (`MenuManagerController.js:209`) → `getDefaultRoles` (`MenuManagerBLL.js:108`) → `getDefaultRoles` (`MenuManagerDAL.js:799`) | Inline `SELECT` on `TRoles` |
| Menu access orgs | `fetchMenuAccess` (`tabManagerSlice.js:35`) → `GET menuAccess` (`MenuManagerController.js:218`) → `getMenuAccess` (`MenuManagerBLL.js:123`) → `getMenuOrgs` (`MenuManagerDAL.js:822`) | Inline SQL on `tMenuDetails`, `TModuleMenuMapping`, `TEmployerModule` |
| Tab access orgs | `fetchTabAccess` (`tabManagerSlice.js:48`) → `GET tabAccess` (`MenuManagerController.js:286`) → `getTabAccess` (`MenuManagerBLL.js:143`) → `getRoleTabAccessOrgs` (`MenuManagerDAL.js:866`) | Inline SQL on `TRoleTabDetails` |
| Save tab access | `saveTabAccess` (`tabManagerSlice.js:61`) → `POST tabAccess` (`MenuManagerController.js:389`) → `saveTabAccess` (`MenuManagerBLL.js:205`) → `insertRoleTabDetailIfMissing` / `insertRolePageMappingIfMissing` / `deleteRoleTabAccess` (`MenuManagerDAL.js:941`, `968`, `996`) then `syncAllTabsToDefaultTemplate` (`MenuManagerBLL.js:1041`) | `Sp_InsRoleTabDetail`, `Sp_InsRolePagesMapping`, `Sp_DelRoleTabDetail`, then inline SQL on `TAccessRightsTemplateDefault` |

## API endpoints

All Menu Manager routes mount under `/api/menuManagement` (`app.js:35`, `routeIndex.js:145`) and require `Authorize`.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/menuManagement/baseOrganizationMenuTree` | none. Always reads employer 0 | Base nav XML | `MenuManagerRoutes.js:7`, `MenuManagerController.js:16` |
| `GET` | `/api/menuManagement/menuDetails` | query `MenuId` (integer, required by the client) | One active base menu row (`EmployerId` 0) | `MenuManagerRoutes.js:8`, `MenuManagerController.js:25` |
| `GET` | `/api/menuManagement/menuItems` | query `employerId` (integer). Swagger marks it required. The controller does not validate it | Menu items with parent for that employer | `MenuManagerRoutes.js:9`, `MenuManagerController.js:100` |
| `GET` | `/api/menuManagement/moduleMenuMappings` | none | All `TModuleMenuMapping` rows | `MenuManagerRoutes.js:10`, `MenuManagerController.js:642` |
| `GET` | `/api/menuManagement/organizations` | none | Active employers | `MenuManagerRoutes.js:11`, `MenuManagerController.js:7` |
| `GET` | `/api/menuManagement/tabs` | query `employerId` (integer). Tab Manager always sends `0` | Active tabs joined to active menus | `MenuManagerRoutes.js:12`, `MenuManagerController.js:167` |
| `GET` | `/api/menuManagement/roles` | none | Default active roles (`IsDefault = 1`, `IsActive = 'Y'`) | `MenuManagerRoutes.js:13`, `MenuManagerController.js:209` |
| `GET` | `/api/menuManagement/menuAccess` | query `menuId` (integer, required) | Employers that hold that menu, filtered by module license | `MenuManagerRoutes.js:14`, `MenuManagerController.js:218` |
| `GET` | `/api/menuManagement/tabAccess` | query `menuId`, `tabId`, `roleId` (integers, all required) | Employers with that role-tab grant | `MenuManagerRoutes.js:15`, `MenuManagerController.js:286` |
| `POST` | `/api/menuManagement/tabAccess` | body `menuId`, `tabId`, `roleId` (integers, required), `userId` (integer, required, `-1` allowed for Super Admin), `grantEmployerIds`, `revokeEmployerIds` (integer arrays, required, employer 0 dropped) | Grant and revoke tab access | `MenuManagerRoutes.js:16`, `MenuManagerController.js:389` |
| `POST` | `/api/menuManagement/menuConfiguration` | body `menuTree` (array, required), `pendingChanges` (array, required; each item needs `action` and `menuItem`; `update` also needs `originalData`), `organizationIds` (integer array, required) | Save base tree and copy to orgs | `MenuManagerRoutes.js:17`, `MenuManagerController.js:475` |
| `POST` | `/api/menuManagement/updateOrganizationMenus` | body `organizationIds` (integer array, required) | Copy existing base menu only | `MenuManagerRoutes.js:18`, `MenuManagerController.js:559` |
| `GET` | `/api/dashBoard/WorkflowCategory` | query `employerid` (integer, required by the DAL). The React client also sends `employeeId`, which the controller ignores | Module list for Add/Edit, and the license filter during organisation copy | `DashBoardRoutes.js:65`, `dashboardController.js:863`, `dashBoardDAL.js:924` |

The host aspx has no `WebMethod` and no form postback for menu edits.

## Stored procedures & tables involved

Menu writes for the tree itself are inline SQL in `MenuManagerDAL.js`. The procedures below are the ones this screen actually executes. History copies (`TMenuDetailsHistory`, `TMenuHierarchyHistory`, `TDynamicMenuHierarchyHistory`, `TModuleMenuMappingHistory`, `TRoleTabDetailsHistory`, `TRolePagesMappingHistory`) are written by that SQL or by the role procedures.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `sp_GetDynamicMenuHierarchy` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetDynamicMenuHierarchy.sql` | Read `DynamicMenuXML` for an employer, falling back to employer 0 | `llm-wiki/reference/tables/hrms.md` (`TDynamicMenuHierarchy`) |
| `SP_GetEmployerDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerDetails.sql` | Active rows from `TEmployerDetails` for the organisation picker | `llm-wiki/reference/tables/hrms.md` |
| `Sp_InsRoleTabDetail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsRoleTabDetail.sql` | Insert `TRoleTabDetails` when missing (`IsEditable` `'Y'`) and write history | `llm-wiki/reference/tables/hrms.md` |
| `Sp_InsRolePagesMapping` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsRolePagesMapping.sql` | Insert `TRolePagesMapping` when missing and write history | `llm-wiki/reference/tables/hrms.md` |
| `Sp_DelRoleTabDetail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_DelRoleTabDetail.sql` | History then delete `TRoleTabDetails` | `llm-wiki/reference/tables/hrms.md` |
| `SP_AdminWM_GetHRMSModules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminWM_GetHRMSModules.sql` | Active `THrmsModules`. Employer 0 returns every active module. Any other employer returns modules licensed on the root employer via `TEmployerModule` | `llm-wiki/reference/tables/hrms.md` |
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Page-open activity | — |
| `TMenuDetails` / `tMenuDetails` | `HRMS-DATABASE/HRMS/TABLES/tMenuDetails.sql` | Menu item rows per employer | `llm-wiki/reference/tables/hrms.md` |
| `TMenuHierarchy` | `HRMS-DATABASE/HRMS/TABLES/TMenuHierarchy.sql` | Parent, child, and sequence per employer | `llm-wiki/reference/tables/hrms.md` |
| `TDynamicMenuHierarchy` | `HRMS-DATABASE/HRMS/TABLES/TDynamicMenuHierarchy.sql` | Nav XML per employer | `llm-wiki/reference/tables/hrms.md` |
| `TModuleMenuMapping` | `HRMS-DATABASE/HRMS/DML/32473-32475-80415/4.1-DML - TModuleMenuMapping.sql` | Menu to module, including General (`ModuleID` null, `IsDefault` 1) | — |
| `TTabDetails` | `HRMS-DATABASE/HRMS/TABLES/TTabDetails.sql` | Tabs on a menu | `llm-wiki/reference/tables/hrms.md` |
| `TRoleTabDetails` | `HRMS-DATABASE/HRMS/TABLES/TRoleTabDetails.sql` | Role tab grants | `llm-wiki/reference/tables/hrms.md` |
| `TRolePagesMapping` | `HRMS-DATABASE/HRMS/TABLES/TRolePagesMapping.sql` | Role page grants. `PageId` stores `MenuId` | `llm-wiki/reference/tables/hrms.md` |
| `TRoles` | read inline by `getDefaultRoles` | Default roles for the Tab Manager dropdown | `llm-wiki/reference/tables/hrms.md` |
| `TEmployerModule` | read inline by `getMenuOrgs` and by `SP_AdminWM_GetHRMSModules` | Modules licensed to an employer | `llm-wiki/reference/tables/hrms.md` |
| `TAccessRightsTemplateDefault` | `HRMS-DATABASE/HRMS/DDL/10011_CREATE.sql` | Versioned JSON template updated after a menu save with pending changes, and after tab access save | — |

## Table relationships

`TABLES/` scripts declare columns. The only foreign key among these tables is `TRoleTabDetails.TabId` → `TTabDetails.Tabid`. Menu, hierarchy, module, page, and role links are enforced in `MenuManagerDAL.js` and the role procedures, not by declared keys. `tMenuDetails` and `TMenuHierarchy` declare no primary key. `TDynamicMenuHierarchy` stores the tree as XML (`DynamicMenuXML`), not as child rows.

```mermaid
erDiagram
  tMenuDetails ||--o{ TMenuHierarchy : "MenuId (no FK declared)"
  tMenuDetails ||--o{ TTabDetails : "MenuId (no FK declared)"
  tMenuDetails ||--o{ TModuleMenuMapping : "MenuId (no FK declared)"
  tMenuDetails ||--o{ TRolePagesMapping : "PageId is MenuId (no FK declared)"
  TDynamicMenuHierarchy }o--|| tMenuDetails : "XML Value is MenuId (no FK declared)"
  THrmsModules ||--o{ TModuleMenuMapping : "ModuleId (no FK declared)"
  THrmsModules ||--o{ TEmployerModule : "HrmsModuleID (no FK declared)"
  TTabDetails ||--o{ TRoleTabDetails : "TabId FK"
  TRoles ||--o{ TRoleTabDetails : "RoleId (no FK declared)"
  TRoles ||--o{ TRolePagesMapping : "RoleID (no FK declared)"
```

## Known gaps

- Most persist and read paths are inline SQL in `MenuManagerDAL.js`, not stored procedures.
- `TModuleMenuMapping` is not under `HRMS-DATABASE/HRMS/TABLES/`. Its create-and-seed script is `DML/32473-32475-80415/4.1-DML - TModuleMenuMapping.sql` (that script drops and recreates the table). There is no catalog row in `llm-wiki/reference/tables/hrms.md`.
- `TModuleMenuMappingHistory` is inserted by `copyModuleMenuMappingToHistory` (`MenuManagerDAL.js:782`). No `CREATE TABLE` for it was found under `HRMS-DATABASE`.
- `TAccessRightsTemplateDefault` is created in `DDL/10011_CREATE.sql` and has no catalog row in `llm-wiki/reference/tables/hrms.md`.
- `UPDATE_MENU_ITEM` and `ASSIGN_MENU_TREE` constants and slices have no matching routes, and no component dispatches them.
- `GET /api/menuManagement/menuItems` is registered and unused by `MenuManager_React`.
- `getMenuItemDetails` hard-codes `EmployerId = 0`, so the details panel always reads the base organisation row.
- The React module dropdown sends `employeeId`. `dashboardController.WorkflowCategory` reads only `employerid`.
- `SP_AdminWM_GetHRMSModules.sql` begins with `USE [HRM-CL-Prod]`.
- On revoke, `Sp_DelRoleTabDetail` removes the tab grant only. `TRolePagesMapping` is left in place.
- After `saveTabAccess`, `syncAllTabsToDefaultTemplate` runs best-effort. A sync failure is logged and the HTTP response still succeeds.
- Organisation copy continues after a per-employer failure. The response lists `failedOrganizations` so the administrator can tick **Apply existing menu only** and retry. A failed copy does not roll back the employer 0 save.
- SystemModel-2 does not name `MenuMaster.aspx` or Menu Manager.

## Reference

Confidence is high for the React → Core API → `MenuManagerDAL` path and for the procedures listed. Inline SQL for the menu writes, history copies, tab lookups, and the default-template insert was read in the DAL files. No domain page supplies an ER diagram, so the relationships above come from the `CREATE TABLE` scripts.

### SourceCode

- `docs/SystemModels/SystemModel-2/` was searched. No page covers Menu Manager.
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/MenuMaster.aspx`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/MenuMaster.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/App.jsx`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/Common/apiURLConstants.js`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/Containers/MenuManager/Index.jsx`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/Components/ActionBar/ActionBar.jsx`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/Components/OrganizationsView/OrganizationsView.jsx`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/store/slices/treeSlice.js`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/store/slices/assignTreeSlice.js`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/store/slices/tabManagerSlice.js`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/store/slices/organizationSlice.js`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/store/slices/modulesSlice.js`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/store/slices/menuDetailsSlice.js`
- `HRMS.Web/HRMS.Web/HRM/MenuManager_React/src/store/slices/updateMenuSlice.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/app.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/MenuManagerRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/routeIndex.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/DashBoardRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/MenuManagerController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Controllers/dashboardController.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/BusinessLogicLayer/MenuManagerBLL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/MenuManagerDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/dashBoardDAL.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/AccessRightsManagementDAL.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/ActivityLog/ActivityLog.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md`
- `llm-wiki/architecture/auth-flow.md`
- `llm-wiki/domain/` has no Menu Manager page and no `erDiagram` for these tables
- `HRMS-DATABASE/HRMS/TABLES/TDynamicMenuHierarchy.sql`
- `HRMS-DATABASE/HRMS/TABLES/tMenuDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TMenuHierarchy.sql`
- `HRMS-DATABASE/HRMS/TABLES/TTabDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRoleTabDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRolePagesMapping.sql`
- `HRMS-DATABASE/HRMS/DDL/10011_CREATE.sql`
- `HRMS-DATABASE/HRMS/DML/32473-32475-80415/4.1-DML - TModuleMenuMapping.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetDynamicMenuHierarchy.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsRoleTabDetail.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsRolePagesMapping.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_DelRoleTabDetail.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminWM_GetHRMSModules.sql`
