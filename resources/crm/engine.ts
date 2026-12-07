import { IDataObject, IExecuteFunctions, INodeProperties } from "n8n-workflow";
import { crmRequest, csv, parseJson } from "./utils";

// Descrição declarativa de uma operação da API pública. O motor gera os campos
// do node e monta a requisição, para o contrato (campos/rotas) ficar num lugar só.

export type ParamType =
  | "string"
  | "number"
  | "boolean"
  | "options"
  | "json"
  | "csv" // texto separado por vírgula -> array
  | "contacts"; // lista de contatos do card (contacts[])

export interface Param {
  // Chave enviada à API. Aceita "a.b" para montar objeto aninhado (ex.: external_data.chat_id).
  key: string;
  label: string;
  type: ParamType;
  in: "path" | "qs" | "body";
  required?: boolean;
  default?: string | number | boolean;
  options?: { name: string; value: string | number }[];
  description?: string;
  placeholder?: string;
}

export interface Operation {
  value: string;
  name: string;
  action: string;
  description?: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  // Rota relativa a /api/, com {chave} para parâmetros de path.
  path: string;
  params: Param[];
}

export interface Resource {
  value: string; // valor do campo "Recurso"
  label: string;
  operations: Operation[];
}

const slug = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, "_");
const reqName = (r: string, o: string, key: string) => `${r}__${o}__${slug(key)}`;
const addName = (r: string, o: string) => `${r}__${o}__additional`;

function propFor(p: Param, name: string, extra: Partial<INodeProperties>): INodeProperties {
  const base: any = {
    displayName: p.label,
    name,
    description: p.description,
    placeholder: p.placeholder,
    ...extra,
  };
  switch (p.type) {
    case "number":
      base.type = "number";
      base.default = p.default ?? 0;
      break;
    case "boolean":
      base.type = "boolean";
      base.default = p.default ?? false;
      break;
    case "options":
      base.type = "options";
      base.options = p.options;
      base.default = p.default ?? (p.options ? p.options[0].value : "");
      break;
    case "json":
      base.type = "json";
      base.default = p.default ?? "";
      break;
    case "contacts":
      base.type = "fixedCollection";
      base.typeOptions = { multipleValues: true };
      base.placeholder = "Adicionar contato";
      base.default = {};
      base.options = [
        {
          displayName: "Contato",
          name: "contact",
          values: [
            { displayName: "Nome", name: "name", type: "string", default: "", required: true },
            {
              displayName: "CPF",
              name: "cpf",
              type: "string",
              default: "",
              description: "Formatado, 14 caracteres (000.000.000-00), e válido",
            },
            { displayName: "E-mail", name: "email", type: "string", default: "" },
            {
              displayName: "Telefone",
              name: "phone",
              type: "string",
              default: "",
              description:
                "Formato internacional com + e DDI (ex.: +5511999998888). Sem o +, a validação da API recusa",
            },
            { displayName: "Cargo / Responsabilidade", name: "responsability", type: "string", default: "" },
          ],
        },
      ];
      break;
    default:
      base.type = "string";
      base.default = p.default ?? "";
  }
  return base as INodeProperties;
}

export function resourceOperationOptions(r: Resource): INodeProperties {
  return {
    displayName: "Operação",
    name: "operation",
    type: "options",
    noDataExpression: true,
    displayOptions: { show: { resource: [r.value] } },
    options: r.operations.map((o) => ({
      name: o.name,
      value: o.value,
      action: o.action,
      description: o.description,
    })),
    default: r.operations[0].value,
  };
}

export function resourceFields(r: Resource): INodeProperties[] {
  const out: INodeProperties[] = [];
  for (const op of r.operations) {
    const show = { resource: [r.value], operation: [op.value] };
    for (const p of op.params.filter((p) => p.required)) {
      out.push(propFor(p, reqName(r.value, op.value, p.key), { displayOptions: { show }, required: true }));
    }
    const optional = op.params.filter((p) => !p.required);
    if (optional.length) {
      out.push({
        displayName: "Campos Adicionais",
        name: addName(r.value, op.value),
        type: "collection",
        placeholder: "Adicionar campo",
        default: {},
        displayOptions: { show },
        options: optional.map((p) => propFor(p, p.key, {})),
      });
    }
  }
  return out;
}

