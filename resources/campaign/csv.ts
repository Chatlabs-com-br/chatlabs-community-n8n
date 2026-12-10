import { IDataObject, INode, NodeOperationError } from "n8n-workflow";

// Texto que a API escreve no corpo quando o stream do CSV falha no meio
// (chatlabs-api-main: generic-export-csv-stream.use-case.ts).
const STREAM_ERROR_MARKER = "---Error when generating csv file---";

// Lê o CSV do relatório de campanhas: BOM opcional, separador ";", aspas com "" e
// quebra de linha dentro de aspas. Linhas totalmente vazias são ignoradas.
// Falha se o corpo contém o marcador de erro do stream (relatório incompleto).
export function parseCsv(text: string, node: INode): string[][] {
  if (text.includes(STREAM_ERROR_MARKER)) {
    throw new NodeOperationError(
      node,
      `A API interrompeu a geração do CSV (marcador "${STREAM_ERROR_MARKER}" no corpo). O relatório está incompleto: tente um intervalo menor ou repita a execução.`,
    );
  }
  const input = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    endField();
    if (!(row.length === 1 && row[0] === "")) rows.push(row);
    row = [];
  };

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ";") {
      endField();
    } else if (char === "\r") {
      if (input[i + 1] === "\n") i++;
      endRow();
    } else if (char === "\n") {
      endRow();
    } else {
      field += char;
    }
  }
  if (inQuotes) {
    throw new NodeOperationError(
      node,
      "O CSV termina dentro de aspas não fechadas: o corpo foi cortado e o relatório está incompleto. Tente um intervalo menor ou repita a execução.",
    );
  }
  if (field !== "" || row.length > 0) endRow();
  return rows;
}

type Column =
  | "campaign"
  | "template"
  | "senderPhone"
  | "protocol"
  | "contactName"
  | "phone"
  | "sendStatus"
  | "sendError"
  | "errorCode"
  | "errorDescription"
  | "metaStatus"
  | "metaStatusUpdatedAt"
  | "sentAt";

type Language = {
  headers: Record<Column, string>;
  sendStatus: Record<string, string>;
  metaStatus: Record<string, string>;
};

// Textos iguais aos de `exportCampaignChats` em src/common/lang/*.ts da API.
const LANGUAGES: Language[] = [
  {
    headers: {
      campaign: "Campanha",
      template: "Modelo de Mensagem",
      senderPhone: "Telefone de Envio",
      protocol: "Protocolo",
      contactName: "Contato",
      phone: "Telefone",
      sendStatus: "Status Envio",
      sendError: "Erro Envio",
      errorCode: "Código Erro",
      errorDescription: "Descrição Erro",
      metaStatus: "Status META",
      metaStatusUpdatedAt: "Última Atualização Status",
      sentAt: "Data Envio",
    },
    sendStatus: {
      "Na fila": "inQueue",
      Iniciado: "started",
      Enviado: "finished",
      Cancelado: "canceled",
      Erro: "error",
    },
    metaStatus: {
      Enviado: "sent",
      Entregue: "delivered",
      Lido: "read",
      Falhou: "failed",
    },
  },
  {
    headers: {
      campaign: "Campaign",
      template: "Template",
      senderPhone: "Sending Phone",
      protocol: "Protocol",
      contactName: "Contact",
      phone: "Phone",
      sendStatus: "Send Status",
      sendError: "Send Error",
      errorCode: "Error Code",
      errorDescription: "Error Description",
      metaStatus: "META Status",
      metaStatusUpdatedAt: "Last Status Update",
      sentAt: "Send Date",
    },
    sendStatus: {
      "In queue": "inQueue",
      Started: "started",
      Sent: "finished",
      Canceled: "canceled",
      Error: "error",
    },
    metaStatus: {
      Sent: "sent",
      Delivered: "delivered",
      Read: "read",
      Failed: "failed",
    },
  },
  {
    headers: {
      campaign: "Campaña",
      template: "Plantilla",
      senderPhone: "Teléfono de Envío",
      protocol: "Protocolo",
      contactName: "Contacto",
      phone: "Teléfono",
      sendStatus: "Estado de Envío",
      sendError: "Error de Envío",
      errorCode: "Código de Error",
      errorDescription: "Descripción del Error",
      metaStatus: "Estado META",
      metaStatusUpdatedAt: "Última Actualización de Estado",
      sentAt: "Fecha de Envío",
    },
    sendStatus: {
      "En cola": "inQueue",
      Iniciado: "started",
      Enviado: "finished",
      Cancelado: "canceled",
      Error: "error",
    },
    metaStatus: {
      Enviado: "sent",
      Entregado: "delivered",
      Leído: "read",
      Fallido: "failed",
    },
  },
];

const COLUMNS = Object.keys(LANGUAGES[0].headers) as Column[];

function findLanguage(header: string[]): Language | undefined {
  const names = header.map((name) => name.trim());
  return LANGUAGES.find((language) =>
    COLUMNS.every((column) => names.includes(language.headers[column])),
  );
}

const text = (value: string | undefined): string | null => {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
};

const digits = (value: string | undefined): string =>
  (value ?? "").replace(/\D/g, "");

// Converte as linhas do CSV (a primeira é o cabeçalho) em itens normalizados.
export function normalizeRows(rows: string[][], node: INode): IDataObject[] {
  if (rows.length === 0) return [];

  const [header, ...lines] = rows;
  const language = findLanguage(header);
  if (!language) {
    throw new NodeOperationError(
      node,
      `Cabeçalho inesperado no relatório de campanhas. Recebido: ${header.join(";")}`,
    );
  }
  lines.forEach((line, n) => {
    if (line.length !== header.length) {
      throw new NodeOperationError(
        node,
        `CSV inválido: a linha ${n + 2} (contando o cabeçalho) tem ${line.length} colunas, mas o cabeçalho tem ${header.length}. O relatório pode estar truncado ou corrompido.`,
      );
    }
  });

  const index = {} as Record<Column, number>;
  const names = header.map((name) => name.trim());
  for (const column of COLUMNS) index[column] = names.indexOf(language.headers[column]);

  return lines.map((line) => {
    const cell = (column: Column) => line[index[column]];
    const sendStatusLabel = text(cell("sendStatus"));
    const metaStatusLabel = text(cell("metaStatus"));
    return {
      campaign: (cell("campaign") ?? "").trim(),
      template: (cell("template") ?? "").trim(),
      senderPhone: digits(cell("senderPhone")),
      protocol: text(cell("protocol")),
      contactName: text(cell("contactName")),
      phone: digits(cell("phone")),
      sendStatus: sendStatusLabel ? language.sendStatus[sendStatusLabel] ?? null : null,
      sendStatusLabel,
      sendError: text(cell("sendError")),
      errorCode: text(cell("errorCode")),
      errorDescription: text(cell("errorDescription")),
      metaStatus: metaStatusLabel ? language.metaStatus[metaStatusLabel] ?? null : null,
      metaStatusLabel,
      metaStatusUpdatedAt: text(cell("metaStatusUpdatedAt")),
      sentAt: text(cell("sentAt")),
    };
  });
}
