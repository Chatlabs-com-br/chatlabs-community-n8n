"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.card = void 0;
const engine_1 = require("./engine");
// Rotas: api/agiuz-card/* (chatlabs-crm-integrations, CardController.php)
const qualification = {
    key: "qualification",
    label: "Qualificação",
    type: "number",
    in: "body",
    default: 1,
    description: "Inteiro de 1 a 5",
};
const common = [
    { key: "price", label: "Valor", type: "number", in: "body", default: 0, description: "Decimal com até 2 casas" },
    engine_1.priorityParam,
    qualification,
    { key: "description", label: "Descrição", type: "string", in: "body", description: "Até 10000 caracteres" },
    { key: "lead_id", label: "ID do Cliente (lead_id)", type: "string", in: "body", description: "UUID. Com lead_id, os contatos de contacts[] são vinculados a esse cliente" },
    { key: "lead_origin_id", label: "ID da Origem do Lead", type: "string", in: "body", description: "UUID" },
    {
        key: "tags",
        label: "IDs das Etiquetas",
        type: "csv",
        in: "body",
        description: "UUIDs separados por vírgula (etiquetas de Etiqueta de CRM). Opcional: o código valida tags como nullable|array (StoreCardRequest.php:43)",
    },
    {
        key: "contacts",
        label: "Contatos (contacts[])",
        type: "contacts",
        in: "body",
        description: "Cada contato exige name; cpf, email, phone e responsability são opcionais. Sem lead_id, o contato vira contato órfão ligado ao card",
    },
    {
        key: "custom_fields",
        label: "Campos Personalizados (JSON)",
        type: "json",
        in: "body",
        description: 'Objeto {"<id do campo>": valor}. Valor por tipo: text/textarea texto; number número; date YYYY-MM-DD; time HH:MM; radio/select id da opção; multiselect lista de ids. Veja Campo Personalizado > Listar',
    },
];
exports.card = {
    value: "card",
    label: "Card (Negociação)",
    operations: [
        {
            value: "list",
            name: "Listar",
            action: "Listar cards de uma etapa",
            description: "GET api/agiuz-card/list. column_id é obrigatório",
            method: "GET",
            path: "agiuz-card/list",
            params: [
                { key: "column_id", label: "ID da Etapa (column_id)", type: "string", in: "qs", required: true, description: "UUID" },
                engine_1.searchParam,
                ...engine_1.orderByParams,
            ],
        },
        {
            value: "listFull",
            name: "Listar Completo",
            action: "Listar todos os cards (completo)",
            description: "GET api/agiuz-card/list-full. Aceita apenas pesquisa",
            method: "GET",
            path: "agiuz-card/list-full",
            params: [engine_1.searchParam],
        },
        {
            value: "get",
            name: "Obter",
            action: "Obter card por ID",
            description: "GET api/agiuz-card/load/{id}",
            method: "GET",
            path: "agiuz-card/load/{id}",
            params: [(0, engine_1.idParam)("ID do Card")],
        },
        {
            value: "create",
            name: "Criar",
            action: "Criar card",
            description: "POST api/agiuz-card/store. Obrigatórios: title, column_id, order. contacts[] sem lead_id viram contatos órfãos do card",
            method: "POST",
            path: "agiuz-card/store",
            params: [
                { key: "title", label: "Título", type: "string", in: "body", required: true, description: "1 a 255 caracteres" },
                { key: "column_id", label: "ID da Etapa (column_id)", type: "string", in: "body", required: true, description: "UUID" },
                { key: "order", label: "Ordem", type: "number", in: "body", required: true, default: 0, description: "Posição do card na etapa" },
                {
                    key: "external_data.chat_id",
                    label: "ID do Chat (external_data.chat_id)",
                    type: "string",
                    in: "body",
                    description: "Vai em external_data.chat_id. A doc da API pede o chat_id para monitorar o atendente no CRM",
                },
                {
                    key: "external_data",
                    label: "Dados Externos (JSON)",
                    type: "json",
                    in: "body",
                    description: "Objeto livre mesclado em external_data. Só existe na criação",
                },
                {
                    key: "chatlabs_user_id",
                    label: "ID do Usuário Chatlabs",
                    type: "string",
                    in: "body",
                    description: "Aceito pela validação, mas o CardDTO lê manager (não manager_id) e ignora o valor (CardDTO.php:94). Sem efeito comprovado",
                },
                ...common,
            ],
        },
        {
            value: "update",
            name: "Atualizar",
            action: "Atualizar card",
            description: "PUT api/agiuz-card/update/{id}. Só envia os campos preenchidos. NÃO muda de etapa: column_id e order não são lidos pelo update (use Mover)",
            method: "PUT",
            path: "agiuz-card/update/{id}",
            params: [
                (0, engine_1.idParam)("ID do Card"),
                { key: "title", label: "Título", type: "string", in: "body", description: "1 a 255 caracteres" },
                ...common,
            ],
        },
        {
            value: "move",
            name: "Mover",
            action: "Mover card de etapa",
            description: "PUT api/agiuz-card/move/{id}. column_id e order são obrigatórios",
            method: "PUT",
            path: "agiuz-card/move/{id}",
            params: [
                (0, engine_1.idParam)("ID do Card"),
                { key: "column_id", label: "ID da Etapa de Destino (column_id)", type: "string", in: "body", required: true, description: "UUID" },
                { key: "order", label: "Ordem", type: "number", in: "body", required: true, default: 0, description: "Posição na etapa de destino" },
                {
                    key: "loss_reason_id",
                    label: "ID do Motivo de Perda",
                    type: "string",
                    in: "body",
                    description: "UUID (Motivo de Perda > Listar). Só é gravado se a etapa de destino for de perda. Id inválido devolve status 422 e o card não move",
                },
                {
                    key: "loss_reason_note",
                    label: "Observação da Perda",
                    type: "string",
                    in: "body",
                    description: "Até 1000 caracteres",
                },
            ],
        },
    ],
};
//# sourceMappingURL=card.js.map