"use client";

import { PaperClipOutlined } from "@ant-design/icons";
import { Empty, Spin } from "antd";
import type { MailListItem } from "@/features/outlook/mail/mail-types";
import { formatDate } from "@/shared/format-date";
import { HighlightMatch, SearchQueryProvider } from "@/shared/ui/highlight-match";

export function MailList({
  messages,
  selectedId,
  query,
  loading,
  onSelect,
}: {
  messages: readonly MailListItem[];
  selectedId: string | null;
  query: string;
  loading: boolean;
  onSelect: (id: string) => void;
}): React.JSX.Element {
  if (loading && messages.length === 0) {
    return (
      <div className="flex h-full items-center justify-center py-16">
        <Spin />
      </div>
    );
  }

  if (!loading && messages.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 py-16">
        <Empty description="No messages match this search" />
      </div>
    );
  }

  return (
    <SearchQueryProvider query={query}>
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {messages.map((message) => {
          const selected = message.id === selectedId;
          const fromLabel = message.from?.name || message.from?.address || "Unknown";
          return (
            <li key={message.id}>
              <button
                className={`w-full px-3 py-3 text-left transition-colors ${
                  selected
                    ? "bg-sky-50 dark:bg-sky-950/40"
                    : "hover:bg-slate-50 dark:hover:bg-slate-900/60"
                }`}
                onClick={() => {
                  onSelect(message.id);
                }}
                type="button"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`truncate text-sm ${
                      message.isRead
                        ? "font-normal text-slate-700 dark:text-slate-200"
                        : "font-semibold text-slate-900 dark:text-white"
                    }`}
                  >
                    <HighlightMatch text={fromLabel} />
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {formatDate(message.receivedDateTime)}
                  </span>
                </div>
                <div
                  className={`mt-0.5 truncate text-sm ${
                    message.isRead
                      ? "text-slate-600 dark:text-slate-300"
                      : "font-medium text-slate-900 dark:text-white"
                  }`}
                >
                  <HighlightMatch text={message.subject} />
                  {message.hasAttachments ? (
                    <PaperClipOutlined className="ml-1 text-slate-400" />
                  ) : null}
                </div>
                {message.bodyPreview ? (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    <HighlightMatch text={message.bodyPreview} />
                  </p>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </SearchQueryProvider>
  );
}
