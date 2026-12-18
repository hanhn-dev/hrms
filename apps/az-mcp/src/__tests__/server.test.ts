import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  AzureDevOpsClient: vi.fn().mockImplementation(function MockAzureDevOpsClient(config) {
    return {
      config,
      getAttachmentContent: vi.fn().mockResolvedValue(Buffer.from('image-bytes')),
    };
  }),
  CREATE_WORK_ITEM_DEFAULTS: {
    type: 'Product Backlog Item',
    assignedTo: 'Hanh Nguyen',
    areaPath: 'TDG HRMS\\Employee Management',
    iterationPath: 'TDG HRMS\\Team Sprinter',
  },
  WORK_ITEM_TYPE_OPTIONS: ['Product Backlog Item', 'Bug', 'Task'],
  WORK_ITEM_STATE_OPTIONS: ['New', 'Active', 'Resolved', 'Closed', 'Done'],
  PULL_REQUEST_THREAD_STATUS_OPTIONS: ['active', 'fixed', 'wontfix', 'closed', 'bydesign', 'pending'],
  createWorkItem: vi.fn(),
  updateWorkItem: vi.fn(),
  addWorkItemComment: vi.fn(),
  getPullRequestDetail: vi.fn(),
  getWorkItem: vi.fn(),
  getWorkItemHierarchyContext: vi.fn(),
  getWorkItemPullRequests: vi.fn(),
  getWorkItemsByIds: vi.fn(),
  getWorkItemComments: vi.fn(),
  getWorkItemSpecContext: vi.fn(),
  getWorkItemFieldRevisions: vi.fn(),
  listPullRequestThreads: vi.fn(),
  listPullRequests: vi.fn(),
  replyToPullRequestThread: vi.fn(),
  updatePullRequestThreadStatus: vi.fn(),
  listTeamIterations: vi.fn(),
  emptyPullRequestSearchCriteria: vi.fn(() => ({
    workItemIds: '',
    areaPaths: [],
    types: [],
    states: [],
    iterationPaths: [],
    assignees: [],
    tags: '',
    titleContains: '',
    dateField: 'opened',
    dateFrom: null,
    dateTo: null,
    authorIds: [],
    statuses: [],
  })),
  searchPullRequests: vi.fn(),
  listWorkItems: vi.fn(),
  queryWorkItems: vi.fn(),
  searchWorkItems: vi.fn(),
}));

import {
  createWorkItem,
  getPullRequestDetail,
  getWorkItem,
  getWorkItemHierarchyContext,
  getWorkItemPullRequests,
  getWorkItemsByIds,
} from '@hrms/azure-devops';
import type {
  AzureDevOpsConfig,
  PullRequestDetail,
  PullRequestLookupResponse,
  WorkItem,
  WorkItemBatchResult,
  WorkItemHierarchyContextResponse,
} from '@hrms/azure-devops';
import { createServer } from '../server.js';

const config: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/example',
  project: 'Sample Project',
  token: 'test-pat',
};

const mockWorkItem: WorkItem = {
  id: 135898,
  title: 'Sample work item',
  type: 'Product Backlog Item',
  state: 'Done',
  description: 'Description',
  acceptanceCriteria: 'Acceptance Criteria',
  attachments: [
    {
      id: 'img-1',
      name: 'flow.png',
      url: 'https://dev.azure.com/example/flow.png',
      comment: 'User flow',
      contentType: 'image/png',
      size: 8192,
      isImage: true,
      resourceUri: 'azdo://workitem/135898/images/img-1',
    },
  ],
  tags: [],
  assignedTo: 'Jane Smith',
  iterationPath: 'Project\\Sprint 1',
  areaPath: 'Project',
  parentId: null,
  reproSteps: '',
  priority: null,
  severity: null,
  createdDate: null,
  changedDate: null,
  createdBy: null,
  childIds: [],
  relatedWorkItemIds: [],
  acceptanceCriteriaItems: [],
  inlineImages: [],
  links: [],
  coverage: {
    acceptanceCriteriaEmpty: false,
    acceptanceCriteriaLooksBuriedInDescription: false,
    descriptionThin: false,
    childCount: 0,
    relatedCount: 0,
    imageCount: 1,
    nonImageAttachmentCount: 0,
    acItemCount: 0,
  },
  hints: [],
  url: 'https://dev.azure.com/example/_workitems/edit/135898',
};

