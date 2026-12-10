import { test } from "node:test";
import assert from "node:assert/strict";

import { NodeOperationError } from "n8n-workflow";

import { normalizeRows, parseCsv } from "./csv";
const NODE = { name: "Chatlabs", type: "chatlabsNodes", typeVersion: 1, position: [0, 0], parameters: {} } as never;

const parse = (text: string) => parseCsv(text, NODE);
const normalize = (rows: string[][]) => normalizeRows(rows, NODE);

const BOM = "﻿";

const HEADER_PT =
  "Campanha;Modelo de Mensagem;Telefone de Envio;Protocolo;Contato;Telefone;Status Envio;Erro Envio;Código Erro;Descrição Erro;Status META;Última Atualização Status;Data Envio";
const HEADER_EN =
  "Campaign;Template;Sending Phone;Protocol;Contact;Phone;Send Status;Send Error;Error Code;Error Description;META Status;Last Status Update;Send Date";
const HEADER_ES =
  "Campaña;Plantilla;Teléfono de Envío;Protocolo;Contacto;Teléfono;Estado de Envío;Error de Envío;Código de Error;Descripción del Error;Estado META;Última Actualización de Estado;Fecha de Envío";

test("parseCsv remove BOM e separa por ;", () => {
  assert.deepEqual(parse(`${BOM}a;b;c\n1;2;3\n`), [
    ["a", "b", "c"],
    ["1", "2", "3"],
  ]);
});

test("parseCsv aceita \\r\\n e ignora linha vazia no fim", () => {
  assert.deepEqual(parse("a;b\r\n1;2\r\n\r\n"), [
    ["a", "b"],
    ["1", "2"],
  ]);
});

test("parseCsv mantém ; dentro de aspas e tira as aspas externas", () => {
  assert.deepEqual(parse('a;b\n"Black Friday; 50%";x\n'), [
    ["a", "b"],
    ["Black Friday; 50%", "x"],
  ]);
});

test("parseCsv entende aspas escapadas e quebra de linha dentro de aspas", () => {
  assert.deepEqual(parse('a;b\n"disse ""oi""\nde novo";x\n'), [
    ["a", "b"],
    ['disse "oi"\nde novo', "x"],
  ]);
});

test("parseCsv mantém campos vazios", () => {
  assert.deepEqual(parse("a;b;c\n1;;3"), [
    ["a", "b", "c"],
    ["1", "", "3"],
  ]);
});

test("parseCsv de texto vazio devolve lista vazia", () => {
  assert.deepEqual(parse(""), []);
  assert.deepEqual(parse(BOM), []);
});

test("normalizeRows pt_BR normaliza campos e status", () => {
  const rows = parse(
    `${BOM}${HEADER_PT}\n` +
      "Natal;tpl_natal;+55 (11) 91234-5678;P-1;  Maria  ;5511987654321;Enviado;;;;Entregue;2026-12-09 10:01:00;2026-12-09 10:00:00\n",
  );
  assert.deepEqual(normalize(rows), [
    {
      campaign: "Natal",
      template: "tpl_natal",
      senderPhone: "5511912345678",
      protocol: "P-1",
      contactName: "Maria",
      phone: "5511987654321",
      sendStatus: "finished",
      sendStatusLabel: "Enviado",
      sendError: null,
      errorCode: null,
      errorDescription: null,
      metaStatus: "delivered",
      metaStatusLabel: "Entregue",
      metaStatusUpdatedAt: "2026-12-09 10:01:00",
      sentAt: "2026-12-09 10:00:00",
    },
  ]);
});

test("normalizeRows com erro: campos de erro preenchidos e metaStatus nulo", () => {
  const rows = parse(
    `${HEADER_PT}\n` +
      'BF;t;5511900000000;;;5511911111111;Erro;"falha ""x""\nlinha 2";131026;Mensagem não entregável;;;2026-12-09 10:00:00\n',
  );
  const [row] = normalize(rows);
  assert.equal(row.sendStatus, "error");
  assert.equal(row.sendError, 'falha "x"\nlinha 2');
  assert.equal(row.errorCode, "131026");
  assert.equal(row.errorDescription, "Mensagem não entregável");
  assert.equal(row.metaStatus, null);
  assert.equal(row.metaStatusLabel, null);
  assert.equal(row.metaStatusUpdatedAt, null);
  assert.equal(row.protocol, null);
  assert.equal(row.contactName, null);
});

