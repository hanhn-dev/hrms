---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Create Organization Structure
---

# Create Organization Structure

## Overview

An organisation administrator needs the company drawn as a tree of business units so later screens can place an employee, a recruitment request, or a background check on one unit. They open **Admin Configuration → Organization Setup → Create Organization Structure**, add and rename nodes, drag them under a new parent, and save. The first save stores the Telerik tree as XML and creates one unit row per new node. The page then reloads that chart and the button becomes Update. Later saves update the same chart. Clicking a saved unit lists the people on it and lets the administrator name a business-unit head. **View History** opens a popup of earlier chart XML plus the current chart.

A super admin picks which organisation to edit. An organisation admin is locked to the organisation already selected in the global employer bar. Someone whose role is not allowed to edit the menu still sees the tree, and the Save button is hidden. Removing the root node is blocked on the page. Removing any other saved unit is stored only when they click Update, and the database refuses the delete when that unit is already used by employees, recruitment, background verification, or an allocated asset.

`docs/SystemModels/SystemModel-2` has no workflow or context page for this screen. `llm-wiki/reference/tables/hrms.md` describes `TOrganisationHierarchy` and `TOrgHierarchyDetails`. `llm-wiki/glossary/ubiquitous-language.md` and `llm-wiki/domain/overview.md` use `TBusinessUnit` for a different master. This page writes the hierarchy tables.

## Workflow

```mermaid
flowchart TD
  Open["CreateOrganizationStructure.aspx"] --> Audit["DBHelper.AuditTrail"]
  Audit --> AuditSP["SP_InsertAuditTrail"]
  AuditSP --> Trail[("TAuditTrail")]
  Open --> Who{User type}
  Who -->|not super admin| Load["CommonDAL.GetOrgStructureXml"]
  Who -->|super admin or admin| Orgs["EmployeeHelper.GetAllEmployers"]
  Orgs --> ChildSP["sp_GetChildOrganisations"]
  ChildSP --> Licence[("TLicence and TEmployerDetails")]
  ChildSP --> Scope["FN_LocationBU_GetEmployeeDetails when user type is not S"]
  Who -->|super admin picks an organisation| Load
  Load --> XmlSP["sp_GetOrganisationHierarchy"]
  XmlSP --> Chart[("TOrganisationHierarchy")]
  Open --> Edit["Add, rename, drag, disable, or remove a node"]
  Edit --> Btn{Button text}
  Btn -->|Save| Ins["EmployerDal.SaveOrganizationStructure"]
  Ins --> InsSP["USP_AdminORG_InsOrgHierarchy"]
  InsSP --> Units[("TOrgHierarchyDetails")]
  InsSP --> Chart
  Btn -->|Update| Upd["EmployerDal.UpdateOrganizationStructure"]
  Upd --> UpdSP["USP_AdminORG_UpdOrgHierarchy"]
  UpdSP --> Guard{"Unit in use or asset still allocated?"}
  Guard -->|yes| Warn["ErrorCode 1 or 2 and no write"]
  Guard -->|no| Units
  Guard -->|no| Chart
  Ins --> Log["CommonUtil.LogActivity"]
  Upd --> Log
  Log --> LogSP["Sp_InsertActivityLog"]
  LogSP --> Act[("TActivityLog")]
  Open --> Click["Click a saved unit"]
  Click --> Emp["EmployerDal.GetEmployeeListByOrg"]
  Emp --> EmpSP["Sp_AdminORG_GetEmpByUnit"]
  EmpSP --> People[("TEmployeeInfo and TEmployeeOrgBusinessHead")]
  Click --> HeadSearch["WebMethod GetAllBUHeadResults"]
  HeadSearch --> ListSP["SP_GetAllEmployeeListByOrganization"]
  Click --> HeadSave["PerformanceManagementDAL.UpdateEmployeeOrgBusinessHead"]
  HeadSave --> HeadSP["SP_AdminPMS_UpdEmployeeOrgBusinessHead"]
  HeadSP --> Heads[("TEmployeeOrgBusinessHead")]
  Open --> Hist["ViewOrgBUHistory.aspx"]
  Hist --> HistSP["sp_GetOrgStructureHistory"]
  HistSP --> HistTbl[("TOrganisationHierarchy_History")]
```

