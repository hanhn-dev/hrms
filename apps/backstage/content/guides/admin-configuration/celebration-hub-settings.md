---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Celebration Hub Settings
---

# Celebration Hub Settings

## Overview

An HR administrator opens **Admin Configuration → Celebration Hub Settings** to decide how one organisation celebrates birthdays and work anniversaries, and whether News and Announcements can be posted by hand. The left-nav item (menu id 1358) loads `~/HRM/Employee/CelebrationHubSettings.aspx`. That WebForms page does not save anything itself. It checks that Celebration Hub is turned on for the signed-in employer, then mounts the EmployeeManagement React app on `#celebrations-hub-root`.

On the default view the administrator works through five areas. Milestone categories turn Birthday and Work Anniversary on and set how far ahead those dates appear. Auto-posting sets a shared post time and how many days before the date a post is created, then chooses either one template or a rotating list of templates for each milestone category. Manual categories turn News and Announcement on or off. Manage Templates lists greeting templates and opens the builder (`?view=templates`, `?view=templates&new=1`, or `?view=templates&id=`). Broadcast behaviour turns comments, reactions, email, mandatory read, and post deletion on or off for later broadcasts.

Saving writes the organisation's row in `TCelebrationSettings` and its category rows in `TCelebrationCategory`. A rotating template list is stored as ordered rows in `TCelebrationCategoryRotationSequence`. Templates land in `TCelebrationTemplate`, with audience rows and an optional background file. Employees never open this page. They use **Celebration Hub** (`CelebrationHub.aspx`) after these settings exist.

The on/off switch for the whole module is not on this screen. Customer Setting writes `TCustomerSettings.IsCelebrationHubEnabled`. When that flag is off, this page redirects to `~/unauthorized.aspx`.

SystemModel-2 has no page for this screen. `llm-wiki` is not present in the database repo, so table relationships below are taken from the DDL under `HRMS-DATABASE/HRMS/DDL/161632/`.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Celebration Hub Settings"] --> Host["CelebrationHubSettings.aspx"]
  Host --> Gate{"IsCelebrationHubEnabled"}
  Gate -->|no| Unauth["unauthorized.aspx"]
  Gate -->|yes| React["AdminShell"]
  React --> Settings["SettingsShell"]
  React --> Templates["ManageTemplatesPanel or TemplateBuilder"]
  Settings --> Load["GET settings and GET categories"]
  Load --> SpGet["SP_Celebration_SettingsGet"]
  Load --> SpCat["SP_Celebration_CategoryGet"]
  Settings --> Mile["PUT categories/milestone then PUT web-domain"]
  Mile --> SpMile["SP_Celebration_CategoryUpsertMilestone"]
  Mile --> SpWeb["SP_Celebration_SettingsWebDomainUpsert"]
  Settings --> Auto["PUT settings/auto-posting"]
  Auto --> SpAuto["SP_Celebration_SettingsUpsertAutoPosting"]
  Auto --> CatAuto["PUT categories/code/auto-posting"]
  CatAuto --> SpCatAuto["SP_Celebration_CategoryUpsertAutoPosting"]
  SpCatAuto --> Rot["TCelebrationCategory and TCelebrationCategoryRotationSequence"]
  Settings --> Man["PUT categories/manual then PUT web-domain"]
  Man --> SpMan["SP_Celebration_CategoryUpsertManual"]
  Settings --> Beh["PUT settings/behaviour"]
  Beh --> SpBeh["SP_Celebration_SettingsUpsertBehaviour"]
  Templates --> Tpl["GET POST PUT DELETE templates"]
  Tpl --> SpTpl["SP_Celebration_TemplateList Get Create Update Delete"]
  Templates --> FileUp["POST files then template save binds the file"]
  FileUp --> SpFile["SP_Celebration_FileInsert"]
