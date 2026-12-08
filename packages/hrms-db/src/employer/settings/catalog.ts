export {
  CUSTOMER_SETTINGS_BACKSTAGE_ONLY,
  CUSTOMER_SETTINGS_NOT_MIRRORED,
  CUSTOMER_SETTING_TABS_NOT_MIRRORED,
  notMirroredForCategory,
  type BackstageOnlyCustomerSetting,
  type NotMirroredCustomerSetting,
  type NotMirroredCustomerSettingTab,
} from "./not-mirrored.ts";

export const CUSTOMER_SETTING_TABLES = [
  "TCustomerSettings",
  "TTNEEmployerConfiguration",
  "TExternal_Payroll_Configuration",
] as const;

export type CustomerSettingTable = (typeof CUSTOMER_SETTING_TABLES)[number];

export const CUSTOMER_SETTING_CATEGORY_IDS = [
  "auth",
  "employeeManagement",
  "master",
  "externalPayroll",
  "feature",
  "lms",
  "recruitment",
  "la",
  "ess",
  "te",
  "preonboarding",
  "mobile",
  "thirdParty",
  "advance",
  "retirement",
] as const;

export type CustomerSettingCategoryId =
  (typeof CUSTOMER_SETTING_CATEGORY_IDS)[number];

export type CustomerSettingValueType =
  "bool" | "text" | "number" | "select" | "json";

export type CustomerSettingSelectOption = {
  label: string;
  value: string | number;
};

export type CustomerSettingField = {
  key: string;
  label: string;
  description?: string;
  table: CustomerSettingTable;
  column: string;
  type: CustomerSettingValueType;
  encoding?: "bit" | "yn";
  options?: CustomerSettingSelectOption[];
  min?: number;
  max?: number;
  secret?: boolean;
  trueLabel?: string;
  falseLabel?: string;
  enabledWhen?: { key: string; value: unknown };
};

export type CustomerSettingGroup = {
  label: string;
  keys: string[];
};

export type CustomerSettingCategory = {
  id: CustomerSettingCategoryId;
  label: string;
  keys: string[];
  groups?: CustomerSettingGroup[];
};

export type CustomerSettingUiValue = string | number | boolean | null;

const CS: CustomerSettingTable = "TCustomerSettings";
const TNE: CustomerSettingTable = "TTNEEmployerConfiguration";
const PAY: CustomerSettingTable = "TExternal_Payroll_Configuration";

function boolField(
  key: string,
  label: string,
  extra: Partial<CustomerSettingField> = {},
): CustomerSettingField {
  return {
    key,
    label,
    table: CS,
    column: extra.column ?? key,
    type: "bool",
    encoding: extra.encoding ?? "bit",
    ...extra,
  };
}

function textField(
  key: string,
  label: string,
  extra: Partial<CustomerSettingField> = {},
): CustomerSettingField {
  return {
    key,
    label,
    table: CS,
    column: extra.column ?? key,
    type: extra.type ?? "text",
    ...extra,
  };
}

function numberField(
  key: string,
  label: string,
  extra: Partial<CustomerSettingField> = {},
): CustomerSettingField {
  return {
    key,
    label,
    table: CS,
    column: extra.column ?? key,
    type: "number",
    ...extra,
  };
}

function selectField(
  key: string,
  label: string,
  options: CustomerSettingSelectOption[],
  extra: Partial<CustomerSettingField> = {},
): CustomerSettingField {
  return {
    key,
    label,
    table: CS,
    column: extra.column ?? key,
    type: "select",
    options,
    ...extra,
  };
}

function jsonField(
  key: string,
  label: string,
  extra: Partial<CustomerSettingField> = {},
): CustomerSettingField {
  return {
    key,
    label,
    table: CS,
    column: extra.column ?? key,
    type: "json",
    ...extra,
  };
}

function tneBool(
  key: string,
  column: string,
  label: string,
  extra: Partial<CustomerSettingField> = {},
): CustomerSettingField {
  return boolField(key, label, { table: TNE, column, ...extra });
}

const PROJECT_DETAILS_FORMAT_OPTIONS = [
  { label: "Name + Code + Region", value: "PCR" },
  { label: "Name + Code", value: "PC" },
  { label: "Name + Region", value: "PR" },
];

const YES_NO_GEO = [
  { label: "Trip ID Based", value: "Trip ID Based" },
  { label: "Entire Day Based", value: "Entire Day Based" },
];

