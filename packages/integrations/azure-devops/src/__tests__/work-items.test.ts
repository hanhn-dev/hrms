import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WorkItemErrorPolicy,
  WorkItemExpand,
} from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces.js';
import type { AzureDevOpsClient } from '../client.js';
import type { AzureDevOpsConfig, ListWorkItemsFilter } from '../types.js';
import { CREATE_WORK_ITEM_DEFAULTS } from '../types.js';
import {
  buildClosedOnQaWorkItemsWiql,
  buildSearchWorkItemsWiql,
  CLOSED_ON_QA_STATUS,
  createWorkItem,
  getWorkItem,
  getWorkItemHierarchyContext,
  getWorkItemScheduleDates,
  getWorkItemsByIds,
  listClosedOnQaWorkItemIds,
  listWorkItems,
  parseWorkItemIdsInput,
  queryWorkItems,
  searchWorkItems,
  textToWorkItemHtml,
  updateWorkItem,
  WORK_ITEM_TDG_STATUS_FIELD,
} from '../work-items.js';

const mockConfig: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/myorg',
  project: 'MyProject',
  token: 'token',
};

const mockWitApi = {
  getWorkItem: vi.fn(),
  getWorkItemsBatch: vi.fn(),
  queryByWiql: vi.fn(),
  getWorkItems: vi.fn(),
  createWorkItem: vi.fn(),
  updateWorkItem: vi.fn(),
};

const mockClient = {
  config: mockConfig,
  getWorkItemTrackingApi: vi.fn().mockResolvedValue(mockWitApi),
  getAttachmentMetadata: vi.fn(),
} as unknown as AzureDevOpsClient;

const rawWorkItem = {
  id: 1234,
  fields: {
    'System.Title': 'Test Story',
    'System.Description':
      '<p>Migrate the username-changed email into React My Details after a successful personal update.</p>',
    'Microsoft.VSTS.Common.AcceptanceCriteria': '<ul><li>AC 1</li><li>AC 2</li></ul>',
    'System.State': 'Active',
    'System.WorkItemType': 'User Story',
    'System.Tags': 'auth; ux',
    'System.AssignedTo': { displayName: 'Jane Smith' },
    'System.IterationPath': 'MyProject\\Sprint 1',
    'System.AreaPath': 'MyProject',
    'System.Parent': 1100,
    'Microsoft.VSTS.Scheduling.Effort': 8,
    'Microsoft.VSTS.Common.Priority': 2,
    'Microsoft.VSTS.Common.Severity': '2 - High',
    'System.CreatedDate': '2026-01-02T03:04:05Z',
    'System.ChangedDate': '2026-08-01T12:00:00Z',
    'System.CreatedBy': { displayName: 'Pat Lee' },
    'Microsoft.VSTS.TCM.ReproSteps': '',
  },
  relations: [
    {
      rel: 'AttachedFile',
      url: 'https://dev.azure.com/myorg/_apis/wit/attachments/image-1?fileName=mockup.png',
      attributes: { name: 'mockup.png', comment: 'Annotated flow' },
    },
    {
      rel: 'AttachedFile',
      url: 'https://dev.azure.com/myorg/_apis/wit/attachments/doc-1?fileName=notes.pdf',
      attributes: { name: 'notes.pdf' },
    },
    {
      rel: 'System.LinkTypes.Hierarchy-Reverse',
      url: 'https://dev.azure.com/myorg/_apis/wit/workItems/1100',
    },
    {
      rel: 'System.LinkTypes.Hierarchy-Forward',
      url: 'https://dev.azure.com/myorg/_apis/wit/workItems/2001',
    },
    {
      rel: 'System.LinkTypes.Related',
      url: 'https://dev.azure.com/myorg/_apis/wit/workItems/3001',
    },
  ],
};

