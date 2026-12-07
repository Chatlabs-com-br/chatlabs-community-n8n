"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cardChatlabs = void 0;
const engine_1 = require("./engine");
// Rotas: api/chatlabs/agiuz-card/* (CardChatlabsController.php)
const phone = (required, label = "Telefone do Contato") => ({
    key: "lead_contact_phone",
    label,
    type: "string",
    in: "body",
    required,
    description: "Formato internacional com + e DDI (ex.: +5511999998888). A regra Phone da API usa libphonenumber sem região padrão e recusa número sem +",
});
const contactData = [
    { key: "lead_contact_name", label: "Nome do Contato", type: "string", in: "body" },
    { key: "lead_contact_cpf", label: "CPF do Contato", type: "string", in: "body" },
    { key: "lead_contact_responsability", label: "Cargo do Contato", type: "string", in: "body" },
];
const shared = [
    { key: "price", label: "Valor", type: "number", in: "body", default: 0 },
    engine_1.priorityParam,
    { key: "qualification", label: "Qualificação", type: "number", in: "body", default: 1, description: "Inteiro de 1 a 5" },
    { key: "manager", label: "ID do Responsável (manager)", type: "string", in: "body", description: "UUID do usuário do CRM" },
    { key: "tags", label: "IDs das Etiquetas", type: "csv", in: "body", description: "UUIDs separados por vírgula. Opcional" },
    { key: "description", label: "Descrição", type: "string", in: "body", description: "Até 10000 caracteres" },
];
exports.cardChatlabs = {
    value: "cardChatlabs",
    label: "Card Chatlabs (por telefone)",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar cards Chatlabs",
            description: "GET api/chatlabs/agiuz-card/list. Filtre por etapa (column_id), telefone ou cliente. Todos os filtros são opcionais",
            method: "GET",
            path: "chatlabs/agiuz-card/list",
            params: [
                { key: "column_id", label: "ID da Etapa (column_id)", type: "string", in: "qs", description: "UUID" },
                { key: "phone", label: "Telefone", type: "string", in: "qs", description: "Se informado e o contato não existir, a API responde erro" },
                { key: "client", label: "ID do Cliente", type: "string", in: "qs", description: "UUID" },
                engine_1.searchParam,
                ...engine_1.orderByParams,
            ],
        },
        {
            value: "get",
            name: "Obter",
            action: "Obter card Chatlabs por ID",
            description: "GET api/chatlabs/agiuz-card/load/{id}",
            method: "GET",
            path: "chatlabs/agiuz-card/load/{id}",
            params: [(0, engine_1.idParam)("ID do Card")],
        },
        {
            value: "create",
            name: "Criar",
            action: "Criar card Chatlabs",
            description: "POST api/chatlabs/agiuz-card/store. Acha o contato pelo telefone ou cria um novo. Obrigatórios: title, column_id, lead_contact_phone, order",
            method: "POST",
            path: "chatlabs/agiuz-card/store",
            params: [
                { key: "title", label: "Título", type: "string", in: "body", required: true },
                { key: "column_id", label: "ID da Etapa (column_id)", type: "string", in: "body", required: true, description: "UUID" },
                phone(true),
                { key: "order", label: "Ordem", type: "number", in: "body", required: true, default: 0 },
                ...contactData,
                { key: "lead_contact_email", label: "E-mail do Contato", type: "string", in: "body" },
                { key: "force_create", label: "Forçar Criação", type: "boolean", in: "body", description: "force_create" },
                ...shared,
            ],
        },
        {
            value: "update",
            name: "Atualizar",
            action: "Atualizar card Chatlabs",
            description: "PUT api/chatlabs/agiuz-card/update/{id}. Rota existe na branch dev e está comentada na production. Não muda de etapa (use Mover)",
            method: "PUT",
            path: "chatlabs/agiuz-card/update/{id}",
            params: [
                (0, engine_1.idParam)("ID do Card"),
                { key: "title", label: "Título", type: "string", in: "body" },
                phone(false),
                ...contactData,
                ...shared,
            ],
        },
        {
            value: "move",
            name: "Mover",
            action: "Mover card Chatlabs por telefone",
            description: "PUT api/chatlabs/agiuz-card/move. Move o card do contato (achado pelo telefone) de uma etapa para outra",
            method: "PUT",
            path: "chatlabs/agiuz-card/move",
            params: [
                { key: "origin_column_id", label: "ID da Etapa de Origem", type: "string", in: "body", required: true, description: "UUID" },
                { key: "destination_column_id", label: "ID da Etapa de Destino", type: "string", in: "body", required: true, description: "UUID" },
                phone(true),
                { key: "order", label: "Ordem", type: "number", in: "body", required: true, default: 0 },
            ],
        },
    ],
};
//# sourceMappingURL=cardChatlabs.js.map