import { IExecuteFunctions, INodeProperties, IDataObject } from "n8n-workflow";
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
      "Formato yyyy-mm-dd (UTC). Aceita também data ISO ou data de expressão. Intervalos grandes geram muitos itens",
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
      "Formato yyyy-mm-dd (UTC), inclusiva. Deve ser maior ou igual à data inicial",
  },
];

// Datas Date e DateTime (Luxon) são convertidas para UTC e cortadas em yyyy-mm-dd, a mesma
// regra do texto ISO com "Z". O fuso da instância n8n não influencia o dia enviado à API.
function toDay(value: unknown, label: string): string {
  let raw: string;
  if (value instanceof Date) {
    raw = Number.isNaN(value.getTime()) ? "" : value.toISOString();
  } else if (value && typeof (value as { toISO?: unknown }).toISO === "function") {
    // Luxon DateTime: converte para UTC antes de cortar o dia (mesma regra do Date).
    const dt = value as { toISO: () => string; toUTC?: () => { toISO: () => string } };
    raw = String((typeof dt.toUTC === "function" ? dt.toUTC() : dt).toISO());
  } else {
    raw = String(value ?? "").trim();
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (match) {
    const [, y, m, d] = match;
    const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (
      date.getUTCFullYear() === Number(y) &&
      date.getUTCMonth() === Number(m) - 1 &&
      date.getUTCDate() === Number(d)
    ) {
      return `${y}-${m}-${d}`;
    }
  }
  throw new Error(`${label} inválida: use o formato yyyy-mm-dd.`);
}

function statusOf(error: unknown): number | undefined {
  const e = error as {
    httpCode?: string | number;
    statusCode?: number;
    response?: { status?: number };
  };
  const code = e?.httpCode ?? e?.statusCode ?? e?.response?.status;
  return code === undefined ? undefined : Number(code);
}

export async function execute(
  context: IExecuteFunctions,
  i: number,
  baseUrl: string,
  headers: Record<string, string>,
): Promise<IDataObject[]> {
  const companySlug = String(context.getNodeParameter("companySlug", i) ?? "").trim();
  if (!companySlug) throw new Error("O campo Slug da Empresa é obrigatório.");

  const beginDate = toDay(context.getNodeParameter("beginDate", i), "Data Inicial");
  const endDate = toDay(context.getNodeParameter("endDate", i), "Data Final");
  if (beginDate > endDate) {
    throw new Error("A data inicial deve ser menor ou igual à data final.");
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
      throw new Error(
        "Não autorizado (401): confira a API Key da credencial chatlabsApi.",
      );
    }
    if (status === 403) {
      throw new Error(
        "Acesso negado (403): a credencial precisa da permissão read_dashboard e o company-slug deve ser da mesma empresa do token.",
      );
    }
    throw error;
  }

  const body = Buffer.isBuffer(response) ? response.toString("utf8") : String(response ?? "");
  const node = context.getNode();
  return normalizeRows(parseCsv(body, node), node);
}
