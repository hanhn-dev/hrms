import {
  WorkItemErrorPolicy,
  WorkItemExpand,
  type WorkItem as AzureWorkItem,
  type WorkItemRelation,
} from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces.js';
import {
  classifyWorkItemLookupError,
  getAzureDevOpsErrorMessage,
  type AzureDevOpsClient,
} from './client.js';
import { buildWorkItemCoverage, htmlFieldHasContent } from './coverage.js';
import { extractInlineImages, htmlToMarkdown } from './html-to-text.js';
import { parseAcceptanceCriteria } from './parse-acceptance-criteria.js';
import {
  CREATE_WORK_ITEM_DEFAULTS,
  WORK_ITEM_STATE_OPTIONS,
  WORK_ITEM_TYPE_OPTIONS,
  type AzureDevOpsConfig,
  type CreateWorkItemInput,
  type ImageAttachmentContext,
  type ListWorkItemsFilter,
  type MultiWorkItemRequest,
  type PullRequestLookupIssue,
  type SearchWorkItemsFilter,
  type UpdateWorkItemInput,
  type WorkItem,
  type WorkItemAttachment,
  type WorkItemBatchResult,
  type WorkItemBatchResultEntry,
  type WorkItemBatchResultStatus,
  type WorkItemHierarchyContextEntry,
  type WorkItemHierarchyContextOmission,
  type WorkItemHierarchyContextResponse,
  type WorkItemLink,
  type WorkItemLinkKind,
  type WorkItemRequestEntry,
  type WorkItemSummary,
  type WorkItemTypeOption,
} from './types.js';

const IMAGE_ATTACHMENT_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg'] as const;
const MAX_WORK_ITEM_BATCH_SIZE = 25;
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

export interface RawWorkItemLookupResult {
  readonly request: MultiWorkItemRequest;
  readonly workItemsById: ReadonlyMap<number, AzureWorkItem>;
  readonly issues: readonly PullRequestLookupIssue[];
}

type RawWorkItemResolution = {
  status: Exclude<WorkItemBatchResultStatus, 'invalid'>;
  rawWorkItem: AzureWorkItem | null;
  message: string | null;
};

function escapeWiqlString(value: string): string {
  return value.replace(/'/g, "''");
}

/** First HTML/text field that has content (used for process-template description variants). */
function firstHtmlField(
  fields: Record<string, unknown>,
  keys: readonly string[],
): string | null | undefined {
  for (const key of keys) {
    const value = fields[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value;
    }
  }
  const first = fields[keys[0]!];
  return typeof first === 'string' ? first : null;
}

function parsePositiveInteger(value: string): number | null {
  if (!POSITIVE_INTEGER_PATTERN.test(value)) {
    return null;
  }

  const parsedValue = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsedValue) ? parsedValue : null;
}

function buildInvalidWorkItemIdMessage(value: string): string {
  return `Invalid work item ID: ${value.length > 0 ? value : '<empty>'}`;
}

function buildLookupIssueMessage(id: number, status: Exclude<WorkItemBatchResultStatus, 'found' | 'invalid'>): string {
  if (status === 'inaccessible') {
    return `Work item ${id} is inaccessible with current credentials`;
  }

  return `Work item ${id} not found`;
}

