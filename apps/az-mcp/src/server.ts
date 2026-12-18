import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  AzureDevOpsClient,
  CREATE_WORK_ITEM_DEFAULTS,
  PULL_REQUEST_THREAD_STATUS_OPTIONS,
  WORK_ITEM_STATE_OPTIONS,
  WORK_ITEM_TYPE_OPTIONS,
  getWorkItem,
  getWorkItemHierarchyContext,
  listWorkItems,
  queryWorkItems,
} from '@hrms/azure-devops';
import type { AzureDevOpsConfig } from '@hrms/azure-devops';
import { z } from 'zod';
import { buildDraftSpecFromWorkItemPrompt } from './prompts/draft-spec-from-work-item.js';
import { createWorkItemAttachmentResourceHandler } from './resources/work-item-attachment-resource.js';
import { createWorkItemImageResourceHandler } from './resources/work-item-image-resource.js';
import { createAddWorkItemCommentHandler } from './tools/add-work-item-comment.js';
import { createDeleteWorkItemCommentHandler } from './tools/delete-work-item-comment.js';
import { createCreateWorkItemHandler } from './tools/create-work-item.js';
import { createUpdateWorkItemCommentHandler } from './tools/update-work-item-comment.js';
import { createGetPullRequestHandler } from './tools/get-pull-request.js';
import { createGetWorkItemAttachmentHandler } from './tools/get-work-item-attachment.js';
import { createGetWorkItemCommentsHandler } from './tools/get-work-item-comments.js';
import { createGetWorkItemImageHandler } from './tools/get-work-item-image.js';
import { createGetWorkItemPullRequestsHandler } from './tools/get-work-item-pull-requests.js';
import { createGetWorkItemRevisionsHandler } from './tools/get-work-item-revisions.js';
import { createGetWorkItemSpecContextHandler } from './tools/get-work-item-spec-context.js';
import { createGetWorkItemsHandler } from './tools/get-work-items.js';
import { createListIterationsHandler } from './tools/list-iterations.js';
import { createListPullRequestThreadsHandler } from './tools/list-pull-request-threads.js';
import { createListPullRequestsHandler } from './tools/list-pull-requests.js';
import { createCreatePullRequestHandler } from './tools/create-pull-request.js';
import { createCreatePullRequestThreadHandler } from './tools/create-pull-request-thread.js';
import { createReplyPullRequestThreadHandler } from './tools/reply-pull-request-thread.js';
import { createSearchPullRequestsHandler } from './tools/search-pull-requests.js';
import { createSearchWorkItemsHandler } from './tools/search-work-items.js';
import { createUpdatePullRequestReviewersHandler } from './tools/update-pull-request-reviewers.js';
import { createUpdatePullRequestThreadHandler } from './tools/update-pull-request-thread.js';
import { createUpdateWorkItemHandler } from './tools/update-work-item.js';

type RegisteredToolResult = {
  content: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mimeType: string }
    | { type: 'resource'; resource: { uri: string; mimeType: string; blob: string } }
  >;
  isError?: boolean;
};

/**
 * Thin cast that bypasses MCP SDK's ToolCallback<Args> conditional type.
 * That type uses z.objectOutputType<Args, ZodTypeAny> which causes TS2589
 * ("Type instantiation is excessively deep") in strict mode with complex schemas.
 * Runtime behaviour is identical — the SDK validates inputs via the Zod schema.
 */
function registerTool(
  server: McpServer,
  name: string,
  description: string,
  schema: Record<string, z.ZodTypeAny>,
  cb: (args: Record<string, unknown>) => Promise<RegisteredToolResult>,
): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (server.tool as (...a: any[]) => void)(name, description, schema, cb);
}