export const CUSTOMER_SETTING_FIELDS: CustomerSettingField[] = [
  boolField("IsOffice365LoginEnabled", "Office 365 Login Enabled", {
    description:
      "Enabling this will show Office 365 authentication on the Login Page",
  }),
  textField("AzureSubscriptionKey", "Azure Subscription Key", {
    description:
      "This is Azure Application Object ID for Office 365 Login Authentication",
    secret: true,
  }),
  textField("AzureApplicationClientId", "Azure Application Client ID", {
    description:
      "This Azure Application Client ID for Office 365 Login Authentication",
    secret: true,
  }),
  textField("AzureApplicationTenantId", "Azure Application Tenant ID", {
    description:
      "This Azure Application Tenant ID for Office 365 Login Authentication",
    secret: true,
  }),
  textField("AzureApplicationClientSecret", "Azure Application Client Secret", {
    description:
      "This is Client Secret value for authenticating Office 365 Login",
    secret: true,
  }),
  boolField("IsEmailLoginEnabled", "Email Login Enabled", {
    description:
      "Enabling this will provide Email Authentication on the Login Page",
  }),
  boolField("IsCloudOrOnPremises", "Cloud Or OnPremises", { encoding: "yn" }),
  boolField("IsExternalLogin", "External Login", {
    description: "Enabling this will show Office 365 button for Login",
  }),
  textField("ExternalLogin_AppId", "External Login App ID", {
    description:
      "This is Azure Application Client ID for Office 365 Login Authentication",
  }),
  textField("ExternalLogin_Authority", "External Login Authority", {
    description:
      "This is URL which is useful for Office 365 Login Authentication",
  }),
  textField("ExternalLoginDomains", "External Login Domains", {
    description: "This is domain of the Application for Office 365 Login.",
  }),
  boolField("IsShowPolicyConsent", "Show Privacy Policy Consent at Login", {
    description:
      "Enabling this will show Privacy Policy Consent pop up to New Employee When we Login Mobile App.",
  }),
  boolField("IsForgotPasswordEnabled", "Forgot Password Enabled", {
    description:
      'Enabling this will provide "Forgot Password" link on Login Page.',
  }),

  boolField("IsStateMandatoryMyDetails", "State Mandatory My Details", {
    description:
      'Enabling this will show "State" field under Address in Personal Details.',
  }),
  boolField("IsEmployeeProfileChange", "Employee Profile Change", {
    description: "Enabling this will provide Employee profile Changes",
  }),
  boolField("AllowChangingEmploymentNumber", "Employment Number Change", {
    description:
      'Enabling this will show "Generate Employment Number" option on Create Employee Page.',
  }),
  boolField(
    "IsPassportVisaMandatory",
    "Keep Passport & Visa Details Mandatory",
    {
      description:
        'Enabling this will make all fields of "Passport & Visa Details" as mandatory.',
    },
  ),
  boolField("IsGradeEnable", "Enable Grade", {
    description:
      "Enabling this will show Grade Fields in Designation Master Set up and to show/not show Grade related fields in Home/My Details.",
  }),
  boolField("IsIncludeMiddleName", "Display Employee Middle Name", {
    description:
      "Enabling this will display Employee's Middle Name in Employee Creation , Employee Summary, Personal Details Pre-Onboarding etc.",
  }),
  boolField("IsCostCenterEnabled", "Show Cost Center", {
    description:
      'Enabling this will show mandatory "Cost Center" field in Current Employment Details.',
  }),
  boolField("IsEnableAutoWelcomeEmail", "Initiate Welcome Email", {
    description:
      "If Manual, user needs to send welcome email manually through Bell icon notification once we create the new employee. If Auto, welcome email will trigger automatically once we create the new employee",
    trueLabel: "Auto",
    falseLabel: "Manual",
  }),
  numberField(
    "SendRetirementAgeNotfication",
    "Send an email to HR, L1 & L2 Manager before Retirement Age",
    {
      description:
        "User can input number of days before that HR, L1 /L2 Manager can receive Reminder Email before Retirement Age.",
    },
  ),
  boolField(
    "IsMultiplePayrollAllowed",
    "Allow multiple banks to be used for payroll",
    {
      description:
        "Enabling this will allow employees to register multiple bank accounts and split their payroll across them.When disabled, only a single bank account per employee is supported (default).",
    },
  ),
  boolField(
    "IsAllowDeactivationFromSearchEmployee",
    "Allow Employee Deactivation Through Employee Management - Search Employee",
    {
      description:
        "Enabling this will allow employees to be deactivated from Employee Management > Search Employee. The deactivation will be completed without the pending activities validation.",
    },
  ),

  boolField("IsLevelMandatoryDesignation", "Level Mandatory Designation"),
  textField("BusinessUnit", "Change 'Business Unit' label to"),

  boolField("isEnabled", "Enable External Payroll", {
    table: PAY,
    column: "IsEnabled",
  }),
  textField("providerName", "Provider Name", {
    table: PAY,
    column: "ProviderName",
  }),
  textField("baseUrl", "URL link", { table: PAY, column: "BaseUrl" }),

  boolField("ShowChatModule", "Show Chat Module", {
    description: "Enabling this will show Chat-bot on each page of HRMS.",
  }),
  boolField("IsShowFeedback", "Show feedback", {
    description: 'Enabling this show "Feedback" icon on each Page of HRMS.',
  }),
  boolField("IsShowAttendanceMode", "Show Attendance Mode", {
    description:
      'Enabling this will show "Attendance mode" icon on Top Blue Ribbon.',
  }),
  boolField(
    "IsShowManagementDashboard",
    "Enable Management & Module Dashboard",
    {
      description:
        'Enabling this will show Switch "Home Dashboard / Management Dashboard" beside Work Anniversaries display so that User can toggle between desired Dashboard.',
    },
  ),
  boolField(
    "AttendanceModeIconVisible",
    "Show Check-in / Check-out Attendance Mode Icons",
    {
      description:
        "Enabling this will show attendance mode icons on Home Dashboard > My Attendance > Click Expand > Monthly Attendance Calendar.",
    },
  ),
  numberField(
    "MaxAttemptsToSendFrgPwdEmail",
    "Maximum Attempt To Send Forget Password Email",
  ),
  boolField("AllowPartialWorkflow", "Allow Partial Workflow", {
    description:
      "When enabled, a workflow can be saved with an incomplete approval tree.",
  }),

  boolField(
    "IsShowPostAssessment",
    "Post assessment allowed for single session",
  ),
  boolField("IsMSTeamEnabled", "Enable Microsoft Teams Integration"),
  numberField(
    "MSTeamsAttendanceThresholdPercent",
    "MS Teams Attendance Threshold (%)",
    {
      description:
        "Share of an MS Teams classroom training a participant must attend to be marked Present. Applies to trainings created after the change.",
      min: 0,
      max: 100,
      enabledWhen: { key: "IsMSTeamEnabled", value: true },
    },
  ),
  boolField("IsWhatsAppEnabled", "Enable WhatsApp Notification", {
    description:
      "Allow system notifications to be sent via WhatsApp Business API.",
  }),
  boolField(
    "IsShowTrainingSubCategory",
    "Make Training Sub-Category As Mandatory",
    {
      description:
        'Enabling this will allow "Training Sub Category" field on +Add Training Page as Mandatory.',
    },
  ),
  boolField("IsGenerateQRCode", "Generate QR Code", {
    description:
      'Enabling this along with Training Permissions to Employee will show "Download QR Code" link option to Employee on Online Training Details Page on Top Right corner. Or Enabling this with No Training Permissions to an employee will not show "Download QR Code" link to an Employee on Online Training Details Page on Top Right corner.',
  }),
  boolField(
    "IsScreenshotEnable",
    "Enable Screenshot Facility for LMS Content (Mobile App)",
    {
      description:
        "When enabled, participants can take screenshots of LMS related content (Training, Assessment, Feedback, Evaluation etc.) in the Mobile Application. If disabled, screenshots will be blocked in the Mobile Application for LMS related content.",
    },
  ),
  textField("TrainingCertificateDocument", "Training Certificate Document", {
    description:
      'Providing the key will show "Download Certificate" link to an Employee on Training Details Page.',
  }),
  textField("TrainerCertificateDocument", "Trainer Certificate Document", {
    description:
      'Providing the key will show "Trainer Download Certificate" link to an Admin/Trainer on Training Details Page.',
  }),
  numberField("RatingTypeId", "Rating Type Id"),
  numberField("RatingValue", "Rating Value"),

  boolField("IsDonorDetails", "Donor Details", {
    description:
      'Enabling this will show "Donar Information Set up" section on create RRS Page, "Donar Details" on My Details Page.',
  }),
  boolField(
    "IsAddAdditionalCcInOfferLetter",
    "Add Additional CC recipients in offer letter system email",
    {
      description:
        'Enabling this will show "Additional CC Recipients" text field & User can also add external Email addresses. Recruitment > Recruitment Dashboard > candidate milestone > Initiate Offer > click "Send offer Details to Candidate" > Select Manual/Auto > Click Go',
    },
  ),
  boolField(
    "IsRRSApprovedFromHiringManager",
    "RRS Approval From Hiring Manager",
    {
      description:
        "Enabling this will send updated RRS which is in Approved Status in Hiring Manage queue.",
    },
  ),
  boolField(
    "IsOLForCandidatePasswordProtected",
    "Recruitment-OL Password Protected",
    {
      description:
        "By enabling this candidate will receive Offer Letter in Email as Password Protected.",
    },
  ),
  boolField("IsViewCTCPermissions", "View CTC Permissions", {
    description:
      'Enabling this will show "CTC Permission Set up" under Recruitment Management.Based on granted permission to User/s CTC Details will be shown to User.',
  }),
  boolField("IsUseBudgetApproval", "Use Budget Approval"),
  boolField(
    "IsAutoRRSCreationOnResignation",
    "Auto RRS Creation on Employee Resignation",
    {
      description:
        'Please note that "Replacement Hire" workflow will be considered if this setting is ON.',
    },
  ),
  boolField("IsRevisedHiring", "Enable Revised Hiring"),
  boolField("IsRevisedOffer", "Enable Revise Offer"),
  boolField(
    "IsUseRecruitmentPermission",
    "Use Recruitment Dashboard Permission",
  ),
  boolField(
    "IsEnabledWorkforceSummaryTable",
    "Enable Workforce Summary Table in RRS",
  ),
  numberField(
    "NumberOfOnHoldRemindersBeforeExpiry",
    "Number of On-Hold Reminder to be sent Before Expiry",
  ),
  numberField(
    "OnHoldActionReminders",
    "Number of On-Hold Reminder to be sent after Expiry",
  ),

  boolField("IsShowShiftRoaster", "Show Shift Roster", {
    description:
      "Enabling this will allow user to create Groups , Roster and can see My Roster.",
  }),
  boolField(
    "UseEmployeeDefaultShiftIfRosterNotAssigned",
    "Assign shift from employee details if roster not assigned",
    { enabledWhen: { key: "IsShowShiftRoaster", value: true } },
  ),
  boolField(
    "IsPendingLeavesIncludeInPayableDays",
    "Include Pending Leaves in Payable Days",
  ),
  selectField(
    "ShowGeoTrackingReportonMap",
    "Show Geo Tracking Report on Map",
    YES_NO_GEO,
  ),
  selectField(
    "ReportFilterOn",
    "Leave Report Date Basis",
    [
      { label: "Effective Date", value: "T" },
      { label: "Posted Date", value: "P" },
    ],
    {
      description:
        "Choose which date should be used to generate leave reports for your organization. This setting applies to all leave reports across the system.",
    },
  ),
  selectField(
    "AttendanceAdjustmentCriteria",
    "Attendance Adjustment Criteria",
    [
      { label: "Working Days", value: "WorkingDays" },
      { label: "Present Days", value: "PresentDays" },
    ],
  ),
  selectField(
    "AttendanceAdjustmentHoursMode",
    "Attendance Adjustment Hours Mode",
    [
      { label: "Full Day Rule", value: "FullDayRule" },
      { label: "Shift Start End", value: "ShiftStartEnd" },
    ],
  ),
  boolField(
    "ShiftOnEarlyShiftStartTime",
    "Use Early Punch-In for Shift Assignment",
  ),
  boolField(
    "ConsiderPunchesWithinShiftBracket",
    "Consider Punches Within Shift Time Range",
  ),
  jsonField("LeaveAttendanceRiskPolicySettings", "L&A Risk Policy Settings"),
  boolField("ShowCheckInOutForAutoPresent", "Show Timing For Auto Present"),
  boolField(
    "EnableOpeningBalanceAdjustment",
    "Enable Opening Balance adjustments through Leave Balance Adjustments page",
    {
      description:
        "When enabled, allows HR Admins to adjust the core Opening Balance directly from the Leave Balance Adjustment page.",
      column: "IsOpeningBalanceAdjustmentEnabled",
    },
  ),
  selectField(
    "weeklySummaryCalculationScope",
    "Weekly Summary Calculation Scope",
    [
      { label: "Strict Month Week", value: "StrictMonth" },
      { label: "Full Week", value: "FullWeek" },
    ],
    { column: "WeeklySummaryCalculationScope" },
  ),
  selectField(
    "calendarViewMode",
    "Calendar View Mode",
    [
      { label: "Strict Month Data", value: "StrictMonthData" },
      {
        label: "Show month's data with adjacent months data",
        value: "ShowAdjacentMonthsData",
      },
    ],
    { column: "CalendarViewMode" },
  ),
  selectField(
    "weeklyOffMonthlySummaryCalculationScope",
    "Weekly Off Monthly Summary Scope",
    [
      { label: "Upto Today", value: "UptoToday" },
      { label: "Entire Month", value: "EntireMonth" },
    ],
    { column: "WeeklyOffScope" },
  ),
  selectField(
    "holidayMonthlySummaryCalculationScope",
    "Holiday Monthly Summary Scope",
    [
      { label: "Upto Today", value: "UptoToday" },
      { label: "Entire Month", value: "EntireMonth" },
    ],
    { column: "HolidayScope" },
  ),
  selectField(
    "leaveMonthlySummaryCalculationScope",
    "Leave Monthly Summary Scope",
    [
      { label: "Upto Today", value: "UptoToday" },
      { label: "Entire Month", value: "EntireMonth" },
    ],
    { column: "LeaveScope" },
  ),
  boolField("RotationalRoster", "Enable Rotational Roster", {
    description:
      "Enabling this will allow user to create and manage rotational shift assignments.",
    column: "IsPatternBasedRosterEnabled",
    enabledWhen: { key: "IsShowShiftRoaster", value: true },
  }),
  boolField(
    "IsShowHalfDayWeeklyOffInRoaster",
    "Enable Half Day Weekly-Offs in Roster",
    {
      description:
        "Enabling this will display half day weekly-offs during Create Roster, Manage Roster & Bulk Roster Upload.",
      enabledWhen: { key: "IsShowShiftRoaster", value: true },
    },
  ),
  boolField(
    "IsShowHalfDayHolidayInRoaster",
    "Enable Half Day Holiday in Roster",
    {
      description:
        "Enabling this will display half day holidays during Create Roster, Manage Roster & Bulk Roster Upload.",
      enabledWhen: { key: "IsShowShiftRoaster", value: true },
    },
  ),
  boolField("UnfreezePolicy", "Freeze Date Unfreeze Policy", {
    description:
      "Defines how far back a freeze date can be reversed when reopening previously frozen data.",
  }),
  boolField(
    "IsLeaveLapseNotificationApplicable",
    "Send Email Leave Processing Details to Employee(s) (Lapse/Carry Forward/Encashment)",
    { column: "IsLeaveLapseNotificationEnabled" },
  ),
  boolField("displayLogInOutDeviceIcons", "Log In/Out Device Icons", {
    column: "DisplayLogInLogOutIcon",
  }),
  boolField("displayShiftName", "Shift Name", { column: "DisplayShiftName" }),
  boolField("displayGroupName", "Group Name", { column: "DisplayGroupName" }),
  boolField("displayPullbackIcon", "Pullback Icon", {
    column: "DisplayPullbackIcon",
  }),
  boolField("displayOvertimeIcon", "Overtime Icon", {
    column: "DisplayOverTimeIcon",
  }),
  boolField(
    "displayAttendanceRegularizationIcon",
    "Attendance Regularization (AR) Icon",
    { column: "DisplayARIcon" },
  ),
  boolField(
    "displayPrecedenceRuleIcon",
    "Precedence Rule (Holiday/Weekly-Off) Icon",
    { column: "DisplayPrecendenceRuleWOHOIcon" },
  ),
  boolField("ShowWFHIconOnCalendar", "Work From Home (WFH) Icon"),
  boolField("ShowODIconOnCalendar", "On Duty (OD) Icon"),
  boolField("IsStrictSinglePunchRule", "Is Strict Single Punch Rule", {
    description:
      "When enabled, the Strict Single Punch Rule will be enforced for the entire organization.",
  }),
  boolField("IsAbsenteeNotificationEnabled", "Absentee Notification Enabled"),
  selectField(
    "AbsenteeNotificationTriggerMethod",
    "Absentee Notification Trigger Method",
    [
      { label: "Consecutive Working Days", value: 0 },
      { label: "Cumulative Working Days", value: 1 },
    ],
    { enabledWhen: { key: "IsAbsenteeNotificationEnabled", value: true } },
  ),
  numberField(
    "AbsenteeNotificationThresholdDays",
    "Absentee Notification Threshold Days",
    {
      min: 1,
      max: 30,
      enabledWhen: { key: "IsAbsenteeNotificationEnabled", value: true },
    },
  ),
  numberField(
    "AbsenteeNotificationLookbackPeriod",
    "Absentee Notification Lookback Period",
    {
      min: 1,
      max: 30,
      enabledWhen: { key: "IsAbsenteeNotificationEnabled", value: true },
    },
  ),
  selectField("OTRequestMode", "OT Request Mode", [
    { label: "Cumulative", value: "C" },
    { label: "Breakdown", value: "B" },
  ]),

  selectField(
    "HelpDeskRequestAssign",
    "Help Desk Request Assign",
    [
      { label: "User Defined", value: "User Defined" },
      { label: "System Defined", value: "System Defined" },
    ],
    {
      description:
        '"User Defined" = Choosing this option will trigger Help Desk Request to Activity owners as per selection given by End User. "System Defined" = Choosing this option will automatically trigger Help Desk Request to Activity Owners as per Set up.',
    },
  ),
  selectField(
    "MapHelpdeskActivityOwner",
    "Map Activity Owner to HelpDesk Request",
    [
      { label: "At Help Desk Group", value: "At Help Desk Group" },
      { label: "At Help Desk category", value: "At Help Desk category" },
      { label: "At Activity Name", value: "At Activity Name" },
    ],
    {
      description:
        "Admin/HR can choose desired option at which Level he wants to Assign Activity owner. At Help Desk Group Level = User will be able to see only Help Desk Group drop-down to Assign Activity Owner. At Help Desk Category Level = User will be able to see Help Desk Group & Help Desk category Dropdowns to Assign Activity Owner. At Activity Name Level = User will be able to see Help Desk Group , Help Desk category, Activity Name drop-down to Assign Activity Owner.",
    },
  ),

  jsonField("TNEConfiguration", "Travel and Expense Configuration"),
  jsonField(
    "ExpensePartOneTNEConfiguration",
    "Web Expense Configuration(Part-1)",
  ),
  jsonField(
    "WebExpensePartTwoTNEConfiguration",
    "Web Expense Configuration(Part-2)",
  ),
  jsonField("WebOtherTNEConfiguration", "Web Expense Other Configuration"),
  jsonField("WebTravelTNEConfiguration", "Field Configuration - Travel"),
  textField("TravelDeskEmail", "Travel Desk Email", {
    description: "Email address for the travel desk.",
    table: TNE,
    column: "TravelDeskEmail",
  }),
  tneBool("IsMultipleWorkflow", "IsMultipleWorkflow", "Multiple Workflow", {
    description: "Enable multiple workflow for travel requests.",
  }),
  numberField("TravelTypeId", "Travel Type Id", {
    description: "Default or configured travel type identifier.",
    table: TNE,
    column: "TravelTypeId",
  }),
  numberField("ItineraryOptionMaxLimit", "Itinerary Option Max Limit", {
    description: "Maximum number of itinerary options allowed.",
    table: TNE,
    column: "ItineraryOptionMaxLimit",
  }),
  tneBool(
    "IsCostEstimationEnable",
    "CostEstimationEnable",
    "Travel Cost Estimation",
    {
      description:
        "Enabling this will make Cost estimation stepper active in creating travel request.",
    },
  ),
  tneBool("IsAdvanceEnabled", "AdvanceEnabled", "Associated Advance request", {
    description:
      "Enabling this will make Advance stepper active in creating travel request.",
  }),
  tneBool("IsBillToOption", "BillToOption", "Show bill to pop up", {
    description:
      "Enabling this will display the bill selection pop-up during travel request approval.",
  }),
  selectField(
    "DefaultBillToOption",
    'Default "Bill to" option',
    [
      { label: "NA", value: "NA" },
      { label: "Client", value: "Client" },
      { label: "Organization", value: "Organization" },
    ],
    {
      description:
        "Selecting the value here will auto-select the default billing entity during travel request approval.",
      table: TNE,
      column: "DefaultBillToOption",
      enabledWhen: { key: "IsBillToOption", value: true },
    },
  ),
  tneBool("IsTravelReportEnabled", "TravelReportEnabled", "Travel report", {
    description:
      "Enabling this will show the travel report tab while viewing travel request.",
  }),
  tneBool(
    "IsTravelReportSubmission",
    "TravelReportSubmission",
    "Show report submission",
    {
      description:
        "Enabling this will allow employees to submit a travel report after marking the request as Travel Complete, while viewing the travel request.",
    },
  ),
  numberField(
    "TravelReportSubmissionDeadline",
    "Travel Report Submission Deadline (Days after travel end)",
    {
      description:
        "Enter the number of days allowed for submitting the travel report after the travel end date.Entering 0 removes any deadline and allows submission indefinitely, and the timer will start when the travel request is marked as Travel Complete.",
      table: TNE,
      column: "TravelReportSubmissionDeadline",
      enabledWhen: { key: "IsTravelReportSubmission", value: true },
    },
  ),
  selectField(
    "TravelRescheduleType",
    "Reschedule Type",
    [
      { label: "Date Change Only", value: "DateChangeOnly" },
      { label: "Full Edit Allowed", value: "FullEditAllowed" },
    ],
    {
      description:
        "Select the level of changes allowed when a user reschedules a travel request.",
      table: TNE,
      column: "TravelRescheduleType",
    },
  ),
  tneBool(
    "IsTravelRescheduleAddNewScheduleEnabled",
    "IsTravelRescheduleAddNewScheduleEnabled",
    "Add New Schedule/Accommodation",
    {
      description:
        "Allow users to add additional Schedule/Accommodation while rescheduling a travel request.",
      enabledWhen: { key: "TravelRescheduleType", value: "FullEditAllowed" },
    },
  ),
  tneBool(
    "IsTravelRescheduleBookingPreferenceEnabled",
    "IsTravelRescheduleBookingPreferenceEnabled",
    "Booking Preference",
    {
      description:
        "Turn it on to make booking preference selection available while rescheduling a travel request in Full Edit.",
      enabledWhen: { key: "TravelRescheduleType", value: "FullEditAllowed" },
    },
  ),
  selectField(
    "TravelRescheduleInitiatorRouting",
    "Rescheduled Requests Routing",
    [
      { label: "Send to Travel Desk", value: "TravelDesk" },
      {
        label: "Send to Reschedule Approval Workflow",
        value: "RescheduleApprovalWorkflow",
      },
    ],
    {
      description:
        "This configuration applies only to rescheduling of approved Travel Requests. When Send to Reschedule Approval Workflow is selected, a Reschedule Approval Workflow must be defined; otherwise, the request will be routed to Travel Desk.",
      table: TNE,
      column: "TravelRescheduleInitiatorRouting",
    },
  ),
  selectField(
    "TravelProjectDetailsFormat",
    "Project Details Format",
    PROJECT_DETAILS_FORMAT_OPTIONS,
    {
      description:
        "Select the format used to display project details in travel requests.",
      table: TNE,
    },
  ),
  tneBool(
    "IsSecondWorkflowSkipEnabled",
    "IsSecondWorkflowSkipEnabled",
    "Direct Booking / Skip Approvals",
    {
      description:
        "When enabled, the first approver can use Direct Booking and higher approvers can use Skip Approvals to send a line straight to the Travel Ticketing Desk.",
    },
  ),
  tneBool(
    "IsTNEExpensePurposeMandatory",
    "RequestPurposeMandatory",
    "Expense Request Purpose Mandatory",
    {
      description:
        "Enabling this will make expense purpose mandatory while creating Expense request.",
    },
  ),
  tneBool(
    "IsTNEExpenseApproverCommentMandatory",
    "ApproverCommentMandatory",
    "Expense Line Item Approver Comment Mandatory",
    {
      description:
        "Enabling this will make approval comment mandatory while approving expense request line item.",
    },
  ),
  tneBool(
    "IsTNEExpenseRejectCommentMandatory",
    "RejectCommentMandatory",
    "Expense Line Item Reject Comment Mandatory",
    {
      description:
        "Enabling this will make reject comment mandatory while rejecting expense request line item.",
    },
  ),
  tneBool(
    "IsTNESkipAcknowledgmentByAccountant",
    "SkipAcknowledgmentByAccountant",
    "Skip Accountant",
    {
      description:
        "If enabled, the Accountant approval step will be skipped after all levels of approval.",
    },
  ),
  tneBool("IsTNESkipAmountPaid", "SkipAmountPaid", "Skip Amount Paid", {
    description:
      "If enabled, system will directly mark request as Completed without storing Amount Paid status. If disabled, system will store Amount Paid status in backend before marking request as Completed.",
    enabledWhen: { key: "IsTNESkipAcknowledgmentByAccountant", value: true },
  }),
  tneBool(
    "IsExpenseSubmissionWindowEnabled",
    "IsExpenseSubmissionWindowEnabled",
    "Submission Window",
    {
      description:
        "Allow employees to submit expenses only during a fixed period each month. For example, from the 1st to the 15th of every month.",
    },
  ),
  tneBool(
    "IsCurrentMonthExpenseSubmissionAllowed",
    "IsCurrentMonthExpenseSubmissionAllowed",
    "Allow Submission for Current Month",
    {
      description:
        "Turn this on to allow expense submission for the current month. Turn it off to block the current month, so Expense From, Expense To and Amount Spent on fields cannot use current-month dates.",
    },
  ),
  numberField("ExpenseDateLimit", "Expense Cut-off", {
    description:
      "Set how far back an expense date can be from today. Enter a number and choose Days or Months. Leave both blank to allow any past date.",
    min: 1,
    max: 9999,
    table: TNE,
    column: "ExpenseDateLimit",
  }),
  selectField(
    "ExpenseCutofftype",
    "Expense Cut-off Type",
    [
      { label: "Days", value: "Days" },
      { label: "Months", value: "Months" },
    ],
    { table: TNE },
  ),
  tneBool(
    "IsExpenseCostCenterEnabled",
    "IsCostCenterEnabled",
    "Expense Cost Center",
    {
      description:
        "Enable this option to activate the Cost Center field when creating an expense request.",
    },
  ),
  tneBool(
    "IsExpenseProjectDetailsEnabled",
    "isExpenseProjectDetailsEnabled",
    "Expense Project Details",
    {
      description:
        "Enable this option to activate the Project Details field when creating an expense request.",
    },
  ),
  selectField(
    "ExpenseProjectDetailsFormat",
    "Expense Project Details Format",
    PROJECT_DETAILS_FORMAT_OPTIONS,
    {
      description:
        "Select the format used to display project details in expense requests.",
      table: TNE,
      column: "ExpenseProjectDetailsFormat",
      enabledWhen: { key: "IsExpenseProjectDetailsEnabled", value: true },
    },
  ),
  tneBool(
    "CustomExpenseTypeEnabled",
    "CustomExpenseTypeEnabled",
    "Custom Expense Configuration",
    {
      description:
        "Enabling this will allow creating Expense Groups and Expense Types.",
    },
  ),
  tneBool(
    "IsReapplyExpenseEnabled",
    "IsReapplyExpenseEnabled",
    "Expense Reapply for Rejected Line Items",
    {
      description:
        "Enabling this will allow reapplying expense request for rejected line items. A new request will be created containing only the rejected items from the previous request.",
    },
  ),
  numberField("MaxReapplyExpenseCount", "Maximum Reapply Count", {
    description:
      "Specify the maximum number of times a request can be reapplied for rejected line items. Once the limit is reached, further reapply will not be allowed for subsequent requests. If the value is empty or set to 0, it will be considered as unlimited reapply.",
    table: TNE,
    column: "MaxReapplyExpenseCount",
    enabledWhen: { key: "IsReapplyExpenseEnabled", value: true },
  }),
  tneBool(
    "ExpenseAdvanceAssociationEnabled",
    "ExpenseAdvanceAssociationEnabled",
    "Expense Advance Association Configuration",
    {
      description:
        "Enable this option to allow employees to select additional Non-Travel Advance Requests along with the Travel Advances automatically selected for the associated Travel Request.",
    },
  ),
  tneBool(
    "RestrictExpenseDatesToTravel",
    "RestrictExpenseDatesToTravel",
    "Restrict Expense Dates to Travel Dates",
    {
      description:
        "Enable this option to restrict all expense line item dates to the associated Travel Request's start and end dates. Disable it to allow expense line items with dates outside the Travel Request period.",
    },
  ),
  tneBool("IsPettyCashEnabled", "IsPettyCashEnabled", "Petty Cash Enabled", {
    description:
      "Enable this option to activate petty cash management for this customer.",
  }),
  tneBool(
    "IsPettyCashTopUpRequestEnabled",
    "IsPettyCashTopUpRequestEnabled",
    "Petty Cash Account Top-Up",
    {
      description:
        "Enable this option to allow initiators to raise top-up requests for petty cash accounts.",
      enabledWhen: { key: "IsPettyCashEnabled", value: true },
    },
  ),
  tneBool(
    "IsPettyCashReplenishmentCreditEnabled",
    "IsPettyCashReplenishmentCreditEnabled",
    "Credit Expense Amount on Replenishment Completion",
    {
      description:
        "When enabled, the expense amount is credited back to the petty cash account when the replenishment request is completed, restoring the available balance. When disabled, the request still completes and used balance is reduced, but the expense amount is not credited to the account.",
      enabledWhen: { key: "IsPettyCashEnabled", value: true },
    },
  ),
  tneBool(
    "IsPettyCashLinkBankCardNumberEnabled",
    "IsPettyCashLinkBankCardNumberEnabled",
    "Link Bank Card Number",
    {
      description:
        "Enable this option to show a bank or card number field when creating an Imprest or Petty Cash account. When disabled, that field is hidden on account creation.",
      enabledWhen: { key: "IsPettyCashEnabled", value: true },
    },
  ),

  jsonField("PreonboardingConfig", "Pre-Onboarding Configuration"),
  jsonField("UserConfiguration", "User Configuration", {
    description: "Used to render the modules on home screen of the user",
  }),
  textField("GoogleAPIKey", "Google API Key", {
    description:
      "This is the key used to render the address from Latitude & Longitude.",
    secret: true,
  }),
  textField("GoToMeetingBasicToken", "GoTo Meeting Basic Token", {
    secret: true,
  }),
  textField("ZoomMeetingAccessToken", "Zoom Meeting Access Token", {
    description:
      "This is a token granting access to make subsequent calls to Zoom APIs.",
    secret: true,
  }),
  boolField("IsMMTintegrationEnabled", "MMT Integration", {
    description:
      "Enabling this will allow MMT to use our APT to get Active/Inactive employees of HRMS.",
  }),
  boolField("IsAdvanceUserCommentMandatory", "Advance User Comment Mandatory", {
    description:
      "Enabling this will make user comment mandatory while creating advance request.",
  }),
  boolField(
    "IsAdvanceApproverCommentMandatory",
    "Approve Request Comment Mandatory",
    {
      description:
        "Enabling this will make approval comment mandatory while approving advance request.",
    },
  ),
  boolField(
    "IsAdvanceRejectCommentMandatory",
    "Reject Request Comment Mandatory",
    {
      description:
        "Enabling this will make reject comment mandatory while rejecting advance request.",
    },
  ),
  boolField("IsReapplyAdvanceEnabled", "Enable Re-Apply Advance Line Items", {
    description:
      "Enabling this will allow reapplying an advance request for rejected line items. A new request will be created containing only the rejected items from the previous request.",
  }),
  numberField("MaxReapplyAdvanceCount", "Max. Re-Apply Count", {
    description:
      "Specify the maximum number of times a request can be reapplied for rejected line items. Only positive integers are allowed. Once the limit is reached, further reapply will not be allowed.",
    min: 1,
    enabledWhen: { key: "IsReapplyAdvanceEnabled", value: true },
  }),
  numberField("MaxAdvanceReminderCount", "Max. Advance Reminder Count", {
    description:
      "Specify the maximum number of times an approval reminder can be sent for an advance request at the current pending level. Only positive integers are allowed. Once the limit is reached, further reminders will not be allowed.",
    min: 1,
  }),
  numberField("RetirementAge", "Retirement Age", {
    description:
      "Define the retirement age used for retirement eligibility calculation.",
    min: 40,
    max: 80,
  }),
  numberField("RetirementAlertBeforeDays", "Alert Window (Days)", {
    description:
      "Define how many days before retirement employees will appear in Retirement Alerts.",
    min: 1,
    max: 365,
  }),
];

