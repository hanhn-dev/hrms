import { createHash } from 'node:crypto';

import { z } from 'zod';

const CreatedBySchema = z
  .object({
    displayName: z.string().optional(),
  })
  .passthrough();

const RepositorySchema = z
  .object({
    name: z.string().optional(),
  })
  .passthrough();

const ResourceSchema = z
  .object({
    pullRequestId: z.union([z.number(), z.string()]).optional(),
    title: z.string().optional(),
    createdBy: CreatedBySchema.optional(),
    repository: RepositorySchema.optional(),
    url: z.string().optional(),
    creationDate: z.string().optional(),
    status: z.string().optional(),
    _links: z
      .object({
        web: z
          .object({
            href: z.string().optional(),
          })
          .passthrough()
          .optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const AdoWebhookPayloadSchema = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    notificationId: z.union([z.string(), z.number()]).optional(),
    eventType: z.string(),
    resource: ResourceSchema.optional(),
  })
  .passthrough();

export type AdoWebhookPayload = z.infer<typeof AdoWebhookPayloadSchema>;

export type NormalizedPrEvent = {
  eventKey: string;
  eventType: string;
  pullRequestId: number | null;
  title: string | null;
  createdBy: string | null;
  repository: string | null;
  webUrl: string | null;
  receivedAt: string;
};

export const PR_CREATED_EVENT = 'git.pullrequest.created';

const KNOWN_PR_EVENTS = new Set([
  PR_CREATED_EVENT,
  'git.pullrequest.updated',
  'git.pullrequest.merged',
  'git.pullrequest.abandoned',
]);

export function isKnownPrEvent(eventType: string): boolean {
  return KNOWN_PR_EVENTS.has(eventType);
}

export function shouldToast(eventType: string): boolean {
  return eventType === PR_CREATED_EVENT;
}

function toPullRequestId(
  value: number | string | undefined,
): number | null {
  if (value === undefined) {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function buildEventKey(payload: AdoWebhookPayload): string {
  if (payload.id !== undefined && payload.id !== null && `${payload.id}` !== '') {
    return `id:${payload.id}`;
  }
  if (
    payload.notificationId !== undefined &&
    payload.notificationId !== null &&
    `${payload.notificationId}` !== ''
  ) {
    return `notification:${payload.notificationId}`;
  }

  const prId = toPullRequestId(payload.resource?.pullRequestId);
  const material = [
    payload.eventType,
    prId ?? '',
    payload.resource?.creationDate ?? '',
    payload.resource?.status ?? '',
    payload.resource?.title ?? '',
  ].join('|');

  const digest = createHash('sha256').update(material).digest('hex').slice(0, 32);
  return `hash:${digest}`;
}

export function normalizeEvent(payload: AdoWebhookPayload): NormalizedPrEvent {
  const webUrl =
    payload.resource?._links?.web?.href ?? payload.resource?.url ?? null;

  return {
    eventKey: buildEventKey(payload),
    eventType: payload.eventType,
    pullRequestId: toPullRequestId(payload.resource?.pullRequestId),
    title: payload.resource?.title ?? null,
    createdBy: payload.resource?.createdBy?.displayName ?? null,
    repository: payload.resource?.repository?.name ?? null,
    webUrl,
    receivedAt: new Date().toISOString(),
  };
}
