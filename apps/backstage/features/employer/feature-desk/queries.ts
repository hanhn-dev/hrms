import {
  readFeatureTable as readFeatureTableFromDb,
  type FeatureTableInput,
  type FeatureTableRead,
} from "@hrms/db";
import { requireFeature } from "@/shared/auth";
import { getHrmsDb } from "@/shared/db";

export type { FeatureTableRead };

async function db() {
  await requireFeature("employers");
  return getHrmsDb();
}

export async function readFeatureTable(
  input: FeatureTableInput,
): Promise<FeatureTableRead> {
  return readFeatureTableFromDb(await db(), input);
}
