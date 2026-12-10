import { test } from "node:test";
import assert from "node:assert/strict";
import { IDataObject, IExecuteFunctions, INodeExecutionData, NodeOperationError } from "n8n-workflow";

import { ChatlabsNodes } from "../../ChatlabsNodes.node";
import { execute as executeListSends } from "./listSends";

const HEADER_PT =
  "Campanha;Modelo de Mensagem;Telefone de Envio;Protocolo;Contato;Telefone;Status Envio;Erro Envio;Código Erro;Descrição Erro;Status META;Última Atualização Status;Data Envio";
const ROW1 =
  "Natal;t1;5511900000000;P1;Ana;5511911111111;Enviado;;;;Lido;2026-12-09 10:01:00;2026-12-09 10:00:00";
const ROW2 =
  '"Black Friday; 50%";t2;5511900000000;;Bia;5511922222222;Erro;"falha ""x""\nlinha 2";131026;Mensagem não entregável;;;2026-12-09 11:00:00';

type Call = {
  method: string;
  url: string;
  qs: IDataObject;
  headers: Record<string, string>;
  json: boolean;
  timeout: number;
};

type FakeOptions = {
  items?: INodeExecutionData[];
  parameters?: Record<string, unknown>;
  response?: unknown;
  error?: unknown;
  continueOnFail?: boolean;
  calls?: Call[];
  baseUrl?: string;
  timezone?: string;
};

function fakeContext(options: FakeOptions): IExecuteFunctions {
  const parameters: Record<string, unknown> = {
    resource: "campaign",
    operation: "listSends",
    companySlug: "minha-empresa",
    beginDate: "2026-12-09",
    endDate: "2026-12-10",
    ...options.parameters,
  };
  return {
    getInputData: () => options.items ?? [{ json: {} }],
    getNodeParameter: (name: string) => parameters[name],
    getCredentials: async () => ({
      apiKey: "tok123",
      baseUrl: options.baseUrl ?? "https://api.chatlabs.io/",
    }),
    continueOnFail: () => options.continueOnFail ?? false,
    getTimezone: () => options.timezone ?? "America/Sao_Paulo",
    getNode: () => ({ name: "Chatlabs", type: "chatlabsNodes", typeVersion: 1, position: [0, 0], parameters: {} }),
    helpers: {
      httpRequest: async (request: Call) => {
        options.calls?.push(request);
        if (options.error) throw options.error;
        return options.response;
      },
    },
  } as unknown as IExecuteFunctions;
}

const run = (context: IExecuteFunctions) => new ChatlabsNodes().execute.call(context);
// O node envolve qualquer erro em NodeApiError; para checar o tipo original chama a operação direto.
const runOperation = (context: IExecuteFunctions) =>
  executeListSends(context, 0, "https://api.chatlabs.io", { Authorization: "Bearer tok123" });

test("chama GET /reports/campaign-chats/csv com query e headers corretos", async () => {
  const calls: Call[] = [];
  await run(fakeContext({ calls, response: `﻿${HEADER_PT}\n` }));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].url, "https://api.chatlabs.io/reports/campaign-chats/csv");
  assert.deepEqual(calls[0].qs, { beginDate: "2026-12-09", endDate: "2026-12-10" });
  assert.equal(calls[0].headers.Authorization, "Bearer tok123");
  assert.equal(calls[0].headers["company-slug"], "minha-empresa");
  assert.equal(calls[0].headers.accept, "text/csv");
  assert.equal(calls[0].json, false);
  assert.ok(calls[0].timeout >= 120000);
});

test("gera um item por envio com pairedItem do item de entrada", async () => {
  const [output] = await run(
    fakeContext({ response: `﻿${HEADER_PT}\n${ROW1}\n${ROW2}\n` }),
  );

  assert.equal(output.length, 2);
  assert.deepEqual(output[0].pairedItem, { item: 0 });
  assert.equal(output[0].json.campaign, "Natal");
  assert.equal(output[0].json.sendStatus, "finished");
  assert.equal(output[0].json.metaStatus, "read");
  assert.equal(output[0].json.phone, "5511911111111");
  assert.equal(output[0].json.contactName, "Ana");
  assert.equal(output[0].json.protocol, "P1");
  assert.equal(output[0].json.sentAt, "2026-12-09 10:00:00");
  assert.equal(output[1].json.campaign, "Black Friday; 50%");
  assert.equal(output[1].json.sendError, 'falha "x"\nlinha 2');
});

test("resposta em Buffer também é lida", async () => {
  const [output] = await run(
    fakeContext({ response: Buffer.from(`﻿${HEADER_PT}\n${ROW1}\n`) }),
  );
  assert.equal(output.length, 1);
});