function getAttachmentName(url: string, attributes: Record<string, unknown> | undefined): string {
  const attributeName = attributes?.['name'];
  if (typeof attributeName === 'string' && attributeName.trim().length > 0) {
    return attributeName.trim();
  }

  try {
    const parsedUrl = new URL(url);
    const queryName = parsedUrl.searchParams.get('fileName');
    if (typeof queryName === 'string' && queryName.trim().length > 0) {
      return queryName.trim();
    }

    const pathnameSegments = parsedUrl.pathname.split('/').filter(Boolean);
    const lastSegment = pathnameSegments[pathnameSegments.length - 1];
    return lastSegment ? decodeURIComponent(lastSegment) : url;
  } catch {
    const queryMatch = url.match(/[?&]fileName=([^&#]+)/i);
    if (queryMatch?.[1]) {
      return decodeURIComponent(queryMatch[1]).trim();
    }

    const pathnameSegments = url.split('/').filter(Boolean);
    const lastSegment = pathnameSegments[pathnameSegments.length - 1];
    return lastSegment ? decodeURIComponent(lastSegment) : url;
  }
}

function getAttachmentId(url: string, attributes: Record<string, unknown> | undefined): string {
  const attributeId = attributes?.['id'];
  if (typeof attributeId === 'string' && attributeId.trim().length > 0) {
    return attributeId.trim();
  }

  try {
    const parsedUrl = new URL(url);
    const pathnameSegments = parsedUrl.pathname.split('/').filter(Boolean);
    const lastSegment = pathnameSegments[pathnameSegments.length - 1];
    return lastSegment ? decodeURIComponent(lastSegment) : url;
  } catch {
    const pathnameSegments = url.split('?')[0]?.split('/').filter(Boolean) ?? [];
    const lastSegment = pathnameSegments[pathnameSegments.length - 1];
    return lastSegment ? decodeURIComponent(lastSegment) : url;
  }
}

function isImageAttachment(name: string): boolean {
  const normalizedName = name.toLowerCase();
  return IMAGE_ATTACHMENT_EXTENSIONS.some((extension) => normalizedName.endsWith(extension));
}

function getStringAttribute(
  attributes: Record<string, unknown> | undefined,
  ...keys: string[]
): string | null {
  for (const key of keys) {
    const value = attributes?.[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }

  return null;
}

function getNumberAttribute(
  attributes: Record<string, unknown> | undefined,
  ...keys: string[]
): number | null {
  for (const key of keys) {
    const value = attributes?.[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      return value;
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      const parsedValue = Number.parseInt(value, 10);
      if (Number.isFinite(parsedValue) && parsedValue >= 0) {
        return parsedValue;
      }
    }
  }

  return null;
}

type AttachedFileRelation = WorkItemRelation & {
  rel: 'AttachedFile';
  url: string;
};

function isAttachedFileRelation(relation: WorkItemRelation | undefined | null): relation is AttachedFileRelation {
  return (
    relation !== null &&
    relation !== undefined &&
    relation.rel === 'AttachedFile' &&
    typeof relation.url === 'string' &&
    relation.url.length > 0
  );
}

async function mapAttachments(client: AzureDevOpsClient, raw: AzureWorkItem): Promise<WorkItemAttachment[]> {
  const attachmentRelations = (raw.relations ?? []).filter(isAttachedFileRelation);

  return Promise.all(
    attachmentRelations.map(async (relation) => {
      const attributes = relation.attributes as Record<string, unknown> | undefined;
      const id = getAttachmentId(relation.url, attributes);
      const name = getAttachmentName(relation.url, attributes);
      const comment = attributes?.['comment'];
      const attributeContentType = getStringAttribute(attributes, 'contentType', 'resourceContentType');
      const attributeSize = getNumberAttribute(attributes, 'size', 'resourceSize');
      const fetchedMetadata =
        attributeContentType !== null && attributeSize !== null
          ? { contentType: attributeContentType, size: attributeSize }
          : await client.getAttachmentMetadata(relation.url);

      return {
        id,
        name,
        url: relation.url,
        comment: typeof comment === 'string' && comment.trim().length > 0 ? comment.trim() : null,
        contentType: attributeContentType ?? fetchedMetadata.contentType,
        size: attributeSize ?? fetchedMetadata.size,
        isImage: isImageAttachment(name),
        resourceUri: isImageAttachment(name) && typeof raw.id === 'number'
          ? `azdo://workitem/${raw.id}/images/${id}`
          : null,
      };
    }),
  );
}

async function mapWorkItem(client: AzureDevOpsClient, raw: AzureWorkItem, orgUrl: string): Promise<WorkItem> {
  const f = raw.fields ?? {};
  const tagsRaw = (f['System.Tags'] as string | undefined) ?? '';
  const attachments = await mapAttachments(client, raw);
  // Some process templates (including TDG Bug) store the body in Item Description
  // instead of System.Description / Repro Steps.
  const descriptionHtml = firstHtmlField(f, [
    'System.Description',
    'Microsoft.VSTS.TCM.ItemDescription',
  ]);
  const reproStepsHtml = f['Microsoft.VSTS.TCM.ReproSteps'] as string | null | undefined;
  const acceptanceCriteriaHtml = f['Microsoft.VSTS.Common.AcceptanceCriteria'] as string | null | undefined;
  const description = htmlToMarkdown(descriptionHtml);
  const acceptanceCriteria = htmlToMarkdown(acceptanceCriteriaHtml);
  const acceptanceCriteriaItems = parseAcceptanceCriteria({ description, acceptanceCriteria });
  const mapped: Omit<WorkItem, 'hints' | 'coverage'> = {
    id: raw.id!,
    title: (f['System.Title'] as string | undefined) ?? '',
    type: (f['System.WorkItemType'] as string | undefined) ?? '',
    state: (f['System.State'] as string | undefined) ?? '',
    description,
    reproSteps: htmlToMarkdown(reproStepsHtml),
    acceptanceCriteria,
    acceptanceCriteriaItems,
    inlineImages: [
      ...extractInlineImages(descriptionHtml),
      ...extractInlineImages(reproStepsHtml),
      ...extractInlineImages(acceptanceCriteriaHtml),
    ],
    attachments,
    tags: tagsRaw ? tagsRaw.split(';').map((t) => t.trim()).filter(Boolean) : [],
    assignedTo: getIdentityDisplayName(f['System.AssignedTo']),
    iterationPath: (f['System.IterationPath'] as string | undefined) ?? '',
    areaPath: (f['System.AreaPath'] as string | undefined) ?? '',
    parentId: resolveParentId(raw),
    effort: toFiniteNumber(f['Microsoft.VSTS.Scheduling.Effort']),
    priority: toFiniteNumber(f['Microsoft.VSTS.Common.Priority']),
    severity: getOptionalString(f['Microsoft.VSTS.Common.Severity']),
    createdDate: toIsoDate(f['System.CreatedDate']),
    changedDate: toIsoDate(f['System.ChangedDate']),
    createdBy: getIdentityDisplayName(f['System.CreatedBy']),
    childIds: getRelatedWorkItemIds(raw, HIERARCHY_FORWARD_REL),
    relatedWorkItemIds: getRelatedWorkItemIds(raw, RELATED_REL),
    links: mapWorkItemLinks(raw),
    url: `${orgUrl}/_workitems/edit/${raw.id}`,
  };
  const coverage = buildWorkItemCoverage({ ...mapped, acItemCount: acceptanceCriteriaItems.length });

  return {
    ...mapped,
    coverage,
    hints: buildWorkItemHints({ ...mapped, coverage }),
  };
}

function getIdentityDisplayName(value: unknown): string | null {
  if (value === null || value === undefined || typeof value !== 'object') {
    return null;
  }

  const displayName = (value as { displayName?: unknown }).displayName;
  return typeof displayName === 'string' && displayName.trim().length > 0 ? displayName.trim() : null;
}

function getOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toIsoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return null;
}

function buildWorkItemHints(item: Omit<WorkItem, 'hints'>): string[] {
  const hints: string[] = [];

  for (const attachment of item.attachments) {
    if (attachment.isImage) {
      hints.push(`Call az_get_work_item_image with id=${item.id} and attachmentId=${attachment.id}`);
    }
  }

  if (item.childIds.length > 0) {
    hints.push(`Call az_get_work_item_hierarchy_context with id=${item.id}`);
  }

  if (item.coverage.acceptanceCriteriaEmpty || item.coverage.descriptionThin) {
    hints.push(`Call az_get_work_item_comments with id=${item.id}; AC/description is thin`);
  }

  if (item.relatedWorkItemIds.length > 0) {
    hints.push(`Related work items: ${item.relatedWorkItemIds.join(', ')}; fetch with az_get_work_items`);
  }

  const documentNames = item.attachments
    .filter((attachment) => !attachment.isImage)
    .map((attachment) => attachment.name);
  if (documentNames.length > 0) {
    hints.push(
      `Non-image attachments (not fetchable via az_get_work_item_image): ${documentNames.join(', ')}`,
    );
  }

  if (item.coverage.acceptanceCriteriaLooksBuriedInDescription) {
    hints.push('Acceptance criteria appear to be buried in the description field');
  }

  if (item.parentId !== null) {
    hints.push(`Parent work item is ${item.parentId}`);
  }

  return hints;
}

async function fetchRawWorkItemsBatch(
  client: AzureDevOpsClient,
  ids: readonly number[],
): Promise<Map<number, AzureWorkItem>> {
  const witApi = await client.getWorkItemTrackingApi();

  let rawItems: AzureWorkItem[];
  try {
    // Azure DevOps rejects batch requests that combine `fields` with `$expand`.
    // Requesting relations alone still returns the field payload needed for mapping.
    rawItems = await witApi.getWorkItemsBatch({
      ids: [...ids],
      $expand: WorkItemExpand.Relations,
      errorPolicy: WorkItemErrorPolicy.Omit,
    });
  } catch (error) {
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }

  return new Map(
    (rawItems ?? [])
      .filter((item): item is AzureWorkItem => item !== null && item !== undefined && typeof item.id === 'number')
      .map((item) => [item.id!, item]),
  );
}

export async function getRawWorkItemsWithRelations(
  client: AzureDevOpsClient,
  ids: readonly number[],
): Promise<ReadonlyMap<number, AzureWorkItem>> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0)));
  const mergedItems = new Map<number, AzureWorkItem>();

  for (let start = 0; start < uniqueIds.length; start += 200) {
    const batchIds = uniqueIds.slice(start, start + 200);
    const batchItems = await fetchRawWorkItemsBatch(client, batchIds);

    for (const [id, item] of batchItems.entries()) {
      mergedItems.set(id, item);
    }
  }

  return mergedItems;
}

function toPositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string' && POSITIVE_INTEGER_PATTERN.test(value.trim())) {
    return Number.parseInt(value.trim(), 10);
  }
  return null;
}

/**
 * Prefer `System.Parent`, then fall back to Hierarchy-Reverse. Azure often omits
 * the Parent field on batch field-only reads even when a parent link exists.
 */
function resolveParentId(raw: AzureWorkItem): number | null {
  const fromField = toPositiveInt((raw.fields ?? {})['System.Parent']);
  if (fromField != null) {
    return fromField;
  }

  for (const relation of raw.relations ?? []) {
    if (
      relation == null ||
      relation.rel !== 'System.LinkTypes.Hierarchy-Reverse' ||
      typeof relation.url !== 'string' ||
      relation.url.length === 0
    ) {
      continue;
    }
    const id = parseWorkItemIdFromRelationUrl(relation.url);
    if (id != null) {
      return id;
    }
  }

  return null;
}

function mapSummary(raw: AzureWorkItem, orgUrl: string): WorkItemSummary {
  const f = raw.fields ?? {};
  const tagsRaw = (f['System.Tags'] as string | undefined) ?? '';
  return {
    id: raw.id!,
    title: (f['System.Title'] as string | undefined) ?? '',
    type: (f['System.WorkItemType'] as string | undefined) ?? '',
    state: (f['System.State'] as string | undefined) ?? '',
    assignedTo: getIdentityDisplayName(f['System.AssignedTo']),
    tags: tagsRaw ? tagsRaw.split(';').map((t) => t.trim()).filter(Boolean) : [],
    changedDate: toIsoDate(f['System.ChangedDate']),
    iterationPath: (f['System.IterationPath'] as string | undefined) ?? '',
    parentId: resolveParentId(raw),
    effort: toFiniteNumber(f['Microsoft.VSTS.Scheduling.Effort']),
    hasDescription:
      htmlFieldHasContent(f['System.Description'] as string | null | undefined) ||
      htmlFieldHasContent(f['Microsoft.VSTS.TCM.ItemDescription'] as string | null | undefined),
    hasAcceptanceCriteria: htmlFieldHasContent(
      f['Microsoft.VSTS.Common.AcceptanceCriteria'] as string | null | undefined,
    ),
    url: `${orgUrl}/_workitems/edit/${raw.id}`,
  };
}

export function parseWorkItemIdsInput(rawIds: string): MultiWorkItemRequest {
  if (rawIds.trim().length === 0) {
    throw new Error('Provide at least one work item ID');
  }

  const rawEntries = rawIds.split(',');
  if (rawEntries.length > MAX_WORK_ITEM_BATCH_SIZE) {
    throw new Error(`A maximum of ${MAX_WORK_ITEM_BATCH_SIZE} work item IDs is supported per request`);
  }

  const entries: WorkItemRequestEntry[] = rawEntries.map((rawValue, index) => {
    const normalizedValue = rawValue.trim();

    return {
      index,
      rawValue,
      normalizedValue,
      parsedId: parsePositiveInteger(normalizedValue),
    };
  });

  const validUniqueIds = Array.from(
    new Set(entries.flatMap((entry) => (entry.parsedId === null ? [] : [entry.parsedId]))),
  );

  return {
    rawIds,
    entries,
    validUniqueIds,
  };
}

async function fetchWorkItemsBatch(client: AzureDevOpsClient, ids: readonly number[]): Promise<Map<number, WorkItem>> {
  const rawItemsById = await fetchRawWorkItemsBatch(client, ids);

  const mappedItems = await Promise.all(
    [...rawItemsById.values()].map(async (rawItem) => mapWorkItem(client, rawItem, client.config.orgUrl)),
  );

  return new Map(mappedItems.map((item) => [item.id, item]));
}

async function resolveOmittedRawWorkItem(client: AzureDevOpsClient, id: number): Promise<RawWorkItemResolution> {
  const witApi = await client.getWorkItemTrackingApi();

  try {
    // Azure DevOps rejects requests that combine `fields` with `$expand`.
    // Expanding relations still returns the field payload needed for mapping.
    const rawItem = await witApi.getWorkItem(id, undefined, undefined, WorkItemExpand.Relations);

    if (rawItem === null || rawItem === undefined) {
      return {
        status: 'not_found',
        rawWorkItem: null,
        message: buildLookupIssueMessage(id, 'not_found'),
      };
    }

    return {
      status: 'found',
      rawWorkItem: rawItem,
      message: null,
    };
  } catch (error) {
    const status = classifyWorkItemLookupError(error);
    return {
      status,
      rawWorkItem: null,
      message: buildLookupIssueMessage(id, status),
    };
  }
}

async function resolveOmittedWorkItem(
  client: AzureDevOpsClient,
  id: number,
): Promise<{ status: Exclude<WorkItemBatchResultStatus, 'invalid'>; workItem: WorkItem | null; message: string | null }> {
  const resolution = await resolveOmittedRawWorkItem(client, id);

  if (resolution.status !== 'found' || resolution.rawWorkItem === null) {
    return {
      status: resolution.status,
      workItem: null,
      message: resolution.message,
    };
  }

  return {
    status: 'found',
    workItem: await mapWorkItem(client, resolution.rawWorkItem, client.config.orgUrl),
    message: null,
  };
}