export function createServer(config: AzureDevOpsConfig): McpServer {
  const client = new AzureDevOpsClient(config);
  const readWorkItemAttachmentResource = createWorkItemAttachmentResourceHandler(client);
  const readWorkItemImageResource = createWorkItemImageResourceHandler(client);

  const server = new McpServer({
    name: 'azure-workitems-mcp',
    version: '1.0.0',
  });

  const getWorkItemPullRequestsHandler = createGetWorkItemPullRequestsHandler(client, {
    elicitInput: (params) =>
      server.server.elicitInput(params as Parameters<typeof server.server.elicitInput>[0]),
  });
  const getWorkItemsHandler = createGetWorkItemsHandler(client);
  const getPullRequestHandler = createGetPullRequestHandler(client);
  const getWorkItemAttachmentHandler = createGetWorkItemAttachmentHandler(client);
  const getWorkItemCommentsHandler = createGetWorkItemCommentsHandler(client);
  const getWorkItemImageHandler = createGetWorkItemImageHandler(client);
  const getWorkItemSpecContextHandler = createGetWorkItemSpecContextHandler(client);
  const getWorkItemRevisionsHandler = createGetWorkItemRevisionsHandler(client);
  const listPullRequestThreadsHandler = createListPullRequestThreadsHandler(client);
  const listPullRequestsHandler = createListPullRequestsHandler(client);
  const createPullRequestThreadHandler = createCreatePullRequestThreadHandler(client);
  const replyPullRequestThreadHandler = createReplyPullRequestThreadHandler(client);
  const updatePullRequestThreadHandler = createUpdatePullRequestThreadHandler(client);
  const createPullRequestHandler = createCreatePullRequestHandler(client);
  const updatePullRequestReviewersHandler = createUpdatePullRequestReviewersHandler(client);
  const searchWorkItemsHandler = createSearchWorkItemsHandler(client, config);
  const createWorkItemHandler = createCreateWorkItemHandler(client, config);
  const updateWorkItemHandler = createUpdateWorkItemHandler(client, config);
  const addWorkItemCommentHandler = createAddWorkItemCommentHandler(client);
  const updateWorkItemCommentHandler = createUpdateWorkItemCommentHandler(client);
  const deleteWorkItemCommentHandler = createDeleteWorkItemCommentHandler(client);
  const listIterationsHandler = createListIterationsHandler(client);
  const searchPullRequestsHandler = createSearchPullRequestsHandler(client);

  registerTool(
    server,
    'az_create_work_item',
    'Create a new Azure DevOps work item and return the investigation packet. Defaults: type Product Backlog Item, assignedTo Hanh Nguyen, area TDG HRMS\\Employee Management, iteration TDG HRMS\\Team Sprinter. Pass a fuller sprint IterationPath when needed. Use parentId to link a Task under a PBI.',
    {
      title: z.string().min(1).describe('Work item title (required)'),
      description: z.string().optional().describe('Description (plain text or HTML)'),
      type: z
        .enum(WORK_ITEM_TYPE_OPTIONS)
        .optional()
        .describe(`Work item type (default: ${CREATE_WORK_ITEM_DEFAULTS.type})`),
      assignedTo: z
        .string()
        .min(1)
        .optional()
        .describe(`Assignee display name (default: ${CREATE_WORK_ITEM_DEFAULTS.assignedTo})`),
      areaPath: z
        .string()
        .min(1)
        .optional()
        .describe(`Area path (default: ${CREATE_WORK_ITEM_DEFAULTS.areaPath})`),
      iterationPath: z
        .string()
        .min(1)
        .optional()
        .describe(
          `Iteration path (default: ${CREATE_WORK_ITEM_DEFAULTS.iterationPath}). Prefer the current sprint path when known.`,
        ),
      tags: z.array(z.string().min(1)).optional().describe('Tags to set on the work item'),
      priority: z
        .number()
        .int()
        .min(1)
        .max(4)
        .optional()
        .describe('Priority 1 (highest) through 4 (lowest)'),
      acceptanceCriteria: z
        .string()
        .optional()
        .describe('Acceptance criteria (plain text or HTML); useful for Product Backlog Items'),
      parentId: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Parent work item ID (Hierarchy-Reverse link)'),
      project: z
        .string()
        .min(1)
        .optional()
        .describe('Azure DevOps project name; defaults to configured project'),
    },
    async (args) =>
      createWorkItemHandler({
        title: args.title as string,
        description: args.description as string | undefined,
        type: args.type as (typeof WORK_ITEM_TYPE_OPTIONS)[number] | undefined,
        assignedTo: args.assignedTo as string | undefined,
        areaPath: args.areaPath as string | undefined,
        iterationPath: args.iterationPath as string | undefined,
        tags: args.tags as string[] | undefined,
        priority: args.priority as number | undefined,
        acceptanceCriteria: args.acceptanceCriteria as string | undefined,
        parentId: args.parentId as number | undefined,
        project: args.project as string | undefined,
      }),
  );

  registerTool(
    server,
    'az_update_work_item',
    'Update fields on an existing work item (state, title, assignee, iteration, tags, priority, description, AC). Returns a receipt { id, title, state, assignedTo, areaPath, iterationPath, url }. Requires at least one field besides id.',
    {
      id: z.number().int().positive().describe('Work item ID'),
      title: z.string().min(1).optional().describe('New title'),
      state: z
        .enum(WORK_ITEM_STATE_OPTIONS)
        .optional()
        .describe(`New state (${WORK_ITEM_STATE_OPTIONS.join(', ')})`),
      assignedTo: z.string().min(1).optional().describe('Assignee display name'),
      areaPath: z.string().min(1).optional().describe('Area path'),
      iterationPath: z.string().min(1).optional().describe('Iteration path'),
      tags: z.array(z.string()).optional().describe('Tags to set (replaces existing tags)'),
      priority: z.number().int().min(1).max(4).optional().describe('Priority 1–4'),
      description: z.string().optional().describe('Description (plain text or HTML)'),
      acceptanceCriteria: z.string().optional().describe('Acceptance criteria (plain text or HTML)'),
      project: z.string().min(1).optional().describe('Project override; defaults to configured project'),
    },
    async (args) =>
      updateWorkItemHandler({
        id: args.id as number,
        title: args.title as string | undefined,
        state: args.state as string | undefined,
        assignedTo: args.assignedTo as string | undefined,
        areaPath: args.areaPath as string | undefined,
        iterationPath: args.iterationPath as string | undefined,
        tags: args.tags as string[] | undefined,
        priority: args.priority as number | undefined,
        description: args.description as string | undefined,
        acceptanceCriteria: args.acceptanceCriteria as string | undefined,
        project: args.project as string | undefined,
      }),
  );

  registerTool(
    server,
    'az_add_work_item_comment',
    'Add a Markdown discussion comment to a work item (ADO renders headings/lists). Returns a receipt { workItemId, commentId, text }. Use after shipping a fix, e.g. "Fixed in PR #N @ sha". Prefer az_update_work_item_comment to edit an existing comment.',
    {
      id: z.number().int().positive().describe('Work item ID'),
      text: z.string().min(1).describe('Comment text (Markdown)'),
    },
    async ({ id, text }) =>
      addWorkItemCommentHandler({
        id: id as number,
        text: text as string,
      }),
  );

  registerTool(
    server,
    'az_update_work_item_comment',
    'Update an existing work item discussion comment as Markdown. Returns a receipt { workItemId, commentId, text }. Use to fix a comment that rendered as plain text, or to revise a previously posted briefing.',
    {
      id: z.number().int().positive().describe('Work item ID'),
      commentId: z.number().int().positive().describe('Comment ID to update'),
      text: z.string().min(1).describe('Replacement comment text (Markdown)'),
    },
    async ({ id, commentId, text }) =>
      updateWorkItemCommentHandler({
        id: id as number,
        commentId: commentId as number,
        text: text as string,
      }),
  );

  registerTool(
    server,
    'az_delete_work_item_comment',
    'Delete a work item discussion comment. Returns a receipt { workItemId, commentId, deleted }. Prefer az_update_work_item_comment when fixing content; delete only when the comment should be removed.',
    {
      id: z.number().int().positive().describe('Work item ID'),
      commentId: z.number().int().positive().describe('Comment ID to delete'),
    },
    async ({ id, commentId }) =>
      deleteWorkItemCommentHandler({
        id: id as number,
        commentId: commentId as number,
      }),
  );

  registerTool(
    server,
    'az_get_work_item',
    'Retrieve one work item as an investigation packet (Markdown description, Repro Steps, parsed acceptance criteria items, coverage, typed links, attachment resource URIs, hints). Use when you have a single ID. Use az_get_work_item_spec_context to draft requirements/AC. Use az_get_work_item_hierarchy_context when the item may have child Tasks. Use az_get_work_items for a comma-separated list.',
    { id: z.number().int().positive().describe('Positive Azure DevOps work item ID') },
    async ({ id }) => {
      const numId = id as number;
      try {
        const item = await getWorkItem(client, numId);
        return { content: [{ type: 'text', text: JSON.stringify(item) }] };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { content: [{ type: 'text', text: message }], isError: true };
      }
    },
  );

  registerTool(
    server,
    'az_get_work_item_hierarchy_context',
    'Retrieve a work item and all its descendants, with Description, Repro Steps, Acceptance Criteria, and image resource URIs. Use when the item is a User Story/Feature/PBI that may have child Tasks that hold AC. For drafting a spec from a PBI, prefer az_get_work_item_spec_context. Do not use for a single Bug with no children — use az_get_work_item.',
    { id: z.number().int().positive().describe('Root work item ID to expand downward') },
    async ({ id }) => {
      const numId = id as number;
      try {
        const response = await getWorkItemHierarchyContext(client, numId);
        return { content: [{ type: 'text', text: JSON.stringify(response) }] };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { content: [{ type: 'text', text: message }], isError: true };
      }
    },
  );

  registerTool(
    server,
    'az_get_work_items',
    'Retrieve multiple work items from a comma-separated list of IDs, preserving input order and reporting per-item issues. Use instead of calling az_get_work_item in a loop.',
    { ids: z.string().min(1).describe('Comma-separated work item IDs, e.g. "101,202,303"') },
    async ({ ids }) => getWorkItemsHandler({ ids: ids as string }),
  );

  registerTool(
    server,
    'az_get_work_item_comments',
    'Retrieve discussion comments for a work item, newest first. Use after az_get_work_item when the description is thin or QA notes may exist. az_get_work_item_spec_context already includes comments.',
    {
      id: z.number().int().positive().describe('Work item ID'),
      top: z.number().int().min(1).max(200).optional().describe('Max comments to return (default 50)'),
    },
    async ({ id, top }) => getWorkItemCommentsHandler({ id: id as number, top: top as number | undefined }),
  );

  registerTool(
    server,
    'az_get_work_item_spec_context',
    'Gather the packet needed to draft requirements and acceptance criteria: root work item (coverage + parsed AC), discussion comments, immediate child summaries, titled related/predecessor/duplicate/tested-by links, and image vs document attachment inventory. Use this to draft requirements/AC. Use az_get_work_item for a cheap single-item packet. Use az_get_work_item_hierarchy_context when descendants may hold AC.',
    {
      id: z.number().int().positive().describe('Root work item ID'),
      commentTop: z
        .number()
        .int()
        .min(1)
        .max(200)
        .optional()
        .describe('Max discussion comments to include (default 50)'),
    },
    async ({ id, commentTop }) =>
      getWorkItemSpecContextHandler({
        id: id as number,
        commentTop: commentTop as number | undefined,
      }),
  );

  registerTool(
    server,
    'az_get_work_item_revisions',
    'Retrieve Description and Acceptance Criteria field revisions (HTML converted to Markdown). Use after az_get_work_item_spec_context when grooming may have changed AC. Unrelated field updates are omitted.',
    {
      id: z.number().int().positive().describe('Work item ID'),
      top: z.number().int().min(1).max(50).optional().describe('Max updates to inspect (default 20, max 50)'),
    },
    async ({ id, top }) => getWorkItemRevisionsHandler({ id: id as number, top: top as number | undefined }),
  );

  registerTool(
    server,
    'az_get_work_item_image',
    'Retrieve one image attachment so the model can see a screenshot. Use when attachments[].isImage is true. Do not fetch non-image attachments.',
    {
      id: z.number().int().positive().describe('Work item ID that owns the attachment'),
      attachmentId: z.string().min(1).describe('Attachment ID from attachments[].id'),
    },
    async ({ id, attachmentId }) =>
      getWorkItemImageHandler({ id: id as number, attachmentId: attachmentId as string }),
  );

  registerTool(
    server,
    'az_get_work_item_attachment',
    'Retrieve one work item attachment of any type (PDF, Office, zip, image, etc.) as an embedded blob resource. Use for non-image attachments, or when you need raw bytes rather than vision image content. Prefer az_get_work_item_image for screenshots the model should see.',
    {
      id: z.number().int().positive().describe('Work item ID that owns the attachment'),
      attachmentId: z.string().min(1).describe('Attachment ID from attachments[].id'),
    },
    async ({ id, attachmentId }) =>
      getWorkItemAttachmentHandler({ id: id as number, attachmentId: attachmentId as string }),
  );

  registerTool(
    server,
    'az_get_pull_request',
    'Retrieve a pull request by numeric ID or HTTPS URL, with paginated truncated unified diffs. Use for code review. Use az_list_pull_request_threads for review comments. Pass includeContents true only when you need both file sides.',
    {
      pullRequest: z
        .union([z.number().int().positive(), z.string().min(1)])
        .describe('Pull request ID or Azure DevOps HTTPS URL'),
      top: z.number().int().min(1).max(100).optional().describe('Changed files to return (default 50, max 100)'),
      skip: z.number().int().min(0).optional().describe('Changed files to skip for pagination'),
      includeContents: z
        .boolean()
        .optional()
        .describe('When true, also return baseContent and currentContent for each file'),
    },
    async ({ pullRequest, top, skip, includeContents }) =>
      getPullRequestHandler({
        pullRequest: pullRequest as string | number,
        top: top as number | undefined,
        skip: skip as number | undefined,
        includeContents: includeContents as boolean | undefined,
      }),
  );

  registerTool(
    server,
    'az_list_pull_request_threads',
    'Retrieve pull request comment threads with file/line anchors. Default status is active. Use az_reply_pull_request_thread and az_update_pull_request_thread to close the review loop after push.',
    {
      pullRequest: z
        .union([z.number().int().positive(), z.string().min(1)])
        .describe('Pull request ID or Azure DevOps HTTPS URL'),
      status: z
        .string()
        .min(1)
        .optional()
        .describe('Thread status filter: active (default), fixed, wontfix, closed, bydesign, pending'),
    },
    async ({ pullRequest, status }) =>
      listPullRequestThreadsHandler({
        pullRequest: pullRequest as string | number,
        status: status as string | undefined,
      }),
  );

  registerTool(
    server,
    'az_list_pull_requests',
    'List pull requests by source/target branch (and optional repository/status). Use after push to find the PR for the current branch, then compare hashes.sourceCommit to local HEAD before reply/resolve. Prefer this over az_search_pull_requests when the need is branch-scoped.',
    {
      sourceRefName: z
        .string()
        .min(1)
        .optional()
        .describe('Source branch (bare name or refs/heads/...)'),
      targetRefName: z
        .string()
        .min(1)
        .optional()
        .describe('Target branch (bare name or refs/heads/...)'),
      repositoryId: z.string().min(1).optional().describe('Repository id or name'),
      status: z
        .string()
        .min(1)
        .optional()
        .describe('PR status: active (default), completed, abandoned, all'),
      top: z.number().int().min(1).max(100).optional().describe('Max results (default 50, max 100)'),
    },
    async ({ sourceRefName, targetRefName, repositoryId, status, top }) =>
      listPullRequestsHandler({
        sourceRefName: sourceRefName as string | undefined,
        targetRefName: targetRefName as string | undefined,
        repositoryId: repositoryId as string | undefined,
        status: status as string | undefined,
        top: top as number | undefined,
      }),
  );

  registerTool(
    server,
    'az_create_pull_request_thread',
    'Create a new pull request review thread. Pass filePath + line for an inline comment on the right (new) file; omit both for a general PR discussion comment. Returns a receipt { pullRequestId, threadId, status, comment, filePath, line, headCommitId }. Use az_list_pull_request_threads to read existing threads; use az_reply_pull_request_thread to reply.',
    {
      pullRequest: z
        .union([z.number().int().positive(), z.string().min(1)])
        .describe('Pull request ID or Azure DevOps HTTPS URL'),
      content: z.string().min(1).describe('Comment body'),
      filePath: z
        .string()
        .min(1)
        .optional()
        .describe('Repo-relative file path for an inline comment (leading slash optional)'),
      line: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('1-based line on the right (new) file; required with filePath'),
      status: z
        .enum(PULL_REQUEST_THREAD_STATUS_OPTIONS)
        .optional()
        .describe('Thread status (default active)'),
    },
    async ({ pullRequest, content, filePath, line, status }) =>
      createPullRequestThreadHandler({
        pullRequest: pullRequest as string | number,
        content: content as string,
        filePath: filePath as string | undefined,
        line: line as number | undefined,
        status: status as (typeof PULL_REQUEST_THREAD_STATUS_OPTIONS)[number] | undefined,
      }),
  );

  registerTool(
    server,
    'az_reply_pull_request_thread',
    'Reply to a pull request review thread. Returns a receipt { pullRequestId, threadId, status, reply, headCommitId }. After push, verify headCommitId matches local HEAD, then call az_update_pull_request_thread with status fixed.',
    {
      pullRequest: z
        .union([z.number().int().positive(), z.string().min(1)])
        .describe('Pull request ID or Azure DevOps HTTPS URL'),
      threadId: z.number().int().positive().describe('Thread id from az_list_pull_request_threads'),
      content: z.string().min(1).describe('Reply text describing what changed'),
    },
    async ({ pullRequest, threadId, content }) =>
      replyPullRequestThreadHandler({
        pullRequest: pullRequest as string | number,
        threadId: threadId as number,
        content: content as string,
      }),
  );

  registerTool(
    server,
    'az_update_pull_request_thread',
    'Update a pull request thread status (fixed, wontfix, bydesign, closed, active, pending). Returns a receipt { pullRequestId, threadId, status, headCommitId }. Only mark fixed after push succeeds and headCommitId matches local HEAD.',
    {
      pullRequest: z
        .union([z.number().int().positive(), z.string().min(1)])
        .describe('Pull request ID or Azure DevOps HTTPS URL'),
      threadId: z.number().int().positive().describe('Thread id from az_list_pull_request_threads'),
      status: z
        .enum(PULL_REQUEST_THREAD_STATUS_OPTIONS)
        .describe('New thread status; use fixed after the fix is pushed'),
    },
    async ({ pullRequest, threadId, status }) =>
      updatePullRequestThreadHandler({
        pullRequest: pullRequest as string | number,
        threadId: threadId as number,
        status: status as (typeof PULL_REQUEST_THREAD_STATUS_OPTIONS)[number],
      }),
  );

  registerTool(
    server,
    'az_create_pull_request',
    'Create a pull request in the configured Azure DevOps project. Returns a receipt { pullRequestId, url, title, sourceBranch, targetBranch, repositoryId, repositoryName, status }. Typical Staging workflow: push the release branch, then call with targetBranch Staging.',
    {
      repository: z
        .string()
        .min(1)
        .describe('Repository name or GUID (e.g. TDG HRMS, TDG HRMS DB)'),
      sourceBranch: z
        .string()
        .min(1)
        .describe('Source branch (bare name or refs/heads/...)'),
      targetBranch: z
        .string()
        .min(1)
        .describe('Target branch (bare name or refs/heads/...). Often Staging for release packs.'),
      title: z.string().min(1).describe('Pull request title'),
      description: z.string().optional().describe('Optional pull request description (Markdown)'),
      workItemIds: z
        .array(z.number().int().positive())
        .optional()
        .describe('Optional work item IDs to link on create'),
    },
    async ({ repository, sourceBranch, targetBranch, title, description, workItemIds }) =>
      createPullRequestHandler({
        repository: repository as string,
        sourceBranch: sourceBranch as string,
        targetBranch: targetBranch as string,
        title: title as string,
        description: description as string | undefined,
        workItemIds: workItemIds as number[] | undefined,
      }),
  );

  registerTool(
    server,
    'az_update_pull_request_reviewers',
    'Add or update pull request reviewers with required vs optional. Resolves displayName/email via identity search when id is omitted. Returns { pullRequestId, reviewers }. Pass id when a name is ambiguous.',
    {
      pullRequest: z
        .union([z.number().int().positive(), z.string().min(1)])
        .describe('Pull request ID or Azure DevOps HTTPS URL'),
      reviewers: z
        .array(
          z.object({
            id: z.string().min(1).optional().describe('Azure DevOps identity GUID when known'),
            displayName: z.string().min(1).optional().describe('Display name for identity search'),
            email: z.string().min(1).optional().describe('Email / unique name for identity search'),
            isRequired: z.boolean().describe('true for required reviewer, false for optional'),
          }),
        )
        .min(1)
        .describe('Reviewers to add or update; each entry needs id, displayName, or email'),
    },
    async ({ pullRequest, reviewers }) =>
      updatePullRequestReviewersHandler({
        pullRequest: pullRequest as string | number,
        reviewers: reviewers as Array<{
          id?: string;
          displayName?: string;
          email?: string;
          isRequired: boolean;
        }>,
      }),
  );

  registerTool(
    server,
    'az_get_work_item_pull_requests',
    'Retrieve pull requests linked to work items and their immediate child Tasks or Issues, then return refinement prompts or the final hash-focused summary. Use when you need merge commits to cherry-pick. Use az_get_pull_request for review diffs.',
    {
      ids: z.string().min(1).describe('Comma-separated work item IDs'),
      authors: z.array(z.string().min(1)).optional().describe('Keep PRs by these author display names'),
      targetBranches: z.array(z.string().min(1)).optional().describe('Keep PRs targeting these branches'),
      statuses: z.array(z.string().min(1)).optional().describe('Keep PRs with these statuses'),
      sortBy: z.enum(['mergedDate', 'pullRequestId']).optional().describe('Sort field for the final list'),
      sortDirection: z.enum(['asc', 'desc']).optional().describe('Sort direction'),
      confirmUnfiltered: z.boolean().optional().describe('Return all linked PRs without a refinement prompt'),
    },
    async ({ ids, authors, targetBranches, statuses, sortBy, sortDirection, confirmUnfiltered }) =>
      getWorkItemPullRequestsHandler({
        ids: ids as string,
        authors: authors as string[] | undefined,
        targetBranches: targetBranches as string[] | undefined,
        statuses: statuses as string[] | undefined,
        sortBy: sortBy as 'mergedDate' | 'pullRequestId' | undefined,
        sortDirection: sortDirection as 'asc' | 'desc' | undefined,
        confirmUnfiltered: confirmUnfiltered as boolean | undefined,
      }),
  );

  registerTool(
    server,
    'az_list_work_items',
    'List work item summaries with optional filters (project, type, state, iteration, top). Prefer az_search_work_items for title/assignee/changedSince. Use az_get_work_item after you pick an ID.',
    {
      project: z.string().min(1).optional().describe('Azure DevOps project name; defaults to configured project'),
      type: z.string().min(1).optional().describe('Work item type, e.g. Bug or User Story'),
      state: z.string().min(1).optional().describe('Work item state, e.g. Active'),
      iteration: z.string().min(1).optional().describe('Iteration path prefix (UNDER match)'),
      top: z.number().int().min(1).max(200).default(50).optional().describe('Max results (default 50, max 200)'),
    },
    async ({ project, type, state, iteration, top }) => {
      try {
        const filter = {
          project: project as string | undefined,
          type: type as string | undefined,
          state: state as string | undefined,
          iteration: iteration as string | undefined,
          top: top as number | undefined,
        };
        const items = await listWorkItems(client, filter, config);
        return { content: [{ type: 'text', text: JSON.stringify(items) }] };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { content: [{ type: 'text', text: message }], isError: true };
      }
    },
  );

  registerTool(
    server,
    'az_search_work_items',
    'Structured work-item search. Use this instead of writing WIQL. Use az_query_work_items only when you already have a WIQL string.',
    {
      project: z.string().min(1).optional().describe('Azure DevOps project name; defaults to configured project'),
      titleContains: z.string().min(1).optional().describe('Substring match on title'),
      assignedTo: z.string().min(1).optional().describe('Assignee display name, or @Me for the current identity'),
      type: z.string().min(1).optional().describe('Work item type'),
      state: z.string().min(1).optional().describe('Work item state'),
      iteration: z.string().min(1).optional().describe('Iteration path prefix (UNDER match)'),
      changedSince: z.string().min(1).optional().describe('ISO date (YYYY-MM-DD) for System.ChangedDate >= '),
      top: z.number().int().min(1).max(200).optional().describe('Max results (default 50, max 200)'),
    },
    async ({ project, titleContains, assignedTo, type, state, iteration, changedSince, top }) =>
      searchWorkItemsHandler({
        project: project as string | undefined,
        titleContains: titleContains as string | undefined,
        assignedTo: assignedTo as string | undefined,
        type: type as string | undefined,
        state: state as string | undefined,
        iteration: iteration as string | undefined,
        changedSince: changedSince as string | undefined,
        top: top as number | undefined,
      }),
  );

  registerTool(
    server,
    'az_query_work_items',
    'Execute a raw WIQL query and return matching work item summaries. Prefer az_search_work_items unless you already have WIQL.',
    {
      wiql: z.string().min(1).describe('Full WIQL query string'),
      top: z.number().int().min(1).max(200).default(50).optional().describe('Max results (default 50, max 200)'),
    },
    async ({ wiql, top }) => {
      const clampedTop = (top as number | undefined) ?? 50;
      try {
        const items = await queryWorkItems(client, wiql as string, clampedTop);
        return { content: [{ type: 'text', text: JSON.stringify(items) }] };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { content: [{ type: 'text', text: message }], isError: true };
      }
    },
  );

  registerTool(
    server,
    'az_list_iterations',
    'List team sprint iterations. Omit timeframe to get the current sprint plus up to 5 recent past sprints (useful defaults for az_create_work_item / search). Pass timeframe current|past|future to filter.',
    {
      timeframe: z
        .enum(['past', 'current', 'future'])
        .optional()
        .describe('Optional timeframe filter; default returns current + recent past'),
      team: z.string().min(1).optional().describe('Team name; defaults to configured team context'),
    },
    async ({ timeframe, team }) =>
      listIterationsHandler({
        timeframe: timeframe as 'past' | 'current' | 'future' | undefined,
        team: team as string | undefined,
      }),
  );

  registerTool(
    server,
    'az_search_pull_requests',
    'Search pull requests by work item ids, author identity ids, statuses, or date range. Prefer az_list_pull_requests when finding the PR for a source branch after push.',
    {
      workItemIds: z.string().min(1).optional().describe('Comma-separated work item IDs'),
      authorIds: z
        .array(z.string().min(1))
        .optional()
        .describe('Creator identity GUIDs'),
      statuses: z
        .array(z.string().min(1))
        .optional()
        .describe('PR statuses: active, completed, abandoned'),
      dateField: z.enum(['opened', 'merged']).optional().describe('Date field for dateFrom/dateTo'),
      dateFrom: z.string().min(1).optional().describe('ISO date YYYY-MM-DD'),
      dateTo: z.string().min(1).optional().describe('ISO date YYYY-MM-DD'),
      titleContains: z.string().min(1).optional().describe('Substring match on linked work item title (work-item path)'),
      skip: z.number().int().min(0).optional().describe('Offset for direct PR paging'),
    },
    async (args) =>
      searchPullRequestsHandler({
        workItemIds: args.workItemIds as string | undefined,
        authorIds: args.authorIds as string[] | undefined,
        statuses: args.statuses as string[] | undefined,
        dateField: args.dateField as 'opened' | 'merged' | undefined,
        dateFrom: args.dateFrom as string | undefined,
        dateTo: args.dateTo as string | undefined,
        titleContains: args.titleContains as string | undefined,
        skip: args.skip as number | undefined,
      }),
  );

  server.prompt(
    'az_draft_spec_from_work_item',
    'Draft a requirements summary and testable acceptance criteria from an Azure DevOps work item. Generation stays in the agent; call az_get_work_item_spec_context first.',
    { id: z.string().min(1).describe('Azure DevOps work item ID') },
    ({ id }: { id: string }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: buildDraftSpecFromWorkItemPrompt(id),
          },
        },
      ],
    }),
  );

  server.resource(
    'work-item',
    new ResourceTemplate('azdo://workitem/{id}', { list: undefined }),
    { description: 'Full Azure DevOps work item with all fields as JSON', mimeType: 'application/json' },
    async (uri, { id }) => {
      const numId = parseInt(String(id), 10);
      if (isNaN(numId) || numId <= 0) {
        throw new Error(`Invalid work item ID in URI: ${uri.href}`);
      }
      const item = await getWorkItem(client, numId);
      return {
        contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(item) }],
      };
    },
  );

  server.resource(
    'work-item-image',
    new ResourceTemplate('azdo://workitem/{id}/images/{attachmentId}', { list: undefined }),
    {
      description: 'Image attachment for an Azure DevOps work item as binary content.',
      mimeType: 'application/octet-stream',
    },
    readWorkItemImageResource,
  );

  server.resource(
    'work-item-attachment',
    new ResourceTemplate('azdo://workitem/{id}/attachments/{attachmentId}', { list: undefined }),
    {
      description: 'Any attachment for an Azure DevOps work item as binary content.',
      mimeType: 'application/octet-stream',
    },
    readWorkItemAttachmentResource,
  );

  return server;
}
