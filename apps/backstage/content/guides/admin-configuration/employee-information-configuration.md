---
confidence: high
last-analyzed: 2026-12-16
menu: Admin Configuration
submenu: Employee Information Configuration
---

# Employee Information Configuration

## Overview

An HR administrator decides how employee profiles behave for their organisation. They open **Admin Configuration → Employee Information Configuration**. The page is a WebForms host that loads a React tab shell. Employees never open this screen. My Details, bulk profile, and profile-completion asks later follow the flags and settings saved here.

On **Employee's Field Configuration** the administrator picks a section, then sets which fields are mandatory, hidden, or public, and (on multi-record sections) how many records the profile must contain. Saving writes those flags and, when the Title field is hidden, forces employee-name **Show prefix** off. Opening Personal Details also lets them set how names are ordered and cased. If the save creates a new profile gap and ad-hoc collection is on, the screen offers to start a collection run.

**Create Custom Field(s)** adds organisation-specific fields. **Create Country Specific Field(s)** is only for a super-admin user (`userType` `S`) and maintains country master fields. **My Details Setup Permissions** grants view or edit on My Details sections for a role or one employee. **Digital ID Management** designs ID-card templates for the organisation. **Profile Completion & Review** turns first-login, scheduled, and ad-hoc collection on or off and starts an ad-hoc run.

Who is involved:

- **HR administrator** (user types `E`, `A`, or `M`) maintains field flags, custom fields, permissions, digital ID templates, and profile-completion settings when the matching AccessTabs row is present. Role tabs `348` and `349` decide whether field configuration and custom fields are editable or view-only.
- **Super admin** (`userType` `S`) sees Create Country Specific Field(s). Field configuration and custom fields show Access Denied for that user type.
- **Employee** does not open this screen. They later see the resulting My Details form, name format, digital ID card, and profile-completion ask.

No `llm-wiki/domain` page covers this screen. Table notes in `llm-wiki/reference/tables/hrms.md` describe `TEmployeeDetail_Fields` only. Relationships below come from declared foreign keys in the table scripts.

## Workflow

```mermaid
flowchart TD
  Nav["Admin Configuration to Employee Information Configuration"] --> Host["EmployeeInformationConfiguration.aspx"]
  Host --> Tabs["React tab host"]
  Tabs --> Field["Employee Field Configuration"]
  Tabs --> Custom["Create Custom Fields"]
  Tabs --> Perm["My Details Setup Permissions"]
  Tabs --> Country["Country specific fields"]
  Tabs --> Dig["Digital ID Management"]
  Tabs --> PC["Profile Completion and Review"]
  Field --> ListSp["USP_Fieldconfig_Display_Orgfieldslist"]
  ListSp --> Fields["TEmployeeDetail_Fields"]
  Field --> SaveSp["USP_Fieldconfig_UpdateMyEmployeeDetails"]
  SaveSp --> Fields
  SaveSp --> Hist["TEmployeeDetail_FieldsConfigHistory"]
  SaveSp --> MinTbl["TEmployeeDetail_SectionMinimum"]
  SaveSp --> NameCfg["TEmployeeNameDisplayConfig"]
  SaveSp --> Refresh["SP_ProfileCompletion_RefreshPendingItems"]
  Refresh --> Pending["TProfileCompletionPendingItem"]
  Field --> Gap["SP_ProfileCompletion_HasNewGap"]
  Field --> NameSave["USP_EmployeeNameDisplay_SaveConfig"]
  NameSave --> NameCfg
  Custom --> CustomSp["Custom Fieldconfig procedures"]
  CustomSp --> Fields
  Country --> CountrySp["Country Fieldconfig procedures"]
  CountrySp --> Master["TEmployeeDetail_Fields_Master"]
  Perm --> PermSp["Sp_MydetailsRolebasedPermission"]
  PermSp --> RoleTabs["TEmployeeRoleUserTabDetails"]
  Dig --> DigSp["SP_DigitalIdCardTemplate_SaveUpdate"]
  DigSp --> DigTbl["TDigitalIdCardTemplate"]
  PC --> SetSp["SP_ProfileCompletion_SaveSettings"]
  SetSp --> Settings["TProfileCompletionSettings"]
  PC --> Adhoc["SP_ProfileCompletion_StartAdhoc"]
```

## Request journey

```mermaid
sequenceDiagram
  autonumber
  actor Admin as HR administrator
  participant UI as Field Configuration
  participant App as Core WebAPI
  participant SP as Stored procedure
  participant DB as Database

  Note over Admin,DB: Start - administrator submits a section form
  Admin->>UI: Submit section
  UI->>App: POST updateMyEmployeeDetails
  App->>SP: USP_Fieldconfig_UpdateMyEmployeeDetails
  SP->>DB: write flag history and update IsMandatory IsHidden IsPublic
  SP->>DB: upsert MinimumRecords when the JSON includes it
  App->>SP: SP_ProfileCompletion_RefreshPendingItems
  SP->>DB: rewrite open profile-completion pending lists
  opt Change snapshot is sent
    UI->>App: POST field-config gap-check
    App->>SP: SP_ProfileCompletion_HasNewGap
    SP->>DB: read whether this save opened a new gap
  end
  Note over Admin,DB: End - success toast and optional collect prompt
```

