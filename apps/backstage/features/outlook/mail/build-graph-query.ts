export const MAIL_PAGE_SIZE = 25;

export type MailFolderScope = "inbox" | "all";

export type MailHasAttachments = "all" | "yes" | "no";

export type MailSearchCriteria = {
  readonly q: string;
  readonly from?: string;
  readonly receivedFrom?: string;
  readonly receivedTo?: string;
  readonly hasAttachments?: MailHasAttachments;
  readonly folder?: MailFolderScope;
};

export type BuiltMailQuery = {
  readonly path: string;
  readonly searchParams: URLSearchParams;
};

const LIST_SELECT = [
  "id",
  "subject",
  "from",
  "receivedDateTime",
  "isRead",
  "hasAttachments",
  "bodyPreview",
  "webLink",
].join(",");

const DETAIL_SELECT = [
  LIST_SELECT,
  "toRecipients",
  "ccRecipients",
  "body",
].join(",");

/** Escape a value for embedding inside a Graph `$search` double-quoted string. */
export function escapeSearchTerm(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function normalizeOptional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function formatReceivedRange(from?: string, to?: string): string | undefined {
  const start = normalizeOptional(from);
  const end = normalizeOptional(to);
  if (!start && !end) {
    return undefined;
  }
  if (start && end) {
    return `received:${start}..${end}`;
  }
  if (start) {
    return `received>=${start}`;
  }
  return `received<=${end}`;
}

/**
 * Build a Microsoft Graph message `$search` KQL string from the UI criteria.
 * Free text alone uses the default from/subject/body index.
 */
export function buildMailSearchKql(criteria: MailSearchCriteria): string | null {
  const parts: string[] = [];
  const q = criteria.q.trim();
  if (q.length >= 2) {
    parts.push(escapeSearchTerm(q));
  }
  const from = normalizeOptional(criteria.from);
  if (from) {
    parts.push(`from:${escapeSearchTerm(from)}`);
  }
  const received = formatReceivedRange(criteria.receivedFrom, criteria.receivedTo);
  if (received) {
    parts.push(received);
  }
  if (criteria.hasAttachments === "yes") {
    parts.push("hasAttachments:true");
  } else if (criteria.hasAttachments === "no") {
    parts.push("hasAttachments:false");
  }
  if (parts.length === 0) {
    return null;
  }
  return parts.join(" ");
}

export function validateMailSearchCriteria(
  criteria: MailSearchCriteria,
): string | null {
  const kql = buildMailSearchKql(criteria);
  if (!kql) {
    return "Enter at least 2 characters to search, or set From / date / attachments filters.";
  }
  return null;
}

export function buildMailListQuery(criteria: MailSearchCriteria): BuiltMailQuery {
  const validationError = validateMailSearchCriteria(criteria);
  if (validationError) {
    throw new Error(validationError);
  }
  const kql = buildMailSearchKql(criteria);
  if (!kql) {
    throw new Error("Search criteria produced an empty query.");
  }

  const folder = criteria.folder === "all" ? "all" : "inbox";
  const path =
    folder === "inbox" ? "/me/mailFolders/inbox/messages" : "/me/messages";

  const searchParams = new URLSearchParams();
  searchParams.set("$search", `"${kql}"`);
  searchParams.set("$select", LIST_SELECT);
  searchParams.set("$top", String(MAIL_PAGE_SIZE));

  return { path, searchParams };
}

export function buildMailDetailQuery(messageId: string): BuiltMailQuery {
  const id = messageId.trim();
  if (!id) {
    throw new Error("Message id is required.");
  }
  const searchParams = new URLSearchParams();
  searchParams.set("$select", DETAIL_SELECT);
  return {
    path: `/me/messages/${encodeURIComponent(id)}`,
    searchParams,
  };
}
