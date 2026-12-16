import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  listTeamIterations: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { listTeamIterations } from '@hrms/azure-devops';
import type { AzureDevOpsClient, TeamIteration } from '@hrms/azure-devops';
import { createListIterationsHandler } from '../../tools/list-iterations.js';

const mockClient = {} as AzureDevOpsClient;

const current: TeamIteration = {
  id: '1',
  name: 'Sprint 42',
  path: 'TDG HRMS\\Team Sprinter\\Sprint 42',
  timeFrame: 'current',
  startDate: '2026-03-01',
  finishDate: '2026-03-14',
};

const past: TeamIteration = {
  id: '0',
  name: 'Sprint 41',
  path: 'TDG HRMS\\Team Sprinter\\Sprint 41',
  timeFrame: 'past',
  startDate: '2026-02-15',
  finishDate: '2026-02-28',
};

describe('az_list_iterations tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns current plus recent past when timeframe is omitted', async () => {
    vi.mocked(listTeamIterations).mockImplementation(async (_client, timeframe) => {
      if (timeframe === 'current') return [current];
      if (timeframe === 'past') return [past];
      return [];
    });

    const handler = createListIterationsHandler(mockClient);
    const result = await handler({});

    expect(result.isError).toBeFalsy();
    expect(listTeamIterations).toHaveBeenCalledWith(mockClient, 'current', undefined);
    expect(listTeamIterations).toHaveBeenCalledWith(mockClient, 'past', undefined);
    const parsed = JSON.parse(result.content[0]!.text) as { iterations: TeamIteration[] };
    expect(parsed.iterations).toEqual([current, past]);
  });

  it('filters by timeframe when provided', async () => {
    vi.mocked(listTeamIterations).mockResolvedValue([current]);
    const handler = createListIterationsHandler(mockClient);
    const result = await handler({ timeframe: 'current' });

    expect(listTeamIterations).toHaveBeenCalledWith(mockClient, 'current', undefined);
    const parsed = JSON.parse(result.content[0]!.text) as { iterations: TeamIteration[] };
    expect(parsed.iterations).toEqual([current]);
  });
});
