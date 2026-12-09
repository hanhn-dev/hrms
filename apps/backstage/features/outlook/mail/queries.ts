"use server";

import {
  buildMailDetailQuery,
  buildMailListQuery,
  type MailSearchCriteria,
} from "@/features/outlook/mail/build-graph-query";
import type {
  MailListItem,
  MailMessageDetail,
  MailRecipient,
  MailSearchResult,
} from "@/features/outlook/mail/mail-types";
import { requireFeature } from "@/shared/auth";
import { graphFetch, GraphApiError } from "@/shared/graph";

type GraphEmailAddress = {
  name?: string | null;
  address?: string | null;
};

type GraphRecipient = {
  emailAddress?: GraphEmailAddress | null;
};

type GraphMessage = {
  id?: string;
  subject?: string | null;
  from?: GraphRecipient | null;
  toRecipients?: GraphRecipient[] | null;
  ccRecipients?: GraphRecipient[] | null;
  receivedDateTime?: string | null;
  isRead?: boolean | null;
  hasAttachments?: boolean | null;
  bodyPreview?: string | null;
  webLink?: string | null;
  body?: {
    contentType?: string | null;
    content?: string | null;
  } | null;
};

type GraphMessageList = {
  value?: GraphMessage[];
  "@odata.nextLink"?: string;
};

function mapRecipient(raw: GraphRecipient | null | undefined): MailRecipient | null {
  const address = raw?.emailAddress?.address?.trim() ?? "";
  const name = raw?.emailAddress?.name?.trim() ?? "";
  if (!address && !name) {
    return null;
  }
  return { name: name || address, address };
}

function mapRecipients(
  raw: GraphRecipient[] | null | undefined,
): readonly MailRecipient[] {
  if (!raw) {
    return [];
  }
  const out: MailRecipient[] = [];
  for (const item of raw) {
    const mapped = mapRecipient(item);
    if (mapped) {
      out.push(mapped);
    }
  }
  return out;
}

function mapListItem(raw: GraphMessage): MailListItem | null {
  if (!raw.id) {
    return null;
  }
  return {
    id: raw.id,
    subject: raw.subject?.trim() || "(no subject)",
    from: mapRecipient(raw.from),
    receivedDateTime: raw.receivedDateTime ?? null,
    isRead: raw.isRead !== false,
    hasAttachments: raw.hasAttachments === true,
    bodyPreview: raw.bodyPreview?.trim() ?? "",
    webLink: raw.webLink?.trim() || null,
  };
}

function toErrorMessage(error: unknown): string {
  if (error instanceof GraphApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

export async function searchMail(
  criteria: MailSearchCriteria,
): Promise<MailSearchResult> {
  await requireFeature("outlook");
  try {
    const { path, searchParams } = buildMailListQuery(criteria);
    const payload = await graphFetch<GraphMessageList>({ path, searchParams });
    const messages = (payload.value ?? [])
      .map(mapListItem)
      .filter((item): item is MailListItem => item != null);
    return {
      messages,
      nextLink: payload["@odata.nextLink"] ?? null,
    };
  } catch (error) {
    throw new Error(toErrorMessage(error));
  }
}

export async function loadMoreMail(nextLink: string): Promise<MailSearchResult> {
  await requireFeature("outlook");
  const link = nextLink.trim();
  if (!link.startsWith("https://graph.microsoft.com/")) {
    throw new Error("Invalid next page link.");
  }
  try {
    const payload = await graphFetch<GraphMessageList>({
      path: "",
      absoluteUrl: link,
    });
    const messages = (payload.value ?? [])
      .map(mapListItem)
      .filter((item): item is MailListItem => item != null);
    return {
      messages,
      nextLink: payload["@odata.nextLink"] ?? null,
    };
  } catch (error) {
    throw new Error(toErrorMessage(error));
  }
}

export async function getMailMessage(
  messageId: string,
): Promise<MailMessageDetail> {
  await requireFeature("outlook");
  try {
    const { path, searchParams } = buildMailDetailQuery(messageId);
    const raw = await graphFetch<GraphMessage>({ path, searchParams });
    const base = mapListItem(raw);
    if (!base) {
      throw new Error("Message not found.");
    }
    const contentType =
      raw.body?.contentType?.toLowerCase() === "text" ? "text" : "html";
    return {
      ...base,
      toRecipients: mapRecipients(raw.toRecipients),
      ccRecipients: mapRecipients(raw.ccRecipients),
      bodyContentType: contentType,
      bodyContent: raw.body?.content ?? "",
    };
  } catch (error) {
    throw new Error(toErrorMessage(error));
  }
}

export type { MailSearchCriteria };