New nodes stay as `Unit` tokens in the browser until Save or Update. The insert procedure replaces those tokens with `TOrgHierarchyDetails` identity values inside the XML. Disable and remove change the tree immediately, and they are written only when Update runs. A duplicate unit name is rejected against the page's in-memory list before the database is called. After a successful Save the page calls `setOrganization`, which loads the chart again so the button text becomes Update.

## Request journey

### Save or update the tree

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Create Organization Structure
  participant App as WebForms
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin opens the organisation tree
  Admin->>UI: Open the page or pick an organisation
  UI->>App: First load or organisation change
  App->>SP: sp_GetOrganisationHierarchy
  SP->>DB: Read TOrganisationHierarchy
  alt no chart yet
    Admin->>UI: Draw the tree and click Save
    UI->>App: Save postback
    App->>SP: USP_AdminORG_InsOrgHierarchy
    SP->>DB: Insert unit rows and one chart row
    App->>SP: Sp_InsertActivityLog
    App->>SP: sp_GetOrganisationHierarchy
    Note over Admin,DB: End - chart is stored and the button becomes Update
  else chart already stored
    Admin->>UI: Change the tree and click Update
    UI->>App: Update postback
    App->>SP: USP_AdminORG_UpdOrgHierarchy
    alt unit is in use or an asset is still allocated
      SP-->>App: ErrorCode 1 or 2 and no write
    else checks pass
      SP->>DB: Update units and the chart XML
    end
    App->>SP: Sp_InsertActivityLog
    App->>SP: sp_GetOrganisationHierarchy
    alt checks failed
      Note over Admin,DB: End - warning and the tree reloads the saved chart
    else checks passed
      Note over Admin,DB: End - chart XML and unit rows match the tree
    end
  end
```

Activity is written after the update procedure returns, including when the procedure returned a guard error and wrote nothing. The page then reloads the chart, so a rejected delete disappears from the tree.

### Assign a business-unit head

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Create Organization Structure
  participant App as WebForms
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - admin picks a saved unit and a head
  Admin->>UI: Click a unit
  UI->>App: Node click
  App->>SP: Sp_AdminORG_GetEmpByUnit
  SP->>DB: Read employees and the current head
  Admin->>UI: Type a business-unit head
  UI->>App: GetAllBUHeadResults
  opt session list is missing for this organisation
    App->>SP: SP_GetAllEmployeeListByOrganization
    SP->>DB: Read employees for the search list
  end
  Admin->>UI: Click Save on Business Unit Head
  UI->>App: Save head postback
  App->>SP: SP_AdminPMS_UpdEmployeeOrgBusinessHead
  alt no active head for that unit
    SP->>DB: Insert TEmployeeOrgBusinessHead
    Note over Admin,DB: End - the new head is active
  else an active head already exists
    SP->>DB: Set the existing head inactive
    Note over Admin,DB: End - the new employee is not inserted
  end
```

If the typed name is missing from the session list, or the selected node value still contains a letter, the page stops before `SP_AdminPMS_UpdEmployeeOrgBusinessHead`.

## Entry points

The live screen is the WebForms page named in `HRMSConstants.URLs.URL_ORGANIZATION_CREATE_STRUCTURE` (`Constants.cs:613`). Breadcrumb text on the page is Home / Admin Configuration / Organization Setup / Create Organization Structure. No React page posts to this screen. A search of `HRMS.CoreAPI` found no controller for this chart.