export const CUSTOMER_SETTING_FIELD_BY_KEY: Record<
  string,
  CustomerSettingField
> = Object.fromEntries(
  CUSTOMER_SETTING_FIELDS.map((field) => [field.key, field]),
);

export const CUSTOMER_SETTING_CATEGORIES: CustomerSettingCategory[] = [
  {
    id: "auth",
    label: "Auth Settings",
    keys: [
      "IsOffice365LoginEnabled",
      "AzureSubscriptionKey",
      "AzureApplicationClientId",
      "AzureApplicationTenantId",
      "AzureApplicationClientSecret",
      "IsEmailLoginEnabled",
      "IsCloudOrOnPremises",
      "IsExternalLogin",
      "ExternalLogin_AppId",
      "ExternalLogin_Authority",
      "ExternalLoginDomains",
      "IsShowPolicyConsent",
      "IsForgotPasswordEnabled",
    ],
  },
  {
    id: "employeeManagement",
    label: "Employee Management Settings",
    keys: [
      "IsStateMandatoryMyDetails",
      "IsEmployeeProfileChange",
      "AllowChangingEmploymentNumber",
      "IsPassportVisaMandatory",
      "IsGradeEnable",
      "IsIncludeMiddleName",
      "IsCostCenterEnabled",
      "IsEnableAutoWelcomeEmail",
      "SendRetirementAgeNotfication",
      "IsMultiplePayrollAllowed",
      "IsAllowDeactivationFromSearchEmployee",
    ],
  },
  {
    id: "master",
    label: "Master Settings",
    keys: ["IsLevelMandatoryDesignation", "BusinessUnit"],
  },
  {
    id: "externalPayroll",
    label: "External Payroll Settings",
    keys: ["isEnabled", "providerName", "baseUrl"],
  },
  {
    id: "feature",
    label: "Feature Settings",
    keys: [
      "ShowChatModule",
      "IsShowFeedback",
      "IsShowAttendanceMode",
      "IsShowManagementDashboard",
      "AttendanceModeIconVisible",
      "MaxAttemptsToSendFrgPwdEmail",
      "AllowPartialWorkflow",
    ],
  },
  {
    id: "lms",
    label: "LMS Settings",
    keys: [
      "IsShowPostAssessment",
      "IsMSTeamEnabled",
      "MSTeamsAttendanceThresholdPercent",
      "IsWhatsAppEnabled",
      "IsShowTrainingSubCategory",
      "IsGenerateQRCode",
      "IsScreenshotEnable",
      "TrainingCertificateDocument",
      "TrainerCertificateDocument",
      "RatingTypeId",
      "RatingValue",
    ],
  },
  {
    id: "recruitment",
    label: "Recruitment Settings",
    keys: [
      "IsDonorDetails",
      "IsAddAdditionalCcInOfferLetter",
      "IsRRSApprovedFromHiringManager",
      "IsOLForCandidatePasswordProtected",
      "IsViewCTCPermissions",
      "IsUseBudgetApproval",
      "IsAutoRRSCreationOnResignation",
      "IsRevisedHiring",
      "IsRevisedOffer",
      "IsUseRecruitmentPermission",
      "IsEnabledWorkforceSummaryTable",
      "NumberOfOnHoldRemindersBeforeExpiry",
      "OnHoldActionReminders",
    ],
  },
  {
    id: "la",
    label: "L&A Settings",
    keys: [
      "IsShowShiftRoaster",
      "UseEmployeeDefaultShiftIfRosterNotAssigned",
      "IsPendingLeavesIncludeInPayableDays",
      "ShowGeoTrackingReportonMap",
      "ReportFilterOn",
      "AttendanceAdjustmentCriteria",
      "AttendanceAdjustmentHoursMode",
      "ShiftOnEarlyShiftStartTime",
      "ConsiderPunchesWithinShiftBracket",
      "LeaveAttendanceRiskPolicySettings",
      "ShowCheckInOutForAutoPresent",
      "EnableOpeningBalanceAdjustment",
      "weeklySummaryCalculationScope",
      "calendarViewMode",
      "weeklyOffMonthlySummaryCalculationScope",
      "holidayMonthlySummaryCalculationScope",
      "leaveMonthlySummaryCalculationScope",
      "RotationalRoster",
      "IsShowHalfDayWeeklyOffInRoaster",
      "IsShowHalfDayHolidayInRoaster",
      "UnfreezePolicy",
      "IsLeaveLapseNotificationApplicable",
      "displayLogInOutDeviceIcons",
      "displayShiftName",
      "displayGroupName",
      "displayPullbackIcon",
      "displayOvertimeIcon",
      "displayAttendanceRegularizationIcon",
      "displayPrecedenceRuleIcon",
      "ShowWFHIconOnCalendar",
      "ShowODIconOnCalendar",
      "IsStrictSinglePunchRule",
      "IsAbsenteeNotificationEnabled",
      "AbsenteeNotificationTriggerMethod",
      "AbsenteeNotificationThresholdDays",
      "AbsenteeNotificationLookbackPeriod",
      "OTRequestMode",
    ],
    groups: [
      {
        label: "Generic Settings",
        keys: [
          "IsShowShiftRoaster",
          "UseEmployeeDefaultShiftIfRosterNotAssigned",
          "IsPendingLeavesIncludeInPayableDays",
          "ShowGeoTrackingReportonMap",
          "ReportFilterOn",
          "AttendanceAdjustmentCriteria",
          "AttendanceAdjustmentHoursMode",
          "ShiftOnEarlyShiftStartTime",
          "ConsiderPunchesWithinShiftBracket",
          "ShowCheckInOutForAutoPresent",
          "EnableOpeningBalanceAdjustment",
          "RotationalRoster",
          "IsShowHalfDayWeeklyOffInRoaster",
          "IsShowHalfDayHolidayInRoaster",
          "UnfreezePolicy",
          "IsLeaveLapseNotificationApplicable",
          "IsStrictSinglePunchRule",
          "IsAbsenteeNotificationEnabled",
          "AbsenteeNotificationTriggerMethod",
          "AbsenteeNotificationThresholdDays",
          "AbsenteeNotificationLookbackPeriod",
          "OTRequestMode",
        ],
      },
      {
        label: "L&A Risk Policy Settings",
        keys: ["LeaveAttendanceRiskPolicySettings"],
      },
      {
        label: "Attendance Card Settings",
        keys: [
          "weeklySummaryCalculationScope",
          "calendarViewMode",
          "weeklyOffMonthlySummaryCalculationScope",
          "holidayMonthlySummaryCalculationScope",
          "leaveMonthlySummaryCalculationScope",
          "displayLogInOutDeviceIcons",
          "displayShiftName",
          "displayGroupName",
          "displayPullbackIcon",
          "displayOvertimeIcon",
          "displayAttendanceRegularizationIcon",
          "displayPrecedenceRuleIcon",
          "ShowWFHIconOnCalendar",
          "ShowODIconOnCalendar",
        ],
      },
    ],
  },
  {
    id: "ess",
    label: "ESS Settings",
    keys: ["HelpDeskRequestAssign", "MapHelpdeskActivityOwner"],
  },
  {
    id: "te",
    label: "T&E Settings",
    keys: [
      "TNEConfiguration",
      "ExpensePartOneTNEConfiguration",
      "WebExpensePartTwoTNEConfiguration",
      "WebOtherTNEConfiguration",
      "WebTravelTNEConfiguration",
      "TravelDeskEmail",
      "IsMultipleWorkflow",
      "TravelTypeId",
      "ItineraryOptionMaxLimit",
      "IsCostEstimationEnable",
      "IsAdvanceEnabled",
      "IsBillToOption",
      "DefaultBillToOption",
      "IsTravelReportEnabled",
      "IsTravelReportSubmission",
      "TravelReportSubmissionDeadline",
      "TravelRescheduleType",
      "IsTravelRescheduleAddNewScheduleEnabled",
      "IsTravelRescheduleBookingPreferenceEnabled",
      "TravelRescheduleInitiatorRouting",
      "TravelProjectDetailsFormat",
      "IsSecondWorkflowSkipEnabled",
      "IsTNEExpensePurposeMandatory",
      "IsTNEExpenseApproverCommentMandatory",
      "IsTNEExpenseRejectCommentMandatory",
      "IsTNESkipAcknowledgmentByAccountant",
      "IsTNESkipAmountPaid",
      "IsExpenseSubmissionWindowEnabled",
      "IsCurrentMonthExpenseSubmissionAllowed",
      "ExpenseDateLimit",
      "ExpenseCutofftype",
      "IsExpenseCostCenterEnabled",
      "IsExpenseProjectDetailsEnabled",
      "ExpenseProjectDetailsFormat",
      "CustomExpenseTypeEnabled",
      "IsReapplyExpenseEnabled",
      "MaxReapplyExpenseCount",
      "ExpenseAdvanceAssociationEnabled",
      "RestrictExpenseDatesToTravel",
      "IsPettyCashEnabled",
      "IsPettyCashTopUpRequestEnabled",
      "IsPettyCashReplenishmentCreditEnabled",
      "IsPettyCashLinkBankCardNumberEnabled",
    ],
    groups: [
      {
        label: "General Settings",
        keys: [
          "TNEConfiguration",
          "ExpensePartOneTNEConfiguration",
          "WebExpensePartTwoTNEConfiguration",
          "WebOtherTNEConfiguration",
        ],
      },
      {
        label: "Travel Settings",
        keys: [
          "TravelDeskEmail",
          "IsMultipleWorkflow",
          "TravelTypeId",
          "ItineraryOptionMaxLimit",
          "IsCostEstimationEnable",
          "IsAdvanceEnabled",
          "IsBillToOption",
          "DefaultBillToOption",
          "IsTravelReportEnabled",
          "IsTravelReportSubmission",
          "TravelReportSubmissionDeadline",
          "TravelRescheduleType",
          "IsTravelRescheduleAddNewScheduleEnabled",
          "IsTravelRescheduleBookingPreferenceEnabled",
          "TravelRescheduleInitiatorRouting",
          "TravelProjectDetailsFormat",
          "IsSecondWorkflowSkipEnabled",
        ],
      },
      {
        label: "Expense Settings",
        keys: [
          "IsTNEExpensePurposeMandatory",
          "IsTNEExpenseApproverCommentMandatory",
          "IsTNEExpenseRejectCommentMandatory",
          "IsTNESkipAcknowledgmentByAccountant",
          "IsTNESkipAmountPaid",
          "IsExpenseSubmissionWindowEnabled",
          "IsCurrentMonthExpenseSubmissionAllowed",
          "ExpenseDateLimit",
          "ExpenseCutofftype",
          "IsExpenseCostCenterEnabled",
          "IsExpenseProjectDetailsEnabled",
          "ExpenseProjectDetailsFormat",
          "CustomExpenseTypeEnabled",
          "IsReapplyExpenseEnabled",
          "MaxReapplyExpenseCount",
          "ExpenseAdvanceAssociationEnabled",
          "RestrictExpenseDatesToTravel",
        ],
      },
      {
        label: "Petty Cash Settings",
        keys: [
          "IsPettyCashEnabled",
          "IsPettyCashTopUpRequestEnabled",
          "IsPettyCashReplenishmentCreditEnabled",
          "IsPettyCashLinkBankCardNumberEnabled",
        ],
      },
      {
        label: "Field Configuration - Travel",
        keys: ["WebTravelTNEConfiguration"],
      },
    ],
  },
  {
    id: "preonboarding",
    label: "Pre-Onboarding Settings",
    keys: ["PreonboardingConfig"],
  },
  {
    id: "mobile",
    label: "Mobile Settings",
    keys: ["UserConfiguration", "GoogleAPIKey"],
  },
  {
    id: "thirdParty",
    label: "Third Party App Settings",
    keys: [
      "GoToMeetingBasicToken",
      "ZoomMeetingAccessToken",
      "IsMMTintegrationEnabled",
    ],
  },
  {
    id: "advance",
    label: "Advance Settings",
    keys: [
      "IsAdvanceUserCommentMandatory",
      "IsAdvanceApproverCommentMandatory",
      "IsAdvanceRejectCommentMandatory",
      "IsReapplyAdvanceEnabled",
      "MaxReapplyAdvanceCount",
      "MaxAdvanceReminderCount",
    ],
  },
  {
    id: "retirement",
    label: "Retirement Settings",
    keys: ["RetirementAge", "RetirementAlertBeforeDays"],
  },
];

