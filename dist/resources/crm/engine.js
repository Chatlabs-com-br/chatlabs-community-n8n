"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.priorityParam = exports.searchParam = exports.orderByParams = exports.idParam = void 0;
exports.resourceOperationOptions = resourceOperationOptions;
exports.resourceFields = resourceFields;
exports.executeResource = executeResource;
const utils_1 = require("./utils");
const slug = (s) => s.replace(/[^a-zA-Z0-9]+/g, "_");
const reqName = (r, o, key) => `${r}__${o}__${slug(key)}`;
const addName = (r, o) => `${r}__${o}__additional`;
function propFor(p, name, extra) {
    var _a, _b, _c, _d, _e;
    const base = {
        displayName: p.label,
        name,
        description: p.description,
        placeholder: p.placeholder,
        ...extra,
    };
    switch (p.type) {
        case "number":
            base.type = "number";
            base.default = (_a = p.default) !== null && _a !== void 0 ? _a : 0;
            break;
        case "boolean":
            base.type = "boolean";
            base.default = (_b = p.default) !== null && _b !== void 0 ? _b : false;
            break;
        case "options":
            base.type = "options";
            base.options = p.options;
            base.default = (_c = p.default) !== null && _c !== void 0 ? _c : (p.options ? p.options[0].value : "");
            break;
        case "json":
            base.type = "json";
            base.default = (_d = p.default) !== null && _d !== void 0 ? _d : "";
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
                            description: "Formato internacional com + e DDI (ex.: +5511999998888). Sem o +, a validação da API recusa",
                        },
                        { displayName: "Cargo / Responsabilidade", name: "responsability", type: "string", default: "" },
                    ],
                },
            ];
            break;
        default:
            base.type = "string";
            base.default = (_e = p.default) !== null && _e !== void 0 ? _e : "";
    }
    return base;
}
function resourceOperationOptions(r) {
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
function resourceFields(r) {
    const out = [];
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
function setPath(target, key, value) {
    const parts = key.split(".");
    let cur = target;
    for (let n = 0; n < parts.length - 1; n++) {
        const next = cur[parts[n]];
        if (typeof next !== "object" || next === null || Array.isArray(next))
            cur[parts[n]] = {};
        cur = cur[parts[n]];
    }
    const last = parts[parts.length - 1];
    const prev = cur[last];
    if (prev && typeof prev === "object" && !Array.isArray(prev) &&
        value && typeof value === "object" && !Array.isArray(value)) {
        cur[last] = { ...prev, ...value };
    }
    else {
        cur[last] = value;
    }
}
function convert(context, p, raw, i) {
    var _a;
    if (p.type === "csv")
        return (0, utils_1.csv)(raw);
    if (p.type === "json")
        return (0, utils_1.parseJson)(context, raw, p.label, i);
    if (p.type === "contacts") {
        const list = (_a = raw === null || raw === void 0 ? void 0 : raw.contact) !== null && _a !== void 0 ? _a : [];
        return list.map((c) => {
            const out = {};
            for (const [k, v] of Object.entries(c))
                if (v !== "" && v !== undefined)
                    out[k] = v;
            return out;
        });
    }
    return raw;
}
function isEmpty(v) {
    if (v === undefined || v === null || v === "")
        return true;
    if (Array.isArray(v) && v.length === 0)
        return true;
    return false;
}
async function executeResource(r, context, i, operation) {
    const op = r.operations.find((o) => o.value === operation);
    if (!op)
        throw new Error(`Operação desconhecida: ${operation}`);
    const additional = context.getNodeParameter(addName(r.value, op.value), i, {});
    const qs = {};
    const body = {};
    let path = op.path;
    for (const p of op.params) {
        const raw = p.required
            ? context.getNodeParameter(reqName(r.value, op.value, p.key), i)
            : additional[p.key];
        if (!p.required && raw === undefined)
            continue;
        const value = convert(context, p, raw, i);
        if (p.in === "path") {
            path = path.replace(`{${p.key}}`, encodeURIComponent(String(value)));
        }
        else if (p.in === "qs") {
            if (!isEmpty(value))
                qs[p.key] = value;
        }
        else if (!isEmpty(value) || p.type === "boolean" || p.type === "number") {
            // booleano e número adicionados pelo usuário são sempre enviados (0 e false são válidos)
            setPath(body, p.key, value);
        }
    }
    // order_by exige column e direction juntos.
    if (qs["order_by[column]"] && !qs["order_by[direction]"])
        qs["order_by[direction]"] = "asc";
    if (qs["order_by[direction]"] && !qs["order_by[column]"])
        delete qs["order_by[direction]"];
    const hasBody = op.method === "POST" || op.method === "PUT";
    return (0, utils_1.crmRequest)(context, i, op.method, path, {
        qs,
        body: hasBody ? body : undefined,
    });
}
// Parâmetros reutilizados.
const idParam = (label = "ID") => ({
    key: "id",
    label,
    type: "string",
    in: "path",
    required: true,
    description: "UUID",
});
exports.idParam = idParam;
exports.orderByParams = [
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
exports.searchParam = {
    key: "search",
    label: "Pesquisa",
    type: "string",
    in: "qs",
    description: "Máximo de 255 caracteres",
};
exports.priorityParam = {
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
//# sourceMappingURL=engine.js.map