test("com 2 itens de entrada, pairedItem aponta para cada um", async () => {
  const calls: Call[] = [];
  const [output] = await run(
    fakeContext({
      calls,
      items: [{ json: {} }, { json: {} }],
      response: `${HEADER_PT}\n${ROW1}\n`,
    }),
  );
  assert.equal(calls.length, 2);
  assert.deepEqual(output.map((o) => o.pairedItem), [{ item: 0 }, { item: 1 }]);
});

test("intervalo sem envios: nenhum item de saída", async () => {
  const [output] = await run(fakeContext({ response: `﻿${HEADER_PT}\n` }));
  assert.equal(output.length, 0);
});

test("data em formato ISO é cortada em yyyy-mm-dd", async () => {
  const calls: Call[] = [];
  await run(
    fakeContext({
      calls,
      parameters: { beginDate: "2026-12-09T15:00:00.000Z", endDate: "2026-12-10T23:00:00.000Z" },
      response: `${HEADER_PT}\n`,
    }),
  );
  assert.deepEqual(calls[0].qs, { beginDate: "2026-12-09", endDate: "2026-12-10" });
});

test("data como objeto Date é aceita", async () => {
  const calls: Call[] = [];
  await run(
    fakeContext({
      calls,
      parameters: { beginDate: new Date("2026-12-09T12:00:00Z") },
      response: `${HEADER_PT}\n`,
    }),
  );
  assert.equal(calls[0].qs.beginDate, "2026-12-09");
});

// Luxon DateTime falso: só precisa expor toJSDate() (o instante), como o DateTime real.
function fakeDateTime(utcIso: string) {
  return { toJSDate: () => new Date(utcIso), toISO: () => utcIso, isLuxonDateTime: true };
}

async function daysFor(
  begin: unknown,
  timezone = "America/Sao_Paulo",
): Promise<unknown> {
  const calls: Call[] = [];
  await run(
    fakeContext({ calls, timezone, parameters: { beginDate: begin, endDate: "2026-12-31" }, response: `${HEADER_PT}\n` }),
  );
  return calls[0].qs.beginDate;
}

// 2026-12-10 01:30 UTC = 2026-12-09 22:30 em America/Sao_Paulo (UTC-3).
const NEAR_MIDNIGHT = "2026-12-10T01:30:00.000Z";

test("regra única: todo tipo de entrada do mesmo instante vira o dia no fuso do workflow", async () => {
  const inputs: unknown[] = [
    NEAR_MIDNIGHT,
    "2026-12-09T22:30:00-03:00",
    "2026-12-10T04:30:00+03:00",
    new Date(NEAR_MIDNIGHT),
    fakeDateTime(NEAR_MIDNIGHT),
  ];
  for (const input of inputs) {
    assert.equal(await daysFor(input), "2026-12-09", `entrada ${String(input)}`);
  }
});

test("$now perto da meia-noite em America/Sao_Paulo usa o dia local, não o UTC", async () => {
  // $now como DateTime e como texto ISO com fuso (o que n8n gera ao converter para string).
  assert.equal(await daysFor(fakeDateTime("2026-12-10T02:59:59.000Z")), "2026-12-09");
  assert.equal(await daysFor(fakeDateTime("2026-12-10T03:00:00.000Z")), "2026-12-10");
  assert.equal(await daysFor("2026-12-09T23:30:00.000-03:00"), "2026-12-09");
});

test("mesmo instante muda de dia conforme o fuso do workflow", async () => {
  assert.equal(await daysFor(new Date(NEAR_MIDNIGHT), "UTC"), "2026-12-10");
  assert.equal(await daysFor(new Date(NEAR_MIDNIGHT), "Asia/Tokyo"), "2026-12-10");
  assert.equal(await daysFor(new Date("2026-12-10T20:00:00Z"), "Asia/Tokyo"), "2026-12-11");
});

test("texto yyyy-MM-dd passa direto, sem depender do fuso", async () => {
  assert.equal(await daysFor("2026-12-09", "Asia/Tokyo"), "2026-12-09");
  assert.equal(await daysFor("2026-12-09", "America/Sao_Paulo"), "2026-12-09");
});

test("texto com hora e sem fuso usa o dia escrito (relógio do workflow)", async () => {
  assert.equal(await daysFor("2026-12-09T22:30:00", "America/Sao_Paulo"), "2026-12-09");
});

test("Date inválido e fuso inválido falham com NodeOperationError", async () => {
  await assert.rejects(
    runOperation(fakeContext({ parameters: { beginDate: new Date("x") }, response: "" })),
    (e) => e instanceof NodeOperationError,
  );
  await assert.rejects(
    runOperation(
      fakeContext({ timezone: "Nao/Existe", parameters: { beginDate: new Date(NEAR_MIDNIGHT) }, response: "" }),
    ),
    (e) => e instanceof NodeOperationError && /Nao\/Existe/.test(e.message),
  );
});