const SQL_IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function isCustomerSettingCategoryId(
  value: string,
): value is CustomerSettingCategoryId {
  return (CUSTOMER_SETTING_CATEGORY_IDS as readonly string[]).includes(value);
}

export function getCustomerSettingCategory(
  id: CustomerSettingCategoryId,
): CustomerSettingCategory {
  const category = CUSTOMER_SETTING_CATEGORIES.find((item) => item.id === id);
  if (!category) {
    throw new Error(`Unknown customer settings category ${id}.`);
  }
  return category;
}

export function requireSettingField(key: string): CustomerSettingField {
  const field = CUSTOMER_SETTING_FIELD_BY_KEY[key];
  if (!field) {
    throw new Error(`Unknown customer setting ${key}.`);
  }
  if (!SQL_IDENT.test(field.column)) {
    throw new Error(`Refusing to use identifier ${field.column}.`);
  }
  return field;
}

export function fieldsForCategory(
  id: CustomerSettingCategoryId,
): CustomerSettingField[] {
  return getCustomerSettingCategory(id).keys.map(requireSettingField);
}

export function asSettingBool(value: unknown): boolean {
  return (
    value === true ||
    value === 1 ||
    value === "1" ||
    value === "Y" ||
    value === "true" ||
    value === "True"
  );
}

