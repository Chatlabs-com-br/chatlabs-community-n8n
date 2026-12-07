"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.csv = csv;
exports.parseJson = parseJson;
exports.unwrap = unwrap;
exports.crmRequest = crmRequest;
const n8n_workflow_1 = require("n8n-workflow");
function csv(value) {
    if (typeof value !== "string")
        return [];
    return value
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
}
// Aceita objeto ou string JSON (campos do tipo json do n8n).
function parseJson(context, value, field, i) {
    if (value === undefined || value === null || value === "")
        return undefined;
    if (typeof value !== "string")
        return value;
    try {
        return JSON.parse(value);
    }
    catch {
        throw new n8n_workflow_1.NodeOperationError(context.getNode(), `JSON inválido em "${field}"`, {
            itemIndex: i,
        });
    }
}
// A API pública é um proxy: responde { status, body }. O status do upstream pode
// vir no corpo mesmo com HTTP 200 (ex.: 422 de validação), então checamos aqui.
function unwrap(context, response, i) {
    const res = response;
    if (res && typeof res === "object" && !Array.isArray(res) && "status" in res && "body" in res) {
        const status = Number(res.status);
        if (status >= 400) {
            const body = res.body;
            const message = body && typeof body === "object" && typeof body.message === "string"
                ? body.message
                : `Erro ${status} da API do CRM`;
            throw new n8n_workflow_1.NodeOperationError(context.getNode(), message, {
                itemIndex: i,
                description: typeof body === "string" ? body : JSON.stringify(body),
            });
        }
        const body = res.body;
        if (body === null || body === undefined)
            return { success: true, status };
        return body;
    }
    return (res !== null && res !== void 0 ? res : {});
}
async function crmRequest(context, i, method, path, opts = {}) {
    const credentials = await context.getCredentials("chatlabsCrmApi");
    const baseUrl = credentials.baseUrl.replace(/\/+$/, "");
    const response = await context.helpers.httpRequestWithAuthentication.call(context, "chatlabsCrmApi", {
        method,
        url: `${baseUrl}/api/${path}`,
        qs: opts.qs && Object.keys(opts.qs).length ? opts.qs : undefined,
        body: opts.body,
        headers: { accept: "application/json" },
        json: true,
    });
    return unwrap(context, response, i);
}
//# sourceMappingURL=utils.js.map