```

Category codes `BIRTHDAY`, `WORK_ANNIVERSARY`, `NEWS`, and `ANNOUNCEMENT` are a front-end constant in `constants.ts`. Missing `TCelebrationCategory` rows leave toggles off until the first upsert. Missing `TCelebrationSettings` rows use front-end defaults (comments, reactions, and email on; mandatory read and auto-posting off). The organisation timezone shown on the screen is read from `TEmployerDetails` in the API. It is not a column on `TCelebrationSettings`.

Milestone and manual saves each follow with `PUT settings/web-domain`, storing `window.location.origin`. Behaviour and auto-posting send that same origin on their own upsert. Auto-posting then sends a separate category call only for categories whose auto-post flag, template mode, chosen template, rotation frequency, or rotation list changed.

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as SettingsShell
  participant App as Core API celebrations-hub
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator saves auto-posting
  Admin->>UI: Save master time, days, and category template mode
  alt a category is on and time or days are empty
    UI-->>Admin: snackbar validation
    Note over Admin,DB: End - nothing written
  else draft is complete
    UI->>App: PUT settings/auto-posting
    App->>SP: SP_Celebration_CategoryGet
    SP->>DB: read TCelebrationCategory
    alt a saved category already auto-posts and time or days are missing
      App-->>UI: HTTP 422
      Note over Admin,DB: End - master row not written
    else master accepted
      App->>SP: SP_Celebration_SettingsUpsertAutoPosting
      SP->>DB: upsert TCelebrationSettings and insert audit
      loop each changed category
        UI->>App: PUT categories/code/auto-posting
        App->>SP: SP_Celebration_CategoryUpsertAutoPosting
        alt Single has no live template, Rotational has fewer than two, or rowVer conflicts
          SP-->>App: VALIDATION or CONFLICT
        else accepted
          SP->>DB: update TCelebrationCategory and replace rotation rows
        end
      end
      Note over Admin,DB: End - master row saved, each category updated only when that call succeeds
    end
  end
```

Master settings and each category are separate HTTP calls. A category validation or `rowVer` conflict does not roll back `TCelebrationSettings`. Single mode requires a non-deleted template for that category (`Select a template.`). Rotational mode requires at least two templates in the sequence (`Add at least two templates to use rotational mode.`).

## Entry points

| UI page | Purpose |
|---|---|
| `HRM/Employee/CelebrationHubSettings.aspx` | Menu **Celebration Hub Settings** under Admin Configuration. Host only. |
| React `AdminShell` on `celebrationsPaths.admin` | Same URL. Default view is `SettingsShell`. `?view=templates` opens the template list or builder. |
| Customer Setting, category `celebrationHub` | Writes `IsCelebrationHubEnabled`. Not this aspx. When off, `Page_Load` redirects here to `~/unauthorized.aspx`. |

The host has no `WebMethod` and no postback save. The React app calls Core API `/api/celebrations-hub` with the auth header from `@hrms/sdk`.

SystemModel-2 does not name this aspx. The live host is `HRMS.Web/HRMS.Web/HRM/Employee/CelebrationHubSettings.aspx`, compiled as `HRMS.Web.HRM.Employee.CelebrationHubSettings`. The employee feed is the sibling page `CelebrationHub.aspx` and is a different menu.

## Code → database call chain

