import { test } from "node:test";
import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { IExecuteFunctions, INodeExecutionData, NodeOperationError } from "n8n-workflow";

import { ChatlabsWhatsAppFlowCrypto } from "../../ChatlabsWhatsAppFlowCrypto.node";

type FakeOptions = {
  items: INodeExecutionData[];
  continueOnFail?: boolean;
  getBinary?: (itemIndex: number, property: string) => Promise<Buffer>;
  credential?: Record<string, string>;
  signatureHeader?: string;
};

// Contexto falso do n8n: só o necessário para executar a operação Decrypt Request.
function fakeContext(options: FakeOptions): IExecuteFunctions {
  const parameters: Record<string, unknown> = {
    operation: "decryptRequest",
    rawBodyProperty: "data",
    signatureHeader: options.signatureHeader ?? "sha256=" + "0".repeat(64),
  };
  return {
    getInputData: () => options.items,
    getNodeParameter: (name: string) => parameters[name],
    getCredentials: async () => options.credential ?? { privateKey: "lixo", appSecret: "secret-sintetico" },
    continueOnFail: () => options.continueOnFail ?? false,
    getNode: () => ({ name: "Chatlabs WhatsApp Flow Crypto", type: "chatlabsWhatsAppFlowCrypto", typeVersion: 1, position: [0, 0], parameters: {} }),
    helpers: {
      getBinaryDataBuffer: options.getBinary ?? (async () => Buffer.from("{}")),
    },
  } as unknown as IExecuteFunctions;
}

const run = (context: IExecuteFunctions) => new ChatlabsWhatsAppFlowCrypto().execute.call(context);

test("Raw Body ausente vira item ok:false 500 sem lançar", async () => {
  const context = fakeContext({ items: [{ json: {} }] });

  const [output] = await run(context);

  assert.equal(output.length, 1);
  assert.deepEqual(output[0].json, { ok: false, httpStatus: 500, errorCode: "RAW_BODY_MISSING" });
  assert.deepEqual(output[0].pairedItem, { item: 0 });
});

test("Corpo inválido vira item ok:false 400 e mantém o pairedItem de cada item", async () => {
  const items: INodeExecutionData[] = [
    { json: {} },
    { json: {}, binary: { data: { data: "", mimeType: "application/json", fileName: "data" } } },
  ];
  const context = fakeContext({ items, getBinary: async () => Buffer.from("não é json") });

  const [output] = await run(context);

  assert.equal(output.length, 2);
  assert.equal(output[0].json.errorCode, "RAW_BODY_MISSING");
  assert.equal(output[0].pairedItem && (output[0].pairedItem as { item: number }).item, 0);
  assert.equal(output[1].json.httpStatus, 432);
  assert.equal(output[1].pairedItem && (output[1].pairedItem as { item: number }).item, 1);
});

test("Erro inesperado com continueOnFail vira item NODE_ERROR", async () => {
  const items: INodeExecutionData[] = [{ json: {}, binary: { data: { data: "", mimeType: "x", fileName: "data" } } }];
  const context = fakeContext({
    items,
    continueOnFail: true,
    getBinary: async () => {
      throw new Error("falha interna com detalhes");
    },
  });

  const [output] = await run(context);

  assert.deepEqual(output[0].json, { ok: false, httpStatus: 500, errorCode: "NODE_ERROR" });
  assert.deepEqual(output[0].pairedItem, { item: 0 });
});

test("Erro inesperado sem continueOnFail lança NodeOperationError sem a mensagem crua", async () => {
  const items: INodeExecutionData[] = [{ json: {}, binary: { data: { data: "", mimeType: "x", fileName: "data" } } }];
  const context = fakeContext({
    items,
    getBinary: async () => {
      throw new Error("vazamento-de-envelope");
    },
  });

  await assert.rejects(run(context), (error: Error) => {
    assert.ok(error instanceof NodeOperationError);
    assert.equal(error.message.includes("vazamento-de-envelope"), false);
    assert.ok((error as { description?: string }).description?.includes("Raw Body"));
    return true;
  });
});

test("Credencial com PEM inválido vira item 500 sem expor a chave", async () => {
  const items: INodeExecutionData[] = [{ json: {}, binary: { data: { data: "", mimeType: "x", fileName: "data" } } }];
  const body = Buffer.from(JSON.stringify({ encrypted_aes_key: "AAAA", encrypted_flow_data: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", initial_vector: "AAAA" }));
  const context = fakeContext({
    items,
    getBinary: async () => body,
    signatureHeader: "sha256=" + createHmac("sha256", "secret-sintetico").update(body).digest("hex"),
    credential: { privateKey: "-----BEGIN PRIVATE KEY----- chave-secreta -----END PRIVATE KEY-----", appSecret: "secret-sintetico" },
  });

  const [output] = await run(context);

  assert.deepEqual(output[0].json, { ok: false, httpStatus: 500, errorCode: "CONFIGURATION_ERROR" });
  assert.equal(JSON.stringify(output).includes("chave-secreta"), false);
});