describe('getWorkItem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWitApi.getWorkItem.mockResolvedValue(rawWorkItem);
    vi.mocked(mockClient.getAttachmentMetadata).mockResolvedValue({
      contentType: 'image/png',
      size: 2048,
    });
  });

  it('returns mapped WorkItem with Markdown description', async () => {
    const result = await getWorkItem(mockClient, 1234);
    expect(result.id).toBe(1234);
    expect(result.title).toBe('Test Story');
    expect(result.description).toBe(
      'Migrate the username-changed email into React My Details after a successful personal update.',
    );
    expect(result.state).toBe('Active');
    expect(result.type).toBe('User Story');
    expect(result.assignedTo).toBe('Jane Smith');
    expect(result.parentId).toBe(1100);
    expect(result.effort).toBe(8);
    expect(result.url).toBe('https://dev.azure.com/myorg/_workitems/edit/1234');
    expect(result.reproSteps).toBe('');
    expect(result.priority).toBe(2);
    expect(result.severity).toBe('2 - High');
    expect(result.createdDate).toBe('2026-01-02T03:04:05Z');
    expect(result.changedDate).toBe('2026-08-01T12:00:00Z');
    expect(result.createdBy).toBe('Pat Lee');
    expect(result.childIds).toEqual([2001]);
    expect(result.relatedWorkItemIds).toEqual([3001]);
    expect(result.links).toEqual([
      {
        kind: 'related',
        rel: 'System.LinkTypes.Related',
        id: 3001,
        url: 'https://dev.azure.com/myorg/_apis/wit/workItems/3001',
        title: null,
        comment: null,
      },
    ]);
    expect(result.coverage).toEqual({
      acceptanceCriteriaEmpty: false,
      acceptanceCriteriaLooksBuriedInDescription: false,
      descriptionThin: false,
      childCount: 1,
      relatedCount: 1,
      imageCount: 1,
      nonImageAttachmentCount: 1,
      acItemCount: 2,
    });
    expect(result.hints).toEqual([
      'Call az_get_work_item_image with id=1234 and attachmentId=image-1',
      'Call az_get_work_item_attachment with id=1234 and attachmentId=doc-1',
      'Call az_get_work_item_hierarchy_context with id=1234',
      'Related work items: 3001; fetch with az_get_work_items',
      'Parent work item is 1100',
    ]);
  });

  it('keeps Description and Repro Steps as independent fields', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: {
        ...rawWorkItem.fields,
        'System.WorkItemType': 'Bug',
        'System.Description': '<p>Overview</p>',
        'Microsoft.VSTS.TCM.ReproSteps': '<p>Steps to reproduce text</p>',
      },
    });
    const result = await getWorkItem(mockClient, 1234);
    expect(result.description).toBe('Overview');
    expect(result.reproSteps).toBe('Steps to reproduce text');
  });

  it('returns empty description and populated reproSteps when only Repro Steps are set', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: {
        ...rawWorkItem.fields,
        'System.WorkItemType': 'Bug',
        'System.Description': '',
        'Microsoft.VSTS.TCM.ReproSteps': '<p>Steps to reproduce text</p>',
      },
    });
    const result = await getWorkItem(mockClient, 1234);
    expect(result.description).toBe('');
    expect(result.reproSteps).toBe('Steps to reproduce text');
  });

  it('maps Item Description onto description when System.Description is empty', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: {
        ...rawWorkItem.fields,
        'System.WorkItemType': 'Bug',
        'System.Description': '',
        'Microsoft.VSTS.TCM.ItemDescription': '<p><strong>Domain:</strong> staging</p>',
        'Microsoft.VSTS.TCM.ReproSteps': '',
      },
    });
    const result = await getWorkItem(mockClient, 1234);
    expect(result.description).toBe('**Domain:** staging');
  });

  it('requests relation expansion and maps attached files with image flags', async () => {
    const result = await getWorkItem(mockClient, 1234);

    expect(mockWitApi.getWorkItem).toHaveBeenCalledWith(
      1234,
      undefined,
      undefined,
      WorkItemExpand.Relations,
    );
    expect(result.attachments).toEqual([
      {
        id: 'image-1',
        name: 'mockup.png',
        url: 'https://dev.azure.com/myorg/_apis/wit/attachments/image-1?fileName=mockup.png',
        comment: 'Annotated flow',
        contentType: 'image/png',
        size: 2048,
        isImage: true,
        resourceUri: 'azdo://workitem/1234/images/image-1',
      },
      {
        id: 'doc-1',
        name: 'notes.pdf',
        url: 'https://dev.azure.com/myorg/_apis/wit/attachments/doc-1?fileName=notes.pdf',
        comment: null,
        contentType: 'image/png',
        size: 2048,
        isImage: false,
        resourceUri: 'azdo://workitem/1234/attachments/doc-1',
      },
    ]);
    expect(mockClient.getAttachmentMetadata).toHaveBeenCalledTimes(2);
  });

  it('converts Acceptance Criteria HTML to Markdown bullets', async () => {
    const result = await getWorkItem(mockClient, 1234);
    expect(result.acceptanceCriteria).toMatch(/^- +AC 1$/m);
    expect(result.acceptanceCriteria).toMatch(/^- +AC 2$/m);
    expect(result.acceptanceCriteriaItems).toEqual([
      { id: 'AC-1', text: 'AC 1', source: 'field', observable: true },
      { id: 'AC-2', text: 'AC 2', source: 'field', observable: true },
    ]);
  });

  it('extracts inline images from Description HTML', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: {
        ...rawWorkItem.fields,
        'System.Description':
          '<p>See flow</p><img src="https://example.com/flow.png" alt="User flow">',
      },
    });

    const result = await getWorkItem(mockClient, 1234);

    expect(result.inlineImages).toEqual([{ alt: 'User flow', src: 'https://example.com/flow.png' }]);
  });

  it('maps predecessor, duplicate, tested-by, and hyperlink relations', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      relations: [
        {
          rel: 'System.LinkTypes.Dependency-Reverse',
          url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4001',
        },
        {
          rel: 'System.LinkTypes.Dependency-Forward',
          url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4004',
        },
        {
          rel: 'System.LinkTypes.Duplicate-Forward',
          url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4002',
        },
        {
          rel: 'System.LinkTypes.Duplicate-Reverse',
          url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4005',
        },
        {
          rel: 'Microsoft.VSTS.Common.TestedBy-Forward',
          url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4003',
        },
        {
          rel: 'Microsoft.VSTS.Common.TestedBy-Reverse',
          url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4006',
        },
        {
          rel: 'Hyperlink',
          url: 'https://wiki.example/spec',
          attributes: { comment: 'Design notes' },
        },
      ],
    });

    const result = await getWorkItem(mockClient, 1234);

    expect(result.links).toEqual([
      {
        kind: 'predecessor',
        rel: 'System.LinkTypes.Dependency-Reverse',
        id: 4001,
        url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4001',
        title: null,
        comment: null,
      },
      {
        kind: 'successor',
        rel: 'System.LinkTypes.Dependency-Forward',
        id: 4004,
        url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4004',
        title: null,
        comment: null,
      },
      {
        kind: 'duplicate',
        rel: 'System.LinkTypes.Duplicate-Forward',
        id: 4002,
        url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4002',
        title: null,
        comment: null,
      },
      {
        kind: 'duplicateOf',
        rel: 'System.LinkTypes.Duplicate-Reverse',
        id: 4005,
        url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4005',
        title: null,
        comment: null,
      },
      {
        kind: 'testedBy',
        rel: 'Microsoft.VSTS.Common.TestedBy-Forward',
        id: 4003,
        url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4003',
        title: null,
        comment: null,
      },
      {
        kind: 'tests',
        rel: 'Microsoft.VSTS.Common.TestedBy-Reverse',
        id: 4006,
        url: 'https://dev.azure.com/myorg/_apis/wit/workItems/4006',
        title: null,
        comment: null,
      },
      {
        kind: 'hyperlink',
        rel: 'Hyperlink',
        id: null,
        url: 'https://wiki.example/spec',
        title: null,
        comment: 'Design notes',
      },
    ]);
  });

  it('hints comments when AC is empty or the description is thin', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: {
        ...rawWorkItem.fields,
        'Microsoft.VSTS.Common.AcceptanceCriteria': '',
        'System.Description': '<p>TBD</p>',
      },
      relations: [],
    });

    const result = await getWorkItem(mockClient, 1234);

    expect(result.coverage.acceptanceCriteriaEmpty).toBe(true);
    expect(result.coverage.descriptionThin).toBe(true);
    expect(result.hints).toContain('Call az_get_work_item_comments with id=1234; AC/description is thin');
  });

  it('hints when acceptance criteria appear buried in the description', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: {
        ...rawWorkItem.fields,
        'Microsoft.VSTS.Common.AcceptanceCriteria': '',
        'System.Description':
          '<p>Acceptance Criteria</p><p>Given a user When they save Then a toast appears</p>',
      },
      relations: [],
    });

    const result = await getWorkItem(mockClient, 1234);

    expect(result.coverage.acceptanceCriteriaLooksBuriedInDescription).toBe(true);
    expect(result.hints).toContain('Acceptance criteria appear to be buried in the description field');
  });

  it('splits tags on semicolon and trims whitespace', async () => {
    const result = await getWorkItem(mockClient, 1234);
    expect(result.tags).toEqual(['auth', 'ux']);
  });

  it('rejects with "Work item {id} not found" when API returns null', async () => {
    mockWitApi.getWorkItem.mockResolvedValue(null);
    await expect(getWorkItem(mockClient, 9999)).rejects.toThrow('Work item 9999 not found');
  });

  it('wraps API errors with a descriptive message', async () => {
    mockWitApi.getWorkItem.mockRejectedValue(new Error('Connection refused'));
    await expect(getWorkItem(mockClient, 1234)).rejects.toThrow('Azure DevOps API error');
  });

  it('wraps non-Error API errors as string', async () => {
    mockWitApi.getWorkItem.mockRejectedValue('string error');
    await expect(getWorkItem(mockClient, 1234)).rejects.toThrow('Azure DevOps API error: string error');
  });

  it('returns empty tags array when tags field is empty', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: { ...rawWorkItem.fields, 'System.Tags': '' },
    });
    const result = await getWorkItem(mockClient, 1234);
    expect(result.tags).toEqual([]);
  });

  it('returns null assignedTo when field is not set', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: { ...rawWorkItem.fields, 'System.AssignedTo': null },
    });
    const result = await getWorkItem(mockClient, 1234);
    expect(result.assignedTo).toBeNull();
  });

  it('falls back to Hierarchy-Reverse when System.Parent is missing', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: { ...rawWorkItem.fields, 'System.Parent': null },
    });
    const result = await getWorkItem(mockClient, 1234);
    expect(result.parentId).toBe(1100);
  });

  it('returns null parentId when parent field and hierarchy reverse are absent', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: { ...rawWorkItem.fields, 'System.Parent': null },
      relations: [],
    });
    const result = await getWorkItem(mockClient, 1234);
    expect(result.parentId).toBeNull();
  });

  it('returns empty strings for undefined optional fields', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      id: 42,
      fields: { 'System.Title': 'Minimal' },
    });
    const result = await getWorkItem(mockClient, 42);
    expect(result.iterationPath).toBe('');
    expect(result.areaPath).toBe('');
    expect(result.type).toBe('');
    expect(result.state).toBe('');
  });

  it('returns empty attachments when the work item has no attached files', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      relations: undefined,
    });

    const result = await getWorkItem(mockClient, 1234);

    expect(result.attachments).toEqual([]);
    expect(mockClient.getAttachmentMetadata).not.toHaveBeenCalled();
  });

  it('uses the fileName query parameter when attachment name metadata is missing', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      relations: [
        {
          rel: 'AttachedFile',
          url: 'https://dev.azure.com/myorg/_apis/wit/attachments/7f80f78f-5d2c-4a44-b8f0-6bc2087f9e31?fileName=diagram%20v2.png',
          attributes: { comment: 'Latest screen flow' },
        },
      ],
    });

    const result = await getWorkItem(mockClient, 1234);

    expect(result.attachments).toEqual([
      {
        id: '7f80f78f-5d2c-4a44-b8f0-6bc2087f9e31',
        name: 'diagram v2.png',
        url: 'https://dev.azure.com/myorg/_apis/wit/attachments/7f80f78f-5d2c-4a44-b8f0-6bc2087f9e31?fileName=diagram%20v2.png',
        comment: 'Latest screen flow',
        contentType: 'image/png',
        size: 2048,
        isImage: true,
        resourceUri: 'azdo://workitem/1234/images/7f80f78f-5d2c-4a44-b8f0-6bc2087f9e31',
      },
    ]);
  });

  it('prefers Azure-provided attachment content metadata when relation attributes include it', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      relations: [
        {
          rel: 'AttachedFile',
          url: 'https://dev.azure.com/myorg/_apis/wit/attachments/doc-2?fileName=brief.pdf',
          attributes: {
            name: 'brief.pdf',
            contentType: 'application/pdf',
            resourceSize: '4096',
          },
        },
      ],
    });

    const result = await getWorkItem(mockClient, 1234);

    expect(result.attachments).toEqual([
      {
        id: 'doc-2',
        name: 'brief.pdf',
        url: 'https://dev.azure.com/myorg/_apis/wit/attachments/doc-2?fileName=brief.pdf',
        comment: null,
        contentType: 'application/pdf',
        size: 4096,
        isImage: false,
        resourceUri: 'azdo://workitem/1234/attachments/doc-2',
      },
    ]);
    expect(mockClient.getAttachmentMetadata).not.toHaveBeenCalled();
  });

  it('uses Azure-provided attachment IDs when relation attributes include them', async () => {
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      relations: [
        {
          rel: 'AttachedFile',
          url: 'https://dev.azure.com/myorg/_apis/wit/attachments/generated-id?fileName=wireframe.png',
          attributes: {
            id: 'attachment-guid',
            name: 'wireframe.png',
          },
        },
      ],
    });

    const result = await getWorkItem(mockClient, 1234);

    expect(result.attachments[0]?.id).toBe('attachment-guid');
  });
});