## Entry points

`docs/SystemModels/SystemModel-2` has no workflow or context page for this screen. The compiled host is `~/HRM/Employee_React/EmployeeInformationConfiguration.aspx`. `Page_Load` copies the logged-in employee into page fields. `routes.js` mounts `EmployeeInformationConfigurationLayout` at that path. The layout wraps `EmployeePage` with menu **Admin Configuration** and page **Employee Information Configuration**. A commented block higher in `routes.js` is not the live route.

| UI page | Purpose |
|---|---|
| `HRM/Employee_React/EmployeeInformationConfiguration.aspx` | WebForms host and session stamp |
| `Areas/EmployeeInformationConfiguration/EmployeeInformationConfigurationLayout.js` | Provider plus page chrome |
| `Areas/EmployeeInformationConfiguration/EmployeeInformationConfigurationPage.js` | Passes the selected organisation into the tab host |
| `Areas/EmployeeInformationConfiguration/EmployeeInformationConfiguration.js` | Six tabs, field grid, history modal, gap prompt |
| `components/SectionSelectPage.js` and `components/SectionPage.js` | Section picker, flag form, minimum-records input |
| `components/employeeNameDisplay/EmployeeNameDisplayDialog.js` | Name order, middle name, case, and prefix |
| `components/CreateCustomFields.js` | Custom field grid and modal |
| `components/CreateCountrySpecificFields.js` | Country field grid and modal |
| `components/MyDetailsPermissionSetup.js` | Role or employee My Details permission tree |
| `components/DigitalIdManagement/` | Template list and designer |
| `components/ProfileCompletion/ProfileCompletionPage.js` | First-login, scheduled, and ad-hoc settings |

Tab visibility comes from `AccessTabs` on the profile, except country fields, which render only when `userType === "S"`. Field configuration and custom fields also require user type `E`, `A`, or `M`; other types see Access Denied on those two panels.

## Code → database call chain

These actions are not WebForms postbacks. Field configuration, custom fields, country fields, name display, and profile completion call Core WebAPI with Sequelize `executeStoredProcedureForEmployees`. Organisation list, POB lookup, and role-tab editability use `mssql` `.execute` in `preOnBoardingDAL.js`. Several dropdowns and the custom-field in-use check are inline SQL in the same handler. Digital ID asset upload inserts with inline SQL; template save uses a stored procedure.

