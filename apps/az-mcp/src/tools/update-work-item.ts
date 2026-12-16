import {
  updateWorkItem,
  WORK_ITEM_STATE_OPTIONS,
  type AzureDevOpsClient,
  type AzureDevOpsConfig,
  type UpdateWorkItemInput,
} from '@hrms/azure-devops';
import type { ToolResult } from './get-work-item.js';

export type UpdateWorkItemToolArgs = UpdateWorkItemInput;

export { WORK_ITEM_STATE_OPTIONS };

export function createUpdateWorkItemHandler(client: AzureDevOpsClient, config: AzureDevOpsConfig) {
  return async (args: UpdateWorkItemToolArgs): Promise<ToolResult> => {
    try {
      const workItem = await updateWorkItem(client, args, config);
      const receipt = {
        id: workItem.id,
        title: workItem.title,
        state: workItem.state,
        assignedTo: workItem.assignedTo,
        areaPath: workItem.areaPath,
        iterationPath: workItem.iterationPath,
        url: workItem.url,
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(receipt) }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: 'text', text: message }],
        isError: true,
      };
    }
  };
}
