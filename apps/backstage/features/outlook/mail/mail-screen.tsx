import Link from "next/link";
import { MailPanel } from "@/features/outlook/mail/mail-panel";
import { requireFeaturePage } from "@/shared/auth";
import { PageHeader } from "@/shared/ui/page-header";

const HELP = [
  {
    id: "own-mailbox",
    type: "info" as const,
    title: "Your mailbox only",
    description:
      "Search runs against the Microsoft account you used to sign in to Backstage. Other people’s mailboxes are not available.",
  },
  {
    id: "search",
    type: "info" as const,
    title: "How search works",
    description:
      "Free text matches subject, body, and sender. Use From, received dates, attachments, and Inbox vs All mail to narrow results. Enter at least two characters unless you set another filter.",
  },
  {
    id: "consent",
    type: "warning" as const,
    title: "Mail.Read consent",
    description:
      "If Graph returns access denied, sign out and sign in again so Entra can grant Mail.Read. The app registration needs Microsoft Graph Mail.Read (delegated) with admin consent. Local mock login cannot read Outlook mail.",
  },
];

export async function MailScreen(): Promise<React.JSX.Element> {
  const user = await requireFeaturePage("outlook");
  const signedInAs =
    user.email?.trim() || user.name?.trim() || null;

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col p-4 md:p-6">
        <PageHeader
          compact
          extra={
            <Link
              className="text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white"
              href="/"
            >
              Backstage
            </Link>
          }
          notes={HELP}
          title="Outlook mail"
        />
        <MailPanel signedInAs={signedInAs} />
      </div>
    </div>
  );
}