const mockBatchResult: WorkItemBatchResult = {
  requestedCount: 2,
  successCount: 2,
  issueCount: 0,
  results: [
    {
      index: 0,
      input: '135898',
      id: 135898,
      status: 'found',
      workItem: mockWorkItem,
      message: null,
    },
    {
      index: 1,
      input: '135899',
      id: 135899,
      status: 'found',
      workItem: { ...mockWorkItem, id: 135899, title: 'Second work item' },
      message: null,
    },
  ],
};

const mockHierarchyContextResponse: WorkItemHierarchyContextResponse = {
  rootWorkItemId: 135898,
  includedWorkItemCount: 1,
  omittedCount: 0,
  items: [
    {
      workItemId: 135898,
      depth: 0,
      relationToRoot: 'root',
      title: 'Sample work item',
      type: 'User Story',
      state: 'Active',
      parentId: null,
      url: 'https://dev.azure.com/example/_workitems/edit/135898',
      description: 'Description text',
      reproSteps: null,
      acceptanceCriteria: '- Done',
      missing: { description: false, acceptanceCriteria: false, reproSteps: true, imageAttachments: true },
      imageAttachments: [],
    },
  ],
  omissions: [],
};

const mockPullRequestLookupResponse: PullRequestLookupResponse = {
  stage: 'complete',
  requestedCount: 1,
  candidateTotal: 1,
  matchingTotal: 1,
  issues: [],
  cherryPick: {
    commitHashes: ['merge-501'],
    command: 'git cherry-pick -m 1 --allow-empty --keep-redundant-commits merge-501',
    skippedPullRequestIds: [],
  },
  facets: null,
  questions: null,
  results: [
    {
      repositoryId: 'repo-a',
      repositoryName: 'HRMS.Web',
      pullRequestId: 501,
      title: 'PR 501',
      author: 'Alice',
      authorId: null,
      status: 'completed',
      sourceBranch: 'refs/heads/feature/login',
      targetBranch: 'refs/heads/main',
      openedDate: null,
      mergedDate: '2026-05-16T11:20:00Z',
      url: 'https://dev.azure.com/example/project/_git/repo-a/pullrequest/501',
      hashes: {
        mergeCommit: 'merge-501',
        sourceCommit: 'source-501',
        targetCommit: 'target-501',
      },
      relatedWorkItemIds: [101, 202],
      requestedWorkItemIds: [101],
      childWorkItemIds: [202],
      affectedByWorkItemIds: [],
    },
  ],
};

const mockPullRequestDetail: PullRequestDetail = {
  pullRequestId: 501,
  title: 'Fix login',
  description: 'Adds null checks',
  status: 'active',
  author: 'Alice',
  createdDate: '2026-07-29T10:00:00.000Z',
  closedDate: null,
  sourceBranch: 'refs/heads/feature/login',
  targetBranch: 'refs/heads/main',
  url: 'https://dev.azure.com/example/Sample%20Project/_git/app/pullrequest/501',
  projectId: 'Sample Project',
  repositoryId: 'repo-guid',
  repositoryName: 'app',
  hashes: {
    mergeCommit: null,
    sourceCommit: 'source-501',
    targetCommit: 'target-501',
  },
  reviewers: [{ displayName: 'Bob', vote: 'approved', isRequired: true }],
  commits: [{ commitId: 'source-501', comment: 'Fix validation', author: 'Alice' }],
  workItemIds: [135898],
  iterationId: 2,
  changes: {
    totalCount: 1,
    returnedCount: 1,
    skip: 0,
    top: 50,
    hasMore: false,
    files: [
      {
        path: '/src/login.ts',
        originalPath: null,
        changeType: 'edit',
        isBinary: false,
        omission: null,
        truncation: null,
        unifiedDiff: '--- a/src/login.ts\n+++ b/src/login.ts\n@@ -1,1 +1,1 @@\n-old\n+new',
        baseContent: null,
        currentContent: null,
        lineDiffBlocks: [],
      },
    ],
  },
};

async function connectClientAndServer() {
  const server = createServer(config);
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  return {
    client,
    server,
    close: async () => {
      await Promise.all([client.close(), server.close()]);
    },
  };
}