export async function resolveRawWorkItemsByIds(
  client: AzureDevOpsClient,
  rawIds: string,
): Promise<RawWorkItemLookupResult> {
  const request = parseWorkItemIdsInput(rawIds);

  let workItemsById = new Map<number, AzureWorkItem>();
  if (request.validUniqueIds.length > 0) {
    workItemsById = await fetchRawWorkItemsBatch(client, request.validUniqueIds);
  }

  const omittedIds = request.validUniqueIds.filter((id) => !workItemsById.has(id));
  const resolvedOmissions = new Map<number, RawWorkItemResolution>();

  if (omittedIds.length > 0) {
    const resolvedEntries = await Promise.all(
      omittedIds.map(async (id) => ({ id, resolution: await resolveOmittedRawWorkItem(client, id) })),
    );

    for (const { id, resolution } of resolvedEntries) {
      resolvedOmissions.set(id, resolution);
      if (resolution.status === 'found' && resolution.rawWorkItem !== null) {
        workItemsById.set(id, resolution.rawWorkItem);
      }
    }
  }

  const issues: PullRequestLookupIssue[] = [];

  for (const entry of request.entries) {
    if (entry.parsedId === null) {
      issues.push({
        workItemId: null,
        input: entry.normalizedValue,
        status: 'invalid',
        message: buildInvalidWorkItemIdMessage(entry.normalizedValue),
      });
      continue;
    }

    if (workItemsById.has(entry.parsedId)) {
      continue;
    }

    const omission = resolvedOmissions.get(entry.parsedId);
    const status = omission?.status === 'inaccessible' ? 'inaccessible' : 'not_found';

    issues.push({
      workItemId: entry.parsedId,
      input: entry.normalizedValue,
      status,
      message: omission?.message ?? buildLookupIssueMessage(entry.parsedId, 'not_found'),
    });
  }

  return {
    request,
    workItemsById,
    issues,
  };
}

export async function getWorkItemsByIds(client: AzureDevOpsClient, rawIds: string): Promise<WorkItemBatchResult> {
  const request = parseWorkItemIdsInput(rawIds);

  let foundItemsById = new Map<number, WorkItem>();
  if (request.validUniqueIds.length > 0) {
    foundItemsById = await fetchWorkItemsBatch(client, request.validUniqueIds);
  }

  const omittedIds = request.validUniqueIds.filter((id) => !foundItemsById.has(id));
  const resolvedOmissions = new Map<
    number,
    { status: Exclude<WorkItemBatchResultStatus, 'invalid'>; workItem: WorkItem | null; message: string | null }
  >();

  if (omittedIds.length > 0) {
    const resolvedEntries = await Promise.all(
      omittedIds.map(async (id) => ({ id, resolution: await resolveOmittedWorkItem(client, id) })),
    );

    for (const { id, resolution } of resolvedEntries) {
      resolvedOmissions.set(id, resolution);
      if (resolution.status === 'found' && resolution.workItem !== null) {
        foundItemsById.set(id, resolution.workItem);
      }
    }
  }

  const results: WorkItemBatchResultEntry[] = request.entries.map((entry) => {
    if (entry.parsedId === null) {
      return {
        index: entry.index,
        input: entry.normalizedValue,
        id: null,
        status: 'invalid',
        workItem: null,
        message: buildInvalidWorkItemIdMessage(entry.normalizedValue),
      };
    }

    const foundItem = foundItemsById.get(entry.parsedId);
    if (foundItem !== undefined) {
      return {
        index: entry.index,
        input: entry.normalizedValue,
        id: entry.parsedId,
        status: 'found',
        workItem: foundItem,
        message: null,
      };
    }

    const omission = resolvedOmissions.get(entry.parsedId);
    return {
      index: entry.index,
      input: entry.normalizedValue,
      id: entry.parsedId,
      status: omission?.status ?? 'not_found',
      workItem: omission?.workItem ?? null,
      message: omission?.message ?? buildLookupIssueMessage(entry.parsedId, 'not_found'),
    };
  });

  const successCount = results.filter((entry) => entry.status === 'found').length;

  return {
    requestedCount: results.length,
    successCount,
    issueCount: results.length - successCount,
    results,
  };
}

export async function getWorkItem(client: AzureDevOpsClient, id: number): Promise<WorkItem> {
  const witApi = await client.getWorkItemTrackingApi();
  let raw: AzureWorkItem | null;
  try {
    // Azure DevOps rejects requests that combine `fields` with `$expand`.
    // Expanding relations still returns the field payload needed for mapping.
    raw = await witApi.getWorkItem(id, undefined, undefined, WorkItemExpand.Relations);
  } catch (error) {
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
  if (raw === null || raw === undefined) {
    throw new Error(`Work item ${id} not found`);
  }
  return mapWorkItem(client, raw, client.config.orgUrl);
}

/** True when the value already starts with a markup tag (pass through unchanged). */
function looksLikeHtmlDocument(value: string): boolean {
  return /^\s*<[a-z!/?]/i.test(value);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Converts plain text to simple HTML for ADO rich-text fields.
 * Strings that already look like HTML documents are passed through unchanged.
 */
export function textToWorkItemHtml(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return '';
  }
  if (looksLikeHtmlDocument(trimmed)) {
    return trimmed;
  }

  return trimmed
    .split(/\n{2,}/)
    .map((paragraph) => {
      const withBreaks = escapeHtml(paragraph).replace(/\n/g, '<br>');
      return `<p>${withBreaks}</p>`;
    })
    .join('');
}

/** JSON Patch op for WIT create/update. ADO accepts the string form `"add"`. */
type WorkItemPatchOperation = {
  op: 'add';
  path: string;
  value: unknown;
};

function addFieldPatch(document: WorkItemPatchOperation[], field: string, value: unknown): void {
  document.push({
    op: 'add',
    path: `/fields/${field}`,
    value,
  });
}

function resolveWorkItemType(type: string | undefined): WorkItemTypeOption {
  if (type === undefined || type.trim().length === 0) {
    return CREATE_WORK_ITEM_DEFAULTS.type;
  }
  const trimmed = type.trim();
  if ((WORK_ITEM_TYPE_OPTIONS as readonly string[]).includes(trimmed)) {
    return trimmed as WorkItemTypeOption;
  }
  throw new Error(
    `Unsupported work item type: ${trimmed}. Expected one of: ${WORK_ITEM_TYPE_OPTIONS.join(', ')}`,
  );
}

function buildCreateWorkItemPatch(
  input: CreateWorkItemInput,
  orgUrl: string,
): { type: WorkItemTypeOption; document: WorkItemPatchOperation[] } {
  const title = input.title.trim();
  if (title.length === 0) {
    throw new Error('Work item title is required');
  }

  const type = resolveWorkItemType(input.type);
  const assignedTo = (input.assignedTo ?? CREATE_WORK_ITEM_DEFAULTS.assignedTo).trim();
  const areaPath = (input.areaPath ?? CREATE_WORK_ITEM_DEFAULTS.areaPath).trim();
  const iterationPath = (input.iterationPath ?? CREATE_WORK_ITEM_DEFAULTS.iterationPath).trim();

  const document: WorkItemPatchOperation[] = [];
  addFieldPatch(document, 'System.Title', title);
  if (assignedTo.length > 0) {
    addFieldPatch(document, 'System.AssignedTo', assignedTo);
  }
  if (areaPath.length > 0) {
    addFieldPatch(document, 'System.AreaPath', areaPath);
  }
  if (iterationPath.length > 0) {
    addFieldPatch(document, 'System.IterationPath', iterationPath);
  }

  if (input.description !== undefined && input.description.trim().length > 0) {
    addFieldPatch(document, 'System.Description', textToWorkItemHtml(input.description));
  }
  if (input.acceptanceCriteria !== undefined && input.acceptanceCriteria.trim().length > 0) {
    addFieldPatch(
      document,
      'Microsoft.VSTS.Common.AcceptanceCriteria',
      textToWorkItemHtml(input.acceptanceCriteria),
    );
  }
  if (input.priority !== undefined) {
    if (!Number.isFinite(input.priority) || input.priority < 1 || input.priority > 4) {
      throw new Error('Work item priority must be an integer from 1 to 4');
    }
    addFieldPatch(document, 'Microsoft.VSTS.Common.Priority', Math.trunc(input.priority));
  }
  if (input.tags !== undefined && input.tags.length > 0) {
    const tags = input.tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0);
    if (tags.length > 0) {
      addFieldPatch(document, 'System.Tags', tags.join('; '));
    }
  }
  if (input.parentId !== undefined) {
    if (!Number.isInteger(input.parentId) || input.parentId <= 0) {
      throw new Error('parentId must be a positive integer');
    }
    document.push({
      op: 'add',
      path: '/relations/-',
      value: {
        rel: 'System.LinkTypes.Hierarchy-Reverse',
        url: `${orgUrl.replace(/\/+$/, '')}/_apis/wit/workItems/${input.parentId}`,
      },
    });
  }

  return { type, document };
}

