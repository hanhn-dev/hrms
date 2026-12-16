import { getCustomerSettings } from "../../employer/settings";
import { SETTINGS_ALLOWLIST } from "../../diagnostics/packs/settings";
import { normalizeScalar } from "../sql";
import type { ReproExtractContext, ReproPackage, ReproRowOp } from "../types";

export async function extractSettingsPackage(
  ctx: ReproExtractContext,
): Promise<ReproPackage> {
  const settings = await getCustomerSettings(ctx.sourceDb, ctx.employerId);
  const values: Record<string, unknown> = settings?.values ?? {};
  const ops: ReproRowOp[] = [];

  for (const column of SETTINGS_ALLOWLIST) {
    if (!(column in values)) {
      continue;
    }
    ops.push({
      op: "update",
      table: "TCustomerSettings",
      naturalKey: { EmployerId: ctx.employerId },
      values: {
        [column]: normalizeScalar(
          values[column] as string | number | boolean | null,
        ),
      },
      note: `Mirror ${column} from source.`,
    });
  }

  return {
    feature: "settings",
    label: "Settings",
    ops,
    notes:
      ops.length === 0
        ? ["No allowlisted customer settings found on source."]
        : [
            "Only break-glass allowlisted TCustomerSettings columns are copied. Target employer row must already exist.",
          ],
  };
}
