---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Disable User
---

# Disable User

## Overview

An administrator needs to stop someone signing in without running a full employee exit. On **Admin Configuration → User Management → Disable User** (menu id `39`, under User Management id `12`) they pick an organization when the global-access control is shown, tick one or more active users, confirm, and click **Disable User**. Each selected account is soft-disabled: a snapshot is inserted into `TUsersHistory`, then `TUsers.IsActive` becomes `N`, so that login drops out of the active-user picker. The employee HR record is left alone.

**Who's involved:**

- **Administrator** (`UserType` `A`) or an employee with this menu — picks users and disables them. Non–super-admin users lose the Disable button when their tab grant for menu id `39` is view-only.
- **Super Admin** (`UserType` `S`) — skips the tab show/hide check. The active list shows administrator accounts (`UserType` `A`) when the caller is a super admin, non-admin users when the caller is an administrator, and employees when the caller is an employee.

This is login disable only. Separation deactivate (`SP_SEP_DeActivateEmployee` and its `DISABLE` branch) is a different path that can also flip login flags during exit; see `llm-wiki/domain/employee-lifecycle.md`. Identity tables are catalogued in `llm-wiki/reference/tables/hrms.md` (`TUsers`, `TUsersHistory`, `TUserEmployee`). Role and employer links are drawn in `llm-wiki/domain/concept-map.md`. `docs/SystemModels/SystemModel-2` has no workflow page for this screen.

## Workflow

```mermaid
flowchart TD
  Open["Admin opens DisableUser.aspx"] --> Act["CommonUtil.LogActivity"]
  Act --> ActSP["Sp_InsertActivityLog"]
  Open --> First{"First open?"}
  First -->|yes| Audit["DBHelper.AuditTrail"]
  Audit --> AuditSP["SP_InsertAuditTrail"]
  First -->|yes| Org["ucGlobalAccessEmployer binds organizations"]
  Org --> Access{"Global access Y?"}
  Access -->|yes| OrgSP["SP_GetGlobalAccessEmployerList"]
  Access -->|no, super admin| Child["sp_GetChildOrganisations"]
  Access -->|no, other users| Locked["Own employer only, dropdown hidden"]
  OrgSP --> Super{"Super admin and org 0 missing?"}
  Child --> Super
  Super -->|yes| Org0["SP_AdminORG_GetEmployerDet for employer 0"]
  First -->|yes| List["UserManagementDAL.GetActiveUserList"]
  Change["Organization selection change"] --> List
  List --> ListSP["SP_AdminUM_GetActiveUserList"]
  ListSP --> Pick[("TUsers IsActive Y with TEmployee and TUserEmployee")]
  Click["Disable User click"] --> Valid{"Users checked?"}
  Valid -->|no| Warn["Warning notification"]
  Valid -->|yes| Loop["Each checked UserID"]
  Loop --> Dis["UserManagementDAL.DisableUser"]
  Dis --> DisSP["SP_AdminUM_DisableUser"]
  DisSP --> Hist[("Insert TUsersHistory")]
  DisSP --> Users[("TUsers IsActive N")]
  Loop --> Reload["Reload active-user list"]
```

Caller `UserType` shapes the picker inside `SP_AdminUM_GetActiveUserList`. The organization list is shared control behavior, not a procedure owned by this page.

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Disable User
  participant App as App
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin disables selected login accounts
  Admin->>UI: Confirm and click Disable User
  UI->>App: btnDisableUser_Click postback
  loop Each checked user
    App->>SP: SP_AdminUM_DisableUser
    SP->>DB: Insert TUsersHistory then set TUsers.IsActive to N
  end
  App->>SP: SP_AdminUM_GetActiveUserList
  SP->>DB: Return remaining active users
  Note over Admin,DB: End - selected logins are inactive and gone from the picker
