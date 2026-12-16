import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  updateWorkItem: vi.fn(),
  WORK_ITEM_STATE_OPTIONS: ['New', 'Active', 'Resolved', 'Closed', 'Done'],
  AzureDevOpsClient: vi.fn(),
}));

import { updateWorkItem } from '@hrms/azure-devops';
import type { AzureDevOpsClient, AzureDevOpsConfig, WorkItem } from '@hrms/azure-devops';
import { createUpdateWorkItemHandler } from '../../tools/update-work-item.js';

const mockConfig: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/myorg',
  project: 'MyProject',
  token: 'token',
};

const mockClient = {} as AzureDevOpsClient;

const mockWorkItem: WorkItem = {
  id: 1234,
  title: 'Updated title',
  type: 'Bug',
  state: 'Resolved',
  description: '',
  reproSteps: '',
  acceptanceCriteria: '',
  acceptanceCriteriaItems: [],
  inlineImages: [],
  attachments: [],
  tags: [],
  assignedTo: 'Hanh Nguyen',
  iterationPath: 'TDG HRMS\\Team Sprinter',
  areaPath: 'TDG HRMS\\Employee Management',
  parentId: null,
  effort: null,
  priority: null,
  severity: null,
  createdDate: null,
  changedDate: null,
  createdBy: null,
  childIds: [],
  relatedWorkItemIds: [],
  links: [],
  coverage: {
    acceptanceCriteriaEmpty: true,
    acceptanceCriteriaLooksBuriedInDescription: false,
    descriptionThin: true,
    childCount: 0,
    relatedCount: 0,
    imageCount: 0,
    nonImageAttachmentCount: 0,
    acItemCount: 0,
  },
  hints: [],
  url: 'https://dev.azure.com/myorg/_workitems/edit/1234',
};

describe('az_update_work_item tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(updateWorkItem).mockResolvedValue(mockWorkItem);
  });

  it('returns a slim update receipt', async () => {
    const handler = createUpdateWorkItemHandler(mockClient, mockConfig);
    const result = await handler({ id: 1234, state: 'Resolved', title: 'Updated title' });

    expect(result.isError).toBeFalsy();
    expect(updateWorkItem).toHaveBeenCalledWith(
      mockClient,
      { id: 1234, state: 'Resolved', title: 'Updated title' },
      mockConfig,
    );
    const parsed = JSON.parse(result.content[0]!.text) as {
      id: number;
      title: string;
      state: string;
    };
    expect(parsed).toEqual(
      expect.objectContaining({
        id: 1234,
        title: 'Updated title',
        state: 'Resolved',
      }),
    );
  });
});
