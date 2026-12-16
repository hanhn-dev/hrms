import {
  CommentExpandOptions,
  CommentFormat,
  CommentSortOrder,
} from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces.js';
import { getAzureDevOpsErrorMessage, type AzureDevOpsClient } from './client.js';
import { htmlToMarkdown } from './html-to-text.js';
import type {
  AddWorkItemCommentResult,
  DeleteWorkItemCommentResult,
  UpdateWorkItemCommentResult,
  WorkItemComment,
  WorkItemCommentsResponse,
} from './types.js';

const DEFAULT_TOP = 50;
const MAX_TOP = 200;
const COMMENTS_API_VERSION = '7.1-preview.4';

function clampTop(top: number | undefined): number {
  return Math.min(Math.max(top ?? DEFAULT_TOP, 1), MAX_TOP);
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

function mapCommentText(text: string | undefined, renderedText: string | undefined, format: CommentFormat | undefined): string {
  const markdownText = typeof text === 'string' ? text.trim() : '';
  if (format === CommentFormat.Markdown && markdownText.length > 0) {
    return markdownText;
  }

  const html = renderedText ?? text;
  return htmlToMarkdown(html);
}

function requirePositiveId(id: number, label: string): void {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
}

function requireCommentText(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    throw new Error('Comment text is required');
  }
  return trimmed;
}

function commentsBaseUrl(client: AzureDevOpsClient, workItemId: number): string {
  const orgUrl = client.config.orgUrl.replace(/\/$/, '');
  const project = encodeURIComponent(client.config.project);
  return `${orgUrl}/${project}/_apis/wit/workItems/${workItemId}/comments`;
}

type CommentApiResponse = {
  id?: number;
  text?: string;
  renderedText?: string;
  format?: CommentFormat | string | number;
};

function parseCommentFormat(format: CommentApiResponse['format']): CommentFormat | undefined {
  if (format === CommentFormat.Markdown || format === 'markdown' || format === 0) {
    return CommentFormat.Markdown;
  }
  if (format === CommentFormat.Html || format === 'html' || format === 1) {
    return CommentFormat.Html;
  }
  return undefined;
}

function parseCommentReceipt(
  workItemId: number,
  created: CommentApiResponse,
  fallbackText: string,
): AddWorkItemCommentResult {
  if (typeof created.id !== 'number') {
    throw new Error('Azure DevOps comment API did not return a comment id');
  }

  return {
    workItemId,
    commentId: created.id,
    text:
      mapCommentText(created.text, created.renderedText, parseCommentFormat(created.format)) ||
      fallbackText,
  };
}

export async function getWorkItemComments(
  client: AzureDevOpsClient,
  id: number,
  top?: number,
): Promise<WorkItemCommentsResponse> {
  const clampedTop = clampTop(top);
  const witApi = await client.getWorkItemTrackingApi();

  try {
    const result = await witApi.getComments(
      client.config.project,
      id,
      clampedTop,
      undefined,
      false,
      CommentExpandOptions.RenderedText,
      CommentSortOrder.Desc,
    );

    const comments: WorkItemComment[] = (result.comments ?? [])
      .filter((comment) => comment !== null && comment !== undefined && comment.isDeleted !== true)
      .flatMap((comment) => {
        if (typeof comment.id !== 'number') {
          return [];
        }

        return [
          {
            id: comment.id,
            author: comment.createdBy?.displayName ?? null,
            createdDate: toIsoDate(comment.createdDate),
            text: mapCommentText(comment.text, comment.renderedText, comment.format),
          },
        ];
      });

    const continuationToken =
      typeof result.continuationToken === 'string' && result.continuationToken.trim().length > 0
        ? result.continuationToken
        : null;
    const nextPage = typeof result.nextPage === 'string' && result.nextPage.trim().length > 0 ? result.nextPage : null;

    return {
      workItemId: id,
      totalCount: result.totalCount ?? comments.length,
      hasMore: continuationToken !== null || nextPage !== null,
      comments,
    };
  } catch (error) {
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}

/**
 * Adds a discussion comment as Markdown so ADO renders headings/lists.
 * Uses the format-aware Comments API (`?format=markdown`).
 */
export async function addWorkItemComment(
  client: AzureDevOpsClient,
  id: number,
  text: string,
): Promise<AddWorkItemCommentResult> {
  requirePositiveId(id, 'Work item id');
  const trimmed = requireCommentText(text);

  try {
    const url = `${commentsBaseUrl(client, id)}?format=markdown&api-version=${COMMENTS_API_VERSION}`;
    const created = (await client.postJson(url, { text: trimmed })) as CommentApiResponse;
    return parseCommentReceipt(id, created, trimmed);
  } catch (error) {
    if (error instanceof Error && error.message.includes('did not return a comment id')) {
      throw error;
    }
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}

/**
 * Updates a work item comment as Markdown (format-aware PATCH).
 * Use this to fix a comment that was posted without `format=markdown`.
 */
export async function updateWorkItemComment(
  client: AzureDevOpsClient,
  workItemId: number,
  commentId: number,
  text: string,
): Promise<UpdateWorkItemCommentResult> {
  requirePositiveId(workItemId, 'Work item id');
  requirePositiveId(commentId, 'Comment id');
  const trimmed = requireCommentText(text);

  try {
    const url = `${commentsBaseUrl(client, workItemId)}/${commentId}?format=markdown&api-version=${COMMENTS_API_VERSION}`;
    const updated = (await client.patchJson(url, { text: trimmed })) as CommentApiResponse;
    return parseCommentReceipt(workItemId, updated, trimmed);
  } catch (error) {
    if (error instanceof Error && error.message.includes('did not return a comment id')) {
      throw error;
    }
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}

/**
 * Soft-deletes a work item discussion comment.
 */
export async function deleteWorkItemComment(
  client: AzureDevOpsClient,
  workItemId: number,
  commentId: number,
): Promise<DeleteWorkItemCommentResult> {
  requirePositiveId(workItemId, 'Work item id');
  requirePositiveId(commentId, 'Comment id');

  try {
    const url = `${commentsBaseUrl(client, workItemId)}/${commentId}?api-version=${COMMENTS_API_VERSION}`;
    await client.deleteJson(url);
    return { workItemId, commentId, deleted: true };
  } catch (error) {
    throw new Error(`Azure DevOps API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}
