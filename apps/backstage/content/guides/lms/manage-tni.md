---
confidence: high
last-analyzed: 2026-12-16
menu: LMS
submenu: Manage TNI
---

# Manage TNI

## Overview

An LMS coordinator needs a window in which employees, and then their managers, can say what training they need this year. They open **LMS → TNI Setup → Manage TNI** (left-nav values 110 → 117 → 112 in `Tmenudetails DML.sql`) and create a **TNI cycle**: the organisation (and optionally business units or named employees), the year, one or more quarters, a date the cycle stays **Active for Employees**, and a later date it stays **Active for Managers**. Save writes an unpublished row. Until someone with claim `TR016` clicks the publish icon, nobody is invited.

Publish flips the cycle to published and queues a `TR-PublishTNI` email to every in-scope active employee. After that, employees submit topics against this cycle on Team Training Needs. The grid labelled **TNI Requests** lists every cycle for the organisations the coordinator can see. Clicking a TNI Id opens Team Training Needs for that cycle (`CanIEdit: false`). Edit and delete appear only while the cycle is still **Active** (`ManagerSubmitTill` is still on or after UTC today). The publish icon is the only action that also requires `TR016`; edit and delete stay on Active rows without that claim. The grid’s Excel icon exports the current rows in the browser (`TNIRequests`) and does not call the database.

**Who's involved:**

- **LMS coordinator / admin** — creates, edits, and deletes cycles, and publishes them when they hold `TR016`. Organisation pickers appear when `roleId === 1` or claim `TR022` (global access).
- **Employee** — receives the publish email and later submits needs against the cycle on a different screen.
- **Manager** — uses the later-closing date stored here as `ManagerSubmitTill`. Their team-needs page is `managerTNI.js`, a different route.

There is **no** `llm-wiki/domain` lifecycle page for LMS. Table names come from `llm-wiki/reference/tables/training.md` and `llm-wiki/architecture/module-catalog.md` (the `Training` satellite database). `TTNI_SETUP` declares **no foreign keys** and no primary key. This page is the application call chain those catalogs do not cover.

Sibling left-nav items **Trainings**, **Reports**, and **Calendar** share the same React bundle and are separate menu pages. **Manage Goal Setting** (value 118) is the other child under **TNI Setup** and stores hour targets, not cycles.

## Workflow

```mermaid
flowchart TD
  Nav["LMS TNI Setup Manage TNI"] --> Page["ManageTNISetup.aspx"]
  Page --> SPA["adminTNISetup"]
  SPA -->|"mount"| List["GET /TNI/getAdminTNIList"]
  List --> ListDAL["TNI_DAL.GetAdminTNIList"]
  ListDAL --> ListSP["Sp_TR_GetTNIList"]
  ListSP --> Setup[("TTNI_SETUP")]
  SPA -->|"Save"| Save["POST /TNI/insertTNISetUpDetails"]
  Save --> SaveDAL["TNI_DAL.InsertTNISetUpDetails"]
  SaveDAL --> SaveSP["Sp_TR_InsUpdTNISetUpDetails"]
  SaveSP -->|"TNIId = 0"| Ins[("TTNI_SETUP insert IsPublished=0")]
  SaveSP -->|"TNIId greater than 0"| Upd[("TTNI_SETUP update")]
  SPA -->|"Publish when TR016"| Pub["POST /TNI/updateTNIPublishedFlag"]
  Pub --> PubDAL["TNI_DAL.UpdateTNIPublishedFlag"]
  PubDAL --> PubSP["Sp_TR_UpdateTNIPublishedFlag"]
  PubSP --> PubRow[("TTNI_SETUP.IsPublished=1")]
  PubSP --> Mail[("TEMAIL_NOTIFICATION TR-PublishTNI")]
  SPA -->|"Delete"| Del["DELETE /TNI/deleteTNIDetails"]
  Del --> DelDAL["TNI_DAL.DeleteTNIDetails"]
  DelDAL --> DelSP["Sp_TR_DeleteTNIDetails"]
  DelSP --> Gone[("TTNI_SETUP row removed")]
  SPA -->|"click TNI Id"| Team["TeamTrainingNeeds"]
```

