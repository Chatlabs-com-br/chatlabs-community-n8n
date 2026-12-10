import { test } from "node:test";
import assert from "node:assert/strict";
import { IDataObject, IExecuteFunctions, INodeExecutionData } from "n8n-workflow";

import { ChatlabsNodes } from "../../ChatlabsNodes.node";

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

// Luxon DateTime falso: toISO() sai no fuso da instância; toUTC() converte para UTC.
function fakeDateTime(utcIso: string, offsetHours: number) {
  const local = new Date(new Date(utcIso).getTime() + offsetHours * 3600000);
  const sign = offsetHours < 0 ? "-" : "+";
  const hh = String(Math.abs(offsetHours)).padStart(2, "0");
  const toISO = () => `${local.toISOString().slice(0, -1)}${sign}${hh}:00`;
  return { toISO, toUTC: () => fakeDateTime(utcIso, 0), isLuxonDateTime: true };
}

test("Date e DateTime do Luxon viram o mesmo dia UTC, mesmo com fuso da instância diferente", async () => {
  // 2026-12-10 01:30 UTC = 2026-12-09 22:30 em UTC-3
  const instant = "2026-12-10T01:30:00.000Z";
  const calls: Call[] = [];
  await run(
    fakeContext({
      calls,
      parameters: { beginDate: new Date(instant), endDate: fakeDateTime(instant, -3) },
      response: `${HEADER_PT}\n`,
    }),
  );
  assert.deepEqual(calls[0].qs, { beginDate: "2026-12-10", endDate: "2026-12-10" });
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
