import { IExecuteFunctions, INodeProperties, IDataObject, NodeOperationError } from "n8n-workflow";
import * as listSends from "./listSends";

export const operationOptions: INodeProperties = {
  displayName: "Operação",
  name: "operation",
  type: "options",
  noDataExpression: true,
  displayOptions: { show: { resource: ["campaign"] } },
  options: [
    {
      name: "Listar Envios",
      value: "listSends",
      action: "Listar envios de campanha (relatório)",
    },
  ],
  default: "listSends",
};

export const fields: INodeProperties[] = [...listSends.fields];

export async function execute(
  context: IExecuteFunctions,
  i: number,
  operation: string,
  baseUrl: string,
  headers: Record<string, string>,
): Promise<IDataObject[]> {
  if (operation === "listSends") return listSends.execute(context, i, baseUrl, headers);
  throw new NodeOperationError(context.getNode(), `Operação desconhecida: ${operation}`);
}
