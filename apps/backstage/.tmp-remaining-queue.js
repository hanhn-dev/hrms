const fs = require("fs");
const path = require("path");

const GUIDES = path.join(__dirname, "content/guides");
const STALE_DAYS = 30;
const TODAY = new Date("2026-12-16T00:00:00");
const state = JSON.parse(
  fs.readFileSync(path.join(__dirname, ".hrms-docs-sync-state.json"), "utf8"),
);
const done = new Set(state.processed || []);

const MENU_ORDER = [
  "Home",
  "Admin Configuration",
  "Customer License",
  "Employee Management",
  "My Details",
  "Leave & Attendance",
  "Performance Assessment",
  "Confirmation Assessment",
  "Policy Documents",
  "Employee Self Service",
  "Separation",
  "Reports & Analytics",
  "Recruitment",
  "Travel",
  "Expense & Reimbursement",
  "Advances",
  "Resource Allocation",
  "LMS",
  "Conference Room Booking",
  "TimePort",
  "Task Management",
  "PayRoll",
  "Survey",
  "AccessPoint",
  "ESS",
  "Reward & Recognition",
  "Asset Management",
  "Client Onboarding",
  "Violations & Occurrence",
  "Visitor Management",
];

const SUBS = {
  "Admin Configuration": [
    "Add Organization",
    "Create Organization Structure",
    "View Organization Chart",
    "Sync Customer Credentials",
    "Access Right Management",
    "Confirmation Management",
    "Performance Management",
    "Workflow Group Setup",
    "Add Workflow",
    "Define Workflow",
    "Workflow Dashboard",
    "Attendance Management",
    "Add Questionnaire",
    "Set Interview Template",
    "Assign Question Template",
    "Email Template Builder",
    "Setup Masters",
    "Home Page Setup",
    "Policy Documents Setup",
    "Recruitment Management",
    "Setup & Config Change Tracker",
    "Separation Management",
    "Manage Scheduler",
    "Setup Employee Self Service",
    "Windows Login Setup",
    "Create New User",
    "Disable User",
    "Permission Setup",
    "Options Setup",
    "Policy Setup",
    "Advance Setup",
    "Reference Master Setup",
    "RA Permission Setup",
    "Conference Room Booking Options Setup",
    "Conference Room Booking Permission Setup",
    "Pre-Onboarding Configure Setup",
    "Training Options Setup",
    "Training Permission Setup",
    "Master Question Bank",
    "Customer Config",
    "Payroll Details",
    "Payroll Integration",
    "Setup Compensation",
    "Auto Compa-Ratio Configuration",
    "Setup Violations & Occurrence",
    "Charts Setup",
    "My Details Field Config",
    "Employee Information Configuration",
    "Doc Builder",
    "Menu Manager",
    "Visitor Management Configuration",
    "Messaging & Notifications",
    "GeoTracking",
    "Celebration Hub Settings",
    "HRMSLicense",
    "Email Notification Monitor",
    "Leave Management",
  ],
  "Customer License": [
    "Customer License Dashboard",
    "Dashboard Insights Configuration",
  ],
  "Employee Management": [
    "Employee Dashboard",
    "Bulk Profile Update",
    "Pre-Onboarding Candidate",
    "Employee Creation",
    "Search Employee",
    "Employee Bulk Update",
    "Bulk Document Import",
    "Background Verification",
    "Remote Location",
    "Compensation",
    "Removed Welcome Emails",
    "Offer Rolled Out",
    "Celebration Hub",
  ],
  "Leave & Attendance": [
    "Notifications",
    "L&A Dashboard",
    "L&A Tasks",
    "Approval History",
  ],
  "Performance Assessment": [
    "PMS Dashboard",
    "Notifications",
    "My Competency/KRA/Goal",
    "Employee Assessments",
    "Goal Setting",
    "Assessment Status",
    "Create Assessment Cycle",
    "Create Goal Period",
    "Assessment Report",
    "Normalization",
    "Appraisal Due",
    "9-Box Grid",
    "Salary Recommendations",
    "360° Feedback",
  ],
  "Confirmation Assessment": [
    "Notifications",
    "Employee Assessments",
    "Confirmation Status",
    "Initiate Confirmation",
    "Confirmation Due",
  ],
  Separation: ["Notifications", "Separation Dashboard", "Separation Tasks"],
  "Policy Documents": ["Self Attestation"],
  "Reports & Analytics": [
    "Report Builder",
    "Static Reports",
    "Manage Reports",
    "Report Designer",
    "Traditional Reports",
    "Report Center",
  ],
  Recruitment: [
    "Notifications",
    "Recruitment Dashboard",
    "RRS Dashboard",
    "Sourcing Dashboard",
    "Shortlisting Dashboard",
    "Interview Dashboard",
    "Candidate Dashboard",
    "Candidate Referral",
    "Resume Bank",
    "Candidate Login Link",
    "Donor Information Setup",
  ],
  Travel: ["Travel Requests"],
  "Expense & Reimbursement": [
    "Expense Requests",
    "Expense Dashboard",
    "Petty Cash Management",
    "Report",
  ],
  Advances: ["Report", "Advance Requests"],
  "Resource Allocation": [
    "Manage Allocation",
    "Manage Access",
    "Shared Allocation",
    "Reports",
    "Lock Policy",
  ],
  LMS: [
    "Dashboard",
    "Trainings",
    "Manage TNI",
    "Manage Goal Setting",
    "Reports",
    "Calendar",
  ],
  "Conference Room Booking": ["My Bookings", "Master Data", "Notifications"],
  TimePort: [
    "Setup Master",
    "TimeSheet",
    "Report",
    "TimeSheet Approval",
    "TimeSheet Status",
    "TimeSheet Export",
  ],
  "Task Management": [
    "Tasks",
    "Dashboard",
    "Projects Summary",
    "Resource Summary",
    "Configuration",
    "My Work",
    "Reports",
    "Stage Audit",
    "Stage Approvals",
    "Project Templates",
    "My Planner",
    "Notifications",
  ],
  PayRoll: ["Setup Masters", "Income Tax Declaration", "Report"],
  Survey: ["Survey List", "Analytics", "My Participation"],
  AccessPoint: ["Visitor"],
  ESS: ["My Payslip"],
  "Reward & Recognition": [
    "Recognition Dashboard",
    "Give Recognition",
    "My Recognitions",
    "Social Feed",
    "Leaderboard",
    "Marketplace",
    "My Rewards",
    "Notifications",
    "Admin Console",
  ],
  "Client Onboarding": [
    "Upload Files",
    "Import Management",
    "Config Manager",
    "Setup Data Management",
    "Plan Templates",
    "Client Plan Config",
    "Audit Trail",
    "Cross Client Dashboard",
    "Default Access Right Management",
    "Data Catalog",
  ],
  "Violations & Occurrence": ["Violations & Occurrence"],
  "Visitor Management": [
    "Visitor Pass",
    "Check-In / Check-Out",
    "Visitor Dashboard",
    "Visitors Analytics & Reports",
  ],
};