/**
 * Creates a work item via the WIT JSON Patch API, then returns the mapped investigation packet.
 */
export async function createWorkItem(
  client: AzureDevOpsClient,
  input: CreateWorkItemInput,
  config: AzureDevOpsConfig,
): Promise<WorkItem> {
  const project = (input.project ?? config.project).trim();
  if (project.length === 0) {
    throw new Error('Azure DevOps project is required to create a work item');
  }

  const { type, document } = buildCreateWorkItemPatch(input, config.orgUrl);
  const witApi = await client.getWorkItemTrackingApi();
  let created: AzureWorkItem;
  try {
    created = await witApi.createWorkItem(
      undefined,
      document,
      project,
      type,
      undefined,
      undefined,
      undefined,
      WorkItemExpand.Relations,
    );
  } catch (error) {
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }

  const createdId = created?.id;
  if (typeof createdId !== 'number' || !Number.isInteger(createdId) || createdId <= 0) {
    throw new Error('Azure DevOps createWorkItem did not return a work item id');
  }

  return getWorkItem(client, createdId);
}

function resolveWorkItemState(state: string): string {
  const trimmed = state.trim();
  if (trimmed.length === 0) {
    throw new Error('Work item state must be non-empty');
  }
  if ((WORK_ITEM_STATE_OPTIONS as readonly string[]).includes(trimmed)) {
    return trimmed;
  }
  throw new Error(
    `Unsupported work item state: ${trimmed}. Expected one of: ${WORK_ITEM_STATE_OPTIONS.join(', ')}`,
  );
}

function buildUpdateWorkItemPatch(input: UpdateWorkItemInput): WorkItemPatchOperation[] {
  const document: WorkItemPatchOperation[] = [];

  if (input.title !== undefined) {
    const title = input.title.trim();
    if (title.length === 0) {
      throw new Error('Work item title must be non-empty when provided');
    }
    addFieldPatch(document, 'System.Title', title);
  }
  if (input.state !== undefined) {
    addFieldPatch(document, 'System.State', resolveWorkItemState(input.state));
  }
  if (input.assignedTo !== undefined) {
    const assignedTo = input.assignedTo.trim();
    if (assignedTo.length === 0) {
      throw new Error('assignedTo must be non-empty when provided');
    }
    addFieldPatch(document, 'System.AssignedTo', assignedTo);
  }
  if (input.areaPath !== undefined) {
    const areaPath = input.areaPath.trim();
    if (areaPath.length === 0) {
      throw new Error('areaPath must be non-empty when provided');
    }
    addFieldPatch(document, 'System.AreaPath', areaPath);
  }
  if (input.iterationPath !== undefined) {
    const iterationPath = input.iterationPath.trim();
    if (iterationPath.length === 0) {
      throw new Error('iterationPath must be non-empty when provided');
    }
    addFieldPatch(document, 'System.IterationPath', iterationPath);
  }
  if (input.description !== undefined) {
    addFieldPatch(document, 'System.Description', textToWorkItemHtml(input.description));
  }
  if (input.acceptanceCriteria !== undefined) {
    addFieldPatch(
      document,
      'Microsoft.VSTS.Common.AcceptanceCriteria',
      textToWorkItemHtml(input.acceptanceCriteria),
    );
  }
  if (input.priority !== undefined) {
    if (!Number.isFinite(input.priority) || input.priority < 1 || input.priority > 4) {
      throw new Error('Work item priority must be an integer from 1 to 4');
    }
    addFieldPatch(document, 'Microsoft.VSTS.Common.Priority', Math.trunc(input.priority));
  }
  if (input.tags !== undefined) {
    const tags = input.tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0);
    addFieldPatch(document, 'System.Tags', tags.join('; '));
  }

  if (document.length === 0) {
    throw new Error('updateWorkItem requires at least one field to change');
  }

  return document;
}

/**
 * Updates an existing work item via WIT JSON Patch, then returns the mapped investigation packet.
 */
export async function updateWorkItem(
  client: AzureDevOpsClient,
  input: UpdateWorkItemInput,
  config: AzureDevOpsConfig,
): Promise<WorkItem> {
  if (!Number.isInteger(input.id) || input.id <= 0) {
    throw new Error('Work item id must be a positive integer');
  }

  const document = buildUpdateWorkItemPatch(input);
  const project = (input.project ?? config.project).trim();
  const witApi = await client.getWorkItemTrackingApi();

  try {
    await witApi.updateWorkItem(
      undefined,
      document,
      input.id,
      project.length > 0 ? project : undefined,
      undefined,
      undefined,
      undefined,
      WorkItemExpand.Relations,
    );
  } catch (error) {
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }

  return getWorkItem(client, input.id);
}

export async function listWorkItems(
  client: AzureDevOpsClient,
  filter: ListWorkItemsFilter,
  config: AzureDevOpsConfig,
): Promise<WorkItemSummary[]> {
  const project = filter.project ?? config.project;
  const top = Math.min(Math.max(filter.top ?? 50, 1), 200);

  const conditions: string[] = [`[System.TeamProject] = '${escapeWiqlString(project)}'`];
  if (filter.type) conditions.push(`[System.WorkItemType] = '${escapeWiqlString(filter.type)}'`);
  if (filter.state) conditions.push(`[System.State] = '${escapeWiqlString(filter.state)}'`);
  if (filter.iteration)
    conditions.push(`[System.IterationPath] UNDER '${escapeWiqlString(filter.iteration)}'`);

  const wiql = `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(' AND ')} ORDER BY [System.ChangedDate] DESC`;
  return queryWorkItems(client, wiql, top);
}

