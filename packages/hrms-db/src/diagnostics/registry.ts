import { accessPack } from "./packs/access";
import { fieldsPack } from "./packs/fields";
import { leavePack } from "./packs/leave";
import { loginPack } from "./packs/login";
import { menuPack } from "./packs/menu";
import { myDetailsPack } from "./packs/my-details";
import { separationPack } from "./packs/separation";
import {
  envComparePrimitivePack,
  selectStarterPrimitivePack,
  valueSearchPrimitivePack,
} from "./packs/primitives/handoffs";
import { recentErrorsPrimitivePack } from "./packs/primitives/recent-errors";
import { subjectPrimitivePack } from "./packs/primitives/subject";
import { settingsPack } from "./packs/settings";
import { uploadsPack } from "./packs/uploads";
import { workflowsPack } from "./packs/workflows";
import type { DiagnosticPack } from "./types";

export const DIAGNOSTIC_PACKS: readonly DiagnosticPack[] = [
  subjectPrimitivePack,
  recentErrorsPrimitivePack,
  valueSearchPrimitivePack,
  envComparePrimitivePack,
  selectStarterPrimitivePack,
  accessPack,
  loginPack,
  workflowsPack,
  uploadsPack,
  leavePack,
  fieldsPack,
  settingsPack,
  menuPack,
  myDetailsPack,
  separationPack,
];

export function listDiagnosticPacks(): readonly DiagnosticPack[] {
  return DIAGNOSTIC_PACKS;
}

export function diagnosticPackById(id: string): DiagnosticPack | undefined {
  return DIAGNOSTIC_PACKS.find((pack) => pack.id === id);
}