describe('parseWorkItemIdsInput', () => {
  it('trims whitespace and deduplicates valid transport IDs', () => {
    const result = parseWorkItemIdsInput('1, 2,2, 3');

    expect(result.entries.map((entry) => entry.normalizedValue)).toEqual(['1', '2', '2', '3']);
    expect(result.entries.map((entry) => entry.parsedId)).toEqual([1, 2, 2, 3]);
    expect(result.validUniqueIds).toEqual([1, 2, 3]);
  });

  it('throws for empty input', () => {
    expect(() => parseWorkItemIdsInput('   ')).toThrow('Provide at least one work item ID');
  });

  it('throws when the request exceeds the 25 ID limit', () => {
    const tooManyIds = Array.from({ length: 26 }, (_, index) => String(index + 1)).join(',');

    expect(() => parseWorkItemIdsInput(tooManyIds)).toThrow(
      'A maximum of 25 work item IDs is supported per request',
    );
  });
});

describe('getWorkItemsByIds', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mockClient.getAttachmentMetadata).mockResolvedValue({
      contentType: 'image/png',
      size: 2048,
    });
  });

  it('returns ordered work items from one Azure DevOps batch request', async () => {
    mockWitApi.getWorkItemsBatch.mockResolvedValue([
      { ...rawWorkItem, id: 4, fields: { ...rawWorkItem.fields, 'System.Title': 'Story 4' } },
      { ...rawWorkItem, id: 2, fields: { ...rawWorkItem.fields, 'System.Title': 'Story 2' } },
      { ...rawWorkItem, id: 1, fields: { ...rawWorkItem.fields, 'System.Title': 'Story 1' } },
      { ...rawWorkItem, id: 3, fields: { ...rawWorkItem.fields, 'System.Title': 'Story 3' } },
    ]);

    const result = await getWorkItemsByIds(mockClient, '1,2, 3,4');

    expect(mockWitApi.getWorkItemsBatch).toHaveBeenCalledWith({
      ids: [1, 2, 3, 4],
      $expand: WorkItemExpand.Relations,
      errorPolicy: WorkItemErrorPolicy.Omit,
    });
    expect(mockWitApi.getWorkItem).not.toHaveBeenCalled();
    expect(result.successCount).toBe(4);
    expect(result.issueCount).toBe(0);
    expect(result.results.map((entry) => entry.workItem?.id ?? entry.id)).toEqual([1, 2, 3, 4]);
  });

  it('fetches duplicate IDs once but returns them in the original order', async () => {
    mockWitApi.getWorkItemsBatch.mockResolvedValue([
      { ...rawWorkItem, id: 2, fields: { ...rawWorkItem.fields, 'System.Title': 'Story 2' } },
      { ...rawWorkItem, id: 1, fields: { ...rawWorkItem.fields, 'System.Title': 'Story 1' } },
    ]);

    const result = await getWorkItemsByIds(mockClient, '2,1,2');
    const passedIds = (mockWitApi.getWorkItemsBatch.mock.calls[0]?.[0] as { ids: number[] }).ids;

    expect(passedIds).toEqual([2, 1]);
    expect(result.results.map((entry) => entry.workItem?.id ?? entry.id)).toEqual([2, 1, 2]);
  });

  it('returns invalid entries without calling Azure when there are no usable IDs', async () => {
    const result = await getWorkItemsByIds(mockClient, 'abc, ');

    expect(mockWitApi.getWorkItemsBatch).not.toHaveBeenCalled();
    expect(result.successCount).toBe(0);
    expect(result.issueCount).toBe(2);
    expect(result.results.map((entry) => entry.status)).toEqual(['invalid', 'invalid']);
    expect(result.results[1]?.message).toContain('<empty>');
  });

  it('classifies omitted IDs as not_found and inaccessible while preserving valid results', async () => {
    mockWitApi.getWorkItemsBatch.mockResolvedValue([
      { ...rawWorkItem, id: 1, fields: { ...rawWorkItem.fields, 'System.Title': 'Story 1' } },
      { ...rawWorkItem, id: 3, fields: { ...rawWorkItem.fields, 'System.Title': 'Story 3' } },
    ]);
    mockWitApi.getWorkItem
      .mockRejectedValueOnce(new Error('TF401232: Work item 9999 does not exist'))
      .mockRejectedValueOnce(new Error('Access denied to work item 7'));

    const result = await getWorkItemsByIds(mockClient, '1,9999,7,3');

    expect(mockWitApi.getWorkItem).toHaveBeenCalledTimes(2);
    expect(mockWitApi.getWorkItem).toHaveBeenCalledWith(9999, undefined, undefined, WorkItemExpand.Relations);
    expect(mockWitApi.getWorkItem).toHaveBeenCalledWith(7, undefined, undefined, WorkItemExpand.Relations);
    expect(result.results.map((entry) => entry.status)).toEqual(['found', 'not_found', 'inaccessible', 'found']);
    expect(result.results[1]?.message).toBe('Work item 9999 not found');
    expect(result.results[2]?.message).toBe('Work item 7 is inaccessible with current credentials');
  });

  it('supports 25 valid IDs in a single batch request', async () => {
    const ids = Array.from({ length: 25 }, (_, index) => index + 1);
    mockWitApi.getWorkItemsBatch.mockResolvedValue(
      ids.map((id) => ({
        ...rawWorkItem,
        id,
        fields: { ...rawWorkItem.fields, 'System.Title': `Story ${id}` },
        relations: undefined,
      })),
    );

    const result = await getWorkItemsByIds(mockClient, ids.join(','));
    const passedIds = (mockWitApi.getWorkItemsBatch.mock.calls[0]?.[0] as { ids: number[] }).ids;

    expect(passedIds).toEqual(ids);
    expect(result.successCount).toBe(25);
    expect(result.issueCount).toBe(0);
    expect(mockWitApi.getWorkItem).not.toHaveBeenCalled();
  });
});