`IsActive` on the grid is computed in `Sp_TR_GetTNIList`: Active when `ManagerSubmitTill` is still on or after UTC today, otherwise InActive. `IsPublished` is Yes/No from `TTNI_SETUP.IsPublished`. New rows start unpublished (`0`). Before publish, the SPA looks for another **published and still Active** cycle for the same employer that already covers the same employees or business units.

## Request journey

The coordinator request that creates the cycle is **Save**. **Publish** is a second request on the same screen: same actor, different terminal state (emails queued). Delete is the third write.

```mermaid
sequenceDiagram
  autonumber
  actor Coordinator
  participant UI as ManageTNISetup.aspx
  participant App as Training API v1
  participant SP as Stored procedure
  participant DB as Training database

  Note over Coordinator,DB: Start - coordinator opens Manage TNI
  Coordinator->>UI: open LMS TNI Setup Manage TNI
  UI->>App: GET /TNI/getAdminTNIList
  App->>SP: Sp_TR_GetTNIList
  SP->>DB: SELECT TTNI_SETUP plus employer BU and employee names
  DB-->>UI: TNI Requests grid
  alt coordinator saves a new or edited cycle
    Coordinator->>UI: year quarter dates audience then Save
    UI->>App: POST /TNI/insertTNISetUpDetails
    App->>SP: Sp_TR_InsUpdTNISetUpDetails
    SP->>DB: INSERT or UPDATE TTNI_SETUP
    Note over Coordinator,DB: End - unpublished cycle on the grid
  else coordinator publishes with TR016
    Coordinator->>UI: publish icon on an Active row
    UI->>App: POST /TNI/updateTNIPublishedFlag
    App->>SP: Sp_TR_UpdateTNIPublishedFlag
    SP->>DB: TTNI_SETUP.IsPublished = 1
    SP->>DB: INSERT TEMAIL_NOTIFICATION TR-PublishTNI
    Note over Coordinator,DB: End - published cycle and queued emails
  else coordinator deletes an Active row
    Coordinator->>UI: trash then confirm
    UI->>App: DELETE /TNI/deleteTNIDetails
    App->>SP: Sp_TR_DeleteTNIDetails
    SP->>DB: DELETE TTNI_SETUP for that TNIId
    Note over Coordinator,DB: End - row gone from the grid
  end
```

Employees submitting topics against the published cycle happens on Team Training Needs (`employeeTrainingNeeds.js`) and Employee TNI (`employeeTNI.js`). Those screens are a different request.

## Entry points

> `ManageTNISetup.aspx` is the live **LMS → TNI Setup → Manage TNI** shell. It loads the same Training React bundle as Trainings / Reports / Calendar (`TrainingBuildAssets`). `RouteConstants.MANAGE_TNI_SETUP` is `/HRM/Training/ManageTNISetup.aspx` and maps to `adminTNISetup` in `routes.js` (line 90). The route is **not** wrapped in `Authorization([...])`; publish is gated in the SPA by `TR016`, and the organisation pickers by `roleId === 1` or `TR022`. `managerTNI.js` (`TNI_MANAGE_TEAM_NEEDS` / `/HRM/Training/TeamTNIDetails`) is the manager team-needs page. `trainingGoalList.js` is **Manage Goal Setting**. `docs/SystemModels/SystemModel-2` has no page for this feature.

| UI page / route | Purpose |
|---|---|
| `/HRM/Training/ManageTNISetup.aspx` | LMS → TNI Setup → Manage TNI. Hidden fields stamp employee, employer, role, and business-unit label for the SPA. Hosts the cycle form and TNI Requests grid. Page load logs activity `ManageTNISetup` (412). |
| `/HRM/Training/TeamTrainingNeeds` | Opened when the coordinator clicks a TNI Id (`state.EmployerId`, `state.TNIId`, `CanIEdit: false`). Employee and manager submissions for that cycle. |

`RouteConstants.ADMIN_TNI_LIST` (`/HRM/Training/TNIList`) has no `<Route>` in `routes.js`.

## Code → database call chain

Live SPA constants are **v1** (`/TNI/…`, `/Employee/…`, `/common/…`, `/training/…` in `apiURLConstants.js` lines 127–215). The v2 block is line-commented. The v3 twins sit inside a block comment (`/*` at line 504 through `*/` at line 750).

