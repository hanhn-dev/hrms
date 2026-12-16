import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TimeFrame } from 'azure-devops-node-api/interfaces/WorkInterfaces.js';
import { TreeStructureGroup } from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces.js';
import type { AzureDevOpsClient } from '../client.js';
import type { AzureDevOpsConfig } from '../types.js';
import {
  getIterationWorkItems,
  listProjectIterations,
  listTeamIterations,
  toWorkItemIterationPath,
} from '../iterations.js';

const mockConfig: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/myorg',
  project: 'MyProject',
  token: 'token',
};

const mockWorkApi = {
  getTeamIterations: vi.fn(),
};

const mockWitApi = {
  queryByWiql: vi.fn(),
  getWorkItems: vi.fn(),
  getWorkItemsBatch: vi.fn(),
  getClassificationNode: vi.fn(),
};

const mockClient = {
  config: mockConfig,
  teamContext: { project: 'MyProject', team: 'MyProject Team' },
  getWorkApi: vi.fn().mockResolvedValue(mockWorkApi),
  getWorkItemTrackingApi: vi.fn().mockResolvedValue(mockWitApi),
} as unknown as AzureDevOpsClient;

describe('toWorkItemIterationPath', () => {
  it('strips the Iteration segment from classification paths', () => {
    expect(toWorkItemIterationPath('\\MyProject\\Iteration\\Team Sprinter\\Sprint 1', 'MyProject')).toBe(
      'MyProject\\Team Sprinter\\Sprint 1',
    );
    expect(toWorkItemIterationPath('\\MyProject\\Iteration', 'MyProject')).toBe('MyProject');
  });
});

describe('listProjectIterations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('flattens the classification tree into work-item iteration paths', async () => {
    mockWitApi.getClassificationNode.mockResolvedValue({
      name: 'Iteration',
      path: '\\MyProject\\Iteration',
      children: [
        {
          id: 10,
          identifier: 'guid-team',
          name: 'Team Sprinter',
          path: '\\MyProject\\Iteration\\Team Sprinter',
          children: [
            {
              id: 11,
              identifier: 'guid-sprint',
              name: 'Sprint 63 (18- Nov - 1-Dec)',
              path: '\\MyProject\\Iteration\\Team Sprinter\\PSI-16\\Sprint 63 (18- Nov - 1-Dec)',
              attributes: {
                startDate: '2025-11-18T00:00:00Z',
                finishDate: '2025-12-01T00:00:00Z',
              },
            },
          ],
        },
      ],
    });

    const result = await listProjectIterations(mockClient);

    expect(mockWitApi.getClassificationNode).toHaveBeenCalledWith(
      'MyProject',
      TreeStructureGroup.Iterations,
      undefined,
      10,
    );
    expect(result.map((iteration) => iteration.path)).toEqual([
      'MyProject\\Team Sprinter\\PSI-16\\Sprint 63 (18- Nov - 1-Dec)',
      'MyProject\\Team Sprinter',
    ]);
    expect(result[0]!.name).toBe('Sprint 63 (18- Nov - 1-Dec)');
    expect(result[0]!.startDate).toBe('2025-11-18T00:00:00.000Z');
  });

  it('wraps classification API errors', async () => {
    mockWitApi.getClassificationNode.mockRejectedValue(new Error('boom'));
    await expect(listProjectIterations(mockClient)).rejects.toThrow(
      'Azure DevOps iteration path error: boom',
    );
  });
});