| Entry | Method | Stored procedure |
|---|---|---|
| Provider init | `getOrganizations` (`EmployeeHttpClient.js:212`) → `GetEmployerList` (`preOnBoardingController.js:429`) → `GetEmployerList` (`preOnBoardingDAL.js:717`) | `SP_GetEmployerList` |
| Provider init | `getMyDetailsConfiguration` (`EmployeeHttpClient.js:216`) → `GetMyDetailsConfiguration` (`preOnBoardingController.js:516`) → DAL (`preOnBoardingDAL.js:974`) | `USP_GetMyDetailsFieldsConfig` |
| Provider init | `getLookupItemsForMyDetails` (`EmployeeHttpClient.js:220`) → `GetLookUpItemsForMyDetails` (`preOnBoardingController.js:535`) → DAL (`preOnBoardingDAL.js:1015`) | `SP_GetLookUpItems_MyDetails` |
| Provider init | `getLookupMaster` (`EmployeeHttpClient.js:224`) → `GetLookUpMaster` (`preOnBoardingController.js:507`) → DAL (`preOnBoardingDAL.js:943`) | inline SQL on `POBLookupMaster` / `POBLookupEmployerMapping` |
| Provider init | `getSectionsEmployeeInfo` (`EmployeeHttpClient.js:228`) → `sectionList` (`EmployeeInfoConfiguratioHandler.js:54`) | `USP_Fieldconfig_SectionDropDown` |
| Provider init and after save | `getFieldConfOrgFieldList` (`EmployeeHttpClient.js:232`) → `getFieldConfOrgFieldList` (`EmployeeInfoConfiguratioHandler.js:325`) | `USP_Fieldconfig_Display_Orgfieldslist` |
| Provider init | `getProfile` (`EmployeeHttpClient.js:86`) → `ProfileQueryHandler` (`ProfileQueryHandler.js:18`) → `getEmployeeInfoWithTabAccess` (`EmployeeRepository.js:45`) | `Sp_BulkProfileAdminRoleM_GetTabRoleDet` and nested `SP_GetActiveInactiveFlagForRole` |
| Provider init | `getTabRoleDetails` (`EmployeeHttpClient.js:236`) → `GetPermissionRoleTabDetails` (`preOnBoardingController.js:1416`) → DAL (`preOnBoardingDAL.js:1928`) | `Sp_AdminRoleM_GetTabRoleDet` |
| Provider init | `countryWiseFieldList` (`EmployeeHttpClient.js:293`) → `getCountryWiseFieldList` (`EmployeeInfoConfiguratioHandler.js:347`) | `SP_FieldConfig_GetCoutrywiseFields` |
| Provider init | `customFieldList` (`EmployeeHttpClient.js:341`) → `getCustomFieldList` (`EmployeeInfoConfiguratioHandler.js:494`) | `SP_FieldConfig_GetCustomFields` |
| View or edit section | `getLookupItemsEmployeeInfo` (`EmployeeHttpClient.js:242`) → `lookupItemsEmployeesInfo` (`EmployeeInfoConfiguratioHandler.js:82`) | `USP_Fieldconfig_GetEmployerMyDetails` |
| Save field flags | `postUpdateMyEmployeeDetails` (`EmployeeHttpClient.js:252`) → `updateMyEmployeeDetails` (`EmployeeInfoConfiguratioHandler.js:121`) | `USP_Fieldconfig_UpdateMyEmployeeDetails` |
| After a successful flag save | `refreshPendingItems` (`evaluator.js:5`), called from `updateMyEmployeeDetails` (`EmployeeInfoConfiguratioHandler.js:132`) | `SP_ProfileCompletion_RefreshPendingItems` |
| Gap prompt | `postFieldConfigGapCheck` (`EmployeeHttpClient.js:257`) → `fieldConfigGapCheck` (`EmployeeInfoConfiguratioHandler.js:162`) | `SP_ProfileCompletion_HasNewGap` |
| History modal | `getEmployeeFieldConfHistory` (`EmployeeHttpClient.js:246`) → `getEmployeeFieldConfHistory` (`EmployeeInfoConfiguratioHandler.js:589`) | `USP_Fieldconfig_GetFieldsChange_History` |
| Name-display dropdowns | `getNameOrderOptions` (`EmployeeHttpClient.js:305`) → handler (`EmployeeInfoConfiguratioHandler.js:382`) | `SP_EmployeeNameDisplay_GetNameOrderOptions` |
| Name-display load | `getEmployeeNameDisplayConfig` (`EmployeeHttpClient.js:318`) → handler (`EmployeeInfoConfiguratioHandler.js:421`) | `USP_EmployeeNameDisplay_GetConfig` |
| Name-display save | `saveEmployeeNameDisplayConfig` (`EmployeeHttpClient.js:333`) → handler (`EmployeeInfoConfiguratioHandler.js:458`) | `USP_EmployeeNameDisplay_SaveConfig` |
| Custom save | `submitCustomData` (`EmployeeHttpClient.js:405`) → handler (`EmployeeInfoConfiguratioHandler.js:293`) | `USP_Fieldconfig_InsertUpdateMyEmployeeDetails_Customfields` |
| Custom delete | `deleteCustomFields` (`EmployeeHttpClient.js:397`) → handler (`EmployeeInfoConfiguratioHandler.js:230`) | `USP_Fieldconfig_DeleteMyEmployeeDetails_Customfields` |
| Custom history | `getCustomHistory` (`EmployeeHttpClient.js:361`) → handler (`EmployeeInfoConfiguratioHandler.js:522`) | `USP_Fieldconfig_CustomFields_History` |
| Country save | `submitCountryWiseFieldData` (`EmployeeHttpClient.js:401`) → handler (`EmployeeInfoConfiguratioHandler.js:261`) | `USP_Fieldconfig_UpdateMyEmployeeDetails_Countryfields` |
| Country delete | `deleteCountryWiseFields` (`EmployeeHttpClient.js:393`) → handler (`EmployeeInfoConfiguratioHandler.js:199`) | `USP_Fieldconfig_DeleteMyEmployeeDetails_Countryfields` |
| Country history | `getCountrySpecificHistory` (`EmployeeHttpClient.js:357`) → handler (`EmployeeInfoConfiguratioHandler.js:556`) | `USP_Fieldconfig_CountryFields_History` |
| Country in-use | `checkCountrySpecificFieldsInUse` (`EmployeeHttpClient.js:385`) → handler (`EmployeeInfoConfiguratioHandler.js:649`) | `USP_Fieldconfig_CountryUsageCheck` |
| Country field names | `getExistingFieldName` (`EmployeeHttpClient.js:389`) → handler (`EmployeeInfoConfiguratioHandler.js:772`) | `SP_Fieldconfig_CountryFieldValidation` |
| Profile completion load | `getProfileCompletionSettings` (`EmployeeHttpClient.js:267`) → `getSettings` (`settings.js:69`) | `SP_ProfileCompletion_GetSettings` |
| Profile completion save | `saveProfileCompletionSettings` (`EmployeeHttpClient.js:272`) → `saveSettings` (`settings.js:86`) | `SP_ProfileCompletion_SaveSettings` |
| Never logged in count | `getProfileCompletionNeverLoggedIn` (`EmployeeHttpClient.js:262`) → `countNeverLoggedIn` (`settings.js:109`) | `SP_ProfileCompletion_CountNeverLoggedIn` |
| Activity grids | `getProfileCompletionActivity` (`EmployeeHttpClient.js:277`) → `getActivity` (`settings.js:124`) | `SP_ProfileCompletion_GetActivity` |
| Ad-hoc preview | `previewProfileCompletionAdhoc` (`EmployeeHttpClient.js:282`) → `previewAdhoc` (`settings.js:142`) | `SP_ProfileCompletion_PreviewAdhoc` |
| Ad-hoc start | `startProfileCompletionAdhoc` (`EmployeeHttpClient.js:287`) → `startAdhoc` (`settings.js:156`) | `SP_ProfileCompletion_StartAdhoc` |
| Permission tree | `@hrms/sdk` hooks in `MyDetailsPermissionSetup.js:24`. Hook URLs are not in this workspace. Server handlers are `GetModules` (`AccessControl/Controller.js:68`) and `GetPermissions` / `PostPermissions` (`Controller.js:88`, `Controller.js:113`) → `accessControl.js:13`, `:30`, `:89` | `Sp_Mydetails_Tabs_Modules`, `SP_GetRoleOrEmployeePermissions`, `Sp_MydetailsRolebasedPermission` |
| Permission employee search | `getCountriesOfEmployment` (`EmployeeHttpClient.js:40`) → `GetCountriesOfEmployment` (`EmployeesController.js:19`) → `EmployeeRepository.js:65` | `SP_GetCountryOfEmployment` |
| Permission role list | `@hrms/sdk` `useRoles`. Server `RolesQueryHandler.js:87` | `Sp_MydetailsGetEmployeeRoleName` |
| Digital ID list and designer | `digitalIdCardApi.js` → `templates.js` and `designer.js` | `SP_DigitalIdCardTemplate_List`, `SP_DigitalIdCard_GetStats`, `SP_DigitalIdCard_GetCreatedByOptions`, `SP_DigitalIdCardTemplate_GetById`, `SP_DigitalIdCardTemplate_SetStatus`, `SP_DigitalIdCardTemplate_Delete`, `SP_DigitalIdCardTemplate_SaveUpdate`, `SP_DigitalIdCard_GetMappingCriteria` |
| Digital ID asset upload | `assetStorage.js:113` | inline `INSERT` into `TDigitalIdCardTemplateAsset` |
| Digital ID permission gate | `permissions.js:11` | `Sp_BulkProfileAdminRoleM_GetTabRoleDet` |

