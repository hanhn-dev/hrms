// Compares a hand-kept Backstage catalog with the HRMS sources it copies.
// Read-only: it reads HRMS.Web, HRMS.Core.WebAPI.Node, and HRMS-DATABASE files
// and never connects to a database.
//
//   npm run sync:drift --workspace=@hrms/db -- customer-settings [--json <file>] [--check]
//     [--source <SourceCode root>] [--db <TDG HRMS DB root>]
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  renderCustomerSettingsMarkdown,
  runCustomerSettingsDrift,
} from "../src/sync/customer-settings/run.ts";
import { hasUnexplainedDrift } from "../src/sync/customer-settings/diff.ts";
import {
  resolveSourceRoots,
  type HrmsSourceRoots,
} from "../src/sync/sources.ts";

type TargetResult = { markdown: string; json: unknown; drift: boolean };

const TARGETS: Record<string, (roots: HrmsSourceRoots) => TargetResult> = {
  "customer-settings": (roots) => {
    const { report, files, missingProcedures } =
      runCustomerSettingsDrift(roots);
    return {
      markdown: renderCustomerSettingsMarkdown(report, missingProcedures),
      json: { ...report, files, missingProcedures },
      drift: hasUnexplainedDrift(report) || missingProcedures.length > 0,
    };
  },
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    json: { type: "string" },
    check: { type: "boolean", default: false },
    source: { type: "string" },
    db: { type: "string" },
  },
});

const target = positionals[0] ?? "customer-settings";
const run = TARGETS[target];
if (!run) {
  console.error(
    `Unknown target "${target}". Known targets: ${Object.keys(TARGETS).join(", ")}`,
  );
  process.exit(2);
}

const result = run(
  resolveSourceRoots({ source: values.source, db: values.db }),
);
console.log(result.markdown);
if (values.json) {
  writeFileSync(values.json, `${JSON.stringify(result.json, null, 2)}\n`);
  console.log(`JSON report written to ${values.json}`);
}
if (values.check && result.drift) {
  console.error("Unexplained drift remains.");
  process.exit(1);
}