function nonEmptyValues(values: readonly string[] | undefined): string[] {
  return (values ?? []).map((value) => value.trim()).filter((value) => value.length > 0);
}

function wiqlOr(clauses: readonly string[]): string | null {
  if (clauses.length === 0) {
    return null;
  }

  if (clauses.length === 1) {
    return clauses[0] ?? null;
  }

  return `(${clauses.join(' OR ')})`;
}

function equalsAny(field: string, values: readonly string[]): string | null {
  return wiqlOr(values.map((value) => `[${field}] = '${escapeWiqlString(value)}'`));
}

function containsAny(field: string, values: readonly string[]): string | null {
  return wiqlOr(values.map((value) => `[${field}] CONTAINS '${escapeWiqlString(value)}'`));
}

function underAny(field: string, values: readonly string[]): string | null {
  return wiqlOr(values.map((value) => `[${field}] UNDER '${escapeWiqlString(value)}'`));
}

/**
 * WIQL for a work-item search. Filled filters are AND. Multi-value filters are OR.
 */
export function buildSearchWorkItemsWiql(project: string, filter: SearchWorkItemsFilter): string {
  const conditions: string[] = [`[System.TeamProject] = '${escapeWiqlString(project)}'`];
  const title = filter.titleContains?.trim() ?? '';
  if (title.length > 0) {
    conditions.push(`[System.Title] CONTAINS '${escapeWiqlString(title)}'`);
  }

  const assignees = nonEmptyValues(filter.assignees);
  if (assignees.length > 0) {
    const clause = equalsAny('System.AssignedTo', assignees);
    if (clause !== null) {
      conditions.push(clause);
    }
  } else if (filter.assignedTo) {
    const assignedTo = filter.assignedTo.trim();
    if (assignedTo === '@Me') {
      conditions.push('[System.AssignedTo] = @Me');
    } else if (assignedTo.length > 0) {
      conditions.push(`[System.AssignedTo] = '${escapeWiqlString(assignedTo)}'`);
    }
  }

  const types = nonEmptyValues(filter.types);
  const typeClause = types.length > 0 ? equalsAny('System.WorkItemType', types) : null;
  if (typeClause !== null) {
    conditions.push(typeClause);
  } else if (filter.type && filter.type.trim().length > 0) {
    conditions.push(`[System.WorkItemType] = '${escapeWiqlString(filter.type.trim())}'`);
  }

  const states = nonEmptyValues(filter.states);
  const stateClause = states.length > 0 ? equalsAny('System.State', states) : null;
  if (stateClause !== null) {
    conditions.push(stateClause);
  } else if (filter.state && filter.state.trim().length > 0) {
    conditions.push(`[System.State] = '${escapeWiqlString(filter.state.trim())}'`);
  }

  const iterationPaths = nonEmptyValues(filter.iterationPaths);
  const iterationClause =
    iterationPaths.length > 0
      ? underAny('System.IterationPath', iterationPaths)
      : filter.iteration && filter.iteration.trim().length > 0
        ? `[System.IterationPath] UNDER '${escapeWiqlString(filter.iteration.trim())}'`
        : null;
  if (iterationClause !== null) {
    conditions.push(iterationClause);
  }

  const areaClause = underAny('System.AreaPath', nonEmptyValues(filter.areaPaths));
  if (areaClause !== null) {
    conditions.push(areaClause);
  }

  const tagClause = containsAny('System.Tags', nonEmptyValues(filter.tags));
  if (tagClause !== null) {
    conditions.push(tagClause);
  }

  const ids = (filter.ids ?? []).filter((id) => Number.isSafeInteger(id) && id > 0);
  if (ids.length > 0) {
    conditions.push(`[System.Id] IN (${ids.join(',')})`);
  }

  if (filter.changedSince && filter.changedSince.trim().length > 0) {
    conditions.push(`[System.ChangedDate] >= '${escapeWiqlString(filter.changedSince.trim())}'`);
  }

  return `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(' AND ')} ORDER BY [System.ChangedDate] DESC`;
}

export async function searchWorkItems(
  client: AzureDevOpsClient,
  filter: SearchWorkItemsFilter,
  config: AzureDevOpsConfig,
): Promise<WorkItemSummary[]> {
  const project = filter.project ?? config.project;
  const top = Math.min(Math.max(filter.top ?? 50, 1), 200);
  const wiql = buildSearchWorkItemsWiql(project, filter);
  return queryWorkItems(client, wiql, top);
}

export async function searchWorkItemIds(
  client: AzureDevOpsClient,
  filter: SearchWorkItemsFilter,
  config: AzureDevOpsConfig,
): Promise<{ ids: number[]; truncated: boolean }> {
  const project = filter.project ?? config.project;
  const boundedIds = (filter.ids ?? []).filter((id) => Number.isSafeInteger(id) && id > 0);
  const top =
    boundedIds.length > 0
      ? Math.min(boundedIds.length, 200)
      : Math.min(Math.max(filter.top ?? 200, 1), 200);
  const wiql = buildSearchWorkItemsWiql(project, filter);
  const witApi = await client.getWorkItemTrackingApi();

  let queryResult;
  try {
    queryResult = await witApi.queryByWiql({ query: wiql }, undefined, undefined, top);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`WIQL query error: ${message}`);
  }

  const ids = (queryResult.workItems ?? [])
    .slice(0, top)
    .map((workItem) => workItem.id)
    .filter((id): id is number => typeof id === 'number');

  return {
    ids,
    truncated: boundedIds.length === 0 && ids.length >= top,
  };
}

/** TDG custom Status picklist (form label "Status"); value e.g. Closed on QA. */
export const WORK_ITEM_TDG_STATUS_FIELD = '_State.TDG';
export const CLOSED_ON_QA_STATUS = 'Closed on QA';
const CLOSED_ON_QA_WORK_ITEM_TYPES = ['Product Backlog Item', 'Issue'] as const;

/**
 * WIQL for Done PBIs/Issues in one iteration whose TDG Status is Closed on QA.
 */
export function buildClosedOnQaWorkItemsWiql(project: string, iterationPath: string): string {
  const typeClause = equalsAny('System.WorkItemType', CLOSED_ON_QA_WORK_ITEM_TYPES);
  const conditions = [
    `[System.TeamProject] = '${escapeWiqlString(project)}'`,
    `[System.IterationPath] UNDER '${escapeWiqlString(iterationPath)}'`,
    `[System.State] = 'Done'`,
    typeClause!,
    `[${WORK_ITEM_TDG_STATUS_FIELD}] = '${escapeWiqlString(CLOSED_ON_QA_STATUS)}'`,
  ];
  return `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(' AND ')} ORDER BY [System.ChangedDate] DESC`;
}