export function decodeSettingValue(
  field: CustomerSettingField,
  raw: unknown,
): CustomerSettingUiValue {
  if (raw == null) {
    return null;
  }
  if (field.type === "bool") {
    if (field.encoding === "yn") {
      if (raw === "") {
        return null;
      }
      return asSettingBool(raw);
    }
    return asSettingBool(raw);
  }
  if (field.type === "number") {
    if (raw === "") {
      return null;
    }
    const parsed = typeof raw === "number" ? raw : Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (field.type === "json") {
    if (typeof raw === "string") {
      return raw;
    }
    return JSON.stringify(raw);
  }
  if (field.type === "select") {
    if (typeof raw === "boolean") {
      return raw ? "1" : "0";
    }
    if (typeof raw === "number" || typeof raw === "string") {
      return raw;
    }
    return String(raw);
  }
  return String(raw);
}

export function encodeSettingValue(
  field: CustomerSettingField,
  value: CustomerSettingUiValue,
): string | number | boolean | null {
  if (field.type === "json") {
    return compactJsonSetting(value);
  }
  if (value == null || value === "") {
    return null;
  }
  if (field.type === "bool") {
    const flag = asSettingBool(value);
    if (field.encoding === "yn") {
      return flag ? "Y" : "N";
    }
    return flag ? 1 : 0;
  }
  if (field.type === "number") {
    const parsed = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(parsed)) {
      throw new Error(`${field.label} must be a number.`);
    }
    if (field.min != null && parsed < field.min) {
      throw new Error(`${field.label} must be at least ${field.min}.`);
    }
    if (field.max != null && parsed > field.max) {
      throw new Error(`${field.label} must be at most ${field.max}.`);
    }
    return parsed;
  }
  return String(value);
}