describe('createServer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('registers az_get_work_item with an id input schema', async () => {
    const session = await connectClientAndServer();

    try {
      const tools = await session.client.listTools();
      const tool = tools.tools.find(({ name }) => name === 'az_get_work_item');

      expect(tool?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          id: {
            type: 'integer',
            exclusiveMinimum: 0,
          },
        },
        required: ['id'],
      });
    } finally {
      await session.close();
    }
  });

  it('registers az_get_work_items with an ids string input schema', async () => {
    const session = await connectClientAndServer();

    try {
      const tools = await session.client.listTools();
      const singleTool = tools.tools.find(({ name }) => name === 'az_get_work_item');
      const multiTool = tools.tools.find(({ name }) => name === 'az_get_work_items');

      expect(singleTool).toBeDefined();
      expect(multiTool?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          ids: {
            type: 'string',
            minLength: 1,
          },
        },
        required: ['ids'],
      });
    } finally {
      await session.close();
    }
  });

  it('registers az_get_work_item_pull_requests with staged refinement inputs', async () => {
    const session = await connectClientAndServer();

    try {
      const tools = await session.client.listTools();
      const tool = tools.tools.find(({ name }) => name === 'az_get_work_item_pull_requests');

      expect(tool?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          ids: {
            type: 'string',
            minLength: 1,
          },
          authors: {
            type: 'array',
          },
          targetBranches: {
            type: 'array',
          },
          statuses: {
            type: 'array',
          },
          sortBy: {
            type: 'string',
          },
          sortDirection: {
            type: 'string',
          },
          confirmUnfiltered: {
            type: 'boolean',
          },
        },
        required: ['ids'],
      });
    } finally {
      await session.close();
    }
  });

  it('lists the Azure DevOps MCP catalog with az_ names', async () => {
    const session = await connectClientAndServer();

    try {
      const tools = await session.client.listTools();
      const toolNames = tools.tools.map(({ name }) => name);

      expect(toolNames).toEqual(
        expect.arrayContaining([
          'az_create_work_item',
          'az_update_work_item',
          'az_add_work_item_comment',
          'az_update_work_item_comment',
          'az_delete_work_item_comment',
          'az_get_work_item',
          'az_get_work_item_hierarchy_context',
          'az_get_work_items',
          'az_get_work_item_comments',
          'az_get_work_item_image',
          'az_get_work_item_attachment',
          'az_get_pull_request',
          'az_list_pull_request_threads',
          'az_list_pull_requests',
          'az_create_pull_request_thread',
          'az_reply_pull_request_thread',
          'az_update_pull_request_thread',
          'az_create_pull_request',
          'az_update_pull_request_reviewers',
          'az_get_work_item_pull_requests',
          'az_list_work_items',
          'az_search_work_items',
          'az_query_work_items',
          'az_list_iterations',
          'az_search_pull_requests',
          'az_get_work_item_spec_context',
          'az_get_work_item_revisions',
        ]),
      );
    } finally {
      await session.close();
    }
  });

  it('passes the id argument through to getWorkItem', async () => {
    vi.mocked(getWorkItem).mockResolvedValue(mockWorkItem);
    const session = await connectClientAndServer();

    try {
      const result = await session.client.callTool({
        name: 'az_get_work_item',
        arguments: { id: 135898 },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;

      expect(getWorkItem).toHaveBeenCalledWith(expect.anything(), 135898);
      expect(result.isError).toBeFalsy();
      expect(JSON.parse(content[0]!.text)).toMatchObject({ id: 135898 });
    } finally {
      await session.close();
    }
  });

  it('registers az_create_work_item and passes title through to createWorkItem', async () => {
    vi.mocked(createWorkItem).mockResolvedValue({
      ...mockWorkItem,
      id: 9999,
      title: 'New PBI',
      state: 'New',
    });
    const session = await connectClientAndServer();

    try {
      const tools = await session.client.listTools();
      const createTool = tools.tools.find(({ name }) => name === 'az_create_work_item');
      expect(createTool?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          type: {},
          assignedTo: { type: 'string' },
          areaPath: { type: 'string' },
          iterationPath: { type: 'string' },
          parentId: { type: 'integer' },
        },
        required: ['title'],
      });

      const result = await session.client.callTool({
        name: 'az_create_work_item',
        arguments: { title: 'New PBI', description: 'From agent' },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;

      expect(createWorkItem).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ title: 'New PBI', description: 'From agent' }),
        expect.anything(),
      );
      expect(result.isError).toBeFalsy();
      expect(JSON.parse(content[0]!.text)).toMatchObject({ id: 9999, title: 'New PBI' });
    } finally {
      await session.close();
    }
  });

  it('passes the ids argument through to getWorkItemsByIds', async () => {
    vi.mocked(getWorkItemsByIds).mockResolvedValue(mockBatchResult);
    const session = await connectClientAndServer();

    try {
      const result = await session.client.callTool({
        name: 'az_get_work_items',
        arguments: { ids: '135898, 135899' },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;

      expect(getWorkItemsByIds).toHaveBeenCalledWith(expect.anything(), '135898, 135899');
      expect(result.isError).toBeFalsy();
      expect(JSON.parse(content[0]!.text)).toMatchObject({ successCount: 2 });
    } finally {
      await session.close();
    }
  });

  it('registers az_get_pull_request with pullRequest and optional paging inputs', async () => {
    const session = await connectClientAndServer();

    try {
      const tools = await session.client.listTools();
      const tool = tools.tools.find(({ name }) => name === 'az_get_pull_request');

      expect(tool).toBeDefined();
      expect(tool?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          pullRequest: {},
          top: {
            type: 'integer',
          },
          skip: {
            type: 'integer',
          },
          includeContents: {
            type: 'boolean',
          },
        },
        required: ['pullRequest'],
      });
    } finally {
      await session.close();
    }
  });

  it('passes pullRequest arguments through to getPullRequestDetail', async () => {
    vi.mocked(getPullRequestDetail).mockResolvedValue(mockPullRequestDetail);
    const session = await connectClientAndServer();

    try {
      const result = await session.client.callTool({
        name: 'az_get_pull_request',
        arguments: {
          pullRequest: 'https://dev.azure.com/example/Sample%20Project/_git/app/pullrequest/501',
          top: 10,
          skip: 0,
        },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;

      expect(getPullRequestDetail).toHaveBeenCalledWith(expect.anything(), {
        pullRequest: 'https://dev.azure.com/example/Sample%20Project/_git/app/pullrequest/501',
        top: 10,
        skip: 0,
        includeContents: undefined,
      });
      expect(result.isError).toBeFalsy();
      expect(JSON.parse(content[0]!.text)).toMatchObject({ pullRequestId: 501 });
    } finally {
      await session.close();
    }
  });

  it('passes staged lookup arguments through to getWorkItemPullRequests', async () => {
    vi.mocked(getWorkItemPullRequests).mockResolvedValue(mockPullRequestLookupResponse);
    const session = await connectClientAndServer();

    try {
      const result = await session.client.callTool({
        name: 'az_get_work_item_pull_requests',
        arguments: {
          ids: '101,202',
          authors: ['Alice'],
          targetBranches: ['refs/heads/main'],
          statuses: ['completed'],
          sortBy: 'mergedDate',
          sortDirection: 'desc',
          confirmUnfiltered: true,
        },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;

      expect(getWorkItemPullRequests).toHaveBeenCalledWith(expect.anything(), {
        ids: '101,202',
        authors: ['Alice'],
        targetBranches: ['refs/heads/main'],
        statuses: ['completed'],
        sortBy: 'mergedDate',
        sortDirection: 'desc',
        confirmUnfiltered: true,
      });
      expect(result.isError).toBeFalsy();
      expect(JSON.parse(content[0]!.text)).toMatchObject({ candidateTotal: 1 });
    } finally {
      await session.close();
    }
  });

  it('serves image attachments as blob resources', async () => {
    vi.mocked(getWorkItem).mockResolvedValue(mockWorkItem);
    const session = await connectClientAndServer();

    try {
      const result = await session.client.readResource({
        uri: 'azdo://workitem/135898/images/img-1',
      });

      expect(result.contents).toHaveLength(1);
      expect(result.contents[0]).toMatchObject({
        uri: 'azdo://workitem/135898/images/img-1',
        mimeType: 'image/png',
        blob: Buffer.from('image-bytes').toString('base64'),
      });
    } finally {
      await session.close();
    }
  });

  it('serves arbitrary attachments as blob resources', async () => {
    vi.mocked(getWorkItem).mockResolvedValue({
      ...mockWorkItem,
      attachments: [
        {
          id: 'doc-1',
          name: 'notes.pdf',
          url: 'https://dev.azure.com/example/notes.pdf',
          comment: null,
          contentType: 'application/pdf',
          size: 4096,
          isImage: false,
          resourceUri: 'azdo://workitem/135898/attachments/doc-1',
        },
      ],
    });
    const session = await connectClientAndServer();

    try {
      const result = await session.client.readResource({
        uri: 'azdo://workitem/135898/attachments/doc-1',
      });

      expect(result.contents).toHaveLength(1);
      expect(result.contents[0]).toMatchObject({
        uri: 'azdo://workitem/135898/attachments/doc-1',
        mimeType: 'application/pdf',
        blob: Buffer.from('image-bytes').toString('base64'),
      });
    } finally {
      await session.close();
    }
  });

  // T024: az_get_work_item_hierarchy_context is registered with correct schema
  it('registers az_get_work_item_hierarchy_context with an id integer input schema', async () => {
    const session = await connectClientAndServer();

    try {
      const tools = await session.client.listTools();
      const tool = tools.tools.find(({ name }) => name === 'az_get_work_item_hierarchy_context');

      expect(tool).toBeDefined();
      expect(tool?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          id: { type: 'integer' },
        },
        required: expect.arrayContaining(['id']),
      });
    } finally {
      await session.close();
    }
  });

  it('passes id argument through to getWorkItemHierarchyContext and returns serialised response', async () => {
    vi.mocked(getWorkItemHierarchyContext).mockResolvedValue(mockHierarchyContextResponse);
    const session = await connectClientAndServer();

    try {
      const result = await session.client.callTool({
        name: 'az_get_work_item_hierarchy_context',
        arguments: { id: 135898 },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;

      expect(getWorkItemHierarchyContext).toHaveBeenCalledWith(expect.anything(), 135898);
      expect(result.isError).toBeFalsy();
      const parsed = JSON.parse(content[0]!.text) as WorkItemHierarchyContextResponse;
      expect(parsed.rootWorkItemId).toBe(135898);
      expect(parsed.items).toHaveLength(1);
    } finally {
      await session.close();
    }
  });

  it('registers investigation packet tools with expected input schemas', async () => {
    const session = await connectClientAndServer();

    try {
      const tools = await session.client.listTools();
      const comments = tools.tools.find(({ name }) => name === 'az_get_work_item_comments');
      const image = tools.tools.find(({ name }) => name === 'az_get_work_item_image');
      const attachment = tools.tools.find(({ name }) => name === 'az_get_work_item_attachment');
      const threads = tools.tools.find(({ name }) => name === 'az_list_pull_request_threads');
      const search = tools.tools.find(({ name }) => name === 'az_search_work_items');
      const specContext = tools.tools.find(({ name }) => name === 'az_get_work_item_spec_context');
      const revisions = tools.tools.find(({ name }) => name === 'az_get_work_item_revisions');

      expect(comments?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          id: { type: 'integer' },
          top: { type: 'integer' },
        },
        required: expect.arrayContaining(['id']),
      });
      expect(image?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          id: { type: 'integer' },
          attachmentId: { type: 'string' },
        },
        required: expect.arrayContaining(['id', 'attachmentId']),
      });
      expect(attachment?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          id: { type: 'integer' },
          attachmentId: { type: 'string' },
        },
        required: expect.arrayContaining(['id', 'attachmentId']),
      });
      expect(threads?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          pullRequest: {},
          status: { type: 'string' },
        },
        required: expect.arrayContaining(['pullRequest']),
      });
      expect(search?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          titleContains: { type: 'string' },
          assignedTo: { type: 'string' },
          type: { type: 'string' },
          state: { type: 'string' },
        },
      });
      expect(specContext?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          id: { type: 'integer' },
          commentTop: { type: 'integer' },
        },
        required: expect.arrayContaining(['id']),
      });
      expect(revisions?.inputSchema).toMatchObject({
        type: 'object',
        properties: {
          id: { type: 'integer' },
          top: { type: 'integer' },
        },
        required: expect.arrayContaining(['id']),
      });
    } finally {
      await session.close();
    }
  });

  it('registers az_draft_spec_from_work_item prompt', async () => {
    const session = await connectClientAndServer();

    try {
      const prompts = await session.client.listPrompts();
      const prompt = prompts.prompts.find(({ name }) => name === 'az_draft_spec_from_work_item');
      expect(prompt).toBeDefined();
      expect(prompt?.arguments).toEqual(
        expect.arrayContaining([expect.objectContaining({ name: 'id', required: true })]),
      );
    } finally {
      await session.close();
    }
  });
});