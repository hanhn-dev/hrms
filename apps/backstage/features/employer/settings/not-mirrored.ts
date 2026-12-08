export function notMirroredHeading(
  settings: readonly { label: string }[],
): string | null {
  if (settings.length === 0) {
    return null;
  }
  return settings.length === 1
    ? "1 setting is managed in HRMS only"
    : `${settings.length} settings are managed in HRMS only`;
}

export function notMirroredLine(setting: {
  label: string;
  reason: string;
}): string {
  return `${setting.label}: ${setting.reason}`;
}

export function notMirroredTabsDescription(
  tabs: readonly { label: string; reason: string }[],
): string | null {
  if (tabs.length === 0) {
    return null;
  }
  const lines = tabs.map((tab) => `${tab.label} (${tab.reason})`);
  return `Edit these HRMS Customer Settings tabs in HRMS: ${lines.join("; ")}.`;
}