| Entry | Method | Stored procedure |
|---|---|---|
| Gate on open | `Page_Load` (`CelebrationHubSettings.aspx.cs:11`) → `DBHelper.IsCelebrationHubEnabled` (`DBHelper.cs:3438`) | Raw `SELECT` on `TCustomerSettings` (`DBHelper.cs:3449`). No stored procedure. |
| Load settings | `useCelebSettings` (`useCelebSettings.ts:9`) → `fetchSettings` (`settings.ts:23`) → `getSettings` (`settings/handlers.js:53`) | `SP_Celebration_SettingsGet` |
| Org timezone overlay | `getSettings` → `resolveOrgTimezone` (`resolveOrgTimezone.js:18`) | Raw `SELECT` on `TEmployerDetails` (`resolveOrgTimezone.js:28`). No stored procedure. |
| Load categories | `useCelebCategories` (`useCelebCategories.ts:18`) → `fetchCategories` (`settings.ts:59`) → `getCategories` (`categories/handlers.js:7`) | `SP_Celebration_CategoryGet` |
| Save milestone | `handleSaveMilestone` (`SettingsShell.tsx:159`) → `saveMilestoneCategories` (`settings.ts:67`) → `putMilestone` (`categories/handlers.js:23`) | `SP_Celebration_CategoryUpsertMilestone` |
| Persist web domain after milestone or manual save | `saveWebDomain` (`settings.ts:51`) → `putWebDomain` (`settings/handlers.js:178`) | `SP_Celebration_SettingsWebDomainUpsert` |
| Save auto-posting master | `handleSaveAuto` (`SettingsShell.tsx:263`) → `saveAutoPostingSettings` (`settings.ts:41`) → `putAutoPosting` (`settings/handlers.js:109`) | `SP_Celebration_CategoryGet`, then `SP_Celebration_SettingsUpsertAutoPosting` |
| Save one category's auto-post | `handleSaveCategoryAuto` (`SettingsShell.tsx:224`) and the loop in `handleSaveAuto` (`SettingsShell.tsx:310`) → `saveCategoryAutoPosting` (`settings.ts:105`) → `putCategoryAutoPosting` (`categories/handlers.js:91`) | `SP_Celebration_CategoryUpsertAutoPosting` |
| Save manual categories | `handleSaveManual` (`SettingsShell.tsx:192`) → `saveManualCategories` (`settings.ts:86`) → `putManual` (`categories/handlers.js:59`) | `SP_Celebration_CategoryUpsertManual` |
| Save behaviour | `handleSaveBehaviour` (`SettingsShell.tsx:343`) → `saveBehaviourSettings` (`settings.ts:31`) → `putBehaviour` (`settings/handlers.js:70`) | `SP_Celebration_SettingsUpsertBehaviour` |
| List templates | `fetchTemplates` (`templates.ts:36`) → `listTemplates` (`templates/handlers.js:115`) | `SP_Celebration_TemplateList` |
| Get, create, update, delete template | `templates.ts:52`, `:61`, `:67`, `:80` → `templates/handlers.js:128`, `:151`, `:189`, `:247`. Delete is called from `ManageTemplatesPanel.tsx:241`. Create and update from `TemplateBuilder.tsx:446`. | `SP_Celebration_TemplateGet`, `Create`, `Update`, `Delete` |
| Upload template background | `uploadTemplateBackground` (`templates.ts:89`) from `TemplateBuilder.tsx:406` → `postFile` (`files/handlers.js:70`) | `SP_Celebration_FileInsert` |
| List or preview a template file | `fetchTemplateFiles` (`templates.ts:97`) → `listFiles` (`files/handlers.js:147`). Preview uses `fetchTemplateBackgroundPreviewUrl` (`templates.ts:113`) → public `getFile` (`files/handlers.js:167`). | `SP_Celebration_FileList`, `SP_Celebration_FileGet` |

Behaviour, auto-posting, milestone, manual, and category auto-post upserts call `SP_Celebration_AuditInsert` in the same transaction, then re-read with `SP_Celebration_SettingsGet` or `SP_Celebration_CategoryGet`. `SP_Celebration_SettingsWebDomainUpsert` re-reads settings and does not write an audit row. Template create and update replace `TCelebrationTemplateAudience` from the audience JSON and, when a background file id is sent, set `TCelebrationAttachment.OwnerId` to the template id. Template list, get, create, and update call `Fn_GetEmployeeName_ConfigurationBased` for the creator name.

## API endpoints

