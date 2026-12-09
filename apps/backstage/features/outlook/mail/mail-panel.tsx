"use client";

import { SearchOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Col,
  DatePicker,
  Form,
  Input,
  Row,
  Select,
} from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";
import type {
  MailFolderScope,
  MailHasAttachments,
  MailSearchCriteria,
} from "@/features/outlook/mail/build-graph-query";
import { MailDetail } from "@/features/outlook/mail/mail-detail";
import { MailList } from "@/features/outlook/mail/mail-list";
import type {
  MailListItem,
  MailMessageDetail,
  MailSearchResult,
} from "@/features/outlook/mail/mail-types";
import {
  getMailMessage,
  loadMoreMail,
  searchMail,
} from "@/features/outlook/mail/queries";

type FilterValues = {
  q?: string;
  from?: string;
  range?: [Dayjs, Dayjs] | null;
  hasAttachments?: MailHasAttachments;
  folder?: MailFolderScope;
};

function criteriaFromValues(values: FilterValues): MailSearchCriteria {
  const range = values.range;
  return {
    q: values.q?.trim() ?? "",
    from: values.from?.trim() || undefined,
    receivedFrom: range?.[0] ? range[0].format("YYYY-MM-DD") : undefined,
    receivedTo: range?.[1] ? range[1].format("YYYY-MM-DD") : undefined,
    hasAttachments: values.hasAttachments ?? "all",
    folder: values.folder ?? "inbox",
  };
}

export function MailPanel({
  signedInAs,
}: {
  signedInAs: string | null;
}): React.JSX.Element {
  const [form] = Form.useForm<FilterValues>();
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [result, setResult] = useState<MailSearchResult | null>(null);
  const [activeQuery, setActiveQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MailMessageDetail | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const messages: readonly MailListItem[] = result?.messages ?? [];

  async function runSearch(): Promise<void> {
    const values = await form.validateFields();
    const criteria = criteriaFromValues(values);
    setLoading(true);
    setError(null);
    setDetailError(null);
    setSelectedId(null);
    setDetail(null);
    setMobileShowDetail(false);
    try {
      const response = await searchMail(criteria);
      setResult(response);
      setActiveQuery(criteria.q);
      setSearched(true);
    } catch (searchError) {
      setResult(null);
      setError(
        searchError instanceof Error ? searchError.message : String(searchError),
      );
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }

  async function onLoadMore(): Promise<void> {
    if (!result?.nextLink || loadingMore) {
      return;
    }
    setLoadingMore(true);
    setError(null);
    try {
      const response = await loadMoreMail(result.nextLink);
      setResult({
        messages: [...result.messages, ...response.messages],
        nextLink: response.nextLink,
      });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoadingMore(false);
    }
  }

  async function onSelect(id: string): Promise<void> {
    setSelectedId(id);
    setMobileShowDetail(true);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const message = await getMailMessage(id);
      setDetail(message);
    } catch (loadError) {
      setDetail(null);
      setDetailError(
        loadError instanceof Error ? loadError.message : String(loadError),
      );
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {signedInAs ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Searching mail for {signedInAs}
        </p>
      ) : null}

      <Form
        form={form}
        initialValues={{
          q: "",
          hasAttachments: "all",
          folder: "inbox",
          range: null,
        }}
        layout="vertical"
        onFinish={() => {
          void runSearch();
        }}
      >
        <Form.Item
          className="!mb-3"
          name="q"
          rules={[
            {
              validator: async (_, value: string | undefined) => {
                const q = value?.trim() ?? "";
                const from = form.getFieldValue("from")?.trim?.() ?? "";
                const range = form.getFieldValue("range") as
                  | [Dayjs, Dayjs]
                  | null
                  | undefined;
                const hasAttachments = form.getFieldValue(
                  "hasAttachments",
                ) as MailHasAttachments;
                const hasFilter =
                  from.length > 0 ||
                  (range != null && range.length === 2) ||
                  hasAttachments === "yes" ||
                  hasAttachments === "no";
                if (q.length >= 2 || hasFilter) {
                  return;
                }
                throw new Error(
                  "Enter at least 2 characters, or use From / date / attachments.",
                );
              },
            },
          ]}
        >
          <Input.Search
            allowClear
            enterButton={
              <Button icon={<SearchOutlined />} loading={loading} type="primary">
                Search
              </Button>
            }
            onSearch={() => {
              void runSearch();
            }}
            placeholder="Search subject, body, or sender…"
            size="large"
          />
        </Form.Item>

        <Row gutter={[12, 0]}>
          <Col md={6} xs={24}>
            <Form.Item className="!mb-2" label="From" name="from">
              <Input allowClear placeholder="name or email" />
            </Form.Item>
          </Col>
          <Col md={8} xs={24}>
            <Form.Item className="!mb-2" label="Received" name="range">
              <DatePicker.RangePicker
                allowEmpty={[true, true]}
                className="w-full"
                format="YYYY-MM-DD"
                presets={[
                  {
                    label: "Last 7 days",
                    value: [dayjs().subtract(6, "day"), dayjs()],
                  },
                  {
                    label: "Last 30 days",
                    value: [dayjs().subtract(29, "day"), dayjs()],
                  },
                ]}
              />
            </Form.Item>
          </Col>
          <Col md={5} xs={12}>
            <Form.Item className="!mb-2" label="Attachments" name="hasAttachments">
              <Select
                options={[
                  { value: "all", label: "All" },
                  { value: "yes", label: "Has attachments" },
                  { value: "no", label: "No attachments" },
                ]}
              />
            </Form.Item>
          </Col>
          <Col md={5} xs={12}>
            <Form.Item className="!mb-2" label="Folder" name="folder">
              <Select
                options={[
                  { value: "inbox", label: "Inbox" },
                  { value: "all", label: "All mail" },
                ]}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>

      {error ? <Alert showIcon title={error} type="error" /> : null}

      {!searched ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-6 py-16 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
          Search your Outlook mailbox. Results stay on this page — nothing is
          sent or deleted.
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
          <div
            className={`min-h-0 w-full overflow-y-auto border-slate-200 dark:border-slate-800 md:w-[38%] md:border-r ${
              mobileShowDetail ? "hidden md:block" : "block"
            }`}
          >
            <MailList
              loading={loading}
              messages={messages}
              onSelect={(id) => {
                void onSelect(id);
              }}
              query={activeQuery}
              selectedId={selectedId}
            />
            {result?.nextLink ? (
              <div className="border-t border-slate-200 p-3 dark:border-slate-800">
                <Button
                  block
                  loading={loadingMore}
                  onClick={() => {
                    void onLoadMore();
                  }}
                >
                  Load more
                </Button>
              </div>
            ) : null}
          </div>
          <div
            className={`min-h-0 w-full overflow-hidden md:w-[62%] ${
              mobileShowDetail ? "block" : "hidden md:block"
            }`}
          >
            <MailDetail
              error={detailError}
              loading={detailLoading}
              message={detail}
              onBack={() => {
                setMobileShowDetail(false);
              }}
              showBack={mobileShowDetail}
            />
          </div>
        </div>
      )}
    </div>
  );
}