There is **no BLL** on the Manage TNI writes. `TNIController` constructs `TNI_BLL` for employee-topic and goal-setting actions, and calls `TNI_DAL` directly for list, insert/update, publish, and delete.

| Entry point | DAL / BLL method (`file:line`) | Stored procedure |
|---|---|---|
| Page load (TNI Requests grid) | `GetAdminTNIList` (`TNI_DAL.js:165`) via `TNIController.js:82` | `Sp_TR_GetTNIList` |
| Save (create or edit cycle) | `InsertTNISetUpDetails` (`TNI_DAL.js:86`) via `TNIController.js:40` | `Sp_TR_InsUpdTNISetUpDetails` |
| Publish icon | `UpdateTNIPublishedFlag` (`TNI_DAL.js:112`) via `TNIController.js:51` | `Sp_TR_UpdateTNIPublishedFlag` |
| Delete confirm | `DeleteTNIDetails` (`TNI_DAL.js:210`) via `TNIController.js:115` | `Sp_TR_DeleteTNIDetails` |
| Org picker (role 1 / `TR022`) | `GetGlobalAccessEmployerList` (`employeeDAL.js:194`) via `employeeController.js:105` | `SP_GetGlobalAccessEmployerList` (Training synonym → core HRMS) |
| Employee chips / edit hydrate | `GetEmployeeDetails` (`employeeDAL.js:49`) via `employeeController.js:19` | `Sp_TR_AllSearchEmployee` |
| Business-unit tree (edit hydrate) | `ViewCostCenterDetails` (`employeeDAL.js:33`) via `employeeController.js:29` | `Sp_TR_GetUnitNames` |
| Business-unit tree (create) | `GetOrganisationHierarchy` (`commonDAL.js:87`) via `commonController.js:45` | `sp_GetOrganisationHierarchy` (core HRMS; DAL uses the `"core"` connection) |
| Overlap check vs already-notified employees | `getEmailNotificationList` (`trainingDAL.js:2004`) via `trainingController.js:936` | `USP_Email_Notification_List` (`ModulePageName = TR-PublishTNI`) |

v3 `TNIController_v3.js` still exists. `GetAdminTNIList` (line 92) calls `GetIsEmployer_CustNoisValidAccess` (`TNI_DAL_v3.js:348` → `SP_Employer_CustNo_isValid`) and returns 403 when the flag is false. Insert, publish, and delete on v3 skip that gate. This page does not call v3 while the v3 constants remain commented.

## API endpoints

The Training Node app mounts three generations (`app.js` line 45 → `routeIndex.js`: `/api/TNI`, `/api/v2/TNI`, `/api/v3/TNI`). This feature's live constants are **v1**. There is no WebForms postback DAL — `ManageTNISetup.aspx.cs` only stamps session and logs activity `ManageTNISetup` (412). v1 `authMiddleware.js` does not verify JWT (the `jwt.verify` block is commented; it always `next()`). Every v1 TNI route still passes through that middleware.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/TNI/getAdminTNIList` | query `EmployerId` (int, required), `EmployerIds` (comma list, optional — DAL treats a falsy value as null and the proc then uses `EmployerId`) | TNI Requests grid | `TNIController.js:82` |
| `POST` | `/api/TNI/insertTNISetUpDetails` | body `TNIId` (int, `0` insert / else update), `Year` (int, required), `Quarter` (array of quarter numbers from the SPA, bound as `varchar(50)`), `openTill` (datetime, employee window), `ManagerSubmitTill` (datetime, manager window), `CreatedBy` (int), `EmployerId` (int, logged-in employer), `EmployerIds` (comma list of selected orgs), `BusinessUnitIds` (comma list or null), `EmployeeIDs` (comma list or null) | Create or edit a cycle | `TNIController.js:40` |
| `POST` | `/api/TNI/updateTNIPublishedFlag` | body `TNIId` (int, required), `UpdatedBy` (int, required), `BusinessUnitIds` (comma list or null), `EmployeeIds` (comma list or null) | Publish; queue `TR-PublishTNI` emails to in-scope active employees | `TNIController.js:51` |
| `DELETE` | `/api/TNI/deleteTNIDetails` | query `TNIId` (int, required) | Hard-delete the `TTNI_SETUP` row | `TNIController.js:115` |
| `GET` | `/api/Employee/GetGlobalAccessEmployerList` | query `employeeId` (int, required) | Organisations for the form and grid filter | `employeeController.js:105` |
| `GET` | `/api/Employee/GetEmployeeDetails` | query `EmployeeId`, `EmployerId`, `SearchKey` (empty here), `SearchType` (`A` here), `CountryId` (`-1` here) | Employee list used to hydrate chips on edit | `employeeController.js:19` |
| `GET` | `/api/Employee/ViewCostCenterDetails` | query `employerId`, `employeeId`, `viewType` (empty string here) | Cost-center rows used to hydrate BU badges on edit | `employeeController.js:29` |
| `GET` | `/api/common/getOrganisationHierarchy` | query `EmployerId` (int, required) | BU tree for create | `commonController.js:45` |
| `GET` | `/api/training/getEmailNotificationList` | query `EmployerId` (int, required), `ModuleName` (`TR-PublishTNI`) | Overlap check against employees already queued a publish email | `trainingController.js:936` |

