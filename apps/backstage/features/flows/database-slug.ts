const FOLDER_SLUG: Record<string, string> = {
  HRMS: "hrms",
  "HRMS-TRAINING": "hrms-training",
  "HRMS-SURVEY": "hrms-survey",
  HRMS_TRAVELNEXPENSE: "hrms-travelnexpense",
  "HRMS-RESOURCEALLOCATION": "hrms-resourceallocation",
  "HRM-TIMEPORT": "hrm-timeport",
  "HRMS-CRBBOOKING": "hrms-crbbooking",
  "HRMS-TranslationService": "hrms-translationservice",
  "HRMS-RewardNRecognition": "hrms-rewardnrecognition",
  "HRM-VMS": "hrm-vms",
};

export function databaseSlug(folder: string): string {
  return FOLDER_SLUG[folder] ?? folder.trim().toLowerCase();
}
