import type { ReproExtractContext, ReproPackage } from "../types";

export async function extractMenuPackage(
  _ctx: ReproExtractContext,
): Promise<ReproPackage> {
  return {
    feature: "menu",
    label: "Menu",
    ops: [],
    notes: [
      "Menu XML / hierarchy copy is not automated in Ops Desk v1.",
      "Use the Menu screen template-copy (employer 0 → target) or restore a history snapshot when menu findings fire.",
    ],
  };
}
