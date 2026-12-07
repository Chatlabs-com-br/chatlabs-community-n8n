import { IDataObject, IExecuteFunctions, NodeOperationError } from "n8n-workflow";

export function csv(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

// Aceita objeto ou string JSON (campos do tipo json do n8n).
export function parseJson(
  context: IExecuteFunctions,
  value: unknown,
  field: string,
  i: number,
): IDataObject | IDataObject[] | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") return value as IDataObject;
  try {
    return JSON.parse(value);
  } catch {
    throw new NodeOperationError(context.getNode(), `JSON inválido em "${field}"`, {
      itemIndex: i,
    });
  }
}

// A API pública é um proxy: responde { status, body }. O status do upstream pode
// vir no corpo mesmo com HTTP 200 (ex.: 422 de validação), então checamos aqui.
export function unwrap(
  context: IExecuteFunctions,
  response: unknown,
  i: number,
): IDataObject | IDataObject[] {
  const res = response as IDataObject;
  if (res && typeof res === "object" && !Array.isArray(res) && "status" in res && "body" in res) {
    const status = Number(res.status);
    if (status >= 400) {
      const body = res.body as IDataObject | string | null;
      const message =
        body && typeof body === "object" && typeof body.message === "string"
          ? body.message
          : `Erro ${status} da API do CRM`;
      throw new NodeOperationError(context.getNode(), message, {
        itemIndex: i,
        description: typeof body === "string" ? body : JSON.stringify(body),
      });
    }
    const body = res.body;
    if (body === null || body === undefined) return { success: true, status };
    return body as IDataObject | IDataObject[];
  }
  return (res ?? {}) as IDataObject;
}

export async function crmRequest(
  context: IExecuteFunctions,
  i: number,
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  opts: { qs?: IDataObject; body?: IDataObject } = {},
): Promise<IDataObject | IDataObject[]> {
  const credentials = await context.getCredentials("chatlabsCrmApi");
  const baseUrl = (credentials.baseUrl as string).replace(/\/+$/, "");
  const response = await context.helpers.httpRequestWithAuthentication.call(
    context,
    "chatlabsCrmApi",
    {
      method,
      url: `${baseUrl}/api/${path}`,
      qs: opts.qs && Object.keys(opts.qs).length ? opts.qs : undefined,
      body: opts.body,
      headers: { accept: "application/json" },
      json: true,
    },
  );
  return unwrap(context, response, i);
}