`getCountryList`, `getCountryOfEmploymentList`, `getSectionList`, `getControlTypeList`, `getOptionsList`, `getCustomerList`, `getMyDetailSection`, and `checkCustomFieldInUse` are dynamic SQL in `EmployeeInfoConfiguratioHandler.js` (from line 554). They are not stored procedures. `getEmployeeRoleId` in `accessControl.js:51` is inline SQL on `TEmployee`, `TUserEmployee`, and `TUsers`.

## API endpoints

Authorize middleware applies on these mounts. Field configuration and profile completion return HTTP 200 with the procedure rows, or HTTP 400 when required query or body values are missing. Access-control save uses an `ActionResult` envelope.

| Verb | Route | Parameters | Purpose | Source |
|---|---|---|---|---|
| GET | `/api/preonboarding/GetEmployerList` | `employeeId` required | Organisations for the signed-in employee | `preOnBoardingRoutes.js:8` |
| GET | `/api/preonboarding/GetMyDetailsConfiguration` | `employerId` required | POB My Details section summary loaded on init | `preOnBoardingRoutes.js:10` |
| GET | `/api/preonboarding/GetLookUpItemsForMyDetails` | `employerId` required | POB lookup items loaded on init | `preOnBoardingRoutes.js:13` |
| GET | `/api/preonboarding/GetLookUpMaster` | `employerid` required | POB lookup sections, inline SQL | `preOnBoardingRoutes.js:9` |
| GET | `/api/preonboarding/GetPermissionRoleTabDetails` | `EmployerId`, `RoleId` | Role-tab editability for tabs 348 and 349 | `preOnBoardingRoutes.js:97` |
| GET | `/api/employees/:employeeId/profile` | route `employeeId` required | AccessTabs that show or hide tabs | `Profile/routes.js:34` |
| GET | `/api/employeeInfoConfiguration/GetSectionsEmployeeInfo` | `employerId` required | Section dropdown | `FieldConfiguration/router.js:28` |
| GET | `/api/employeeInfoConfiguration/getFieldConfOrgFieldList` | `employerId` required | Field configuration grid | `FieldConfiguration/router.js:31` |
| GET | `/api/employeeInfoConfiguration/getLookupItemsEmployeeInfo` | `employerId`, `sectionIds` | Fields for the selected section | `FieldConfiguration/router.js:29` |
| POST | `/api/employeeInfoConfiguration/updateMyEmployeeDetails` | query `UpdatedBy` required; body field rows | Save mandatory, hidden, public, and optional `MinimumRecords` | `FieldConfiguration/router.js:30` |
| GET | `/api/employeeInfoConfiguration/getEmployeeFieldConfHistory` | `employerId`, `sectionId` | Section change history | `FieldConfiguration/router.js:56` |
| GET | `/api/employeeInfoConfiguration/getNameOrderOptions` | `employerId` required integer | Three recordsets for name order, middle name, and case | `FieldConfiguration/router.js:44` |
| GET | `/api/employeeInfoConfiguration/getEmployeeNameDisplayConfig` | `employerId` required integer | Saved name-display rows | `FieldConfiguration/router.js:45` |
| POST | `/api/employeeInfoConfiguration/saveEmployeeNameDisplayConfig` | query `UpdatedBy` required; body rows with `id` | Save name-display rows | `FieldConfiguration/router.js:46` |
| GET | `/api/employeeInfoConfiguration/getCustomFieldList` | `employerId` required | Custom field grid | `FieldConfiguration/router.js:47` |
| POST | `/api/employeeInfoConfiguration/submitCustomData` | query `UpdatedBy`; body | Insert or update a custom field | `FieldConfiguration/router.js:51` |
| POST | `/api/employeeInfoConfiguration/deleteCustomFields` | query `UpdatedBy`; body | Delete custom field rows | `FieldConfiguration/router.js:49` |
| GET | `/api/employeeInfoConfiguration/getCustomHistory` | `employerId`, `sectionId`, `fieldId` | Custom field history | `FieldConfiguration/router.js:54` |
| GET | `/api/employeeInfoConfiguration/checkCustomFieldInUse` | `fieldId` | Inline in-use probe | `FieldConfiguration/router.js:52` |
| GET | `/api/employeeInfoConfiguration/getCountryWiseFieldList` | none | Country field grid | `FieldConfiguration/router.js:43` |
| POST | `/api/employeeInfoConfiguration/submitCountryWiseFieldData` | query `UpdatedBy`, `Action`; body | Add or edit a country field | `FieldConfiguration/router.js:50` |
| POST | `/api/employeeInfoConfiguration/deleteCountryWiseFields` | query `UpdatedBy`; body | Delete a country field | `FieldConfiguration/router.js:48` |
| GET | `/api/employeeInfoConfiguration/getCountrySpecificHistory` | `countryId`, `sectionId`, `ExistingFieldName` | Country field history | `FieldConfiguration/router.js:55` |
| GET | `/api/employeeInfoConfiguration/checkCountrySpecificFieldInUse` | `existingFieldName`, `countryId` | Block delete when data exists | `FieldConfiguration/router.js:53` |
| GET | `/api/employeeInfoConfiguration/getExistingFieldName` | `sectionId`, `countryId` | Remaining country field names | `FieldConfiguration/router.js:42` |
| POST | `/api/profile-completion/field-config/gap-check` | body `employerId`, `sectionId`, `oldMinimumRecords`, `fields` | Read-only new-gap check after a flag save | `ProfileCompletion/router.js:12` |
| GET | `/api/profile-completion/settings` | query `employerId` required | First-login, scheduled, and ad-hoc settings | `ProfileCompletion/router.js:13` |
| PUT | `/api/profile-completion/settings/:block` | route `block` (`firstLogin`, `scheduled`, `adhoc`); body `employerId`, `updatedBy`, and block fields | Save one settings block | `ProfileCompletion/router.js:15` |
| GET | `/api/profile-completion/never-logged-in` | query `employerId` required | Count used when turning first login on | `ProfileCompletion/router.js:14` |
| GET | `/api/profile-completion/activity/:block` | route `block`; query `employerId` | Setting-change and cycle history | `ProfileCompletion/router.js:16` |
| POST | `/api/profile-completion/adhoc/preview` | body `employerId` | Preview who an ad-hoc run would include | `ProfileCompletion/router.js:17` |
| POST | `/api/profile-completion/adhoc/start` | body `employerId`, `updatedBy`, `reason` optional | Start an ad-hoc collection run | `ProfileCompletion/router.js:18` |
| GET | `/api/employees/access-control/modules` | none | My Details module and tab tree | `MyDetails/routes.js:76` |
| GET | `/api/employees/access-control/permissions` | query `employerId` required; exactly one of `roleId` or `employeeId` | Effective permissions | `MyDetails/routes.js:170` |
| POST | `/api/employees/access-control/permissions` | body `employerId`, `modulePermissions` required; `roleId` or `employeeId` | Replace saved permissions | `MyDetails/routes.js:170` |
| GET | `/api/lookup/roles` | query `employerId` required; `resultType` optional, default `Roles` | Role picker | `Lookup/router.js:4` |
| GET | `/api/employees/getCountriesOfEmployment` | `employerId`, `employeeId` | Country filter for the employee search | `EmployeeRoutes.js:58` |
| GET | `/api/employees/:employeeId/managing-employees` | route `employeeId`; query `employerId`, `countryId`; optional `businessUnit`, `designation`, `workLocation` | Employee picker | `Profile/routes.js:74` |
| GET | `/api/digital-id-card/templates` | query `employerId` plus list filters | Template grid | `templates.js:37` |
| GET | `/api/digital-id-card/templates/stats` | query `employerId` | Stat cards | `templates.js:21` |
| GET | `/api/digital-id-card/templates/:id` | route `id`; query `employerId` | Open a template | `designer.js:103` |
| POST | `/api/digital-id-card/templates` | multipart `payload` and asset files; query `employerId` | Create a template | `designer.js:213` |
| PUT | `/api/digital-id-card/templates/:id` | same as create | Update a template | `designer.js:219` |
| PATCH | `/api/digital-id-card/templates/:id/status` | body `isActive`; query `employerId` | Activate or deactivate | `templates.js:123` |
| DELETE | `/api/digital-id-card/templates/:id` | query `employerId` | Soft-delete a template | `templates.js:144` |
| GET | `/api/digital-id-card/mapping-criteria` | query `employerId` | Designer mapping criteria | `designer.js:231` |
| POST | `/api/digital-id-card/assets` | multipart `file`, `assetKind`; query `employerId` | Upload a card image | `assetHandlers.js` |

