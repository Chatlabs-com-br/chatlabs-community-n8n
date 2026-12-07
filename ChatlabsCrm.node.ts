import {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  NodeApiError,
} from "n8n-workflow";

import { Resource, executeResource, resourceFields, resourceOperationOptions } from "./resources/crm/engine";
import { card } from "./resources/crm/card";
import { cardChatlabs } from "./resources/crm/cardChatlabs";
import {
  cardComment,
  cardTask,
  client,
  clientTag,
  company,
  contact,
  crmTag,
  customField,
  lossReason,
  user,
  workspace,
} from "./resources/crm/others";

const resources: Resource[] = [
  card,
  cardChatlabs,
  cardComment,
  cardTask,
  client,
  contact,
  clientTag,
  crmTag,
  customField,
  lossReason,
  company,
  user,
  workspace,
];

export class ChatlabsCrm implements INodeType {
  description: INodeTypeDescription = {
    displayName: "Chatlabs CRM",
    name: "chatlabsCrm",
    icon: "file:chatlabs.png",
    group: ["output"],
    version: 1,
    subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
    description: "Interaja com a API pública de integrações do CRM do Chatlabs",
    defaults: {
      name: "Chatlabs CRM",
    },
    inputs: ["main"],
    outputs: ["main"],
    credentials: [
      {
        name: "chatlabsCrmApi",
        required: true,
      },
    ],
    properties: [
      {
        displayName: "Recurso",
        name: "resource",
        type: "options",
        noDataExpression: true,
        options: resources.map((r) => ({ name: r.label, value: r.value })),
        default: "card",
      },
      ...resources.map(resourceOperationOptions),
      ...resources.flatMap(resourceFields),
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      const resource = this.getNodeParameter("resource", i) as string;
      const operation = this.getNodeParameter("operation", i) as string;

      try {
        const def = resources.find((r) => r.value === resource);
        if (!def) throw new Error(`Recurso desconhecido: ${resource}`);

        const responseData = await executeResource(def, this, i, operation);

        // Listagens devolvem array no body: cada elemento vira um item.
        if (Array.isArray(responseData)) {
          for (const entry of responseData) {
            returnData.push({ json: entry as IDataObject, pairedItem: { item: i } });
          }
        } else {
          returnData.push({ json: responseData ?? {}, pairedItem: { item: i } });
        }
      } catch (error) {
        if (this.continueOnFail()) {
          returnData.push({
            json: { error: (error as Error).message },
            pairedItem: { item: i },
          });
          continue;
        }
        if (error instanceof NodeApiError || (error as any).name === "NodeOperationError") throw error;
        throw new NodeApiError(this.getNode(), error as unknown as { message: string }, { itemIndex: i });
      }
    }

    return [returnData];
  }
}
