import type { CustomerSettingCategoryId } from "./catalog.ts";

/** An HRMS Customer Setting that Backstage deliberately does not edit. */
export type NotMirroredCustomerSetting = {
  key: string;
  label: string;
  category: CustomerSettingCategoryId;
  reason: string;
};

/** A whole HRMS Customer Settings tab that Backstage deliberately does not edit. */
export type NotMirroredCustomerSettingTab = {
  id: string;
  label: string;
  reason: string;
};

/** A Backstage setting with no HRMS Customer Settings screen counterpart. */
export type BackstageOnlyCustomerSetting = {
  key: string;
  reason: string;
};

const EMPLOYEE_TAGS_REASON =
  "Edited together in HRMS's Employee Tags editor, and every save writes an audit row to TCustomerSettingsEmployeeTagAudit.";
const RATING_SCALE_REASON =
  "HRMS's rating-scale editor also copies the scale to child employers' TCustomerSettings rows.";
const MEETING_PLATFORM_REASON =
  "HRMS turns this on from the meeting-platform setup, which first checks that the platform's credentials are verified.";
const RETIREMENT_REMINDER_REASON =
  "Edited together in HRMS's retirement reminder editor (frequency, start day, specific days).";
const MULTI_SELECT_REASON =
  "Multi-select list; Backstage has no multi-select control yet.";
const SARAL_REASON =
  "HRMS has temporarily disabled the Saral integration fields on the Customer Settings screen.";