describe('listWorkItems', () => {
  const rawSummaryItems = [
    {
      id: 1,
      fields: {
        'System.Title': 'Story A',
        'System.WorkItemType': 'User Story',
        'System.State': 'Active',
        'System.AssignedTo': { displayName: 'Jane Smith' },
        'System.Tags': 'auth',
        'System.ChangedDate': '2026-08-01T00:00:00Z',
        'System.IterationPath': 'MyProject\\Sprint 1',
        'System.Parent': 10,
        'System.Description': '<p>Story A description that is long enough not to be thin.</p>',
        'Microsoft.VSTS.Common.AcceptanceCriteria': '<ul><li>AC 1</li></ul>',
      },
    },
    {
      id: 2,
      fields: {
        'System.Title': 'Story B',
        'System.WorkItemType': 'Bug',
        'System.State': 'New',
      },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockWitApi.queryByWiql.mockResolvedValue({ workItems: [{ id: 1 }, { id: 2 }] });
    mockWitApi.getWorkItemsBatch.mockResolvedValue(rawSummaryItems);
  });

  it('returns WorkItemSummary[] for a filtered query', async () => {
    const filter: ListWorkItemsFilter = { type: 'User Story', state: 'Active' };
    const result = await listWorkItems(mockClient, filter, mockConfig);
    expect(result).toHaveLength(2);
    expect(result[0]!.id).toBe(1);
    expect(result[0]!.title).toBe('Story A');
    expect(result[0]!.assignedTo).toBe('Jane Smith');
    expect(result[0]!.tags).toEqual(['auth']);
    expect(result[0]!.changedDate).toBe('2026-08-01T00:00:00Z');
    expect(result[0]!.iterationPath).toBe('MyProject\\Sprint 1');
    expect(result[0]!.parentId).toBe(10);
    expect(result[0]!.hasDescription).toBe(true);
    expect(result[0]!.hasAcceptanceCriteria).toBe(true);
    expect(result[1]!.hasDescription).toBe(false);
    expect(result[1]!.hasAcceptanceCriteria).toBe(false);
  });

  it('derives parentId from Hierarchy-Reverse when System.Parent is absent', async () => {
    mockWitApi.queryByWiql.mockResolvedValue({ workItems: [{ id: 3 }] });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([
      {
        id: 3,
        fields: {
          'System.Title': 'Child bug',
          'System.WorkItemType': 'Bug',
          'System.State': 'New',
        },
        relations: [
          {
            rel: 'System.LinkTypes.Hierarchy-Reverse',
            url: 'https://dev.azure.com/myorg/_apis/wit/workItems/99',
          },
        ],
      },
    ]);
    const result = await listWorkItems(mockClient, {}, mockConfig);
    expect(result[0]!.parentId).toBe(99);
  });

  it('includes all filter conditions in the WIQL query', async () => {
    const filter: ListWorkItemsFilter = {
      project: 'OtherProject',
      type: 'Bug',
      state: 'Active',
      iteration: 'Sprint 3',
    };
    await listWorkItems(mockClient, filter, mockConfig);
    const call = mockWitApi.queryByWiql.mock.calls[0];
    const calledWiql: string = (call?.[0] as { query: string }).query;
    expect(calledWiql).toContain("'OtherProject'");
    expect(calledWiql).toContain("'Bug'");
    expect(calledWiql).toContain("'Active'");
    expect(calledWiql).toContain("UNDER 'Sprint 3'");
  });

  it('uses only team project condition when no optional filters provided', async () => {
    await listWorkItems(mockClient, {}, mockConfig);
    const call = mockWitApi.queryByWiql.mock.calls[0];
    const calledWiql: string = (call?.[0] as { query: string }).query;
    expect(calledWiql).toContain('System.TeamProject');
    expect(calledWiql).not.toContain('WorkItemType');
    expect(calledWiql).not.toContain('State');
  });

  it('clamps top to maximum of 200', async () => {
    mockWitApi.queryByWiql.mockResolvedValue({
      workItems: Array.from({ length: 300 }, (_, i) => ({ id: i + 1 })),
    });
    mockWitApi.getWorkItemsBatch.mockResolvedValue(rawSummaryItems);
    await listWorkItems(mockClient, { top: 999 }, mockConfig);
    expect(mockWitApi.queryByWiql).toHaveBeenCalledWith(expect.any(Object), undefined, undefined, 200);
    const batchArgs = mockWitApi.getWorkItemsBatch.mock.calls[0]?.[0] as { ids: number[] };
    expect(batchArgs.ids.length).toBeLessThanOrEqual(200);
  });

  it('returns empty array when query has no results', async () => {
    mockWitApi.queryByWiql.mockResolvedValue({ workItems: [] });
    const result = await listWorkItems(mockClient, {}, mockConfig);
    expect(result).toEqual([]);
    expect(mockWitApi.getWorkItemsBatch).not.toHaveBeenCalled();
  });
});