test("corpo com marcador de erro do stream falha com NodeOperationError", async () => {
  await assert.rejects(
    run(fakeContext({ response: `${HEADER_PT}\n${ROW1}\n---Error when generating csv file---\n` })),
    /---Error when generating csv file---|interrompid/,
  );
});

test("linha com número de colunas diferente do cabeçalho falha", async () => {
  await assert.rejects(
    run(fakeContext({ response: `${HEADER_PT}\nNatal;t1;5511900000000\n` })),
    /colunas/,
  );
});

test("beginDate maior que endDate falha sem chamar a API", async () => {
  const calls: Call[] = [];
  await assert.rejects(
    run(
      fakeContext({
        calls,
        parameters: { beginDate: "2026-12-10", endDate: "2026-12-01" },
        response: "",
      }),
    ),
    /data inicial deve ser menor ou igual à data final/,
  );
  assert.equal(calls.length, 0);
});

test("data inválida falha sem chamar a API", async () => {
  const calls: Call[] = [];
  for (const beginDate of ["", "ontem", "2026-13-40"]) {
    await assert.rejects(
      run(fakeContext({ calls, parameters: { beginDate }, response: "" })),
      /Data Inicial inválida/,
    );
  }
  assert.equal(calls.length, 0);
});

test("slug vazio falha sem chamar a API", async () => {
  const calls: Call[] = [];
  await assert.rejects(
    run(fakeContext({ calls, parameters: { companySlug: "  " }, response: "" })),
    /Slug da Empresa/,
  );
  assert.equal(calls.length, 0);
});

test("403 vira mensagem citando read_dashboard e company-slug", async () => {
  await assert.rejects(
    run(fakeContext({ error: Object.assign(new Error("Forbidden"), { httpCode: "403" }) })),
    (error: Error) => /read_dashboard/.test(error.message) && /company-slug/.test(error.message),
  );
});

test("401 vira mensagem sobre a API Key", async () => {
  await assert.rejects(
    run(fakeContext({ error: Object.assign(new Error("Unauthorized"), { httpCode: "401" }) })),
    /API Key/,
  );
});

test("401 e 403 são reconhecidos pelo fallback da mensagem (status code NNN)", async () => {
  await assert.rejects(
    runOperation(fakeContext({ error: new Error("Request failed with status code 401") })),
    (e) => e instanceof NodeOperationError && /API Key/.test(e.message),
  );
  await assert.rejects(
    runOperation(fakeContext({ error: new Error("Request failed with status code 403") })),
    (e) => e instanceof NodeOperationError && /read_dashboard/.test(e.message),
  );
});

test("401 e 403 lidos de response.status", async () => {
  await assert.rejects(
    run(fakeContext({ error: Object.assign(new Error("x"), { response: { status: 403 } }) })),
    /read_dashboard/,
  );
});

test("erros de validação são NodeOperationError", async () => {
  for (const parameters of [
    { companySlug: " " },
    { beginDate: "ontem" },
    { beginDate: "2026-12-10", endDate: "2026-12-01" },
  ]) {
    await assert.rejects(
      runOperation(fakeContext({ parameters, response: "" })),
      (e) => e instanceof NodeOperationError,
    );
  }
});

test("401 com continueOnFail devolve 1 item com error", async () => {
  const [output] = await run(
    fakeContext({
      continueOnFail: true,
      error: Object.assign(new Error("Unauthorized"), { httpCode: "401" }),
    }),
  );
  assert.equal(output.length, 1);
  assert.equal(typeof output[0].json.error, "string");
  assert.deepEqual(output[0].pairedItem, { item: 0 });
});

test("cabeçalho inesperado falha listando o cabeçalho recebido", async () => {
  await assert.rejects(
    run(fakeContext({ response: "Foo;Bar\n1;2\n" })),
    /Foo;Bar/,
  );
});

test("operação desconhecida de campaign falha", async () => {
  await assert.rejects(
    run(fakeContext({ parameters: { operation: "xyz" } })),
    /Operação desconhecida/,
  );
});

test("resource chat continua devolvendo 1 item por item de entrada", async () => {
  const calls: Call[] = [];
  const [output] = await run(
    fakeContext({
      calls,
      parameters: { resource: "chat", operation: "list", perPage: 10, cursor: "" },
      response: { data: [] },
    }),
  );
  assert.equal(output.length, 1);
  assert.deepEqual(output[0].json, { data: [] });
  assert.deepEqual(output[0].pairedItem, { item: 0 });
});