Dropdown helpers on the same FieldConfiguration router (`getCountryList`, `getSectionList`, `getControlTypeList`, `getOptionsList`, `getCustomerList`, `getMyDetailSection`, `getCountryOfEmploymentList`) take the query values named in `EmployeeHttpClient.js` and run inline SQL.

## Stored procedures & tables involved

`USP_Fieldconfig_UpdateMyEmployeeDetails` is the live writer for section flags. It inserts changed rows into `TEmployeeDetail_FieldsConfigHistory`, updates `IsMandatory`, `IsHidden`, and `IsPublic` on `TEmployeeDetail_Fields`, sets `ShowPrefix` to 0 on `TEmployeeNameDisplayConfig` when Personal Details Title is hidden, and upserts `TEmployeeDetail_SectionMinimum` plus `TEmployeeDetail_SectionMinimumHistory` when the JSON includes `MinimumRecords` for section ids 2, 3, 5, 6, 7, 8, 9, 10, 12, 13, 16, or 17. `SP_ProfileCompletion_HasNewGap` is documented as read-only.

| Object | File path | Purpose | llm-wiki |
|---|---|---|---|
| `SP_GetEmployerList` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetEmployerList.sql` | Employers under the employee | — |
| `USP_GetMyDetailsFieldsConfig` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_GetMyDetailsFieldsConfig.sql` | POB section counts loaded on init | — |
| `SP_GetLookUpItems_MyDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetLookUpItems_MyDetails.sql` | POB lookup items loaded on init | — |
| `Sp_AdminRoleM_GetTabRoleDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_AdminRoleM_GetTabRoleDet.sql` | Role-tab edit flags | — |
| `Sp_BulkProfileAdminRoleM_GetTabRoleDet` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_BulkProfileAdminRoleM_GetTabRoleDet.sql` | Profile AccessTabs and digital ID gate | — |
| `USP_Fieldconfig_SectionDropDown` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_SectionDropDown.sql` | Sections for the employer | — |
| `USP_Fieldconfig_Display_Orgfieldslist` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_Display_Orgfieldslist.sql` | Section summary grid | — |
| `USP_Fieldconfig_GetEmployerMyDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_GetEmployerMyDetails.sql` | Field rows for one section | — |
| `USP_Fieldconfig_UpdateMyEmployeeDetails` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_UpdateMyEmployeeDetails.sql` | Flag save, name-prefix side effect, minimum records | — |
| `USP_Fieldconfig_GetFieldsChange_History` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_GetFieldsChange_History.sql` | Flag history | — |
| `SP_EmployeeNameDisplay_GetNameOrderOptions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_EmployeeNameDisplay_GetNameOrderOptions.sql` | Name-display dropdowns | — |
| `USP_EmployeeNameDisplay_GetConfig` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmployeeNameDisplay_GetConfig.sql` | Saved name-display rows | — |
| `USP_EmployeeNameDisplay_SaveConfig` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmployeeNameDisplay_SaveConfig.sql` | Update `TEmployeeNameDisplayConfig` by id | — |
| `SP_FieldConfig_GetCustomFields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_FieldConfig_GetCustomFields.sql` | Custom field list | — |
| `USP_Fieldconfig_InsertUpdateMyEmployeeDetails_Customfields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_InsertUpdateMyEmployeeDetails_Customfields.sql` | Insert or update custom rows on `TEmployeeDetail_Fields` | — |
| `USP_Fieldconfig_DeleteMyEmployeeDetails_Customfields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_DeleteMyEmployeeDetails_Customfields.sql` | Custom delete | — |
| `USP_Fieldconfig_CustomFields_History` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_CustomFields_History.sql` | Custom history | — |
| `SP_FieldConfig_GetCoutrywiseFields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_FieldConfig_GetCoutrywiseFields.sql` | Country field list | — |
| `USP_Fieldconfig_UpdateMyEmployeeDetails_Countryfields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_UpdateMyEmployeeDetails_Countryfields.sql` | Writes `TEmployeeDetail_Fields` and `TEmployeeDetail_Fields_Master` | — |
| `USP_Fieldconfig_DeleteMyEmployeeDetails_Countryfields` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_DeleteMyEmployeeDetails_Countryfields.sql` | Country delete | — |
| `USP_Fieldconfig_CountryFields_History` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_CountryFields_History.sql` | Country history | — |
| `USP_Fieldconfig_CountryUsageCheck` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_CountryUsageCheck.sql` | Dynamic in-use probe from the field's table and column | — |
| `SP_Fieldconfig_CountryFieldValidation` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_Fieldconfig_CountryFieldValidation.sql` | Remaining country field names | — |
| `SP_ProfileCompletion_RefreshPendingItems` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_RefreshPendingItems.sql` | Rewrite pending lists after a flag save | — |
| `SP_ProfileCompletion_HasNewGap` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_HasNewGap.sql` | Read-only gap check for the collect prompt | — |
| `SP_ProfileCompletion_GetSettings` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_GetSettings.sql` | Settings for the three blocks | — |
| `SP_ProfileCompletion_SaveSettings` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_SaveSettings.sql` | Update settings, audit, and related cycle rows | — |
| `SP_ProfileCompletion_GetActivity` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_GetActivity.sql` | Activity JSON for one block | — |
| `SP_ProfileCompletion_CountNeverLoggedIn` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_CountNeverLoggedIn.sql` | Never-logged-in count | — |
| `SP_ProfileCompletion_PreviewAdhoc` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_PreviewAdhoc.sql` | Ad-hoc preview | — |
| `SP_ProfileCompletion_StartAdhoc` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_StartAdhoc.sql` | Start an ad-hoc run | — |
| `Sp_Mydetails_Tabs_Modules` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_Mydetails_Tabs_Modules.sql` | Module and tab tree from `TEmployeeModuleSections` and `TEmployeeModuleTabs` | — |
| `SP_GetRoleOrEmployeePermissions` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_GetRoleOrEmployeePermissions.sql` | Effective role or employee permissions | — |
| `Sp_MydetailsRolebasedPermission` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MydetailsRolebasedPermission.sql` | Replace `TEmployeeRoleUserTabDetails` and write history | — |
| `SP_DigitalIdCardTemplate_SaveUpdate` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DigitalIdCardTemplate_SaveUpdate.sql` | Save template header and mappings | — |
| `SP_DigitalIdCardTemplate_List` | `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_DigitalIdCardTemplate_List.sql` | Template grid | — |

