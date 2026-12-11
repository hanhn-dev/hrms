export function roleGrantOptionLabel(row: {
  menuId: number;
  menuName: string | null;
  isActive: boolean;
  alreadyGranted: boolean;
}): string {
  const name = row.menuName?.trim() || `Menu ${row.menuId}`;
  const inactive = row.isActive ? "" : " (inactive)";
  const granted = row.alreadyGranted ? " — already granted" : "";
  return `${name} (${row.menuId})${inactive}${granted}`;
}