```

## Entry points

The live screen is the WebForms page `HRM/UserManagement/DisableUser.aspx`. There is no React route and no Core API controller for this action. SystemModel-2 does not name a competing entry point.

| Entry point | Purpose | Live? |
|---|---|---|
| `~/HRM/UserManagement/DisableUser.aspx` (menu id `USER_MGMT_DISABLE_USER = 39`) | Pick organization and active users, disable login | Yes |
| `btnDisableUser_Click` | Disable each checked `UserID` | Yes. Hidden when a non–super-admin tab grant is not editable |
| `ucGlobalAccessEmployer` selection change | Reload the active-user list for the selected employer | Yes |
| `cboDisableOrgUser_SelectedIndexChanged` | Would reload users | Markup does not wire this handler; dead code in the code-behind |

## Code → database call chain

The page calls `UserManagementDAL` directly. There is no `UserManagementBLL` on this path. Organization binding lives in the shared user control and runs on its first load.

| Step | Entry point | App code | Stored procedure |
|---|---|---|---|
| Activity log on every load | `DisableUser.aspx.cs:42` | `CommonUtil.LogActivity` (`Common.cs:53`) → `LogUserActivity.LogActivity` (`LogUserActivity.cs:36`) → `ActivityLog.LogActivityAsync` (`ActivityLog.cs:22`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`) | `Sp_InsertActivityLog` |
| Audit the first open | `DisableUser.aspx.cs:47` | `DBHelper.AuditTrail` (`DBHelper.cs:218`) | `SP_InsertAuditTrail` |
| Organizations when global access is Y | `ucGlobalAccessEmployer.ascx.cs:251` | `WebCommon.GetGlobalAccessEmployerList` (`Web.Common.cs:548`) → `DBHelper.GetGlobalAccessEmployerList` (`DBHelper.cs:3194`) | `SP_GetGlobalAccessEmployerList` |
| Organizations when global access is N and caller is super admin | `ucGlobalAccessEmployer.ascx.cs:190` | `EmployeeHelper.GetAllEmployers` (`EmployeeHelper.cs:24`) | `sp_GetChildOrganisations` |
| Employer 0 label for super admin when that row is missing from the list | `ucGlobalAccessEmployer.ascx.cs:198` and `:259` | `EmployerDal.GetSelectedEmployerDetails` (`EmployerDAL.cs:497`) | `SP_AdminORG_GetEmployerDet` |
| Active user picker | `DisableUser.aspx.cs:126` (also `:49`, `:61`, `:89`) | `UserManagementDAL.GetActiveUserList` (`UserManagementDAL.cs:41`) | `SP_AdminUM_GetActiveUserList` |
| Disable selected users | `DisableUser.aspx.cs:79` | `UserManagementDAL.DisableUser` (`UserManagementDAL.cs:54`) | `SP_AdminUM_DisableUser` |
| Tab editability for non–super-admin | `DisableUser.aspx.cs:108` | `WebCommonTab.GetTabsByMenu` (`Web.Common.Tab.cs:59`) | Session lists only. No stored procedure on this call |
| Employer id when the control selection is not already positive | `DisableUser.aspx.cs:22` | `BasePage.getEmployerIdForGlobalAccess` (`BasePage.cs:58`) | None. Session selected employer when global access is Y, otherwise the logged-in employer |

`DBConstant.cs` maps `SP_DisableUser` to `SP_AdminUM_DisableUser` and `SP_GetActiveUserList` to `SP_AdminUM_GetActiveUserList`. `SP_AdminUM_GetActiveUserList` opens encryption keys and calls `Fn_GetEmployeeName` and `FN_ConvertBase64ToSTR` before `SP_CloseEncryptionKey`. `SP_AdminUM_DisableUser` has no nested procedure or function calls. `Sp_InsertActivityLog` reads `TRoles`, `TUsers`, and `TUserEmployee` to store `UserRole` on `TActivityLog`.

## API endpoints

This screen is a WebForms postback. The button’s client handler shows an alertify confirm (“Are you sure you want to disable Employee?”) and then clicks the same button; `btnDisableUser_Click` runs on that postback. There is no `[WebMethod]`, no PageMethod, and no Core API controller on `DisableUser.aspx`.