| Entry | Purpose |
|---|---|
| `~/HRM/Organization/CreateOrganizationStructure.aspx` | Draw, save, and update the tree. List employees on a unit and set its head |
| `CreateOrganizationStructure.aspx/GetAllBUHeadResults` | Telerik search-box web method for the head typeahead |
| `~/HRM/Organization/ViewOrgBUHistory.aspx` | Popup opened by View History. The grid reads history XML. The tree on first load reads the current chart. Drag handlers on that popup do not post a save |

## Code → database call chain

Editability uses `WebCommonTab.GetTabsByMenu` (`Web.Common.Tab.cs:59`) with menu id `ORGANIZATION_CREATE_ORG` = 14 (`Enums.cs:494`). That call filters tab lists already in session. It does not execute a procedure. Super admins skip this check (`CreateOrganizationStructure.aspx.cs:313`).

| Step | Entry point | App code | Stored procedure |
|---|---|---|---|
| Record the page open | `CreateOrganizationStructure.aspx.cs:61` | `DBHelper.AuditTrail` (`DBHelper.cs:218`) | `SP_InsertAuditTrail` |
| Load the tree for a non-super-admin | `CreateOrganizationStructure.aspx.cs:284` → `bindOrgnizationTree` (`:530`) | `CommonDAL.GetOrgStructureXml` (`CommonDAL.cs:504`) | `sp_GetOrganisationHierarchy` |
| Load the tree after a super admin picks an organisation | `CreateOrganizationStructure.aspx.cs:202` → `setOrganization` (`:351`) | `CommonDAL.GetOrgStructureXml` (`CommonDAL.cs:504`) | `sp_GetOrganisationHierarchy` |
| Reload after Save | `CreateOrganizationStructure.aspx.cs:411` | `setOrganization` (`:351`) → `CommonDAL.GetOrgStructureXml` (`CommonDAL.cs:504`) | `sp_GetOrganisationHierarchy` |
| Reload after Update | `CreateOrganizationStructure.aspx.cs:466` | `bindOrgnizationTree` (`:530`) → `CommonDAL.GetOrgStructureXml` (`CommonDAL.cs:504`) | `sp_GetOrganisationHierarchy` |
| Fill Select Organization for a super admin | `CreateOrganizationStructure.aspx.cs:332` | `EmployeeHelper.GetAllEmployers` (`EmployeeHelper.cs:24`) | `sp_GetChildOrganisations` |
| Fill Select Organization for an admin | `CreateOrganizationStructure.aspx.cs:340` | `EmployeeHelper.GetAllEmployers` (`EmployeeHelper.cs:34`) | `sp_GetChildOrganisations` |
| First save | `CreateOrganizationStructure.aspx.cs:404` | `EmployerDal.SaveOrganizationStructure` (`EmployerDAL.cs:523`). The constant `sp_InsertOrganisationHierarchy` is `USP_AdminORG_InsOrgHierarchy` (`DBConstant.cs:447`) | `USP_AdminORG_InsOrgHierarchy` |
| Later update | `CreateOrganizationStructure.aspx.cs:432` | `EmployerDal.UpdateOrganizationStructure` (`EmployerDAL.cs:536`). The constant `sp_UpdateOrganisationHierarchy` is `USP_AdminORG_UpdOrgHierarchy` (`DBConstant.cs:448`) | `USP_AdminORG_UpdOrgHierarchy` |
| Activity row after save or update | `CreateOrganizationStructure.aspx.cs:405` and `:435` | `CommonUtil.LogActivity` (`Common.cs:53`) → `ActivityHelper.LogActivity` (`ActivityHelper.cs:32`). Activity types 59 and 60 (`Enums.cs:119`) | `Sp_InsertActivityLog` |
| Employees and current head for a node | `CreateOrganizationStructure.aspx.cs:183` and `:591`, also the postback reload at `:78` | `EmployerDal.GetEmployeeListByOrg` (`EmployerDAL.cs:554`). Constant `sp_GetEmployeeByUnit` (`DBConstant.cs:449`) | `Sp_AdminORG_GetEmpByUnit` |
| Head typeahead | `CreateOrganizationStructure.aspx:98` → `GetAllBUHeadResults` (`CreateOrganizationStructure.aspx.cs:711`) | `CommonDAL.GetAllEmployeeListForEmployeeCreation` (`CommonDAL.cs:556`), skipped when the session list is already for this organisation | `SP_GetAllEmployeeListByOrganization` |
| Save the head | `CreateOrganizationStructure.aspx.cs:800` | `PerformanceManagementDAL.UpdateEmployeeOrgBusinessHead` (`PerformanceManagementDAL.cs:2379`). `IsActive` is passed as 1 | `SP_AdminPMS_UpdEmployeeOrgBusinessHead` |
| History popup grid | `CreateOrganizationStructure.aspx:210` → `ViewOrgBUHistory.aspx.cs:125` | `CommonDAL.GetOrgStructureHistory` (`CommonDAL.cs:530`) | `sp_GetOrgStructureHistory` |
| Current chart inside the history popup | `ViewOrgBUHistory.aspx.cs:131` | `CommonDAL.GetOrgStructureXml` (`CommonDAL.cs:504`) | `sp_GetOrganisationHierarchy` |

