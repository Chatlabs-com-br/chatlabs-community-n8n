import {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  NodeOperationError,
} from "n8n-workflow";

import { FlowCredential, decryptRequest, encryptResponse } from "./resources/whatsappFlowCrypto/crypto";

// Campos JSON podem chegar como texto (ex.: digitados à mão); converte se for JSON válido.
function asJsonValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export class ChatlabsWhatsAppFlowCrypto implements INodeType {
  description: INodeTypeDescription = {
    displayName: "Chatlabs WhatsApp Flow Crypto",
    name: "chatlabsWhatsAppFlowCrypto",
    icon: "file:chatlabs.png",
    group: ["transform"],
    version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description: "Decifra requisições e cifra respostas do endpoint de WhatsApp Flows (Data API 3.0)",
    defaults: {
      name: "Chatlabs WhatsApp Flow Crypto",
    },
    inputs: ["main"],
    outputs: ["main"],
    credentials: [
      {
        name: "chatlabsWhatsAppFlowCryptoApi",
        required: true,
      },
    ],
    properties: [
      {
        displayName: "Operation",
        name: "operation",
        type: "options",
        noDataExpression: true,
        options: [
          {
            name: "Decrypt Request",
            value: "decryptRequest",
            description: "Valida a assinatura do corpo bruto e decifra a requisição da Meta",
          },
          {
            name: "Encrypt Response",
            value: "encryptResponse",
            description: "Cifra a resposta com a chave AES da requisição",
          },
        ],
        default: "decryptRequest",
      },
      {
        displayName: "Raw Body Property",
        name: "rawBodyProperty",
        type: "string",
        default: "data",
        description: "Nome da propriedade binária com o corpo bruto (Webhook com Raw Body ativado)",
        displayOptions: { show: { operation: ["decryptRequest"] } },
      },
      {
        displayName: "Signature Header",
        name: "signatureHeader",
        type: "string",
        default: "={{ $json.headers['x-hub-signature-256'] }}",
        description: "Valor do header X-Hub-Signature-256 enviado pela Meta",
        displayOptions: { show: { operation: ["decryptRequest"] } },
      },
      {
        displayName: "Request Envelope",
        name: "requestEnvelope",
        type: "json",
        default: "={{ $('Decrypt Request').item.json.requestEnvelope }}",
        description: "Saída requestEnvelope da operação Decrypt Request",
        displayOptions: { show: { operation: ["encryptResponse"] } },
      },
      {
        displayName: "Response Data",
        name: "responseData",
        type: "json",
        default: "{}",
        description: "Objeto da resposta, antes de cifrar",
        displayOptions: { show: { operation: ["encryptResponse"] } },
      },
      {
        displayName: "Response Status",
        name: "responseStatus",
        type: "options",
        options: [
          { name: "200 (OK)", value: 200 },
          { name: "427 (Token Inválido ou Expirado)", value: 427 },
        ],
        default: 200,
        displayOptions: { show: { operation: ["encryptResponse"] } },
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const output: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const result = await processItem(this, items, i);
        output.push({ json: result as unknown as IDataObject, pairedItem: { item: i } });
      } catch {
        // Erro não previsto: não expõe a mensagem original (pode conter o envelope).
        if (this.continueOnFail()) {
          output.push({ json: { ok: false, httpStatus: 500, errorCode: "NODE_ERROR" }, pairedItem: { item: i } });
          continue;
        }
        throw new NodeOperationError(this.getNode(), "Erro interno ao processar a requisição do WhatsApp Flow", {
          itemIndex: i,
          description: "Confira o Raw Body do Webhook, a assinatura e os campos Request Envelope e Response Data.",
        });
      }
    }

    return [output];
  }
}

async function processItem(ctx: IExecuteFunctions, items: INodeExecutionData[], i: number): Promise<unknown> {
  const credential = (await ctx.getCredentials("chatlabsWhatsAppFlowCryptoApi", i)) as unknown as FlowCredential;
  const operation = ctx.getNodeParameter("operation", i) as string;

  if (operation === "encryptResponse") {
    return encryptResponse({
      envelope: asJsonValue(ctx.getNodeParameter("requestEnvelope", i)),
      response: asJsonValue(ctx.getNodeParameter("responseData", i)),
      status: Number(ctx.getNodeParameter("responseStatus", i)),
      credential,
    });
  }

  const rawBodyProperty = ctx.getNodeParameter("rawBodyProperty", i) as string;
  if (!items[i].binary?.[rawBodyProperty]) {
    return { ok: false, httpStatus: 500, errorCode: "RAW_BODY_MISSING" };
  }

  return decryptRequest({
    rawBody: await ctx.helpers.getBinaryDataBuffer(i, rawBodyProperty),
    signatureHeader: ctx.getNodeParameter("signatureHeader", i),
    credential,
  });
}