export function compactJsonSetting(value: unknown): string | null {
  if (value == null || value === "") {
    return null;
  }
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return JSON.stringify(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid JSON.";
    throw new Error(`JSON is invalid: ${message}`);
  }
}

export function settingValuesEqual(
  left: CustomerSettingUiValue,
  right: CustomerSettingUiValue,
): boolean {
  if (left == null && right == null) {
    return true;
  }
  if (left == null || right == null) {
    return false;
  }
  if (typeof left === "boolean" || typeof right === "boolean") {
    return asSettingBool(left) === asSettingBool(right);
  }
  if (typeof left === "number" || typeof right === "number") {
    return Number(left) === Number(right);
  }
  return String(left) === String(right);
}

export function diffCustomerSettingPatch(
  current: Record<string, CustomerSettingUiValue>,
  patch: Record<string, CustomerSettingUiValue>,
): Array<{ Key: string; Label: string; Current: string; Proposed: string }> {
  const rows: Array<{
    Key: string;
    Label: string;
    Current: string;
    Proposed: string;
  }> = [];
  for (const [key, proposed] of Object.entries(patch)) {
    const field = requireSettingField(key);
    const before = current[key] ?? null;
    if (settingValuesEqual(before, proposed)) {
      continue;
    }
    rows.push({
      Key: key,
      Label: field.label,
      Current: formatPreviewValue(field, before),
      Proposed: formatPreviewValue(field, proposed),
    });
  }
  return rows;
}

