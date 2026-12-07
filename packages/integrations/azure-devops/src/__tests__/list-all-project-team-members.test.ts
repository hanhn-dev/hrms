import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AzureDevOpsClient } from '../client.js';
import { listAllProjectTeamMembers } from '../catalog.js';

const mockCoreApi = {
	getTeams: vi.fn(),
	getTeamMembersWithExtendedProperties: vi.fn(),
};

const mockClient = {
	config: { project: 'MyProject', orgUrl: 'https://dev.azure.com/myorg', token: 'token' },
	teamContext: { project: 'MyProject', team: 'MyProject Team' },
	getCoreApi: vi.fn().mockResolvedValue(mockCoreApi),
} as unknown as AzureDevOpsClient;

describe('listAllProjectTeamMembers', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mockClient.getCoreApi = vi.fn().mockResolvedValue(mockCoreApi);
		mockCoreApi.getTeams.mockResolvedValue([
			{ id: 'team-a', name: 'Team Minions' },
			{ id: 'team-b', name: 'Team Sprinter' },
		]);
	});

	it('unions members across all project teams and dedupes shared members', async () => {
		mockCoreApi.getTeamMembersWithExtendedProperties.mockImplementation(async (_project: string, team: string) => {
			if (team === 'Team Minions') {
				return [
					{ identity: { id: 'mohd-id', displayName: 'Mohd Danish' } },
					{ identity: { id: 'shared-id', displayName: 'Hanh Nguyen' } },
				];
			}
			return [
				{ identity: { id: 'shared-id', displayName: 'Hanh Nguyen' } },
				{ identity: { id: 'sprinter-only-id', displayName: 'Ada Lovelace' } },
			];
		});

		const result = await listAllProjectTeamMembers(mockClient);

		expect(mockCoreApi.getTeamMembersWithExtendedProperties).toHaveBeenCalledWith('MyProject', 'Team Minions');
		expect(mockCoreApi.getTeamMembersWithExtendedProperties).toHaveBeenCalledWith('MyProject', 'Team Sprinter');
		expect(result).toEqual([
			{ id: 'sprinter-only-id', displayName: 'Ada Lovelace' },
			{ id: 'shared-id', displayName: 'Hanh Nguyen' },
			{ id: 'mohd-id', displayName: 'Mohd Danish' },
		]);
	});

	it('skips a failing team instead of failing the whole roster', async () => {
		mockCoreApi.getTeamMembersWithExtendedProperties.mockImplementation(async (_project: string, team: string) => {
			if (team === 'Team Minions') {
				throw new Error('boom');
			}
			return [{ identity: { id: 'sprinter-only-id', displayName: 'Ada Lovelace' } }];
		});

		const result = await listAllProjectTeamMembers(mockClient);

		expect(result).toEqual([{ id: 'sprinter-only-id', displayName: 'Ada Lovelace' }]);
	});

	it('keeps IdentityRef ids so they stay valid PR creatorIds', async () => {
		mockCoreApi.getTeamMembersWithExtendedProperties.mockImplementation(async (_project: string, team: string) => {
			if (team === 'Team Minions') {
				return [{ identity: { id: '1bc5fa0f-b433-66d8-9f9f-ea539a695742', displayName: 'Mohd Danish' } }];
			}
			return [];
		});

		const result = await listAllProjectTeamMembers(mockClient);

		expect(result).toEqual([
			{ id: '1bc5fa0f-b433-66d8-9f9f-ea539a695742', displayName: 'Mohd Danish' },
		]);
	});
});