function menuToFolderSlug(menu) {
  return menu
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toKebab(title) {
  return title
    .trim()
    .toLowerCase()
    .replace(/°/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const mm = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (mm) out[mm[1]] = mm[2].trim();
  }
  return out;
}

function daysOld(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) return Infinity;
  return Math.floor((TODAY - new Date(dateStr + "T00:00:00")) / 86400000);
}

const byKey = new Map();
for (const ent of fs.readdirSync(GUIDES, { withFileTypes: true })) {
  if (!ent.isDirectory() || ent.name === "_proposals") continue;
  const menuDir = path.join(GUIDES, ent.name);
  for (const f of fs.readdirSync(menuDir, { withFileTypes: true })) {
    if (!f.isFile() || !f.name.endsWith(".md")) continue;
    const full = path.join(menuDir, f.name);
    const fm = parseFrontmatter(fs.readFileSync(full, "utf8"));
    const key = `${fm.menu || ""}||${fm.submenu || ""}`;
    const rel = `${ent.name}/${f.name.replace(/\.md$/, "")}`;
    const age = daysOld(fm["last-analyzed"]);
    const item = {
      rel,
      full,
      lastAnalyzed: fm["last-analyzed"] || null,
      age: age === Infinity ? null : age,
    };
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(item);
  }
}

const leaves = [];
for (const menu of MENU_ORDER) {
  const subs = SUBS[menu];
  if (!subs) {
    leaves.push({
      menu,
      submenu: undefined,
      title: menu,
      folder: menuToFolderSlug(menu),
      slug: toKebab(menu),
    });
  } else {
    for (const submenu of subs) {
      leaves.push({
        menu,
        submenu,
        title: submenu,
        folder: menuToFolderSlug(menu),
        slug: toKebab(submenu),
      });
    }
  }
}

const remaining = [];
const missing = [];
let staleCount = 0;
let freshCount = 0;

for (const leaf of leaves) {
  const expected = `${leaf.folder}/${leaf.slug}`;
  const key = `${leaf.menu}||${leaf.submenu || ""}`;
  const hits = (byKey.get(key) || []).slice().sort((a, b) => {
    const ae = a.rel === expected ? 0 : 1;
    const be = b.rel === expected ? 0 : 1;
    if (ae !== be) return ae - be;
    return (b.lastAnalyzed || "").localeCompare(a.lastAnalyzed || "");
  });
  if (!hits.length) {
    missing.push({ ...leaf, path: expected });
    continue;
  }
  const hit = hits[0];
  const age = hit.age == null ? Infinity : hit.age;
  const status = age > STALE_DAYS ? "stale" : "fresh";
  if (status === "fresh") {
    freshCount++;
    continue;
  }
  staleCount++;
  if (done.has(hit.rel) || done.has(expected)) continue;
  remaining.push({
    title: leaf.title,
    menu: leaf.menu,
    submenu: leaf.submenu,
    path: hit.rel,
    expectedPath: expected,
    lastAnalyzed: hit.lastAnalyzed,
    age: hit.age,
  });
}

remaining.sort((a, b) => {
  if (a.lastAnalyzed == null) return -1;
  if (b.lastAnalyzed == null) return 1;
  return (
    a.lastAnalyzed.localeCompare(b.lastAnalyzed) ||
    a.path.localeCompare(b.path)
  );
});

const out = {
  expected: leaves.length,
  missing: missing.length,
  stale: staleCount,
  fresh: freshCount,
  remainingCount: remaining.length,
  remaining,
  missingList: missing,
};
fs.writeFileSync(
  path.join(__dirname, ".tmp-remaining-queue.json"),
  JSON.stringify(out, null, 2),
);
console.log(
  JSON.stringify(
    {
      expected: out.expected,
      missing: out.missing,
      stale: out.stale,
      fresh: out.fresh,
      remainingCount: out.remainingCount,
      next8: remaining.slice(0, 8),
    },
    null,
    2,
  ),
);