Primary tables: `TEmployeeDetail_Fields`, `TEmployeeDetail_Section`, `TEmployeeDetail_Fields_Master`, `TEmployeeDetail_FieldsConfigHistory`, `TEmployeeDetail_SectionMinimum`, `TEmployeeNameDisplayConfig`, `TEmployeedetailCustomFieldValues`, `TProfileCompletionSettings`, `TProfileCompletionSettingAudit`, `TProfileCompletionPendingItem`, `TEmployeeRoleUserTabDetails`, `TDigitalIdCardTemplate`, `TDigitalIdCardTemplateMapping`, `TDigitalIdCardTemplateAsset`. `llm-wiki/reference/tables/hrms.md` lists `TEmployeeDetail_Fields` as metadata for configurable employee-detail forms and names `TAttachmentCategory`, `TEmployeeDetail_Section`, and `TFieldType_LookUp` as related tables.

## Table relationships

Declared foreign keys only. `EmployerId` and `CountryID` on `TEmployeeDetail_Fields` have no foreign key. `TEmployeeDetail_FieldsConfigHistory.FieldID`, `TEmployeeNameDisplayConfig.EmployerId`, `TEmployeeDetail_SectionMinimum`, the profile-completion tables, and `TEmployeeRoleUserTabDetails` also have no declared foreign key. `TProfileCompletionPendingItem.AskId` is unique and not declared as a foreign key.