## Stored procedures & tables involved

Inventory paths are the `sqlFile` entries on `HRMS-DATABASE/HRMS/changelog/baseline-inventory-storeprocedure.xml`. Procedure explainers, where published, are under `/docs/database/hrms/`.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `SP_AdminUM_DisableUser` | `STOREPROCEDURE/SP_AdminUM_DisableUser.sql` | History snapshot, then set `TUsers.IsActive` to `N` for the user and employer | No domain page. Contrast with separation disable in `llm-wiki/domain/employee-lifecycle.md` |
| `SP_AdminUM_GetActiveUserList` | `STOREPROCEDURE/SP_AdminUM_GetActiveUserList.sql` | Active users the picker may select, filtered by caller `UserType` | `llm-wiki/reference/tables/hrms.md` |
| `SP_GetGlobalAccessEmployerList` | `STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Employers on the user’s global-access list | `llm-wiki/domain/concept-map.md` |
| `sp_GetChildOrganisations` | `STOREPROCEDURE/sp_GetChildOrganisations.sql` | Child organizations for a super admin without global access | `llm-wiki/domain/concept-map.md` |
| `SP_AdminORG_GetEmployerDet` | `STOREPROCEDURE/SP_AdminORG_GetEmployerDet.sql` | Name for employer id `0` inserted at the top of the super-admin list | `llm-wiki/reference/tables/hrms.md` (`TEmployerDetails`) |
| `SP_InsertAuditTrail` | `STOREPROCEDURE/SP_InsertAuditTrail.sql` | Page-open row in `TAuditTrail` | No domain page |
| `Sp_InsertActivityLog` | `STOREPROCEDURE/Sp_InsertActivityLog.sql` | Activity row for activity type Disable User (`327`) in `TActivityLog` | No domain page |

Nested one level from `SP_AdminUM_GetActiveUserList`: `Sp_OpenEncryptionKeys`, `Fn_GetEmployeeName`, `FN_ConvertBase64ToSTR`, `SP_CloseEncryptionKey`.

Tables the disable and picker touch: `TUsers` (update), `TUsersHistory` (insert), `TEmployee` and `TUserEmployee` (read). The organization list also reads `TEmployerDetails` (and licence/hierarchy tables inside `sp_GetChildOrganisations`). `llm-wiki/reference/tables/hrms.md` catalogs `TUsers`, `TUsersHistory`, and `TUserEmployee`. `llm-wiki/domain/concept-map.md` draws `TUsers.RoleID` → `TRoles` as a declared FK and user↔employee via `TUserEmployee` by convention.

## Table relationships

Declared foreign keys follow `llm-wiki/domain/concept-map.md`. Columns joined without a foreign key are labeled **no FK declared**, matching that page’s by-convention links. `TUsersHistory` is not in the concept-map diagram; its columns come from `TUsersHistory.sql`. Soft-disable is not the employee-exit graph in `llm-wiki/domain/employee-lifecycle.md`.

```mermaid
erDiagram
  TUsers }o--|| TRoles : "RoleID declared FK"
  TUsers }o--o| TEmployerDetails : "Employerid no FK declared"
  TUsersHistory }o--|| TUsers : "UserID no FK declared"
  TUserEmployee }o--|| TUsers : "UserID no FK declared"
  TUserEmployee }o--|| TEmployee : "EmployeeID no FK declared"
  TEmployee }o--|| TEmployerDetails : "Employerid no FK declared"