Required form fields in the SPA before Save: organisation, year, at least one quarter, employee date, manager date. The SPA also rejects Save when the employee date is not earlier than the manager date, or when year/quarter plus audience overlaps another cycle on the current grid.

## Stored procedures & tables involved

> Live cycle data is **`TTNI_SETUP`** in the Training database. List and publish also read core-HRMS employee and org synonyms. **`Sp_TR_InsertTNISubmitReminder`** is a reminder job against published cycles still inside `OpenTill`; this SPA never calls it. **`TTNI_EmployeeTrainings`** holds employee and manager topic rows for a cycle and is not read or written by Manage TNI.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `TTNI_SETUP` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/TTNI_SETUP.sql` | One cycle per selected employer on insert. `TNIId` IDENTITY. No PRIMARY KEY and no FK in the script. `Quarter` is `varchar(50)`. `BusinessUnitIds` / `EmployeeIDs` are comma lists or null (null = whole employer). | `llm-wiki/reference/tables/training.md` |
| `TEMAIL_NOTIFICATION` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/TEMAIL_NOTIFICATION.sql` | Publish inserts `ModulePageName = TR-PublishTNI`, `NotificationType = NOTIFICATIONONLY`, `RequestId = TNIId`, `Status = N`. Clustered PK on `ID`. No FK to `TTNI_SETUP`. | same |
| `TEmployerDetails` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployerDetails.sql` | Organisation name on the grid. Synonym to core `dbo.TEmployerDetails`. | core employer in `llm-wiki/reference/tables/hrms.md` |
| `TEMPLOYEE` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEMPLOYEE.sql` | Active employees for CustomEmployees and the publish audience. | same |
| `TEmployeeInfo` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployeeInfo.sql` | Employment number and business-unit id for those employees. Names come from `Fn_GetEmployeeName`. | same |
| `TOrgHierarchyDetails` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TOrgHierarchyDetails.sql` | Unit names for CustomBUs. | same |
| `TTNI_EmployeeTrainings` | `HRMS-DATABASE/HRMS-TRAINING/TABLES/TTNI_EmployeeTrainings.sql` | Employee-proposed topics for a cycle. `TNIId` has no FK. Not on this page's write path. | `llm-wiki/reference/tables/training.md` |
| `Sp_TR_GetTNIList` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetTNIList.sql` | Admin grid. Derives `IsActive` / `IsPublished` and concatenates CustomBUs / CustomEmployees. | — |
| `Sp_TR_InsUpdTNISetUpDetails` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_InsUpdTNISetUpDetails.sql` | When `TNIId = 0`, insert one unpublished row per id in `EmployerIds`. Otherwise update by `TNIId` and `EmployerId` (the proc copies `EmployerIds` into `EmployerId` when `EmployerIds` is not null). | — |
| `Sp_TR_UpdateTNIPublishedFlag` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_UpdateTNIPublishedFlag.sql` | Set `IsPublished = 1`. Queue emails to active employees in the BU and/or named-employee audience (whole employer when both are null). | — |
| `Sp_TR_DeleteTNIDetails` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_DeleteTNIDetails.sql` | `DELETE TTNI_SETUP WHERE TNIId = @pTNIId`. Does not touch employee trainings or emails. | — |
| `USP_Email_Notification_List` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/USP_Email_Notification_List.sql` | Overlap helper. Reads `TEMAIL_NOTIFICATION` for the given employer and `ModulePageName`. | — |
| `SP_GetGlobalAccessEmployerList` | `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/SP_GetGlobalAccessEmployerList.sql` → `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetGlobalAccessEmployerList.sql` | Org dropdown. | — |
| `sp_GetOrganisationHierarchy` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetOrganisationHierarchy.sql` | BU tree XML (core connection). | — |
| `Sp_TR_GetUnitNames` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetUnitNames.sql` | Cost centers for edit hydrate. | — |
| `Sp_TR_InsertTNISubmitReminder` | `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_InsertTNISubmitReminder.sql` | Scheduler reminder for published cycles still inside `OpenTill`. Not called from this SPA. | — |
| `TCLAIM` / `TCLAIM_ASSIGNMENT` | Training DB | LMS claims. `TR016` is publish on this page (`claimConstants.js`). `TR017` is Manage Goal Setting. `TR022` is global org access. | `llm-wiki/reference/tables/training.md` |

## Table relationships

Declared FKs are taken from each table's `CREATE TABLE`. `TTNI_SETUP` has none. `TEMAIL_NOTIFICATION` has a primary key on `ID` and no foreign key. Edges below are the joins the live procedures actually use.

```mermaid
erDiagram
  TTNI_SETUP ||--o{ TEmployerDetails : "EmployerId via synonym (no FK declared)"
  TTNI_SETUP ||--o{ TEMAIL_NOTIFICATION : "TNIId as RequestId (no FK declared)"
  TTNI_SETUP ||--o{ TEMPLOYEE : "EmployerId via synonym (no FK declared)"
  TEMPLOYEE ||--o{ TEmployeeInfo : "EmployeeId EmployerId via synonym (no FK declared)"
  TEmployeeInfo ||--o{ TOrgHierarchyDetails : "BusinessUnitID to UnitID via synonym (no FK declared)"
  TTNI_SETUP ||--o{ TTNI_EmployeeTrainings : "TNIId (no FK declared, not written here)"
```

## Known gaps

- **No SystemModel-2 page** for Manage TNI, and **no** `llm-wiki/domain` lifecycle page. Behaviour above is from SourceCode plus procedure scripts. `TTNI_SETUP` has IDENTITY `TNIId` but no PRIMARY KEY and no FK in the table script.
- **SPA talks v1, not v3.** TNI URLs in the v3 block of `apiURLConstants.js` are commented out (lines 504–750). v1 `authMiddleware.js` has JWT verification commented out. v3 insert, publish, and delete still skip the `SP_Employer_CustNo_isValid` gate that v3 list uses.
- **First grid load is the current employer only.** `loadAllAdminTrainingList` runs on mount while `allEmployerIds` is still `''`. The DAL then passes null `EmployerIds` and `Sp_TR_GetTNIList` scopes to `EmployerId`. The later `useEffect` on `allEmployerIds` refreshes the organisation hierarchy and the email-notification list. It does not reload the grid. The organisation multi-select only filters `originalGridData` on the client.
- **Delete is a hard delete of `TTNI_SETUP` only.** It does not remove `TTNI_EmployeeTrainings` or `TEMAIL_NOTIFICATION` rows for that `TNIId`. Published Active cycles can still be deleted from the grid.
- **`IsActive` follows the manager date**, not the employee date. A cycle can be past `OpenTill` (employees closed) and still show Active, with edit, publish, and delete, while `ManagerSubmitTill` is in the future.
- **`Sp_TR_GetTNIList` CustomBUs** when `EmployeeIDs` is set and `BusinessUnitIds` is null still `STRING_SPLIT`s `BusinessUnitIds` (null), so the BU column can be empty for employee-only cycles.
- **Publish overlap dead branch** in `adminTNISetup.js` (`publishHandler`, lines 260–261): the `BusinessUnitIds == null && EmployeeIDs == null` arm then tests `EmployeeIDs !== null`, which cannot succeed. A whole-employer published Active cycle therefore does not block a later publish through that arm.
- **`GetEmployeeDetails` query-name mismatch.** The SPA sends `CountryId=-1`. `employeeController.js:21` reads `req.query.countryId`, so that `-1` does not bind.
- **`Sp_TR_InsertTNISubmitReminder`** and notification-count procs read `TTNI_SETUP` and are not on this page's call chain. **`ADMIN_TNI_LIST`** (`/HRM/Training/TNIList`) has no route.
- **`managerTNI.js` / TeamTNIDetails** and **Manage Goal Setting** (`trainingGoalList.js`) are sibling TNI surfaces. Clicking TNI Id goes to **TeamTrainingNeeds**, which is also not a left-nav child of TNI Setup.
- `ManageTNISetup.aspx` `CodeBehind` still says `ManagePermissions.aspx.cs`. `Inherits` and the `.cs` file are `ManageTNISetup`.

## Reference

Confidence is **high**. Manage TNI was re-read on this date from the v1 SPA, `TNIController` / `TNI_DAL` `file:line`, and the four `Sp_TR_*` setup procedures. There is no domain `erDiagram` to reuse. Relationships are the joins those scripts use. `TTNI_SETUP` declares no FKs. The v1-vs-v3 finding is the current `apiURLConstants.js` comment fence (lines 504–750).

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Training/ManageTNISetup.aspx` (+ `.cs`)
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TNI/Containers/adminTNISetup.js`
- `HRMS.Web/HRMS.Web/HRM/Training/Areas/TNI/Containers/employeeTrainingNeeds.js` (TNI Id hop)
- `HRMS.Web/HRMS.Web/HRM/Training/Common/apiURLConstants.js`, `routeConstants.js`, `claimConstants.js`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs` (`ManageTNISetup = 412`)
- `HRMS.Training/HRMS.Training.WebAPI.Node/app.js`, `Routes/routeIndex.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Routes/TNIRoutes.js`, `employeeRoutes.js`, `commonRoutes.js`, `trainingRoutes.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Controllers/TNIController.js`, `employeeController.js`, `commonController.js`, `trainingController.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Core/DataAccessLayer/TNI_DAL.js`, `employeeDAL.js`, `commonDAL.js`, `trainingDAL.js`
- `HRMS.Training/HRMS.Training.WebAPI.Node/Middlewares/authMiddleware.js`
- v3 twins (not the live SPA path): `TNIRoutes_v3.js`, `TNIController_v3.js`, `TNI_DAL_v3.js`

### TDG HRMS DB

- `llm-wiki/architecture/module-catalog.md` — `HRMS-TRAINING` / database `Training`
- `llm-wiki/reference/tables/training.md` — `TTNI_SETUP`, `TTNI_EmployeeTrainings`, `TEMAIL_NOTIFICATION` (no domain lifecycle page; `TTNI_SETUP` Depends on is empty)
- `llm-wiki/glossary/acronyms.md` — TNI = Training Needs Identification
- `HRMS-DATABASE/HRMS/DML/Tmenudetails DML.sql` — LMS 110, TNI Setup 117, Manage TNI 112, Manage Goal Setting 118
- `HRMS-DATABASE/HRMS-TRAINING/TABLES/TTNI_SETUP.sql`, `TEMAIL_NOTIFICATION.sql`, `TTNI_EmployeeTrainings.sql`
- `HRMS-DATABASE/HRMS-TRAINING/SYNONYMS/TEmployerDetails.sql`, `TEMPLOYEE.sql`, `TEmployeeInfo.sql`, `TOrgHierarchyDetails.sql`, `SP_GetGlobalAccessEmployerList.sql`
- `HRMS-DATABASE/HRMS-TRAINING/STOREPROCEDURE/Sp_TR_GetTNIList.sql`, `Sp_TR_InsUpdTNISetUpDetails.sql`, `Sp_TR_UpdateTNIPublishedFlag.sql`, `Sp_TR_DeleteTNIDetails.sql`, `USP_Email_Notification_List.sql`, `Sp_TR_InsertTNISubmitReminder.sql` (unused by this SPA)
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetOrganisationHierarchy.sql`, `SP_GetGlobalAccessEmployerList.sql`