export const CUSTOMER_SETTINGS_NOT_MIRRORED: NotMirroredCustomerSetting[] = [
  {
    key: "IsHighlightResignedEmployees",
    label: "Highlight Resigned Employees",
    category: "feature",
    reason: EMPLOYEE_TAGS_REASON,
  },
  {
    key: "HighlightResignedModuleIds",
    label: "Highlight Resigned Employees: modules",
    category: "feature",
    reason: EMPLOYEE_TAGS_REASON,
  },
  {
    key: "HighlightResignedVisibleTo",
    label: "Highlight Resigned Employees: visible to",
    category: "feature",
    reason: EMPLOYEE_TAGS_REASON,
  },
  {
    key: "IsShowTerminatedEmployeesTag",
    label: "Show Terminated Employees Tag",
    category: "feature",
    reason: EMPLOYEE_TAGS_REASON,
  },
  {
    key: "TerminatedTagModuleIds",
    label: "Terminated Employees Tag: modules",
    category: "feature",
    reason: EMPLOYEE_TAGS_REASON,
  },
  {
    key: "TerminatedTagVisibleTo",
    label: "Terminated Employees Tag: visible to",
    category: "feature",
    reason: EMPLOYEE_TAGS_REASON,
  },
  {
    key: "CustomRatingScaleType",
    label: "Custom Rating Scale",
    category: "lms",
    reason: RATING_SCALE_REASON,
  },
  {
    key: "FeedbackRatingScaleType",
    label: "Feedback Rating Scale",
    category: "lms",
    reason: RATING_SCALE_REASON,
  },
  {
    key: "FeedbackRatingTypeId",
    label: "Feedback Rating Type",
    category: "lms",
    reason: RATING_SCALE_REASON,
  },
  {
    key: "FeedbackRatingValue",
    label: "Feedback Rating Value",
    category: "lms",
    reason: RATING_SCALE_REASON,
  },
  {
    key: "IsRecruitmentMSTeamsEnabled",
    label: "Enable Online Platform for Interviews (MS Teams)",
    category: "recruitment",
    reason: MEETING_PLATFORM_REASON,
  },
  {
    key: "IsRecruitmentZoomMeetingEnabled",
    label: "Enable Zoom for Interviews",
    category: "recruitment",
    reason: MEETING_PLATFORM_REASON,
  },
  {
    key: "IsRecruitmentGoogleMeetEnabled",
    label: "Enable Google Meet for Interviews",
    category: "recruitment",
    reason: MEETING_PLATFORM_REASON,
  },
  {
    key: "reasonsCommentsSettings",
    label: "Reason/Comments Settings",
    category: "la",
    reason:
      "HRMS edits these in a custom editor that saves through its own API, not the Customer Settings save.",
  },
  {
    key: "IsApplyLeavePageNewLookEnabled",
    label: "Enable the new Apply Leave page",
    category: "la",
    reason:
      "HRMS saves this through USP_UPD_TCustomerSettings_ApplyLeaveNewLook after the Leave and Attendance save, not through the normal L&A procedure mapping, and that procedure is not in the inventory used to prove the column.",
  },
  {
    key: "ScheduleTripTypes",
    label: "Schedule Trip Type",
    category: "te",
    reason: MULTI_SELECT_REASON,
  },
  {
    key: "ExpenseLineItemView",
    label: "Expense Line Item View",
    category: "te",
    reason: MULTI_SELECT_REASON,
  },
  {
    key: "PettyCashAccountType",
    label: "Petty Cash Account Type",
    category: "te",
    reason: MULTI_SELECT_REASON,
  },
  {
    key: "ExpenseSubmissionWindowPeriod",
    label: "Submission Period",
    category: "te",
    reason:
      "HRMS edits the submission window with a custom start/end day picker.",
  },
  {
    key: "RetirementReminderNotifications",
    label: "Retirement Email Reminder Notifications",
    category: "retirement",
    reason: RETIREMENT_REMINDER_REASON,
  },
  {
    key: "IsRetirementReminderEnabled",
    label: "Retirement reminder: enabled",
    category: "retirement",
    reason: RETIREMENT_REMINDER_REASON,
  },
  {
    key: "RetirementReminderStartDays",
    label: "Retirement reminder: start days",
    category: "retirement",
    reason: RETIREMENT_REMINDER_REASON,
  },
  {
    key: "RetirementReminderFrequency",
    label: "Retirement reminder: frequency",
    category: "retirement",
    reason: RETIREMENT_REMINDER_REASON,
  },
  {
    key: "RetirementReminderSpecificDays",
    label: "Retirement reminder: specific days",
    category: "retirement",
    reason: RETIREMENT_REMINDER_REASON,
  },
  {
    key: "RetirementReminderWeekDay",
    label: "Retirement reminder: week day",
    category: "retirement",
    reason: RETIREMENT_REMINDER_REASON,
  },
  {
    key: "RetirementReminderMonthDay",
    label: "Retirement reminder: month day",
    category: "retirement",
    reason: RETIREMENT_REMINDER_REASON,
  },
  {
    key: "SaralIntegration",
    label: "Saral Integration",
    category: "externalPayroll",
    reason: SARAL_REASON,
  },
  {
    key: "SaralIntegrationURL",
    label: "Saral Integration URL",
    category: "externalPayroll",
    reason: SARAL_REASON,
  },
  {
    key: "SaralIntegrationLogoutURL",
    label: "Saral Integration Logout URL",
    category: "externalPayroll",
    reason: SARAL_REASON,
  },
];

export const CUSTOMER_SETTING_TABS_NOT_MIRRORED: NotMirroredCustomerSettingTab[] =
  [
    {
      id: "alumni",
      label: "Alumni Settings",
      reason: "custom Alumni Portal editor",
    },
    {
      id: "celebrationHub",
      label: "Celebration Hub Settings",
      reason:
        "turning it off also cancels pending celebration broadcasts and writes TCelebrationAuditLog",
    },
    {
      id: "documents",
      label: "Documents Settings",
      reason:
        "the API validates the starting number and lock before saving the document reference number",
    },
    {
      id: "meetingIntegrations",
      label: "Meeting Integrations",
      reason:
        "credentials are encrypted and verified against Teams, Zoom, and Google before saving",
    },
  ];

export const CUSTOMER_SETTINGS_BACKSTAGE_ONLY: BackstageOnlyCustomerSetting[] =
  [
    {
      key: "AllowPartialWorkflow",
      reason:
        "TCustomerSettings column read by the workflow and My Details procedures; HRMS has no Customer Settings screen for it.",
    },
  ];

export function notMirroredForCategory(
  category: CustomerSettingCategoryId,
): NotMirroredCustomerSetting[] {
  return CUSTOMER_SETTINGS_NOT_MIRRORED.filter(
    (item) => item.category === category,
  );
}
