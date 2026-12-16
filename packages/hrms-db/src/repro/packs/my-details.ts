import { resolveEmployee } from "../../shared/employee";
import type { ReproExtractContext, ReproPackage } from "../types";

export async function extractMyDetailsPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  if (!ctx.employmentNumber) {
    return {
      feature: "my-details",
      label: "My Details",
      ops: [],
      notes: ["Employment number is required for the My Details package."],
    };
  }

  const resolved = await resolveEmployee(
    ctx.sourceDb,
    ctx.employerId,
    ctx.employmentNumber,
  );
  if (!resolved) {
    return {
      feature: "my-details",
      label: "My Details",
      ops: [],
      notes: ["Employee not found on source."],
    };
  }

  return {
    feature: "my-details",
    label: "My Details",
    ops: [],
    notes: [
      "Section child-row cloning (skills, bank, education, …) is not automated in v1.",
      `Open Sections for ${ctx.employmentNumber} and seed the implicated section after identity is present.`,
      "Pending vs live mismatches stay on Incident Trace findings — remediate via change-request approve or section editors.",
    ],
  };
}