/**
 * IDs of Done Product Backlog Items and Issues in `iterationPath` with
 * Status Closed on QA (`_State.TDG`). Capped at 200.
 */
export async function listClosedOnQaWorkItemIds(
  client: AzureDevOpsClient,
  iterationPath: string,
  config: AzureDevOpsConfig = client.config,
): Promise<{ ids: number[]; truncated: boolean }> {
  const trimmed = iterationPath.trim();
  if (trimmed.length === 0) {
    return { ids: [], truncated: false };
  }

  const top = 200;
  const wiql = buildClosedOnQaWorkItemsWiql(config.project, trimmed);
  const witApi = await client.getWorkItemTrackingApi();

  let queryResult;
  try {
    queryResult = await witApi.queryByWiql({ query: wiql }, undefined, undefined, top);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`WIQL query error: ${message}`);
  }

  const ids = (queryResult.workItems ?? [])
    .slice(0, top)
    .map((workItem) => workItem.id)
    .filter((id): id is number => typeof id === 'number');

  return {
    ids,
    truncated: ids.length >= top,
  };
}

export const WORK_ITEM_REPORTED_DATE_FIELD = 'System.CreatedDate';
export const WORK_ITEM_PLANNED_RELEASE_DATE_FIELD = 'TDG.PlannedDate1';

export type WorkItemScheduleDates = {
  readonly reportedOn: string | null;
  readonly plannedReleaseOn: string | null;
};

function utcDateOnly(value: unknown): string | null {
  if (value == null) {
    return null;
  }
  const raw = value instanceof Date ? value.toISOString() : typeof value === 'string' ? value.trim() : '';
  if (raw.length === 0) {
    return null;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString().slice(0, 10);
}

/**
 * Reported Date (`System.CreatedDate`) and Planned Release Date (`TDG.PlannedDate1`)
 * for roadmap bars. Other work-item lists do not request these fields.
 */
export async function getWorkItemScheduleDates(
  client: AzureDevOpsClient,
  ids: readonly number[],
): Promise<Map<number, WorkItemScheduleDates>> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0)));
  const dates = new Map<number, WorkItemScheduleDates>();
  if (uniqueIds.length === 0) {
    return dates;
  }

  const witApi = await client.getWorkItemTrackingApi();
  try {
    for (let start = 0; start < uniqueIds.length; start += 200) {
      const batchIds = uniqueIds.slice(start, start + 200);
      const items = await witApi.getWorkItems(batchIds, [
        WORK_ITEM_REPORTED_DATE_FIELD,
        WORK_ITEM_PLANNED_RELEASE_DATE_FIELD,
      ]);
      for (const item of items ?? []) {
        if (item?.id == null) {
          continue;
        }
        const fields = item.fields ?? {};
        dates.set(item.id, {
          reportedOn: utcDateOnly(fields[WORK_ITEM_REPORTED_DATE_FIELD]),
          plannedReleaseOn: utcDateOnly(fields[WORK_ITEM_PLANNED_RELEASE_DATE_FIELD]),
        });
      }
    }
  } catch (error) {
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }

  return dates;
}

export async function queryWorkItems(
  client: AzureDevOpsClient,
  wiql: string,
  top: number = 50,
): Promise<WorkItemSummary[]> {
  const clampedTop = Math.min(Math.max(top, 1), 200);
  const witApi = await client.getWorkItemTrackingApi();

  let queryResult;
  try {
    queryResult = await witApi.queryByWiql({ query: wiql }, undefined, undefined, clampedTop);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`WIQL query error: ${message}`);
  }

  const ids = (queryResult.workItems ?? [])
    .slice(0, clampedTop)
    .map((wi) => wi.id!)
    .filter((id) => id !== undefined);

  if (ids.length === 0) return [];

  // Expand relations (not a field list): System.Parent is often missing on
  // field-only batch reads, and parent/child nesting needs Hierarchy-Reverse.
  const rawById = await fetchRawWorkItemsBatch(client, ids);
  return ids.flatMap((id) => {
    const item = rawById.get(id);
    return item == null ? [] : [mapSummary(item, client.config.orgUrl)];
  });
}

// ---------------------------------------------------------------------------
// Hierarchy context aggregation
// ---------------------------------------------------------------------------

const HIERARCHY_FORWARD_REL = 'System.LinkTypes.Hierarchy-Forward';
const RELATED_REL = 'System.LinkTypes.Related';
const LINK_KIND_BY_REL: Readonly<Record<string, WorkItemLinkKind>> = {
  'System.LinkTypes.Related': 'related',
  'System.LinkTypes.Dependency-Reverse': 'predecessor',
  'System.LinkTypes.Dependency-Forward': 'successor',
  'System.LinkTypes.Duplicate-Forward': 'duplicate',
  'System.LinkTypes.Duplicate-Reverse': 'duplicateOf',
  'Microsoft.VSTS.Common.TestedBy-Forward': 'testedBy',
  'Microsoft.VSTS.Common.TestedBy-Reverse': 'tests',
  Hyperlink: 'hyperlink',
};

function parseWorkItemIdFromRelationUrl(url: string): number | null {
  try {
    const parsedUrl = new URL(url);
    const segments = parsedUrl.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    if (!last || !/^[1-9]\d*$/.test(last)) return null;
    const id = Number.parseInt(last, 10);
    return Number.isSafeInteger(id) ? id : null;
  } catch {
    const segments = url.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    if (!last || !/^[1-9]\d*$/.test(last)) return null;
    const id = Number.parseInt(last, 10);
    return Number.isSafeInteger(id) ? id : null;
  }
}

export function mapWorkItemLinks(raw: AzureWorkItem): WorkItemLink[] {
  return (raw.relations ?? []).flatMap((relation) => {
    if (
      relation === null ||
      relation === undefined ||
      typeof relation.rel !== 'string' ||
      typeof relation.url !== 'string' ||
      relation.url.length === 0
    ) {
      return [];
    }

    const kind = LINK_KIND_BY_REL[relation.rel];
    if (kind === undefined) {
      return [];
    }

    const attributes = relation.attributes as Record<string, unknown> | undefined;
    const comment = typeof attributes?.['comment'] === 'string' ? attributes['comment'] : null;

    return [
      {
        kind,
        rel: relation.rel,
        id: kind === 'hyperlink' ? null : parseWorkItemIdFromRelationUrl(relation.url),
        url: relation.url,
        title: null,
        comment,
      },
    ];
  });
}

