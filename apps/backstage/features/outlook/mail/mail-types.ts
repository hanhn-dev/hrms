export type MailRecipient = {
  readonly name: string;
  readonly address: string;
};

export type MailListItem = {
  readonly id: string;
  readonly subject: string;
  readonly from: MailRecipient | null;
  readonly receivedDateTime: string | null;
  readonly isRead: boolean;
  readonly hasAttachments: boolean;
  readonly bodyPreview: string;
  readonly webLink: string | null;
};

export type MailMessageDetail = MailListItem & {
  readonly toRecipients: readonly MailRecipient[];
  readonly ccRecipients: readonly MailRecipient[];
  readonly bodyContentType: "html" | "text";
  readonly bodyContent: string;
};

export type MailSearchResult = {
  readonly messages: readonly MailListItem[];
  readonly nextLink: string | null;
};