`CommonDAL.GetCreateRoleOrgStructureXml` (`CommonDAL.cs:478`) calls the different name `usp_GetOrganisationHierarchy`. Create Organization Structure does not use that method.

## API endpoints

This screen does not call `HRMS.CoreAPI`. Save, update, organisation change, node click, remove, and business-unit head save are WebForms postbacks inside `RadAjaxPanel` on `CreateOrganizationStructure.aspx`. The only page method is the Telerik search web service.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| POST | `CreateOrganizationStructure.aspx/GetAllBUHeadResults` | `context` (`SearchBoxContext`, required). The method keeps items whose text contains `context.Text` | Business-unit head typeahead | `CreateOrganizationStructure.aspx:98`, `CreateOrganizationStructure.aspx.cs:710` |

View History is a browser popup to `ViewOrgBUHistory.aspx` with query `EmployerId` (encrypted on `CreateOrganizationStructure.aspx.cs:826`) plus `q=CreateNew` and `IsPopup=1`. That popup posts back to rebind its grid and tree. It does not call a save procedure.

## Stored procedures & tables involved

The page runs `USP_AdminORG_InsOrgHierarchy` and `USP_AdminORG_UpdOrgHierarchy`. Those are the strings in `DBConstant.cs`. The older scripts `Sp_AdminORG_InsOrgHierarchy.sql`, `Sp_AdminORG_UpdOrgHierarchy.sql`, `sp_InsertOrganisationHierarchy.sql`, `sp_UpdateOrganisationHierarchy.sql`, and `SP_UpdateOrgHierarchyXML.sql` are not what this screen executes. The older update scripts insert `TOrganisationHierarchy_History`. The USP update does not.