describe('queryWorkItems', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWitApi.queryByWiql.mockResolvedValue({ workItems: [{ id: 10 }] });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([
      { id: 10, fields: { 'System.Title': 'Item', 'System.WorkItemType': 'Task', 'System.State': 'New' } },
    ]);
  });

  it('executes the provided WIQL and returns summaries', async () => {
    const wiql = "SELECT [System.Id] FROM WorkItems WHERE [System.State] = 'Active'";
    const result = await queryWorkItems(mockClient, wiql, 50);
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe(10);
    expect(result[0]!.hasDescription).toBe(false);
    expect(result[0]!.hasAcceptanceCriteria).toBe(false);
    expect(mockWitApi.queryByWiql).toHaveBeenCalledWith({ query: wiql }, undefined, undefined, 50);
    expect(mockWitApi.getWorkItemsBatch).toHaveBeenCalledWith({
      ids: [10],
      $expand: WorkItemExpand.Relations,
      errorPolicy: WorkItemErrorPolicy.Omit,
    });
  });

  it('passes top to queryByWiql so Azure limits the result set server-side', async () => {
    const wiql = 'SELECT [System.Id] FROM WorkItems';
    await queryWorkItems(mockClient, wiql, 25);
    expect(mockWitApi.queryByWiql).toHaveBeenCalledWith({ query: wiql }, undefined, undefined, 25);
  });

  it('propagates WIQL errors with "WIQL query error:" prefix', async () => {
    mockWitApi.queryByWiql.mockRejectedValue(new Error('Syntax error near SELECT'));
    await expect(queryWorkItems(mockClient, 'INVALID', 50)).rejects.toThrow('WIQL query error:');
  });

  it('wraps non-Error WIQL errors as string', async () => {
    mockWitApi.queryByWiql.mockRejectedValue('bad wiql');
    await expect(queryWorkItems(mockClient, 'INVALID', 50)).rejects.toThrow('WIQL query error: bad wiql');
  });

  it('handles undefined workItems in query result', async () => {
    mockWitApi.queryByWiql.mockResolvedValue({});
    const result = await queryWorkItems(mockClient, 'SELECT [System.Id] FROM WorkItems', 50);
    expect(result).toEqual([]);
    expect(mockWitApi.getWorkItemsBatch).not.toHaveBeenCalled();
  });

  it('filters out omitted items from getWorkItemsBatch response', async () => {
    mockWitApi.queryByWiql.mockResolvedValue({ workItems: [{ id: 10 }, { id: 11 }] });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([
      { id: 10, fields: { 'System.Title': 'Item', 'System.WorkItemType': 'Task', 'System.State': 'New' } },
    ]);
    const result = await queryWorkItems(mockClient, 'SELECT [System.Id] FROM WorkItems', 50);
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe(10);
  });

  it('returns empty strings for missing summary fields', async () => {
    mockWitApi.queryByWiql.mockResolvedValue({ workItems: [{ id: 20 }] });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([{ id: 20, fields: {} }]);
    const result = await queryWorkItems(mockClient, 'SELECT [System.Id] FROM WorkItems', 50);
    expect(result[0]!.title).toBe('');
    expect(result[0]!.type).toBe('');
    expect(result[0]!.state).toBe('');
    expect(result[0]!.assignedTo).toBeNull();
    expect(result[0]!.tags).toEqual([]);
    expect(result[0]!.changedDate).toBeNull();
    expect(result[0]!.iterationPath).toBe('');
    expect(result[0]!.parentId).toBeNull();
  });
});

describe('searchWorkItems', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWitApi.queryByWiql.mockResolvedValue({ workItems: [{ id: 1 }] });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([
      { id: 1, fields: { 'System.Title': 'Login bug', 'System.WorkItemType': 'Bug', 'System.State': 'Active' } },
    ]);
  });

  it('builds WIQL with title CONTAINS, type, state, and changedSince', async () => {
    await searchWorkItems(
      mockClient,
      { titleContains: "O'Reilly", type: 'Bug', state: 'Active', changedSince: '2026-08-01' },
      mockConfig,
    );
    const calledWiql: string = (mockWitApi.queryByWiql.mock.calls[0]?.[0] as { query: string }).query;
    expect(calledWiql).toContain("CONTAINS 'O''Reilly'");
    expect(calledWiql).toContain("[System.WorkItemType] = 'Bug'");
    expect(calledWiql).toContain("[System.State] = 'Active'");
    expect(calledWiql).toContain("[System.ChangedDate] >= '2026-08-01'");
    expect(calledWiql).toContain("[System.TeamProject] = 'MyProject'");
  });

  it('uses the @Me macro when assignedTo is @Me', async () => {
    await searchWorkItems(mockClient, { assignedTo: '@Me' }, mockConfig);
    const calledWiql: string = (mockWitApi.queryByWiql.mock.calls[0]?.[0] as { query: string }).query;
    expect(calledWiql).toContain('[System.AssignedTo] = @Me');
    expect(calledWiql).not.toContain("'@Me'");
  });

  it('quotes assignedTo display names', async () => {
    await searchWorkItems(mockClient, { assignedTo: 'Jane Smith' }, mockConfig);
    const calledWiql: string = (mockWitApi.queryByWiql.mock.calls[0]?.[0] as { query: string }).query;
    expect(calledWiql).toContain("[System.AssignedTo] = 'Jane Smith'");
  });
});