export async function withWorkItemLinkTitles(
  client: AzureDevOpsClient,
  links: readonly WorkItemLink[],
): Promise<WorkItemLink[]> {
  const ids = [...new Set(links.flatMap((link) => (link.id === null ? [] : [link.id])))];
  if (ids.length === 0) {
    return [...links];
  }

  const rawById = await getRawWorkItemsWithRelations(client, ids);
  return links.map((link) => {
    if (link.id === null) {
      return link;
    }

    const title = rawById.get(link.id)?.fields?.['System.Title'];
    return {
      ...link,
      title: typeof title === 'string' && title.trim().length > 0 ? title.trim() : null,
    };
  });
}

function getRelatedWorkItemIds(raw: AzureWorkItem, rel: string): readonly number[] {
  return (raw.relations ?? []).flatMap((relation) => {
    if (
      relation === null ||
      relation === undefined ||
      relation.rel !== rel ||
      typeof relation.url !== 'string' ||
      relation.url.length === 0
    ) {
      return [];
    }

    const id = parseWorkItemIdFromRelationUrl(relation.url);
    return id === null ? [] : [id];
  });
}

function getHierarchyChildIds(raw: AzureWorkItem): readonly number[] {
  return getRelatedWorkItemIds(raw, HIERARCHY_FORWARD_REL);
}

function mapImageAttachmentContext(workItemId: number, attachment: WorkItemAttachment): ImageAttachmentContext {
  return {
    attachmentId: attachment.id,
    name: attachment.name,
    resourceUri: `azdo://workitem/${workItemId}/images/${attachment.id}`,
    comment: attachment.comment,
    contentType: attachment.contentType,
    size: attachment.size,
  };
}

function mapWorkItemHierarchyContextEntry(
  workItem: WorkItem,
  depth: number,
  relationToRoot: 'root' | 'descendant',
  parentId: number | null,
): WorkItemHierarchyContextEntry {
  const imageAttachments = workItem.attachments
    .filter((a) => a.isImage)
    .map((a) => mapImageAttachmentContext(workItem.id, a));

  return {
    workItemId: workItem.id,
    depth,
    relationToRoot,
    title: workItem.title,
    type: workItem.type,
    state: workItem.state,
    parentId,
    url: workItem.url,
    description: workItem.description.length > 0 ? workItem.description : null,
    reproSteps: workItem.reproSteps.length > 0 ? workItem.reproSteps : null,
    acceptanceCriteria: workItem.acceptanceCriteria.length > 0 ? workItem.acceptanceCriteria : null,
    missing: {
      description: workItem.description.length === 0,
      acceptanceCriteria: workItem.acceptanceCriteria.length === 0,
      reproSteps: workItem.reproSteps.length === 0,
      imageAttachments: !workItem.attachments.some((a) => a.isImage),
    },
    imageAttachments,
  };
}

type HierarchyQueueEntry = {
  readonly id: number;
  readonly depth: number;
  readonly parentWorkItemId: number;
};

async function collectHierarchyItems(
  client: AzureDevOpsClient,
  rootRaw: AzureWorkItem,
): Promise<{
  readonly items: ReadonlyArray<{ readonly raw: AzureWorkItem; readonly depth: number; readonly directParentId: number | null }>;
  readonly omissions: readonly WorkItemHierarchyContextOmission[];
}> {
  const items: Array<{ raw: AzureWorkItem; depth: number; directParentId: number | null }> = [
    { raw: rootRaw, depth: 0, directParentId: null },
  ];
  const omissions: WorkItemHierarchyContextOmission[] = [];
  const visitedIds = new Set<number>([rootRaw.id!]);

  let queue: HierarchyQueueEntry[] = getHierarchyChildIds(rootRaw).map((id) => ({
    id,
    depth: 1,
    parentWorkItemId: rootRaw.id!,
  }));

  while (queue.length > 0) {
    const pendingById = new Map<number, HierarchyQueueEntry>();
    for (const entry of queue) {
      if (!visitedIds.has(entry.id) && !pendingById.has(entry.id)) {
        pendingById.set(entry.id, entry);
        visitedIds.add(entry.id);
      }
    }
    queue = [];

    if (pendingById.size === 0) continue;

    const idsToFetch = [...pendingById.keys()];
    const fetched = await getRawWorkItemsWithRelations(client, idsToFetch);

    for (const id of idsToFetch) {
      const raw = fetched.get(id);
      const entry = pendingById.get(id)!;

      if (raw === undefined) {
        const resolution = await resolveOmittedRawWorkItem(client, id);
        if (resolution.status !== 'found' || resolution.rawWorkItem === null) {
          const status = resolution.status === 'inaccessible' ? 'inaccessible' : 'not_found';
          omissions.push({
            kind: 'work_item',
            workItemId: id,
            attachmentId: null,
            status,
            message: resolution.message ?? buildLookupIssueMessage(id, status),
          });
        } else {
          const resolvedRaw = resolution.rawWorkItem;
          items.push({ raw: resolvedRaw, depth: entry.depth, directParentId: entry.parentWorkItemId });
          for (const childId of getHierarchyChildIds(resolvedRaw)) {
            if (!visitedIds.has(childId)) {
              queue.push({ id: childId, depth: entry.depth + 1, parentWorkItemId: id });
            }
          }
        }
        continue;
      }

      items.push({ raw, depth: entry.depth, directParentId: entry.parentWorkItemId });
      for (const childId of getHierarchyChildIds(raw)) {
        if (!visitedIds.has(childId)) {
          queue.push({ id: childId, depth: entry.depth + 1, parentWorkItemId: id });
        }
      }
    }
  }

  return { items, omissions };
}

export async function getWorkItemHierarchyContext(
  client: AzureDevOpsClient,
  id: number,
): Promise<WorkItemHierarchyContextResponse> {
  const rootBatch = await getRawWorkItemsWithRelations(client, [id]);

  if (!rootBatch.has(id)) {
    const resolution = await resolveOmittedRawWorkItem(client, id);
    throw new Error(resolution.message ?? buildLookupIssueMessage(id, 'not_found'));
  }

  const rootRaw = rootBatch.get(id)!;
  const { items: hierarchyItems, omissions } = await collectHierarchyItems(client, rootRaw);

  const entries = await Promise.all(
    hierarchyItems.map(async ({ raw, depth, directParentId }) => {
      const workItem = await mapWorkItem(client, raw, client.config.orgUrl);
      const relationToRoot: 'root' | 'descendant' = depth === 0 ? 'root' : 'descendant';
      return mapWorkItemHierarchyContextEntry(workItem, depth, relationToRoot, directParentId);
    }),
  );

  return {
    rootWorkItemId: id,
    includedWorkItemCount: entries.length,
    omittedCount: omissions.length,
    items: entries,
    omissions,
  };
}