`llm-wiki/reference/tables/hrms.md` is the catalog for the tables below. Its foreign-key column is empty for `TOrganisationHierarchy`, `TOrgHierarchyDetails`, `TEmployeeOrgBusinessHead`, and `tBusinessUnitAssets`. `TLicence` is absent from that catalog. No domain page in the wiki describes this chart.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `sp_GetOrganisationHierarchy` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetOrganisationHierarchy.sql` | Chart XML, transaction id, and highest unit id | `llm-wiki/reference/tables/hrms.md` |
| `sp_GetChildOrganisations` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetChildOrganisations.sql` | Organisations for the parent combo, limited to employers on an active licence | `llm-wiki/reference/tables/hrms.md` |
| `FN_LocationBU_GetEmployeeDetails` | `HRMS-DATABASE/HRMS/FUNCTIONS/FN_LocationBU_GetEmployeeDetails.sql` | Employer scope for a non-super-admin combo | `llm-wiki/reference/tables/hrms.md` |
| `USP_AdminORG_InsOrgHierarchy` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminORG_InsOrgHierarchy.sql` | First insert of units and chart XML | `llm-wiki/reference/tables/hrms.md` |
| `USP_AdminORG_UpdOrgHierarchy` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminORG_UpdOrgHierarchy.sql` | Update, with in-use checks that return before any write | `llm-wiki/reference/tables/hrms.md` |
| `Sp_AdminORG_GetEmpByUnit` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminORG_GetEmpByUnit.sql` | Employees and the current head for one unit | `llm-wiki/reference/tables/hrms.md` |
| `SP_GetAllEmployeeListByOrganization` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAllEmployeeListByOrganization.sql` | Head search list | `llm-wiki/reference/tables/hrms.md` |
| `SP_AdminPMS_UpdEmployeeOrgBusinessHead` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminPMS_UpdEmployeeOrgBusinessHead.sql` | Insert a head, or deactivate the current one | `llm-wiki/reference/tables/hrms.md` |
| `sp_GetOrgStructureHistory` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetOrgStructureHistory.sql` | History rows for the popup grid | `llm-wiki/reference/tables/hrms.md` |
| `SP_InsertAuditTrail` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertAuditTrail.sql` | Page-open audit row | `llm-wiki/reference/tables/hrms.md` |
| `Sp_InsertActivityLog` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql` | Save and update activity row | `llm-wiki/reference/tables/hrms.md` |

`Sp_AdminORG_GetEmpByUnit` also executes `Sp_OpenEncryptionKeys` and `SP_CloseEncryptionKey`, and it calls `Fn_GetEmployeeName`. `sp_GetOrgStructureHistory` calls `Fn_GetEmployeeName` as well.

## Table relationships

Declared foreign keys are taken from the table scripts. Joins the procedures use without a foreign key are labelled that way. `llm-wiki/reference/tables/hrms.md` records no foreign key on the hierarchy tables. `TEmployerDetails.Employerid` has a self-referential foreign key in `TEmployerDetails.sql`. `ParentEmployerid` and `RootEmployerId` have no foreign key in that script. `TEmployeeInfo` also references `TLocation`, `TTitle`, and `TMEmploymentTypes`. Those keys are unused by this screen.

```mermaid
erDiagram
  TEmployerDetails ||--|| TEmployerDetails : "Employerid FK_Pref_Employerid"
  TEmployerDetails }o--o| TEmployerDetails : "ParentEmployerid no FK declared"
  TLicence }o--o| TEmployerDetails : "EmployerID joined to RootEmployerId no FK declared"
  TEmployerDetails ||--o{ TEmployeeInfo : "EmployerID FK_TEmployeeInfo_Employerid"
  TEmployee ||--o{ TEmployeeInfo : "EmployeeId FK"
  TOrganisationHierarchy }o--o| TEmployerDetails : "Employerid no FK declared"
  TOrgHierarchyDetails }o--o| TEmployerDetails : "Employerid no FK declared"
  TOrgHierarchyDetails }o--o| TOrgHierarchyDetails : "ParentUnitid no FK declared"
  TEmployeeInfo }o--o| TOrgHierarchyDetails : "BusinessUnitId no FK declared"
  TEmployeeOrgBusinessHead }o--o| TOrgHierarchyDetails : "BusinessUnitId no FK declared"
  TEmployeeOrgBusinessHead }o--o| TEmployee : "EmployeeId no FK declared"
  tBusinessUnitAssets }o--o| TOrgHierarchyDetails : "BusinessUnitid no FK declared"
  TRRSDetails }o--o| TOrgHierarchyDetails : "BusinessUnitid no FK declared"
  TBGVVerificationRequest }o--|| TEmployerDetails : "Employerid FK_TBGVVerificationReqEmployerId"
  TBGVVerificationRequest }o--o| TOrgHierarchyDetails : "BusinessUnitId no FK declared"
  TOrganisationHierarchy_History }o--o| TEmployerDetails : "Employerid no CREATE TABLE and no FK declared"
```