describe('buildSearchWorkItemsWiql', () => {
  it('ANDs filters and ORs values inside one filter', () => {
    const wiql = buildSearchWorkItemsWiql('TDG HRMS', {
      areaPaths: ['TDG HRMS\\Ganges\\COB', 'TDG HRMS\\Ganges\\Leave'],
      types: ['Bug', 'Task'],
      states: ['Active'],
      assignees: ['Alice', 'Bob'],
      tags: ['release'],
      titleContains: 'login',
      iteration: 'TDG HRMS\\Ganges\\Sprint 1',
      ids: [101, 102],
    });

    expect(wiql).toContain("[System.TeamProject] = 'TDG HRMS'");
    expect(wiql).toContain(
      "([System.AreaPath] UNDER 'TDG HRMS\\Ganges\\COB' OR [System.AreaPath] UNDER 'TDG HRMS\\Ganges\\Leave')",
    );
    expect(wiql).toContain("([System.WorkItemType] = 'Bug' OR [System.WorkItemType] = 'Task')");
    expect(wiql).toContain("[System.State] = 'Active'");
    expect(wiql).toContain("([System.AssignedTo] = 'Alice' OR [System.AssignedTo] = 'Bob')");
    expect(wiql).toContain("[System.Tags] CONTAINS 'release'");
    expect(wiql).toContain("[System.Title] CONTAINS 'login'");
    expect(wiql).toContain("[System.IterationPath] UNDER 'TDG HRMS\\Ganges\\Sprint 1'");
    expect(wiql).toContain('[System.Id] IN (101,102)');
    expect(wiql).toContain(' AND ');
  });

  it('ORs multiple iterationPaths and prefers them over a single iteration', () => {
    const wiql = buildSearchWorkItemsWiql('TDG HRMS', {
      iteration: 'TDG HRMS\\Ganges\\Sprint Ignored',
      iterationPaths: ['TDG HRMS\\Ganges\\Sprint 1', 'TDG HRMS\\Ganges\\Sprint 2'],
    });

    expect(wiql).toContain(
      "([System.IterationPath] UNDER 'TDG HRMS\\Ganges\\Sprint 1' OR [System.IterationPath] UNDER 'TDG HRMS\\Ganges\\Sprint 2')",
    );
    expect(wiql).not.toContain("UNDER 'TDG HRMS\\Ganges\\Sprint Ignored'");
  });
});

describe('buildClosedOnQaWorkItemsWiql', () => {
  it('filters Done PBI/Issue by TDG Status Closed on QA under the iteration', () => {
    const wiql = buildClosedOnQaWorkItemsWiql(
      'TDG HRMS',
      'TDG HRMS\\Team Sprinter\\PSI-16\\Sprint 63 (18- Nov - 1-Dec)',
    );

    expect(wiql).toContain("[System.TeamProject] = 'TDG HRMS'");
    expect(wiql).toContain(
      "[System.IterationPath] UNDER 'TDG HRMS\\Team Sprinter\\PSI-16\\Sprint 63 (18- Nov - 1-Dec)'",
    );
    expect(wiql).toContain("[System.State] = 'Done'");
    expect(wiql).toContain(
      "([System.WorkItemType] = 'Product Backlog Item' OR [System.WorkItemType] = 'Issue')",
    );
    expect(wiql).toContain(`[${WORK_ITEM_TDG_STATUS_FIELD}] = '${CLOSED_ON_QA_STATUS}'`);
  });
});

describe('listClosedOnQaWorkItemIds', () => {
  it('returns empty ids for a blank iteration path without querying', async () => {
    mockWitApi.queryByWiql.mockClear();
    const result = await listClosedOnQaWorkItemIds(mockClient, '   ');
    expect(result).toEqual({ ids: [], truncated: false });
    expect(mockWitApi.queryByWiql).not.toHaveBeenCalled();
  });

  it('queries WIQL and returns ids with truncated when at the cap', async () => {
    const workItems = Array.from({ length: 200 }, (_, index) => ({ id: index + 1 }));
    mockWitApi.queryByWiql.mockResolvedValueOnce({ workItems });

    const result = await listClosedOnQaWorkItemIds(
      mockClient,
      'TDG HRMS\\Team Sprinter\\Sprint 1',
    );

    expect(result.ids).toHaveLength(200);
    expect(result.truncated).toBe(true);
    const calledWiql: string = (mockWitApi.queryByWiql.mock.calls[0]?.[0] as { query: string }).query;
    expect(calledWiql).toContain(`[${WORK_ITEM_TDG_STATUS_FIELD}] = '${CLOSED_ON_QA_STATUS}'`);
  });
});

// ---------------------------------------------------------------------------
// getWorkItemHierarchyContext
// ---------------------------------------------------------------------------

function buildHierarchyRawItem(
  id: number,
  opts: {
    childIds?: number[];
    description?: string | null;
    acceptanceCriteria?: string | null;
    imageAttachments?: Array<{ id: string; name: string }>;
  } = {},
) {
  const childRelations = (opts.childIds ?? []).map((childId) => ({
    rel: 'System.LinkTypes.Hierarchy-Forward',
    url: `https://dev.azure.com/myorg/_apis/wit/workItems/${childId}`,
  }));

  const attachmentRelations = (opts.imageAttachments ?? []).map((att) => ({
    rel: 'AttachedFile',
    url: `https://dev.azure.com/myorg/_apis/wit/attachments/${att.id}?fileName=${att.name}`,
    attributes: {
      name: att.name,
      id: att.id,
      contentType: 'image/png',
      size: 1024,
    },
  }));

  return {
    id,
    fields: {
      'System.Title': `Work Item ${id}`,
      'System.Description': opts.description !== undefined ? opts.description : `<p>Description for ${id}</p>`,
      'Microsoft.VSTS.Common.AcceptanceCriteria':
        opts.acceptanceCriteria !== undefined ? opts.acceptanceCriteria : `<p>AC for ${id}</p>`,
      'System.State': 'Active',
      'System.WorkItemType': 'User Story',
      'System.Tags': '',
      'System.AssignedTo': null,
      'System.IterationPath': 'Project',
      'System.AreaPath': 'Project',
      'System.Parent': null,
    },
    relations: [...childRelations, ...attachmentRelations],
  };
}

