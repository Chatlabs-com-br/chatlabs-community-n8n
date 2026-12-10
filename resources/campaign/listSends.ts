import {
  IExecuteFunctions,
  INode,
  INodeProperties,
  IDataObject,
  NodeOperationError,
} from "n8n-workflow";
import { normalizeRows, parseCsv } from "./csv";

const show = { resource: ["campaign"], operation: ["listSends"] };

export const fields: INodeProperties[] = [
  {
    displayName: "Slug da Empresa",
    name: "companySlug",
    type: "string",
    displayOptions: { show },
    required: true,
    default: "",
    description:
      "Slug da empresa do token. Enviado no header company-slug. A credencial precisa da permissão read_dashboard",
  },
  {
    displayName: "Data Inicial",
    name: "beginDate",
    type: "string",
    displayOptions: { show },
    required: true,
    default: "",
    placeholder: "2026-12-09",
    description:
      "Formato yyyy-mm-dd. Data com hora, ISO ou de expressão ($now, $today) vira o dia no fuso do workflow. Intervalos grandes geram muitos itens",
  },
  {
    displayName: "Data Final",
    name: "endDate",
    type: "string",
    displayOptions: { show },
    required: true,
    default: "",
    placeholder: "2026-12-10",
    description:
      "Formato yyyy-mm-dd, inclusiva (mesma regra de fuso da data inicial). Deve ser maior ou igual à data inicial",
  },
];

// Regra única para qualquer entrada (texto ISO com ou sem fuso, Date, DateTime do Luxon):
// converte para o instante, olha o dia no fuso do workflow n8n (this.getTimezone()) e usa yyyy-MM-dd.
// Texto só com data (yyyy-MM-dd) passa direto. Texto com hora e sem fuso já está no relógio do workflow,
// então vale o dia escrito.
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})[T ]\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?$/;

function validDay(y: string, m: string, d: string): boolean {
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return (
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(m) - 1 &&
    date.getUTCDate() === Number(d)
  );
}

function dayInZone(instant: Date, timezone: string, node: INode, label: string): string {
  try {
    // "en-CA" formata como yyyy-MM-dd.
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(instant);
  } catch {
    throw new NodeOperationError(
      node,
      `${label}: não foi possível aplicar o fuso do workflow "${timezone}".`,
    );
  }
}

function invalid(node: INode, label: string): NodeOperationError {
  return new NodeOperationError(node, `${label} inválida: use o formato yyyy-mm-dd.`);
}

function toDay(value: unknown, label: string, timezone: string, node: INode): string {
  let instant: Date | undefined;
  if (value instanceof Date) {
    instant = value;
  } else if (value && typeof (value as { toJSDate?: unknown }).toJSDate === "function") {
    // Luxon DateTime: toJSDate() devolve o instante; o dia vem do fuso do workflow, não do zone do objeto.
    instant = (value as { toJSDate: () => Date }).toJSDate();
  } else {
    const raw = String(value ?? "").trim();
    const dateOnly = DATE_ONLY.exec(raw) ?? WALL_CLOCK.exec(raw);
    if (dateOnly) {
      const [, y, m, d] = dateOnly;
      if (!validDay(y, m, d)) throw invalid(node, label);
      return `${y}-${m}-${d}`;
    }
    // Texto com fuso explícito (Z ou ±hh:mm): só aceita se começa com data válida.
    const head = /^(\d{4})-(\d{2})-(\d{2})T/.exec(raw);
    if (!head || !validDay(head[1], head[2], head[3])) throw invalid(node, label);
    instant = new Date(raw);
  }
  if (!instant || Number.isNaN(instant.getTime())) throw invalid(node, label);
  return dayInZone(instant, timezone, node, label);
}

// Mesmo fallback de statusCodeOf em resources/client/clientTag.ts: lê o código do erro e,
// sem ele, de "status code NNN" na mensagem.
function statusOf(error: unknown): number | undefined {
  const e = error as
    | {
        httpCode?: string | number;
        statusCode?: number;
        response?: { status?: number };
        message?: string;
      }
    | undefined;
  const direct = Number(e?.response?.status ?? e?.statusCode ?? e?.httpCode);
  if (direct) return direct;
  const match = /status code (\d{3})/.exec(String(e?.message ?? ""));
  return match ? Number(match[1]) : undefined;
}

export async function execute(
  context: IExecuteFunctions,
  i: number,
  baseUrl: string,
  headers: Record<string, string>,
): Promise<IDataObject[]> {
  const node = context.getNode();
  const companySlug = String(context.getNodeParameter("companySlug", i) ?? "").trim();
  if (!companySlug) throw new NodeOperationError(node, "O campo Slug da Empresa é obrigatório.");

  const timezone = context.getTimezone();
  const beginDate = toDay(context.getNodeParameter("beginDate", i), "Data Inicial", timezone, node);
  const endDate = toDay(context.getNodeParameter("endDate", i), "Data Final", timezone, node);
  if (beginDate > endDate) {
    throw new NodeOperationError(node, "A data inicial deve ser menor ou igual à data final.");
  }

  let response: unknown;
  try {
    response = await context.helpers.httpRequest({
      method: "GET",
      url: `${baseUrl}/reports/campaign-chats/csv`,
      headers: { ...headers, accept: "text/csv", "company-slug": companySlug },
      qs: { beginDate, endDate },
      json: false,
      timeout: 120000,
    });
  } catch (error) {
    const status = statusOf(error);
    if (status === 401) {
      throw new NodeOperationError(
        node,
        "Não autorizado (401): confira a API Key da credencial chatlabsApi.",
      );
    }
    if (status === 403) {
      throw new NodeOperationError(
        node,
        "Acesso negado (403): a credencial precisa da permissão read_dashboard e o company-slug deve ser da mesma empresa do token.",
      );
    }
    throw error;
  }

  const body = Buffer.isBuffer(response) ? response.toString("utf8") : String(response ?? "");
  return normalizeRows(parseCsv(body, node), node);
}
