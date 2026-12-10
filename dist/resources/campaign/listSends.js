"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fields = void 0;
exports.execute = execute;
const n8n_workflow_1 = require("n8n-workflow");
const csv_1 = require("./csv");
const show = { resource: ["campaign"], operation: ["listSends"] };
exports.fields = [
    {
        displayName: "Slug da Empresa",
        name: "companySlug",
        type: "string",
        displayOptions: { show },
        required: true,
        default: "",
        description: "Slug da empresa do token. Enviado no header company-slug. A credencial precisa da permissão read_dashboard",
    },
    {
        displayName: "Data Inicial",
        name: "beginDate",
        type: "string",
        displayOptions: { show },
        required: true,
        default: "",
        placeholder: "2026-12-09",
        description: "Formato yyyy-mm-dd. Data com hora, ISO ou de expressão ($now, $today) vira o dia no fuso do workflow. Intervalos grandes geram muitos itens",
    },
    {
        displayName: "Data Final",
        name: "endDate",
        type: "string",
        displayOptions: { show },
        required: true,
        default: "",
        placeholder: "2026-12-10",
        description: "Formato yyyy-mm-dd, inclusiva (mesma regra de fuso da data inicial). Deve ser maior ou igual à data inicial",
    },
];
// Regra única para qualquer entrada (texto ISO com ou sem fuso, Date, DateTime do Luxon):
// converte para o instante, olha o dia no fuso do workflow n8n (this.getTimezone()) e usa yyyy-MM-dd.
// Texto só com data (yyyy-MM-dd) passa direto. Texto com hora e sem fuso já está no relógio do workflow,
// então vale o dia escrito.
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})[T ]\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?$/;
function validDay(y, m, d) {
    const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    return (date.getUTCFullYear() === Number(y) &&
        date.getUTCMonth() === Number(m) - 1 &&
        date.getUTCDate() === Number(d));
}
function dayInZone(instant, timezone, node, label) {
    try {
        // "en-CA" formata como yyyy-MM-dd.
        return new Intl.DateTimeFormat("en-CA", {
            timeZone: timezone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(instant);
    }
    catch {
        throw new n8n_workflow_1.NodeOperationError(node, `${label}: não foi possível aplicar o fuso do workflow "${timezone}".`);
    }
}
function invalid(node, label) {
    return new n8n_workflow_1.NodeOperationError(node, `${label} inválida: use o formato yyyy-mm-dd.`);
}
function toDay(value, label, timezone, node) {
    var _a;
    let instant;
    if (value instanceof Date) {
        instant = value;
    }
    else if (value && typeof value.toJSDate === "function") {
        // Luxon DateTime: toJSDate() devolve o instante; o dia vem do fuso do workflow, não do zone do objeto.
        instant = value.toJSDate();
    }
    else {
        const raw = String(value !== null && value !== void 0 ? value : "").trim();
        const dateOnly = (_a = DATE_ONLY.exec(raw)) !== null && _a !== void 0 ? _a : WALL_CLOCK.exec(raw);
        if (dateOnly) {
            const [, y, m, d] = dateOnly;
            if (!validDay(y, m, d))
                throw invalid(node, label);
            return `${y}-${m}-${d}`;
        }
        // Texto com fuso explícito (Z ou ±hh:mm): só aceita se começa com data válida.
        const head = /^(\d{4})-(\d{2})-(\d{2})T/.exec(raw);
        if (!head || !validDay(head[1], head[2], head[3]))
            throw invalid(node, label);
        instant = new Date(raw);
    }
    if (!instant || Number.isNaN(instant.getTime()))
        throw invalid(node, label);
    return dayInZone(instant, timezone, node, label);
}
// Mesmo fallback de statusCodeOf em resources/client/clientTag.ts: lê o código do erro e,
// sem ele, de "status code NNN" na mensagem.
function statusOf(error) {
    var _a, _b, _c, _d;
    const e = error;
    const direct = Number((_c = (_b = (_a = e === null || e === void 0 ? void 0 : e.response) === null || _a === void 0 ? void 0 : _a.status) !== null && _b !== void 0 ? _b : e === null || e === void 0 ? void 0 : e.statusCode) !== null && _c !== void 0 ? _c : e === null || e === void 0 ? void 0 : e.httpCode);
    if (direct)
        return direct;
    const match = /status code (\d{3})/.exec(String((_d = e === null || e === void 0 ? void 0 : e.message) !== null && _d !== void 0 ? _d : ""));
    return match ? Number(match[1]) : undefined;
}
async function execute(context, i, baseUrl, headers) {
    var _a;
    const node = context.getNode();
    const companySlug = String((_a = context.getNodeParameter("companySlug", i)) !== null && _a !== void 0 ? _a : "").trim();
    if (!companySlug)
        throw new n8n_workflow_1.NodeOperationError(node, "O campo Slug da Empresa é obrigatório.");
    const timezone = context.getTimezone();
    const beginDate = toDay(context.getNodeParameter("beginDate", i), "Data Inicial", timezone, node);
    const endDate = toDay(context.getNodeParameter("endDate", i), "Data Final", timezone, node);
    if (beginDate > endDate) {
        throw new n8n_workflow_1.NodeOperationError(node, "A data inicial deve ser menor ou igual à data final.");
    }
    let response;
    try {
        response = await context.helpers.httpRequest({
            method: "GET",
            url: `${baseUrl}/reports/campaign-chats/csv`,
            headers: { ...headers, accept: "text/csv", "company-slug": companySlug },
            qs: { beginDate, endDate },
            json: false,
            timeout: 120000,
        });
    }
    catch (error) {
        const status = statusOf(error);
        if (status === 401) {
            throw new n8n_workflow_1.NodeOperationError(node, "Não autorizado (401): confira a API Key da credencial chatlabsApi.");
        }
        if (status === 403) {
            throw new n8n_workflow_1.NodeOperationError(node, "Acesso negado (403): a credencial precisa da permissão read_dashboard e o company-slug deve ser da mesma empresa do token.");
        }
        throw error;
    }
    const body = Buffer.isBuffer(response) ? response.toString("utf8") : String(response !== null && response !== void 0 ? response : "");
    return (0, csv_1.normalizeRows)((0, csv_1.parseCsv)(body, node), node);
}
//# sourceMappingURL=listSends.js.map