describe('getWorkItemHierarchyContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mockClient.getAttachmentMetadata).mockResolvedValue({
      contentType: 'image/png',
      size: 1024,
    });
  });

  // T004: root with no children
  it('returns one entry with correct shape and no omissions when root has no children', async () => {
    const root = buildHierarchyRawItem(100);
    mockWitApi.getWorkItemsBatch.mockResolvedValue([root]);

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.rootWorkItemId).toBe(100);
    expect(result.includedWorkItemCount).toBe(1);
    expect(result.omittedCount).toBe(0);
    expect(result.omissions).toEqual([]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      workItemId: 100,
      depth: 0,
      relationToRoot: 'root',
      parentId: null,
      title: 'Work Item 100',
      type: 'User Story',
      state: 'Active',
    });
  });

  // T005: two-level hierarchy (root → child)
  it('returns root at depth 0 and child at depth 1 with correct parentId', async () => {
    const root = buildHierarchyRawItem(100, { childIds: [101] });
    const child = buildHierarchyRawItem(101);

    mockWitApi.getWorkItemsBatch.mockImplementation(async ({ ids }: { ids: number[] }) => {
      const map = new Map([
        [100, root],
        [101, child],
      ]);
      return ids.map((id) => map.get(id)).filter(Boolean);
    });

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.includedWorkItemCount).toBe(2);
    expect(result.items[0]).toMatchObject({ workItemId: 100, depth: 0, relationToRoot: 'root', parentId: null });
    expect(result.items[1]).toMatchObject({ workItemId: 101, depth: 1, relationToRoot: 'descendant', parentId: 100 });
  });

  // T006: multi-level hierarchy (root → child → grandchild)
  it('includes grandchild at depth 2 in a three-level hierarchy', async () => {
    const root = buildHierarchyRawItem(100, { childIds: [101] });
    const child = buildHierarchyRawItem(101, { childIds: [102] });
    const grandchild = buildHierarchyRawItem(102);

    mockWitApi.getWorkItemsBatch.mockImplementation(async ({ ids }: { ids: number[] }) => {
      const map = new Map([
        [100, root],
        [101, child],
        [102, grandchild],
      ]);
      return ids.map((id) => map.get(id)).filter(Boolean);
    });

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.includedWorkItemCount).toBe(3);
    const grandchildEntry = result.items.find((e) => e.workItemId === 102);
    expect(grandchildEntry).toMatchObject({ workItemId: 102, depth: 2, relationToRoot: 'descendant', parentId: 101 });
  });

  // T007: same descendant reached via two paths appears exactly once
  it('deduplicates a descendant that is linked from multiple parents', async () => {
    const root = buildHierarchyRawItem(100, { childIds: [101, 102] });
    const childA = buildHierarchyRawItem(101, { childIds: [103] });
    const childB = buildHierarchyRawItem(102, { childIds: [103] });
    const shared = buildHierarchyRawItem(103);

    mockWitApi.getWorkItemsBatch.mockImplementation(async ({ ids }: { ids: number[] }) => {
      const map = new Map([
        [100, root],
        [101, childA],
        [102, childB],
        [103, shared],
      ]);
      return ids.map((id) => map.get(id)).filter(Boolean);
    });

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    const sharedEntries = result.items.filter((e) => e.workItemId === 103);
    expect(sharedEntries).toHaveLength(1);
  });

  // T008: missing fields set the missing flags to true
  it('sets missing flags to true when description, AC, and image attachments are absent', async () => {
    const root = buildHierarchyRawItem(100, {
      description: null,
      acceptanceCriteria: null,
    });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([root]);

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.items[0]!.missing).toEqual({
      description: true,
      acceptanceCriteria: true,
      reproSteps: true,
      imageAttachments: true,
    });
    expect(result.items[0]!.description).toBeNull();
    expect(result.items[0]!.acceptanceCriteria).toBeNull();
    expect(result.items[0]!.imageAttachments).toEqual([]);
  });

  // T014: image attachment carries correct workItemId-derived resourceUri
  it('sets resourceUri with the source workItemId for each image attachment', async () => {
    const root = buildHierarchyRawItem(100, {
      imageAttachments: [{ id: 'img-abc', name: 'mockup.png' }],
    });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([root]);

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.items[0]!.imageAttachments[0]).toMatchObject({
      attachmentId: 'img-abc',
      name: 'mockup.png',
      resourceUri: 'azdo://workitem/100/images/img-abc',
    });
  });

  // T015: present description + absent AC → correct missing flags
  it('has missing.description false and missing.acceptanceCriteria true when only AC is absent', async () => {
    const root = buildHierarchyRawItem(100, {
      description: '<p>Some description</p>',
      acceptanceCriteria: null,
    });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([root]);

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.items[0]!.missing.description).toBe(false);
    expect(result.items[0]!.missing.acceptanceCriteria).toBe(true);
    expect(result.items[0]!.description).not.toBeNull();
    expect(result.items[0]!.acceptanceCriteria).toBeNull();
  });

  // T016: no image attachments → missing.imageAttachments true, empty array
  it('has missing.imageAttachments true and an empty array when work item has no images', async () => {
    const root = buildHierarchyRawItem(100);
    mockWitApi.getWorkItemsBatch.mockResolvedValue([root]);

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.items[0]!.missing.imageAttachments).toBe(true);
    expect(result.items[0]!.imageAttachments).toEqual([]);
  });

  // T019: inaccessible descendant → omission with status 'inaccessible'
  it('produces an omission with status inaccessible when a descendant is inaccessible', async () => {
    const root = buildHierarchyRawItem(100, { childIds: [101] });

    mockWitApi.getWorkItemsBatch.mockImplementation(async ({ ids }: { ids: number[] }) => {
      // 101 is omitted (inaccessible) from the batch result
      if (ids.includes(100)) return [root];
      return [];
    });

    // Individual resolution for 101 classifies as inaccessible
    mockWitApi.getWorkItem.mockResolvedValue(null);
    mockWitApi.getWorkItem.mockRejectedValueOnce(new Error('Access denied'));

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.includedWorkItemCount).toBe(1);
    expect(result.omittedCount).toBe(1);
    expect(result.omissions).toHaveLength(1);
    expect(result.omissions[0]).toMatchObject({
      kind: 'work_item',
      workItemId: 101,
      attachmentId: null,
      status: 'inaccessible',
    });
  });

  // T020: not-found descendant → omission with status 'not_found'
  it('produces an omission with status not_found when a descendant is missing', async () => {
    const root = buildHierarchyRawItem(100, { childIds: [101] });

    mockWitApi.getWorkItemsBatch.mockImplementation(async ({ ids }: { ids: number[] }) => {
      if (ids.includes(100)) return [root];
      return [];
    });

    // Individual resolution for 101: getWorkItem returns null → not_found
    mockWitApi.getWorkItem.mockResolvedValueOnce(null);

    const result = await getWorkItemHierarchyContext(mockClient, 100);

    expect(result.omissions[0]).toMatchObject({
      kind: 'work_item',
      workItemId: 101,
      status: 'not_found',
    });
  });

  // T021: unreadable root → hard error, not partial response
  it('throws a hard error when the root work item cannot be read', async () => {
    // Root absent from batch
    mockWitApi.getWorkItemsBatch.mockResolvedValue([]);
    // Individual resolution also fails
    mockWitApi.getWorkItem.mockRejectedValueOnce(new Error('Work item 200 not found'));

    await expect(getWorkItemHierarchyContext(mockClient, 200)).rejects.toThrow('Work item 200 not found');
  });
});

describe('textToWorkItemHtml', () => {
  it('wraps plain text paragraphs and escapes HTML', () => {
    expect(textToWorkItemHtml('Hello <world>\n\nNext')).toBe(
      '<p>Hello &lt;world&gt;</p><p>Next</p>',
    );
  });

  it('passes through strings that already look like HTML', () => {
    expect(textToWorkItemHtml('<div>Ready</div>')).toBe('<div>Ready</div>');
  });
});

