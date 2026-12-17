import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { log } from './log.js';
import type { NormalizedPrEvent } from './schema.js';

const execFileAsync = promisify(execFile);

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function escapePowerShellSingleQuoted(value: string): string {
  return value.replaceAll("'", "''");
}

/**
 * Win11 largely ignores NotifyIcon balloon tips. Use WinRT toast XML instead.
 */
export async function showWindowsToast(
  event: NormalizedPrEvent,
): Promise<void> {
  const title = 'Azure DevOps PR created';
  const bodyParts = [
    event.repository ? `[${event.repository}]` : null,
    event.title ?? `PR #${event.pullRequestId ?? '?'}`,
    event.createdBy ? `by ${event.createdBy}` : null,
  ].filter((part): part is string => part !== null);
  const body = bodyParts.join(' ');

  // Always surface in the terminal so a missed OS toast is still visible.
  console.log('');
  console.log('========== AZ-WEBHOOK ==========');
  console.log(`${title}: ${body}`);
  if (event.webUrl) {
    console.log(event.webUrl);
  }
  console.log('================================');
  console.log('');

  if (process.platform !== 'win32') {
    log('info', 'toast_skipped_non_windows', {
      eventType: event.eventType,
      prId: event.pullRequestId,
    });
    return;
  }

  const toastXml = `
<toast>
  <visual>
    <binding template="ToastGeneric">
      <text>${escapeXml(title)}</text>
      <text>${escapeXml(body)}</text>
    </binding>
  </visual>
</toast>
`.trim();

  const script = `
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml('${escapePowerShellSingleQuoted(toastXml)}')
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
# App id must be non-empty; PowerShell host id is reliable without Start Menu registration.
$notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Microsoft.PowerShell')
$notifier.Show($toast)
`.trim();

  try {
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      {
        windowsHide: true,
        timeout: 15_000,
      },
    );
    log('info', 'toast_shown', {
      eventType: event.eventType,
      prId: event.pullRequestId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log('warn', 'toast_failed', {
      eventType: event.eventType,
      prId: event.pullRequestId,
      error: message,
    });
  }
}