`TOrganisationHierarchy_History` is what `sp_GetOrgStructureHistory` reads. No `CREATE TABLE` for it was found under `TABLES/`. The live update procedure does not insert into it. `TBusinessUnit` in the glossary is a different master from the unit rows this page writes.

## Known gaps

- **History rows are not written by the procedure this page calls.** `EmployerDal.UpdateOrganizationStructure` executes `USP_AdminORG_UpdOrgHierarchy`, which updates `TOrganisationHierarchy` and does not insert `TOrganisationHierarchy_History`. `Sp_AdminORG_UpdOrgHierarchy.sql` and `sp_UpdateOrganisationHierarchy.sql` do insert history. The popup grid reads only the history table. The tree on the popup's first load reads the current chart, so the tree can show a change that the history grid does not list.
- **Replacing a business-unit head does not insert the new person.** `SP_AdminPMS_UpdEmployeeOrgBusinessHead` deactivates the current active row when one exists, and inserts only in the other branch. Both branches select `ErrorCode` 1. The page treats `ErrorCode` 2 as "head not found" (`CreateOrganizationStructure.aspx.cs:801`). This procedure never selects 2, so the page shows "Business Unit Head is Updated" for both outcomes.
- **`TOrgHierarchyDetails.sql` is behind the scripts that shape the live table.** The create script has `UnitID` as a nullable int and no primary key. `DML/73302/1.DML - TOrgHierarchyDetails.sql` adds `BusinessUnitID INT IDENTITY PRIMARY KEY`. `DML/73302/6.DML - Rename TOrgHierarchyDetails Columns.sql` renames that column to `UnitID`. The insert and update procedures take `@@IDENTITY` from that column. Audit columns are added in `DML/73302/DML - TOrgHierarchyDetails - CreatedBy,CreatedWhen,UpadtedBy,UpdatedWhen.sql`. The column name `UpadtedBy` is spelled that way in the DML and in the USP scripts. The `CreatedWhen` block checks for `CreatedBy`, so once `CreatedBy` exists that script does not add `CreatedWhen`.
- **New-unit parent handling differs between insert and update.** Insert numbers `#NewBUs` by `TextVersionUnitId` (a string sort) and keeps the parent token in a varchar. A child token can be inserted before its parent has an identity, so `ParentUnitid` is saved null. Update numbers new units by `UnitName`, leaves `ParentUnitName` unfilled, and assigns the parent token to an `INT`. A new unit under another new token can fail the conversion. The page then shows "There is problem in saving Organization structure."
- **The active flag on a brand-new node is ignored.** Insert parses the Y/N flag and never writes it. New rows on update also insert with the column default `Y`. Disable of an already saved unit is written on update through `isactive`.
- **`sp_GetOrganisationHierarchy` has no `ORDER BY`.** The page uses the first row. A second Save inserts another chart row for the same employer. The procedure does not stop that. `TOrganisationHierarchy.sql` declares no primary key and no unique employer key.
- **`LastNodeValue` is the highest numeric `UnitID`.** After a load, `getNewNodeValue` (`CreateOrganizationStructure.aspx.cs:648`) only increments a token that contains `<unit`. A numeric last id makes the next new node `<Unit1>` again.
- **Unsaved nodes and the employee list.** A non-super-admin node whose value contains "unit" is queried as unit `0` (`CreateOrganizationStructure.aspx.cs:603`). A super admin click passes the raw node value into `Sp_AdminORG_GetEmpByUnit`, whose `@UnitId` is `INT`. Saving a head on a token that still contains a letter is blocked on the page before the procedure (`:789`).
- **Name uniqueness is only on the page.** `BusinessUnits` is a static list (`CreateOrganizationStructure.aspx.cs:27`), so the check is shared for the process. The unit table script has no unique key on `UnitName`.
- **`sp_GetChildOrganisations.sql` begins with `USE [HRM-CL-Prod]`.** The non-super-admin branch calls `FN_LocationBU_GetEmployeeDetails`. The super-admin branch has that call commented out. Both branches keep only employers joined to an active `TLicence` through `TEmployerDetails.RootEmployerId`.
- **`@active` on `SP_GetAllEmployeeListByOrganization` is unused.** The page passes only `organizationId`, so `@departmentID` stays 0.
- **Insert and update run at `READ UNCOMMITTED` with no transaction** around the unit loop and the chart write.
- **`usp_GetOrganisationHierarchy`** is a separate string used by role setup (`CommonDAL.GetCreateRoleOrgStructureXml`). It is not this page's load.