```mermaid
erDiagram
  TEmployeeDetail_Section ||--o{ TEmployeeDetail_Fields : "FK_TEDS_SectionID"
  TFieldType_LookUp ||--o{ TEmployeeDetail_Fields : "FK_TFLL_FieldTypeID"
  TAttachmentCategory ||--o{ TEmployeeDetail_Fields : "FK_TAC_ID"
  TEmployeeDetail_Fields ||--o{ TEmployeeDetail_Fields_History : "FK_TEDF_FieldID"
  TEmployeeDetail_Fields ||--o{ TEmployeeDetail_CustomFieldsValues : "FK_TEDF_FieldID"
  TEmployeeDetail_Fields ||--o{ TEmployeedetailCustomFieldValues : "Fk_Fieldid"
  TEmployeeDetail_Section ||--o{ TEmployeeDetail_Fields_Master : "FK_TEDS_SectionID_Master"
  TFieldType_LookUp ||--o{ TEmployeeDetail_Fields_Master : "FK_TFLL_FieldTypeID_Master"
  TAttachmentCategory ||--o{ TEmployeeDetail_Fields_Master : "FK_TAC_ID_Master_Master"
  TDigitalIdCardTemplate ||--o{ TDigitalIdCardTemplateMapping : "FK_TDigitalIdCardTemplateMapping_Template"
  TDigitalIdCardTemplate ||--o{ TDigitalIdCardTemplateAsset : "FK_TDigitalIdCardTemplateAsset_Template"
  TEmployeeDetail_Fields {
    int FieldID PK
    int SectionID FK
    int EmployerId "no FK declared"
    int CountryID "no FK declared"
    int FieldTypeID FK
    int AttachmentCategoryID FK
  }
  TEmployeeDetail_FieldsConfigHistory {
    int FieldHistoryID
    int FieldID "no FK declared"
  }
  TEmployeeNameDisplayConfig {
    int Id PK
    int EmployerId "no FK declared"
    varchar CategoryKey
  }
  TEmployeeDetail_SectionMinimum {
    int EmployerId "no FK declared"
    int SectionId "no FK declared"
    int MinimumRecords
  }
  TProfileCompletionSettings {
    int EmployerId "no FK declared"
  }
  TProfileCompletionPendingItem {
    int PendingItemId PK
    int AskId "no FK declared"
  }
  TEmployeeRoleUserTabDetails {
    int TRoleTabid
    int RoleId "no FK declared"
    int EmployeeId "no FK declared"
  }
```

## Known gaps