describe('createWorkItem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWitApi.createWorkItem.mockResolvedValue({ id: 9999 });
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      id: 9999,
      fields: {
        ...rawWorkItem.fields,
        'System.Title': 'New PBI',
        'System.WorkItemType': 'Product Backlog Item',
        'System.AssignedTo': { displayName: CREATE_WORK_ITEM_DEFAULTS.assignedTo },
        'System.AreaPath': CREATE_WORK_ITEM_DEFAULTS.areaPath,
        'System.IterationPath': CREATE_WORK_ITEM_DEFAULTS.iterationPath,
      },
      relations: [],
    });
    vi.mocked(mockClient.getAttachmentMetadata).mockResolvedValue({
      contentType: 'image/png',
      size: 2048,
    });
  });

  it('creates with defaults and returns the mapped work item', async () => {
    const result = await createWorkItem(mockClient, { title: 'New PBI' }, mockConfig);

    expect(mockWitApi.createWorkItem).toHaveBeenCalledWith(
      undefined,
      expect.arrayContaining([
        { op: 'add', path: '/fields/System.Title', value: 'New PBI' },
        {
          op: 'add',
          path: '/fields/System.AssignedTo',
          value: CREATE_WORK_ITEM_DEFAULTS.assignedTo,
        },
        {
          op: 'add',
          path: '/fields/System.AreaPath',
          value: CREATE_WORK_ITEM_DEFAULTS.areaPath,
        },
        {
          op: 'add',
          path: '/fields/System.IterationPath',
          value: CREATE_WORK_ITEM_DEFAULTS.iterationPath,
        },
      ]),
      'MyProject',
      'Product Backlog Item',
      undefined,
      undefined,
      undefined,
      WorkItemExpand.Relations,
    );
    expect(result.id).toBe(9999);
    expect(result.title).toBe('New PBI');
    expect(result.assignedTo).toBe(CREATE_WORK_ITEM_DEFAULTS.assignedTo);
  });

  it('allows type override, description HTML, tags, priority, and parent relation', async () => {
    await createWorkItem(
      mockClient,
      {
        title: 'Perf bug',
        type: 'Bug',
        description: 'Line one\n\nLine two',
        tags: ['perf', 'db'],
        priority: 2,
        parentId: 178336,
        assignedTo: 'Other User',
        areaPath: 'TDG HRMS\\Other',
        iterationPath: 'TDG HRMS\\Team Sprinter\\Sprint 1',
      },
      mockConfig,
    );

    const patch = mockWitApi.createWorkItem.mock.calls[0]![1] as Array<{
      op: string;
      path: string;
      value: unknown;
    }>;
    expect(mockWitApi.createWorkItem.mock.calls[0]![3]).toBe('Bug');
    expect(patch).toEqual(
      expect.arrayContaining([
        { op: 'add', path: '/fields/System.Title', value: 'Perf bug' },
        { op: 'add', path: '/fields/System.AssignedTo', value: 'Other User' },
        {
          op: 'add',
          path: '/fields/System.Description',
          value: '<p>Line one</p><p>Line two</p>',
        },
        { op: 'add', path: '/fields/System.Tags', value: 'perf; db' },
        { op: 'add', path: '/fields/Microsoft.VSTS.Common.Priority', value: 2 },
        {
          op: 'add',
          path: '/relations/-',
          value: {
            rel: 'System.LinkTypes.Hierarchy-Reverse',
            url: 'https://dev.azure.com/myorg/_apis/wit/workItems/178336',
          },
        },
      ]),
    );
  });

  it('rejects empty title and unsupported type', async () => {
    await expect(createWorkItem(mockClient, { title: '   ' }, mockConfig)).rejects.toThrow(
      'Work item title is required',
    );
    await expect(
      createWorkItem(mockClient, { title: 'x', type: 'Epic' as 'Task' }, mockConfig),
    ).rejects.toThrow('Unsupported work item type');
  });

  it('surfaces Azure DevOps API errors', async () => {
    mockWitApi.createWorkItem.mockRejectedValue(new Error('TF401232: area path not found'));
    await expect(createWorkItem(mockClient, { title: 'x' }, mockConfig)).rejects.toThrow(
      'Azure DevOps API error',
    );
  });
});

describe('updateWorkItem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWitApi.updateWorkItem.mockResolvedValue({ id: 1234 });
    mockWitApi.getWorkItem.mockResolvedValue({
      ...rawWorkItem,
      fields: {
        ...rawWorkItem.fields,
        'System.State': 'Resolved',
        'System.Title': 'Updated title',
      },
      relations: [],
    });
    vi.mocked(mockClient.getAttachmentMetadata).mockResolvedValue({
      contentType: 'image/png',
      size: 2048,
    });
  });

  it('patches state and title then returns the mapped work item', async () => {
    const result = await updateWorkItem(
      mockClient,
      { id: 1234, state: 'Resolved', title: 'Updated title' },
      mockConfig,
    );

    expect(mockWitApi.updateWorkItem).toHaveBeenCalledWith(
      undefined,
      expect.arrayContaining([
        { op: 'add', path: '/fields/System.Title', value: 'Updated title' },
        { op: 'add', path: '/fields/System.State', value: 'Resolved' },
      ]),
      1234,
      'MyProject',
      undefined,
      undefined,
      undefined,
      WorkItemExpand.Relations,
    );
    expect(result.id).toBe(1234);
    expect(result.state).toBe('Resolved');
    expect(result.title).toBe('Updated title');
  });

  it('rejects empty patch and unsupported state', async () => {
    await expect(updateWorkItem(mockClient, { id: 1234 }, mockConfig)).rejects.toThrow(
      'at least one field',
    );
    await expect(
      updateWorkItem(mockClient, { id: 1234, state: 'Removed' }, mockConfig),
    ).rejects.toThrow('Unsupported work item state');
  });
});

describe('getWorkItemScheduleDates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getWorkItemTrackingApi = vi.fn().mockResolvedValue(mockWitApi);
  });

  it('returns nothing for an empty id list', async () => {
    const result = await getWorkItemScheduleDates(mockClient, []);
    expect(result.size).toBe(0);
    expect(mockWitApi.getWorkItems).not.toHaveBeenCalled();
  });

  it('reads reported and planned release dates as UTC calendar dates', async () => {
    mockWitApi.getWorkItems.mockResolvedValue([
      {
        id: 142316,
        fields: {
          'System.CreatedDate': '2026-05-12T06:51:49.587Z',
          'TDG.PlannedDate1': '2026-06-19T00:00:00Z',
        },
      },
      {
        id: 145158,
        fields: {
          'System.CreatedDate': '2026-10-02T00:00:00Z',
          'TDG.PlannedDate1': '',
        },
      },
      null,
    ]);
    const result = await getWorkItemScheduleDates(mockClient, [142316, 145158, 142316]);
    expect(mockWitApi.getWorkItems).toHaveBeenCalledWith(
      [142316, 145158],
      ['System.CreatedDate', 'TDG.PlannedDate1'],
    );
    expect(result.get(142316)).toEqual({
      reportedOn: '2026-05-12',
      plannedReleaseOn: '2026-06-19',
    });
    expect(result.get(145158)).toEqual({
      reportedOn: '2026-10-02',
      plannedReleaseOn: null,
    });
  });

  it('surfaces Azure DevOps API errors', async () => {
    mockWitApi.getWorkItems.mockRejectedValue(new Error('down'));
    await expect(getWorkItemScheduleDates(mockClient, [142316])).rejects.toThrow(
      'Azure DevOps API error',
    );
  });
});