```

`TUsersHistory.sql` and `TUserEmployee.sql` declare no foreign keys. `TUsers.sql` declares only `RoleID` → `TRoles.RoleID`. `TEmployee.sql` does not declare an `Employerid` foreign key.

## Known gaps

- SystemModel-2 has no workflow or context page for Disable User. The live path is the WebForms page and DAL.
- `SP_AdminUM_DisableUser` does not deactivate `TEmployee`, clear devices, or update `TRecruiter`. Separation’s `DISABLE` branch in `llm-wiki/domain/employee-lifecycle.md` is a different procedure.
- `STOREPROCEDURE/SP_DisableUser.sql` is still in the inventory and performs the same `TUsersHistory` / `TUsers` write, with commented updates to `TEmployee.IsActive` and `TEmployeeInfo.DOT`. The application constant points at `SP_AdminUM_DisableUser`, so this sibling is not on the live path.
- The history insert omits `TUsersHistory.Employerid` and `IsGlobalAccess` even though those columns exist and the update filters by employer.
- Declared error variables in `SP_AdminUM_DisableUser` are unused. There is no in-procedure transaction or `TRY`/`CATCH`.
- `cboDisableOrgUser_SelectedIndexChanged` is unused. The aspx has no control with that id.
- Tab show/hide for non–super-admin reads session-cached tab lists only. This page does not call `Sp_AdminRoleM_GetTabRoleDet` or `Sp_GetTabUserDetails`.
- `SelectedEmployerId` on the organization control is not view state. On the disable postback the page uses `BasePage.getEmployerIdForGlobalAccess`, which reads the session organization only when global access is `Y`. A super admin without global access can reload the picker for another organization, then the disable call still filters `TUsers` by the logged-in employer, so checked users from the other organization are not updated.
- The client confirm runs only when the combo reports a selected item. A checkbox-only selection still posts back, and `validateData` rejects an empty check list.
- There is no `URL_USER_MGMT_DISABLE_USER` constant next to `URL_USER_WIN_LOGIN_SETUP` in `Constants.cs`. The aspx path is the entry URL.

## Reference

High confidence on the postbacks, the organization-control branches, and the procedures they execute. Disable itself has no callees. The employer-id fallback on postback is read from `BasePage` and the control property, not from a stored procedure.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/UserManagement/DisableUser.aspx` and `DisableUser.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/CustomControls/ucGlobalAccessEmployer.ascx.cs`
- `HRMS.Web/HRMS.Web/Common/Web.Common.cs` and `Web.Common.Tab.cs`
- `HRMS.Web/HRMS.Web/Common/BasePage.cs` (`getEmployerIdForGlobalAccess`)
- `HRMS.Shared/HRMS.DataAccessLayer/UserManagement/UserManagementDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/EmployeeHelper.cs` (`GetAllEmployers`)
- `HRMS.Shared/HRMS.DataAccessLayer/Employer/EmployerDAL.cs` (`GetSelectedEmployerDetails`)
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs` (`AuditTrail`, `GetGlobalAccessEmployerList`)
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs` (`SP_GetActiveUserList` → `SP_AdminUM_GetActiveUserList`, `SP_DisableUser` → `SP_AdminUM_DisableUser`, `SP_GetSelectedEmployerDetails` → `SP_AdminORG_GetEmployerDet`)
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`DisableUser = 327`, `USER_MGMT_DISABLE_USER = 39`)
- `HRMS.Shared/HRMS.Common/Common.cs` (`LogActivity`)
- `HRMS.Shared/TDG.ActivityAuditLog/Activity/LogUserActivity.cs`, `ActivityLog/ActivityLog.cs`, `DAL/ActivityHelper.cs`

### TDG HRMS DB

- `llm-wiki/domain/employee-lifecycle.md` (disable versus deactivate)
- `llm-wiki/domain/concept-map.md`
- `llm-wiki/reference/tables/hrms.md`
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` (Admin Configuration → User Management → Disable User, value `39`)
- `HRMS-DATABASE/HRMS/TABLES/TUsers.sql`, `TUsersHistory.sql`, `TUserEmployee.sql`, `TEmployee.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminUM_DisableUser.sql`, `SP_DisableUser.sql`, `SP_AdminUM_GetActiveUserList.sql`, `SP_GetGlobalAccessEmployerList.sql`, `sp_GetChildOrganisations.sql`, `SP_AdminORG_GetEmployerDet.sql`, `SP_InsertAuditTrail.sql`, `Sp_InsertActivityLog.sql`
