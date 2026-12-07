import { IExecuteFunctions, INodeProperties, IDataObject } from "n8n-workflow";

export const fields: INodeProperties[] = [
  {
    displayName: "ID do Chat",
    name: "chatId",
    type: "string",
    required: true,
    displayOptions: {
      show: { resource: ["chat"], operation: ["get", "listMessages"] },
    },
    default: "",
    description: "ID do chat",
  },
  {
    displayName: "Incluir Dados do WhatsApp",
    name: "includeWhatsappInformation",
    type: "boolean",
    displayOptions: { show: { resource: ["chat"], operation: ["get"] } },
    default: false,
    description:
      "Envia o header whatsapp-information: true para a resposta incluir whatsappInformation (telefone da empresa). Só vale para chats do canal WhatsApp",
  },
];

export async function execute(
  context: IExecuteFunctions,
  i: number,
  baseUrl: string,
  headers: Record<string, string>,
): Promise<IDataObject> {
  const id = context.getNodeParameter("chatId", i) as string;
  const headersWithWhatsapp = context.getNodeParameter("includeWhatsappInformation", i, false) as boolean
    ? { ...headers, "whatsapp-information": "true" }
    : headers;
  return context.helpers.httpRequest({
    method: "GET",
    url: `${baseUrl}/api/chat/${id}`,
    headers: headersWithWhatsapp,
    json: true,
  });
}