This aspx does not post back. The React shell calls Core API under `/api/celebrations-hub` (`Features/CelebrationsHub/router.js`, behind `guards` and `requireActor`). `employerId` is required on every call below (`resolveEmployer.js:12`). A missing id returns 404. The signed-in employee id is taken from the token (`req.EID`), not from the body.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| `GET` | `/api/celebrations-hub/settings` | query `employerId` number, required | Load settings. API overlays org timezone. | `router.js:38`, `settings/handlers.js:53` |
| `PUT` | `/api/celebrations-hub/settings/behaviour` | body `employerId` number required; `allowPostDeletion`, `allowComments`, `allowReactions`, `notifyViaEmailDefault`, `allowMandatoryRead` boolean; `webDomain` string optional; `rowVer` number or null | Upsert behaviour flags. | `router.js:39`, `settings/handlers.js:70` |
| `PUT` | `/api/celebrations-hub/settings/auto-posting` | body `employerId` required; `autoPostingMaster` boolean; `globalPostingTime` string optional; `daysBeforeMilestone` number optional; `webDomain` optional; `rowVer` | Upsert auto-posting master. Time and days are required when any saved category already has auto-posting on. | `router.js:40`, `settings/handlers.js:109` |
| `PUT` | `/api/celebrations-hub/settings/web-domain` | body `employerId` required; `webDomain` string; `rowVer` | Upsert the origin used in emails and links. Empty or non-http values are stored as null. | `router.js:41`, `settings/handlers.js:178` |
| `GET` | `/api/celebrations-hub/categories` | query `employerId` required | List persisted category overrides. | `router.js:43`, `categories/handlers.js:7` |
| `PUT` | `/api/celebrations-hub/categories/milestone` | body `employerId`; `categories[]` of `categoryCode`, `isEnabled`, `lookaheadDays`, `rowVer`. At least one item. | Bulk upsert Birthday and Work Anniversary. | `router.js:44`, `categories/handlers.js:23` |
| `PUT` | `/api/celebrations-hub/categories/manual` | body `employerId`; `categories[]` of `categoryCode`, `isEnabled`, `rowVer`. At least one item. | Bulk upsert News and Announcement. | `router.js:45`, `categories/handlers.js:59` |
| `PUT` | `/api/celebrations-hub/categories/:code/auto-posting` | path `code` required. Body `employerId`; `autoPostingEnabled` boolean; `templateMode` `Single` or `Rotational` (default `Single`); `autoPostTemplateId` number optional; `rotationFrequency` `PerPost` or `PerDay` (default `PerPost`); `rotationSequence[]` of `templateId` and `sortOrder` optional; `resetRotationPointer` boolean optional; `rowVer` | Per-category auto-post, including rotation. | `router.js:46`, `categories/handlers.js:91` |
| `GET` | `/api/celebrations-hub/templates` | query `employerId` required | Manage Templates grid. | `router.js:48`, `templates/handlers.js:115` |
| `GET` | `/api/celebrations-hub/templates/:id` | path `id`; query `employerId` | Open one template in the builder. | `router.js:50`, `templates/handlers.js:128` |
| `POST` | `/api/celebrations-hub/templates` | body `employerId`; `templateName`, `categoryCode`, `layoutPreset`, background fields, profile-pic fields, `dlEmails` / `DLEmails`, `audienceMode` (`ByFilters` or `SpecificEmployees`), `titleHtml`, `bodyHtml`, `footerHtml`, `isDefault`, `audience[]`, optional `backgroundFileId` | Create a template. | `router.js:51`, `templates/handlers.js:151` |
| `PUT` | `/api/celebrations-hub/templates/:id` | path `id`; same body as create except category is not required; `rowVer` | Update a template. | `router.js:52`, `templates/handlers.js:189` |
| `DELETE` | `/api/celebrations-hub/templates/:id` | path `id`; query `employerId` | Soft-delete a non-default template. | `router.js:53`, `templates/handlers.js:247` |
| `POST` | `/api/celebrations-hub/files` | multipart `file` required; fields `employerId`, `kind` (`BackgroundImage` for templates), `ownerType` (`Template`) | Stage a template background. | `router.js:55`, `files/handlers.js:70` |
| `GET` | `/api/celebrations-hub/files` | query `employerId`, `ownerType`, `ownerId` required | List files bound to a template. | `router.js:66`, `files/handlers.js:147` |
| `GET` | `/api/celebrations-hub/files/:id` | path `id`; query `employerId`. Also mounted without auth guards. | Stream file bytes for preview. | `router.js:30`, `files/handlers.js:167` |

`execCelebrationSp` maps SP `ResultCode` values `CONFLICT` / `VALIDATION` / `NOT_FOUND` to HTTP 409 / 422 / 404 (`execSp.js:5`).

## Stored procedures & tables involved

No `llm-wiki` domain page covers these objects. Relationships in the next section are from DDL, not from a wiki `erDiagram`.