test("normalizeRows en_US", () => {
  const rows = parse(
    `${HEADER_EN}\nXmas;t;5511900000000;;Bob;5511911111111;Sent;;;;Read;2026-12-09 10:01:00;2026-12-09 10:00:00\n`,
  );
  const [row] = normalize(rows);
  assert.equal(row.campaign, "Xmas");
  assert.equal(row.sendStatus, "finished");
  assert.equal(row.metaStatus, "read");
  assert.equal(row.contactName, "Bob");
});

test("normalizeRows es_ES", () => {
  const rows = parse(
    `${HEADER_ES}\nNavidad;t;5511900000000;;Ana;5511911111111;En cola;;;;Fallido;;2026-12-09 10:00:00\n`,
  );
  const [row] = normalize(rows);
  assert.equal(row.campaign, "Navidad");
  assert.equal(row.sendStatus, "inQueue");
  assert.equal(row.metaStatus, "failed");
});

test("normalizeRows reconhece todos os códigos de status em pt_BR", () => {
  const labels: Record<string, string> = {
    "Na fila": "inQueue",
    Iniciado: "started",
    Enviado: "finished",
    Cancelado: "canceled",
    Erro: "error",
  };
  for (const [label, code] of Object.entries(labels)) {
    const [row] = normalize(
      parse(`${HEADER_PT}\nC;t;1;;;2;${label};;;;;;2026-12-09 10:00:00\n`),
    );
    assert.equal(row.sendStatus, code, label);
  }
});

test("normalizeRows: status desconhecido vira código nulo e mantém o rótulo", () => {
  const [row] = normalize(
    parse(`${HEADER_PT}\nC;t;1;;;2;Marciano;;;;;;2026-12-09 10:00:00\n`),
  );
  assert.equal(row.sendStatus, null);
  assert.equal(row.sendStatusLabel, "Marciano");
});

test("normalizeRows com só cabeçalho devolve lista vazia", () => {
  assert.deepEqual(normalize(parse(`${BOM}${HEADER_PT}\n`)), []);
});

test("normalizeRows sem nenhuma linha devolve lista vazia", () => {
  assert.deepEqual(normalize([]), []);
});

test("normalizeRows com cabeçalho desconhecido lista o cabeçalho recebido", () => {
  const rows = parse("Foo;Bar\n1;2\n");
  assert.throws(
    () => normalize(rows),
    (error: Error) =>
      /Cabeçalho inesperado/.test(error.message) &&
      error.message.includes("Foo;Bar"),
  );
});

test("normalizeRows sem a coluna de campanha falha listando o cabeçalho recebido", () => {
  const header = HEADER_PT.replace("Campanha;", "");
  assert.throws(
    () => normalize(parse(`${header}\n`)),
    (error: Error) => error.message.includes(header),
  );
});

test("parseCsv falha com NodeOperationError quando o corpo traz o marcador de erro do stream", () => {
  const body = `${BOM}${HEADER_PT}\nNatal;t1;5511900000000;P1;Ana;5511911111111;Enviado;;;;Lido;;2026-12-09 10:00:00\n---Error when generating csv file---\n`;
  assert.throws(
    () => parse(body),
    (error: unknown) =>
      error instanceof NodeOperationError && /interrompid|---Error when generating csv file---/.test(error.message),
  );
});

test("parseCsv detecta o marcador mesmo colado ao fim de uma linha", () => {
  assert.throws(
    () => parse(`a;b\n1;2---Error when generating csv file---`),
    NodeOperationError,
  );
});

test("parseCsv falha com NodeOperationError quando o corpo termina dentro de aspas não fechadas", () => {
  assert.throws(
    () => parse(`a;b\n1;"2026-12-0`),
    (error: unknown) => error instanceof NodeOperationError && /aspas/.test(error.message),
  );
});

test("parseCsv aceita aspas fechadas no fim do corpo", () => {
  assert.deepEqual(parse(`a;b\n1;"2"`), [["a", "b"], ["1", "2"]]);
});

test("normalizeRows falha com NodeOperationError quando a linha tem menos colunas que o cabeçalho", () => {
  const rows = parse(`${HEADER_PT}\nNatal;t1;5511900000000\n`);
  assert.throws(
    () => normalize(rows),
    (error: unknown) =>
      error instanceof NodeOperationError && /linha 2/.test(error.message) && /3/.test(error.message) && /13/.test(error.message),
  );
});

test("normalizeRows falha com NodeOperationError quando a linha tem mais colunas que o cabeçalho", () => {
  const rows = parse(`${HEADER_PT}\nNatal;t1;5511900000000;P1;Ana;5511911111111;Enviado;;;;Lido;;2026-12-09 10:00:00;extra\n`);
  assert.throws(() => normalize(rows), NodeOperationError);
});
