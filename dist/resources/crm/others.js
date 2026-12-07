"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workspace = exports.user = exports.company = exports.lossReason = exports.customField = exports.cardTask = exports.cardComment = exports.crmTag = exports.clientTag = exports.contact = exports.client = void 0;
const engine_1 = require("./engine");
// Demais recursos da API pública. Obrigatórios e formatos vêm das FormRequests em
// app/Http/Requests/* do repo chatlabs-crm-integrations (branch dev).
const phoneParam = (inWhere) => ({
    key: "phone",
    label: "Telefone",
    type: "string",
    in: inWhere,
    description: "Formato internacional com + e DDI (ex.: +5511999998888), até 50 caracteres",
});
const integrationId = {
    key: "integration_id",
    label: "ID de Integração (integration_id)",
    type: "string",
    in: "body",
    required: true,
    description: "Identificador do registro no sistema integrador (obrigatório pela API)",
};
const tagsParam = {
    key: "tags",
    label: "IDs das Etiquetas",
    type: "csv",
    in: "body",
    description: "UUIDs separados por vírgula",
};
exports.client = {
    value: "client",
    label: "Cliente (Empresa)",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar clientes",
            description: "GET api/agiuz-client/list",
            method: "GET",
            path: "agiuz-client/list",
            params: [
                engine_1.searchParam,
                phoneParam("qs"),
                { key: "cpf_cnpj", label: "CPF/CNPJ", type: "string", in: "qs" },
                ...engine_1.orderByParams,
            ],
        },
        { value: "get", name: "Obter", action: "Obter cliente por ID", method: "GET", path: "agiuz-client/load/{id}", params: [(0, engine_1.idParam)("ID do Cliente")] },
        {
            value: "create",
            name: "Criar",
            action: "Criar cliente",
            description: "POST api/agiuz-client/store. Obrigatórios: integration_id e name",
            method: "POST",
            path: "agiuz-client/store",
            params: [
                integrationId,
                { key: "name", label: "Nome", type: "string", in: "body", required: true },
                { key: "cpf", label: "CPF/CNPJ", type: "string", in: "body", description: "Na criação o campo se chama cpf" },
                { key: "logo", label: "Logo", type: "string", in: "body" },
                phoneParam("body"),
                { key: "email", label: "E-mail", type: "string", in: "body" },
                tagsParam,
            ],
        },
        {
            value: "update",
            name: "Atualizar",
            action: "Atualizar cliente",
            description: "PUT api/agiuz-client/update/{id}. Obrigatórios: integration_id e name",
            method: "PUT",
            path: "agiuz-client/update/{id}",
            params: [
                (0, engine_1.idParam)("ID do Cliente"),
                integrationId,
                { key: "name", label: "Nome", type: "string", in: "body", required: true },
                { key: "cpf_cnpj", label: "CPF/CNPJ", type: "string", in: "body", description: "Na atualização o campo se chama cpf_cnpj" },
                { key: "logo", label: "Logo", type: "string", in: "body" },
                phoneParam("body"),
                { key: "email", label: "E-mail", type: "string", in: "body" },
                tagsParam,
            ],
        },
        { value: "delete", name: "Excluir", action: "Excluir cliente", method: "DELETE", path: "agiuz-client/delete/{id}", params: [(0, engine_1.idParam)("ID do Cliente")] },
    ],
};
const contactExtra = [
    { key: "responsability", label: "Cargo / Responsabilidade", type: "string", in: "body" },
    { key: "profession_id", label: "ID da Profissão", type: "number", in: "body", default: 0 },
    { key: "birth_date", label: "Data de Nascimento", type: "string", in: "body", placeholder: "YYYY-MM-DD" },
    { key: "marital_status", label: "Estado Civil", type: "string", in: "body" },
    { key: "sexo", label: "Gênero", type: "string", in: "body" },
    { key: "country_id", label: "ID do País", type: "number", in: "body", default: 0 },
    { key: "state_id", label: "ID do Estado", type: "number", in: "body", default: 0 },
    { key: "city_id", label: "ID da Cidade", type: "number", in: "body", default: 0 },
];
exports.contact = {
    value: "contact",
    label: "Contato",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar contatos",
            description: "GET api/agiuz-contact/list",
            method: "GET",
            path: "agiuz-contact/list",
            params: [engine_1.searchParam, phoneParam("qs"), ...engine_1.orderByParams],
        },
        { value: "get", name: "Obter", action: "Obter contato por ID", method: "GET", path: "agiuz-contact/load/{id}", params: [(0, engine_1.idParam)("ID do Contato")] },
        {
            value: "create",
            name: "Criar",
            action: "Criar contato",
            description: "POST api/agiuz-contact/store. Obrigatórios: integration_id e name",
            method: "POST",
            path: "agiuz-contact/store",
            params: [
                integrationId,
                { key: "name", label: "Nome", type: "string", in: "body", required: true },
                { key: "cpf", label: "CPF", type: "string", in: "body", description: "Formato com validação de CPF" },
                phoneParam("body"),
                { key: "email", label: "E-mail", type: "string", in: "body" },
                ...contactExtra,
            ],
        },
        {
            value: "update",
            name: "Atualizar",
            action: "Atualizar contato",
            description: "PUT api/agiuz-contact/update/{id}. Obrigatórios: integration_id e name",
            method: "PUT",
            path: "agiuz-contact/update/{id}",
            params: [
                (0, engine_1.idParam)("ID do Contato"),
                integrationId,
                { key: "name", label: "Nome", type: "string", in: "body", required: true },
                { key: "cpf", label: "CPF", type: "string", in: "body" },
                { key: "logo", label: "Logo", type: "string", in: "body" },
                phoneParam("body"),
                { key: "email", label: "E-mail", type: "string", in: "body" },
                tagsParam,
                ...contactExtra,
            ],
        },
        { value: "delete", name: "Excluir", action: "Excluir contato", method: "DELETE", path: "agiuz-contact/delete/{id}", params: [(0, engine_1.idParam)("ID do Contato")] },
    ],
};
const tagOps = (path, who) => {
    const tagBody = [
        { key: "name", label: "Nome", type: "string", in: "body", required: true, description: "Até 255 caracteres" },
        { key: "color", label: "Cor", type: "string", in: "body", required: true, placeholder: "#FF8800", description: "Hexadecimal com # (3 ou 6 dígitos)" },
        integrationId,
    ];
    return [
        { value: "list", name: "Listar", action: `Listar etiquetas de ${who}`, method: "GET", path: `${path}/list`, params: [engine_1.searchParam, ...engine_1.orderByParams] },
        { value: "get", name: "Obter", action: `Obter etiqueta de ${who}`, method: "GET", path: `${path}/load/{id}`, params: [(0, engine_1.idParam)("ID da Etiqueta")] },
        { value: "create", name: "Criar", action: `Criar etiqueta de ${who}`, description: "Obrigatórios: name, color e integration_id", method: "POST", path: `${path}/store`, params: tagBody },
        { value: "update", name: "Atualizar", action: `Atualizar etiqueta de ${who}`, description: "Obrigatórios: name, color e integration_id", method: "PUT", path: `${path}/update/{id}`, params: [(0, engine_1.idParam)("ID da Etiqueta"), ...tagBody] },
        { value: "delete", name: "Excluir", action: `Excluir etiqueta de ${who}`, method: "DELETE", path: `${path}/delete/{id}`, params: [(0, engine_1.idParam)("ID da Etiqueta")] },
    ];
};
exports.clientTag = {
    value: "clientTag",
    label: "Etiqueta de Cliente",
    operations: tagOps("agiuz-tag", "cliente"),
};
exports.crmTag = {
    value: "crmTag",
    label: "Etiqueta de CRM (Card)",
    operations: tagOps("agiuz-crm-tag", "CRM"),
};
const cardIdQs = { key: "card_id", label: "ID do Card", type: "string", in: "qs", required: true, description: "UUID" };
const orderByJson = [
    { key: "order_by[column]", label: "Ordenar Por (coluna)", type: "string", in: "qs", description: "Ex.: id ou created_at" },
    { key: "order_by[direction]", label: "Direção da Ordenação", type: "options", in: "qs", options: [{ name: "Crescente", value: "asc" }, { name: "Decrescente", value: "desc" }] },
];
exports.cardComment = {
    value: "cardComment",
    label: "Comentário de Card",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar comentários do card",
            description: "GET api/agiuz-card-comment/list",
            method: "GET",
            path: "agiuz-card-comment/list",
            params: [cardIdQs, engine_1.searchParam, ...orderByJson],
        },
        {
            value: "create",
            name: "Criar",
            action: "Comentar em card",
            description: "POST api/agiuz-card-comment/store. O autor é resolvido pelo ID do usuário no Chatlabs",
            method: "POST",
            path: "agiuz-card-comment/store",
            params: [
                { key: "card_id", label: "ID do Card", type: "string", in: "body", required: true, description: "UUID" },
                { key: "comment", label: "Comentário", type: "string", in: "body", required: true, description: "1 a 10000 caracteres" },
                { key: "chatlabs_user_id", label: "ID do Usuário Chatlabs", type: "string", in: "body", required: true, description: "ID do usuário no Chatlabs (não é UUID do CRM)" },
            ],
        },
    ],
};
exports.cardTask = {
    value: "cardTask",
    label: "Tarefa de Card",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar tarefas do card",
            description: "GET api/agiuz-card-task/list",
            method: "GET",
            path: "agiuz-card-task/list",
            params: [cardIdQs, engine_1.searchParam, ...orderByJson],
        },
        {
            value: "create",
            name: "Criar",
            action: "Criar tarefa em card",
            description: "POST api/agiuz-card-task/store",
            method: "POST",
            path: "agiuz-card-task/store",
            params: [
                { key: "card_id", label: "ID do Card", type: "string", in: "body", required: true, description: "UUID" },
                { key: "name", label: "Nome", type: "string", in: "body", required: true, description: "Até 255 caracteres" },
                {
                    key: "status",
                    label: "Situação",
                    type: "options",
                    in: "body",
                    required: true,
                    default: "CRM_TASK_CREATED",
                    options: [
                        { name: "Criada", value: "CRM_TASK_CREATED" },
                        { name: "Em Andamento", value: "CRM_TASK_IN_PROGRESS" },
                        { name: "Finalizada", value: "CRM_TASK_FINISHED" },
                    ],
                },
                { key: "chatlabs_user_id", label: "ID do Usuário Chatlabs", type: "string", in: "body", required: true, description: "ID do usuário no Chatlabs (criador da tarefa)" },
                { key: "date", label: "Data", type: "string", in: "body", placeholder: "YYYY-MM-DD" },
                { key: "hour", label: "Hora", type: "string", in: "body", placeholder: "HH:MM" },
                { key: "description", label: "Descrição", type: "string", in: "body", description: "Até 10000 caracteres" },
                { key: "notification", label: "Notificação", type: "string", in: "body", description: "Tipo de notificação" },
            ],
        },
    ],
};
const activeFilter = [
    engine_1.searchParam,
    {
        key: "status",
        label: "Situação",
        type: "options",
        in: "qs",
        options: [
            { name: "Ativo", value: "active" },
            { name: "Inativo", value: "inactive" },
        ],
    },
];
exports.customField = {
    value: "customField",
    label: "Campo Personalizado",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar campos personalizados",
            description: "GET api/agiuz-custom-field/list. Só campos ativos aceitam valores",
            method: "GET",
            path: "agiuz-custom-field/list",
            params: [
                ...activeFilter,
                {
                    key: "type",
                    label: "Tipo",
                    type: "options",
                    in: "qs",
                    options: ["text", "textarea", "number", "date", "time", "radio", "select", "multiselect"].map((v) => ({ name: v, value: v })),
                },
            ],
        },
    ],
};
exports.lossReason = {
    value: "lossReason",
    label: "Motivo de Perda",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar motivos de perda",
            description: "GET api/agiuz-loss-reason/list. Use status=active para os ids aceitos em Card > Mover",
            method: "GET",
            path: "agiuz-loss-reason/list",
            params: activeFilter,
        },
    ],
};
exports.company = {
    value: "company",
    label: "Pesquisa de Empresa",
    operations: [
        {
            value: "list",
            name: "Pesquisar",
            action: "Pesquisar empresas",
            description: "GET api/agiuz-company-search/list",
            method: "GET",
            path: "agiuz-company-search/list",
            params: [
                { key: "search", label: "Pesquisa", type: "string", in: "qs", description: "Nome da empresa ou CNPJ" },
                { key: "search_type", label: "Tipo de Pesquisa", type: "options", in: "qs", options: [{ name: "Nome", value: "name" }, { name: "CNPJ", value: "cnpj" }] },
                { key: "page", label: "Página", type: "number", in: "qs", default: 1 },
                { key: "per_page", label: "Itens por Página", type: "number", in: "qs", default: 10 },
                { key: "cnae", label: "CNAE", type: "string", in: "qs" },
                { key: "localization", label: "Localização", type: "string", in: "qs", description: "UF ou cidade" },
                { key: "registration_situation", label: "Situação Cadastral", type: "string", in: "qs" },
                { key: "social_capital", label: "Capital Social", type: "string", in: "qs" },
                { key: "company_size", label: "Porte", type: "string", in: "qs" },
                { key: "from_date", label: "Abertura a Partir de", type: "string", in: "qs", placeholder: "YYYY-MM-DD" },
                { key: "to_date", label: "Abertura Até", type: "string", in: "qs", placeholder: "YYYY-MM-DD" },
            ],
        },
        {
            value: "get",
            name: "Obter",
            action: "Obter empresa por CNPJ",
            description: "GET api/agiuz-company-search/load/{id}. id é o CNPJ com 14 dígitos, sem pontuação",
            method: "GET",
            path: "agiuz-company-search/load/{id}",
            params: [{ ...(0, engine_1.idParam)("CNPJ"), description: "14 dígitos, sem pontuação" }],
        },
    ],
};
exports.user = {
    value: "user",
    label: "Usuário",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar usuários",
            description: "GET api/agiuz-user/list",
            method: "GET",
            path: "agiuz-user/list",
            params: [
                engine_1.searchParam,
                { key: "email", label: "E-mail", type: "string", in: "qs" },
                { key: "chatlabs_user_id", label: "ID do Usuário Chatlabs", type: "string", in: "qs" },
                { key: "page", label: "Página", type: "number", in: "qs", default: 1 },
                { key: "per_page", label: "Itens por Página", type: "number", in: "qs", default: 10 },
                ...engine_1.orderByParams,
            ],
        },
    ],
};
exports.workspace = {
    value: "workspace",
    label: "Workspace (Funil)",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar workspaces",
            description: "GET api/agiuz-workspace/list. Útil para achar os ids de etapa (column_id)",
            method: "GET",
            path: "agiuz-workspace/list",
            params: [engine_1.searchParam, ...engine_1.orderByParams],
        },
    ],
};
//# sourceMappingURL=others.js.map