| Object | File | Purpose | Wiki |
|---|---|---|---|
| `SP_Celebration_SettingsGet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsGet.sql` | Read one employer settings row | — |
| `SP_Celebration_SettingsUpsertBehaviour` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsUpsertBehaviour.sql` | Upsert behaviour flags and audit | — |
| `SP_Celebration_SettingsUpsertAutoPosting` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsUpsertAutoPosting.sql` | Upsert auto-posting master and audit | — |
| `SP_Celebration_SettingsWebDomainUpsert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsWebDomainUpsert.sql` | Upsert web domain only. No audit insert. | — |
| `SP_Celebration_CategoryGet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_CategoryGet.sql` | List category overrides | — |
| `SP_Celebration_CategoryUpsertMilestone` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_CategoryUpsertMilestone.sql` | Bulk milestone upsert and audit | — |
| `SP_Celebration_CategoryUpsertManual` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_CategoryUpsertManual.sql` | Bulk manual upsert and audit | — |
| `SP_Celebration_CategoryUpsertAutoPosting` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_CategoryUpsertAutoPosting.sql` | Category auto-post, mode, and rotation sequence | — |
| `SP_Celebration_TemplateList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateList.sql` | Template grid | — |
| `SP_Celebration_TemplateGet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateGet.sql` | One template plus audience JSON | — |
| `SP_Celebration_TemplateCreate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateCreate.sql` | Insert template, audience, optional file bind | — |
| `SP_Celebration_TemplateUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateUpdate.sql` | Replace template, audience, optional file bind | — |
| `SP_Celebration_TemplateDelete` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateDelete.sql` | Soft-delete when not default and not in use for auto-post | — |
| `SP_Celebration_FileInsert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_FileInsert.sql` | Stage uploaded file metadata | — |
| `SP_Celebration_FileGet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_FileGet.sql` | Read file metadata for the stream | — |
| `SP_Celebration_FileList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_FileList.sql` | List files by owner | — |
| `SP_Celebration_AuditInsert` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_AuditInsert.sql` | Nested audit row | — |
| `Fn_GetEmployeeName_ConfigurationBased` | `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName_ConfigurationBased.sql` | Creator display name on template reads | — |
| `USP_UPD_TCustomerSettings_CelebrationHub` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_UPD_TCustomerSettings_CelebrationHub.sql` | Customer Setting flag. Turning the hub off auto-cancels due broadcasts. Not called by this aspx. | — |

Primary tables written by this screen: `TCelebrationSettings`, `TCelebrationCategory`, `TCelebrationCategoryRotationSequence`, `TCelebrationTemplate`, `TCelebrationTemplateAudience`, `TCelebrationAttachment`, `TCelebrationAuditLog`. The page gate reads `TCustomerSettings`. The timezone overlay reads `TEmployerDetails`.

## Table relationships

```mermaid
erDiagram
  TCelebrationCategory }o--o| TCelebrationTemplate : "DefaultTemplateId"
  TCelebrationCategoryRotationSequence }|--|| TCelebrationTemplate : "TemplateId"
  TCelebrationSettings {
    int Id PK
    int EmployerId UK "no FK declared"
    bit AutoPostingMaster
    time GlobalPostingTime
    int DaysBeforeMilestone
    nvarchar WebDomain
    bit AllowPostDeletion
    bit AllowComments
    bit AllowReactions
    bit NotifyViaEmailDefault
    bit AllowMandatoryRead
    rowversion RowVer
  }
  TCelebrationCategory {
    int Id PK
    int EmployerId "no FK declared"
    varchar CategoryCode
    bit IsEnabled
    int LookaheadDays
    bit AutoPostingEnabled
    int DefaultTemplateId FK
    varchar TemplateMode
    int AutoPostTemplateId "no FK declared"
    varchar RotationFrequency
    int RotationPointer
  }
  TCelebrationCategoryRotationSequence {
    int Id PK
    int EmployerId "no FK declared"
    varchar CategoryCode "no FK to category"
    int TemplateId FK
    int SortOrder
  }
  TCelebrationTemplate {
    int Id PK
    int EmployerId "no FK declared"
    varchar CategoryCode "no FK declared"
    nvarchar TemplateName
    nvarchar DLEmails
    varchar AudienceMode
    bit IsDefault
    bit IsDeleted
  }
  TCelebrationTemplateAudience {
    int Id PK
    int TemplateId "no FK declared"
    int EmployerId "no FK declared"
    varchar Dimension
    int ValueId
  }
  TCelebrationAttachment {
    int Id PK
    int EmployerId "no FK declared"
    varchar OwnerType
    int OwnerId "no FK declared"
  }
  TCelebrationAuditLog {
    int Id PK
    int EmployerId "no FK declared"
    varchar Action
    varchar EntityType
    int EntityId "no FK declared"
  }
```