- Provider init still loads `USP_GetMyDetailsFieldsConfig`, `SP_GetLookUpItems_MyDetails`, and POB `GetLookUpMaster`. The field grid uses `USP_Fieldconfig_Display_Orgfieldslist`. Those POB results are not what the field-configuration tab renders.
- `checkCreateCountrySpecificFields` is computed from AccessTabs, but the country tab is shown only for `userType === "S"`.
- `checkCustomFieldInUse` and `getOptionsList` concatenate `fieldId`, `employerId`, and `sectionId` into SQL text.
- `checkCustomFieldInUse` reads `TEmployeedetailCustomFields`. The value table created in DDL is `TEmployeedetailCustomFieldValues`.
- `TABLES/TEmployeeDetail_Fields.sql` does not declare `IsPublic`. `USP_Fieldconfig_UpdateMyEmployeeDetails` updates that column.
- `@hrms/sdk` source is not in this workspace, so the HTTP paths inside `useAccessControlModules`, `useAccessControlPermissions`, `useAccessControlPermissionsMutation`, and `useRoles` were not read. The server routes those hooks are written against are listed above.
- `/api/profile-completion/reports/*` and `/api/profile-completion/asks/*` are mounted on the same router. This page does not call them. Report cycles belong with Report Designer. Employee confirm belongs with My Details.
- Ad-hoc start can enqueue mail through `/functions/send-profile-completion-email`. That mail helper is outside the tab's own procedure list.
- Employee card render (`SP_DigitalIdCardTemplate_ResolveForEmployee`, `SP_DigitalIdCard_GetFieldValues`) is My Details consumption, not a save on this screen.
- `DML/166827/TabCreation.sql` inserts the AccessTabs name `Profile Completion & Review`. The React tab of that name is the live UI.
- SystemModel-2 has no page for this screen. No `llm-wiki/domain` page covers these procedures.

## Reference

Confidence is high. The React host, Core WebAPI handlers, and the procedures they execute were read in source, including name display, the flag-save side effects, and Profile Completion & Review. The permission-tab client URLs stay inside `@hrms/sdk`, which is not in this workspace.

### SourceCode

- `HRMS.Web/HRMS.Web/HRM/Employee_React/EmployeeInformationConfiguration.aspx`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/EmployeeInformationConfiguration.aspx.cs`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/routes.js`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Areas/EmployeeInformationConfiguration/EmployeeInformationConfiguration.js`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Areas/EmployeeInformationConfiguration/EmployeeInformationConfigurationProvider.js`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Areas/EmployeeInformationConfiguration/components/SectionPage.js`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Areas/EmployeeInformationConfiguration/components/MyDetailsPermissionSetup.js`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Areas/EmployeeInformationConfiguration/components/DigitalIdManagement/api/digitalIdCardApi.js`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Areas/EmployeeInformationConfiguration/components/ProfileCompletion/ProfileCompletionPage.js`
- `HRMS.Web/HRMS.Web/HRM/Employee_React/Common/HttpClients/EmployeeHttpClient.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/FieldConfiguration/router.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/FieldConfiguration/EmployeeInfoConfiguratioHandler.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/ProfileCompletion/router.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/ProfileCompletion/settings.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/ProfileCompletion/evaluator.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/router.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/MyDetails/routes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employee/MyDetails/AccessControl/Controller.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/ORM/Data/accessControl.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/DigitalIdCard/routes/templates.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/DigitalIdCard/routes/designer.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Routes/preOnBoardingRoutes.js`
- `HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Core/DataAccessLayer/preOnBoardingDAL.js`

### TDG HRMS DB

- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_Fieldconfig_UpdateMyEmployeeDetails.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/USP_EmployeeNameDisplay_SaveConfig.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_HasNewGap.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/SP_ProfileCompletion_SaveSettings.sql`
- `HRMS-DATABASE/HRMS/STOREPROCEDURE/Sp_MydetailsRolebasedPermission.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeDetail_Fields.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeDetail_Section.sql`
- `HRMS-DATABASE/HRMS/TABLES/TEmployeeDetail_SectionMinimum.sql`
- `HRMS-DATABASE/HRMS/DDL/TEmployeeNameDisplayConfig_V3.sql`
- `HRMS-DATABASE/HRMS/DDL/94553/TEmployeeDetail_Fields_Master.sql`
- `HRMS-DATABASE/HRMS/DDL/95919/TEmployeeDetail_FieldsConfigHistory.sql`
- `HRMS-DATABASE/HRMS/DDL/90038/TEmploteedetailCustomFieldValues.sql`
- `HRMS-DATABASE/HRMS/DDL/145369/TDigitalIdCardTemplate.sql`
- `HRMS-DATABASE/HRMS/DDL/145369/TDigitalIdCardTemplateMapping.sql`
- `HRMS-DATABASE/HRMS/DDL/145369/TDigitalIdCardTemplateAsset.sql`
- `HRMS-DATABASE/HRMS/TABLES/TProfileCompletionSettings.sql`
- `HRMS-DATABASE/HRMS/TABLES/TProfileCompletionPendingItem.sql`
- `HRMS-DATABASE/HRMS/DML/166827/TabCreation.sql`
- `llm-wiki/reference/tables/hrms.md` (catalog row for `TEmployeeDetail_Fields`; no domain page)
