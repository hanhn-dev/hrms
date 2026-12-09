"use client";

import { ExportOutlined, PaperClipOutlined } from "@ant-design/icons";
import { Alert, Button, Empty, Skeleton, Typography } from "antd";
import type { MailMessageDetail, MailRecipient } from "@/features/outlook/mail/mail-types";
import { formatDate } from "@/shared/format-date";

function formatRecipients(recipients: readonly MailRecipient[]): string {
  if (recipients.length === 0) {
    return "—";
  }
  return recipients
    .map((recipient) =>
      recipient.address && recipient.name !== recipient.address
        ? `${recipient.name} <${recipient.address}>`
        : recipient.name || recipient.address,
    )
    .join(", ");
}

export function MailDetail({
  message,
  loading,
  error,
  onBack,
  showBack,
}: {
  message: MailMessageDetail | null;
  loading: boolean;
  error: string | null;
  onBack?: () => void;
  showBack?: boolean;
}): React.JSX.Element {
  if (loading && !message) {
    return (
      <div className="p-4 md:p-6">
        <Skeleton active paragraph={{ rows: 8 }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 md:p-6">
        <Alert showIcon title={error} type="error" />
      </div>
    );
  }

  if (!message) {
    return (
      <div className="flex h-full items-center justify-center px-4 py-16">
        <Empty description="Select a message to read it" />
      </div>
    );
  }

  const fromLabel = message.from
    ? message.from.address && message.from.name !== message.from.address
      ? `${message.from.name} <${message.from.address}>`
      : message.from.name || message.from.address
    : "Unknown";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-slate-200 px-4 py-3 dark:border-slate-800 md:px-6">
        {showBack ? (
          <Button className="mb-2" onClick={onBack} size="small" type="link">
            Back to results
          </Button>
        ) : null}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Typography.Title className="!mb-1 !text-lg md:!text-xl" level={4}>
            {message.subject}
            {message.hasAttachments ? (
              <PaperClipOutlined className="ml-2 text-base text-slate-400" />
            ) : null}
          </Typography.Title>
          {message.webLink ? (
            <Button
              href={message.webLink}
              icon={<ExportOutlined />}
              rel="noreferrer"
              size="small"
              target="_blank"
              type="default"
            >
              Open in Outlook
            </Button>
          ) : null}
        </div>
        <dl className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-300">
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 text-slate-400">From</dt>
            <dd className="min-w-0 break-words">{fromLabel}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 text-slate-400">To</dt>
            <dd className="min-w-0 break-words">
              {formatRecipients(message.toRecipients)}
            </dd>
          </div>
          {message.ccRecipients.length > 0 ? (
            <div className="flex gap-2">
              <dt className="w-14 shrink-0 text-slate-400">Cc</dt>
              <dd className="min-w-0 break-words">
                {formatRecipients(message.ccRecipients)}
              </dd>
            </div>
          ) : null}
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 text-slate-400">Received</dt>
            <dd>{formatDate(message.receivedDateTime)}</dd>
          </div>
        </dl>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-white dark:bg-slate-950">
        {message.bodyContentType === "text" ? (
          <pre className="whitespace-pre-wrap p-4 text-sm text-slate-800 dark:text-slate-100 md:p-6">
            {message.bodyContent}
          </pre>
        ) : (
          <iframe
            className="h-full min-h-[28rem] w-full border-0 bg-white"
            sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
            srcDoc={message.bodyContent}
            title="Email body"
          />
        )}
      </div>
    </div>
  );
}