Declared foreign keys in this set are only `FK_TCelebrationCategory_DefaultTemplate` (`TCelebrationCategory.DefaultTemplateId` → `TCelebrationTemplate.Id`) and `FK_TCelebrationCategoryRotationSequence_Template` (`TemplateId` → `TCelebrationTemplate.Id`). `AutoPostTemplateId`, template audience `TemplateId`, attachment `OwnerId`, audit `EntityId`, and every `EmployerId` have no foreign key. `TCustomerSettings.EmployerId` is how the page gate finds the flag. It is not declared as a parent of `TCelebrationSettings`.

## Known gaps

- SystemModel-2 has no workflow or context page for Celebration Hub Settings.
- The database repo has no `llm-wiki` tree, so there is no canonical domain diagram to reuse.
- `Page_Load` does not call an activity or audit stored procedure. Mutation audit is inside the celebration upsert procedures, except web-domain upsert.
- Enabling the module is Customer Setting (`USP_UPD_TCustomerSettings_CelebrationHub` from `UpdateSetupCustomerSetting.js:116`), not a control on this page. Turning the flag off also auto-cancels broadcasts. That path is outside this screen.
- The same Core API router also serves the employee Celebration Hub (feed, broadcasts, wishes, comments). This settings page does not call those routes. `POST /files/:id/bind` and `DELETE /files/:id` are on the router. Template save binds a background inside `SP_Celebration_TemplateCreate` / `Update`. The settings UI does not call the bind or delete file routes.
- `SP_Celebration_TemplateDelete` returns `CONFLICT` for a default template, for the template selected in Single auto-post mode, and for a template still listed in `TCelebrationCategoryRotationSequence`.
- Auto-posting master and each category update are separate requests. A later category failure leaves the master row already committed.
- `TCelebrationCategory.AutoPostTemplateId` is not a declared foreign key, unlike `DefaultTemplateId`.

## Reference

Confidence is high for the path from `CelebrationHubSettings.aspx` through `AdminShell` / `SettingsShell` / `TemplateBuilder` into `/api/celebrations-hub` and the `SP_Celebration_*` procedures those handlers execute. SystemModel-2 and llm-wiki do not document this feature. Foreign keys are only the two constraints named above.

### SourceCode

- `docs/SystemModels/SystemModel-2/` was searched. No page covers Celebration Hub Settings.
- `HRMS.Web/HRMS.Web/HRM/Employee/CelebrationHubSettings.aspx`
- `HRMS.Web/HRMS.Web/HRM/Employee/CelebrationHubSettings.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/App.tsx`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/routes/celebrationsPaths.ts`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/settings/AdminShell.tsx`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/settings/SettingsShell.tsx`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/settings/ManageTemplatesPanel.tsx`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/templates/TemplateBuilder.tsx`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/api/settings.ts`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/api/templates.ts`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/api/client.ts`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/constants.ts`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/hooks/useCelebSettings.ts`
- `HRMS.Web/HRMS.Web/HRM/EmployeeManagement/src/features/celebrations-hub/hooks/useCelebCategories.ts`
- `HRMS.Shared/HRMS.DataAccessLayer/DBHelper.cs`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/router.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/settings/handlers.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/categories/handlers.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/templates/handlers.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/files/handlers.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/resolveOrgTimezone.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/resolveEmployer.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/CelebrationsHub/execSp.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employer/Settings/Handlers/UpdateSetupCustomerSetting.js`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/DML/161632/DML_Menu_Creation.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationSettings.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationCategory.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationCategory_RotationalTemplates_186501.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationTemplate.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationTemplate_DLEmails.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebration_AudienceMode_186503.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationTemplateAudience.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationAttachment.sql`
- `HRMS-DATABASE/HRMS/DDL/161632/TCelebrationAuditLog.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsGet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsUpsertBehaviour.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsUpsertAutoPosting.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_SettingsWebDomainUpsert.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_CategoryGet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_CategoryUpsertMilestone.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_CategoryUpsertManual.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_CategoryUpsertAutoPosting.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateGet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateCreate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateUpdate.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_TemplateDelete.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_FileInsert.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_FileGet.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_FileList.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/161632/SP_Celebration_AuditInsert.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_UPD_TCustomerSettings_CelebrationHub.sql`
- `HRMS-DATABASE/HRMS/FUNCTIONS/Fn_GetEmployeeName_ConfigurationBased.sql`