function setPath(target: IDataObject, key: string, value: any) {
  const parts = key.split(".");
  let cur = target;
  for (let n = 0; n < parts.length - 1; n++) {
    const next = cur[parts[n]];
    if (typeof next !== "object" || next === null || Array.isArray(next)) cur[parts[n]] = {};
    cur = cur[parts[n]] as IDataObject;
  }
  const last = parts[parts.length - 1];
  const prev = cur[last];
  if (
    prev && typeof prev === "object" && !Array.isArray(prev) &&
    value && typeof value === "object" && !Array.isArray(value)
  ) {
    cur[last] = { ...(prev as IDataObject), ...(value as IDataObject) };
  } else {
    cur[last] = value;
  }
}

function convert(context: IExecuteFunctions, p: Param, raw: unknown, i: number): unknown {
  if (p.type === "csv") return csv(raw);
  if (p.type === "json") return parseJson(context, raw, p.label, i);
  if (p.type === "contacts") {
    const list = ((raw as IDataObject)?.contact as IDataObject[]) ?? [];
    return list.map((c) => {
      const out: IDataObject = {};
      for (const [k, v] of Object.entries(c)) if (v !== "" && v !== undefined) out[k] = v;
      return out;
    });
  }
  return raw;
}

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null || v === "") return true;
  if (Array.isArray(v) && v.length === 0) return true;
  return false;
}

export async function executeResource(
  r: Resource,
  context: IExecuteFunctions,
  i: number,
  operation: string,
): Promise<IDataObject | IDataObject[]> {
  const op = r.operations.find((o) => o.value === operation);
  if (!op) throw new Error(`Operação desconhecida: ${operation}`);

  const additional = context.getNodeParameter(addName(r.value, op.value), i, {}) as IDataObject;
  const qs: IDataObject = {};
  const body: IDataObject = {};
  let path = op.path;

  for (const p of op.params) {
    const raw = p.required
      ? context.getNodeParameter(reqName(r.value, op.value, p.key), i)
      : additional[p.key];
    if (!p.required && raw === undefined) continue;
    const value = convert(context, p, raw, i);

    if (p.in === "path") {
      path = path.replace(`{${p.key}}`, encodeURIComponent(String(value)));
    } else if (p.in === "qs") {
      if (!isEmpty(value)) qs[p.key] = value as IDataObject[string];
    } else if (!isEmpty(value) || p.type === "boolean" || p.type === "number") {
      // booleano e número adicionados pelo usuário são sempre enviados (0 e false são válidos)
      setPath(body, p.key, value);
    }
  }

  // order_by exige column e direction juntos.
  if (qs["order_by[column]"] && !qs["order_by[direction]"]) qs["order_by[direction]"] = "asc";
  if (qs["order_by[direction]"] && !qs["order_by[column]"]) delete qs["order_by[direction]"];

  const hasBody = op.method === "POST" || op.method === "PUT";
  return crmRequest(context, i, op.method, path, {
    qs,
    body: hasBody ? body : undefined,
  });
}

// Parâmetros reutilizados.
export const idParam = (label = "ID"): Param => ({
  key: "id",
  label,
  type: "string",
  in: "path",
  required: true,
  description: "UUID",
});

export const orderByParams: Param[] = [
  {
    key: "order_by[column]",
    label: "Ordenar Por",
    type: "options",
    in: "qs",
    options: [
      { name: "ID", value: "id" },
      { name: "Nome", value: "name" },
    ],
  },
  {
    key: "order_by[direction]",
    label: "Direção da Ordenação",
    type: "options",
    in: "qs",
    options: [
      { name: "Crescente", value: "asc" },
      { name: "Decrescente", value: "desc" },
    ],
  },
];

export const searchParam: Param = {
  key: "search",
  label: "Pesquisa",
  type: "string",
  in: "qs",
  description: "Máximo de 255 caracteres",
};

export const priorityParam: Param = {
  key: "priority",
  label: "Prioridade",
  type: "options",
  in: "body",
  options: [
    { name: "Baixa", value: "LOW" },
    { name: "Normal", value: "NORMAL" },
    { name: "Alta", value: "HIGH" },
    { name: "Urgente", value: "URGENT" },
  ],
};