export function formatPreviewValue(
  field: CustomerSettingField,
  value: CustomerSettingUiValue,
): string {
  if (value == null || value === "") {
    return "—";
  }
  if (field.type === "json") {
    const text = String(value);
    return text.length > 240 ? `${text.slice(0, 240)}…` : text;
  }
  if (field.type === "bool") {
    const flag = asSettingBool(value);
    if (field.trueLabel && field.falseLabel) {
      return flag ? field.trueLabel : field.falseLabel;
    }
    return flag ? "Yes" : "No";
  }
  if (field.secret) {
    return "••••••••";
  }
  if (field.options) {
    const match = field.options.find(
      (option) => String(option.value) === String(value),
    );
    return match?.label ?? String(value);
  }
  return String(value);
}

export function parseCategoryPatch(
  categoryId: CustomerSettingCategoryId,
  patch: Record<string, unknown>,
): Record<string, CustomerSettingUiValue> {
  const allowed = new Set(getCustomerSettingCategory(categoryId).keys);
  const parsed: Record<string, CustomerSettingUiValue> = {};
  for (const [key, raw] of Object.entries(patch)) {
    if (!allowed.has(key)) {
      throw new Error(`${key} is not part of ${categoryId} settings.`);
    }
    const field = requireSettingField(key);
    if (raw == null) {
      parsed[key] = null;
      continue;
    }
    if (field.type === "json") {
      parsed[key] = compactJsonSetting(raw);
      continue;
    }
    if (field.type === "bool") {
      parsed[key] = asSettingBool(raw);
      continue;
    }
    if (field.type === "number") {
      if (raw === "") {
        parsed[key] = null;
        continue;
      }
      const parsedNumber = typeof raw === "number" ? raw : Number(raw);
      if (!Number.isFinite(parsedNumber)) {
        throw new Error(`${field.label} must be a number.`);
      }
      parsed[key] = parsedNumber;
      continue;
    }
    parsed[key] = String(raw);
  }
  return parsed;
}