describe('listTeamIterations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps and sorts iterations by start then finish descending', async () => {
    mockWorkApi.getTeamIterations.mockResolvedValue([
      {
        id: 'iter-1',
        name: 'Sprint 1',
        path: 'MyProject\\Sprint 1',
        attributes: {
          timeFrame: TimeFrame.Current,
          startDate: new Date('2026-01-01T00:00:00Z'),
          finishDate: new Date('2026-01-14T00:00:00Z'),
        },
      },
      {
        id: 'iter-2',
        name: 'Sprint 2',
        path: 'MyProject\\Sprint 2',
        attributes: {
          timeFrame: TimeFrame.Future,
          startDate: new Date('2026-02-01T00:00:00Z'),
          finishDate: new Date('2026-02-14T00:00:00Z'),
        },
      },
    ]);

    const result = await listTeamIterations(mockClient);

    expect(mockWorkApi.getTeamIterations).toHaveBeenCalledWith(mockClient.teamContext);
    expect(result).toHaveLength(2);
    expect(result[0]!.id).toBe('iter-2');
    expect(result[0]!.timeFrame).toBe('future');
    expect(result[0]!.startDate).toBe('2026-02-01T00:00:00.000Z');
    expect(result[1]!.id).toBe('iter-1');
    expect(result[1]!.timeFrame).toBe('current');
  });

  it('always fetches all iterations and filters timeframe locally', async () => {
    mockWorkApi.getTeamIterations.mockResolvedValue([
      {
        id: 'iter-1',
        name: 'Sprint 1',
        path: 'MyProject\\Sprint 1',
        attributes: { timeFrame: TimeFrame.Current },
      },
      {
        id: 'iter-2',
        name: 'Sprint 2',
        path: 'MyProject\\Sprint 2',
        attributes: { timeFrame: TimeFrame.Past },
      },
    ]);

    const result = await listTeamIterations(mockClient, 'past');

    expect(mockWorkApi.getTeamIterations).toHaveBeenCalledWith(mockClient.teamContext);
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe('iter-2');
  });

  it('overrides the team context when a team name is provided', async () => {
    mockWorkApi.getTeamIterations.mockResolvedValue([]);
    await listTeamIterations(mockClient, undefined, 'Other Team');
    expect(mockWorkApi.getTeamIterations).toHaveBeenCalledWith({
      project: 'MyProject',
      team: 'Other Team',
    });
  });

  it('ignores blank team overrides and keeps the configured team', async () => {
    mockWorkApi.getTeamIterations.mockResolvedValue([]);
    await listTeamIterations(mockClient, 'past', '   ');
    expect(mockWorkApi.getTeamIterations).toHaveBeenCalledWith(mockClient.teamContext);
  });

  it('keeps iterations whose start and finish dates are null', async () => {
    mockWorkApi.getTeamIterations.mockResolvedValue([
      {
        id: 'iter-root',
        name: 'MyProject',
        path: 'MyProject',
        attributes: {
          startDate: null,
          finishDate: null,
        },
      },
    ]);

    const result = await listTeamIterations(mockClient);

    expect(result).toEqual([
      {
        id: 'iter-root',
        name: 'MyProject',
        path: 'MyProject',
        timeFrame: null,
        startDate: null,
        finishDate: null,
      },
    ]);
  });

  it('drops iterations missing required identifying fields', async () => {
    mockWorkApi.getTeamIterations.mockResolvedValue([{ id: 'iter-1' }, { name: 'No id' }]);
    const result = await listTeamIterations(mockClient);
    expect(result).toEqual([]);
  });

  it('wraps Work API errors with a descriptive prefix', async () => {
    mockWorkApi.getTeamIterations.mockRejectedValue(new Error('boom'));
    await expect(listTeamIterations(mockClient)).rejects.toThrow('Azure DevOps work API error: boom');
  });
});

describe('getIterationWorkItems', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWitApi.queryByWiql.mockResolvedValue({ workItems: [{ id: 1 }] });
    mockWitApi.getWorkItemsBatch.mockResolvedValue([
      {
        id: 1,
        fields: {
          'System.Title': 'Story A',
          'System.WorkItemType': 'User Story',
          'System.State': 'Active',
          'System.IterationPath': 'MyProject\\Sprint 1',
        },
      },
    ]);
  });

  it('scopes the WIQL lookup to the given iteration path', async () => {
    const result = await getIterationWorkItems(mockClient, 'MyProject\\Sprint 1', mockConfig);
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe(1);
    expect(result[0]!.iterationPath).toBe('MyProject\\Sprint 1');
    expect(mockWitApi.queryByWiql).toHaveBeenCalledWith(
      { query: expect.stringContaining("[System.IterationPath] UNDER 'MyProject\\Sprint 1'") },
      undefined,
      undefined,
      200,
    );
  });
});