## Reference

Confidence is **high**. The page, the DAL methods, the constants, and the procedure bodies were read on this pass. The history grid and the head-update procedure do different work from the button labels, and those differences are in the procedure text. `docs/SystemModels/SystemModel-2` has no page that names this screen. `d:\TDG HRMS DB\llm-wiki` is not in this checkout. The wiki pages cited above were read from the Backstage mirror `apps/backstage/content/llm-wiki`.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Organization/CreateOrganizationStructure.aspx`
- `HRMS.Web/HRMS.Web/HRM/Organization/CreateOrganizationStructure.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Organization/ViewOrgBUHistory.aspx.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/Employer/EmployerDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/CommonDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBConstant.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/EmployeeHelper.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/ConfirmationAndPerformance/PerformanceManagementDAL.cs`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.Shared/HRMS.Common/Common.cs`
- `HRMS.Shared/TDG.ActivityAuditLog/DAL/ActivityHelper.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Constants.cs`
- `HRMS.Shared/HRMS.DataContract/Common/Enums.cs`
- `HRMS.Web/HRMS.Web/Common/Web.Common.Tab.cs`

### TDG HRMS DB

- `llm-wiki/reference/tables/hrms.md` (`TOrganisationHierarchy`, `TOrgHierarchyDetails`, `TEmployeeOrgBusinessHead`, `tBusinessUnitAssets`, `TEmployerDetails`, `TBusinessUnit`)
- `llm-wiki/glossary/ubiquitous-language.md`
- `llm-wiki/domain/overview.md`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminORG_InsOrgHierarchy.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_AdminORG_UpdOrgHierarchy.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminORG_GetEmpByUnit.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetOrganisationHierarchy.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetAllEmployeeListByOrganization.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_AdminPMS_UpdEmployeeOrgBusinessHead.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetChildOrganisations.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/sp_GetOrgStructureHistory.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_InsertAuditTrail.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_InsertActivityLog.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/FN_LocationBU_GetEmployeeDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TOrganisationHierarchy.sql`
- `HRMS-DATABASE/HRMS/TABLES/TOrgHierarchyDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeOrgBusinessHead.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeInfo.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployee.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployerDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/tBusinessUnitAssets.sql`
- `HRMS-DATABASE/HRMS/TABLES/TRRSDetails.sql`
- `HRMS-DATABASE/HRMS/TABLES/TBGVVerificationRequest.sql`
- `HRMS-DATABASE/HRMS/DML/73302/1.DML - TOrgHierarchyDetails.sql`
- `HRMS-DATABASE/HRMS/DML/73302/6.DML - Rename TOrgHierarchyDetails Columns.sql`
- `HRMS-DATABASE/HRMS/DML/73302/DML - TOrgHierarchyDetails - CreatedBy,CreatedWhen,UpadtedBy,UpdatedWhen.sql`
- `HRMS-DATABASE/HRMS/DML/95707/2.DDL  - TLicence, TLicenceHistory, TEmployerModule,TEmployerModuleHistory.sql`