export type MissingCustomerSettingColumn = {
  key: string;
  label: string;
  table: CustomerSettingTable;
  column: string;
};

export type CustomerSettingColumnSplit = {
  presentFields: CustomerSettingField[];
  missingColumns: MissingCustomerSettingColumn[];
  includeTneJoin: boolean;
  includePayrollJoin: boolean;
};

export function splitCustomerSettingColumns(
  presentTableNames: ReadonlySet<string>,
  presentColumnKeys: ReadonlySet<string>,
): CustomerSettingColumnSplit {
  const tables = new Set(
    [...presentTableNames].map((name) => name.toLowerCase()),
  );
  const columns = new Set(
    [...presentColumnKeys].map((key) => key.toLowerCase()),
  );
  const presentFields: CustomerSettingField[] = [];
  const missingColumns: MissingCustomerSettingColumn[] = [];
  for (const field of CUSTOMER_SETTING_FIELDS) {
    const tablePresent = tables.has(field.table.toLowerCase());
    const columnPresent = columns.has(
      `${field.table}.${field.column}`.toLowerCase(),
    );
    if (tablePresent && columnPresent) {
      presentFields.push(field);
    } else {
      missingColumns.push({
        key: field.key,
        label: field.label,
        table: field.table,
        column: field.column,
      });
    }
  }
  return {
    presentFields,
    missingColumns,
    includeTneJoin: tables.has("ttneemployerconfiguration"),
    includePayrollJoin: tables.has("texternal_payroll_configuration"),
  };
}
