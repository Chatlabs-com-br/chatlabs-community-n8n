"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fields = void 0;
exports.execute = execute;
const utils_1 = require("../utils");
const show = { resource: ["card"], operation: ["moveByContact"] };
exports.fields = [
    {
        displayName: "Atenção: só move cards ligados ao contato pelo fluxo do bot (contato órfão ou lead_id). Cards criados por REST retornam 422. Nesse caso, use a operação Atualizar com column_id.",
        name: "cardMoveByContactNotice",
        type: "notice",
        displayOptions: { show },
        default: "",
    },
    {
        displayName: "ID do Contato",
        name: "cardMoveByContactContactId",
        type: "string",
        required: true,
        displayOptions: { show },
        default: "",
        description: "UUID do contato no CRM",
    },
    {
        displayName: "ID da Etapa de Origem (Coluna)",
        name: "cardMoveByContactOriginColumnId",
        type: "string",
        required: true,
        displayOptions: { show },
        default: "",
        description: "Move os cards do contato que estão nesta coluna",
    },
    {
        displayName: "ID da Etapa de Destino (Coluna)",
        name: "cardMoveByContactDestinationColumnId",
        type: "string",
        required: true,
        displayOptions: { show },
        default: "",
    },
    {
        displayName: "Ordem",
        name: "cardMoveByContactOrder",
        type: "number",
        required: true,
        displayOptions: { show },
        default: 0,
        description: "O CRM usa 0 quando não informado",
    },
];
async function execute(context, i, baseUrl, headersJson) {
    const body = {
        contact_id: context.getNodeParameter("cardMoveByContactContactId", i),
        origin_column_id: context.getNodeParameter("cardMoveByContactOriginColumnId", i),
        destination_column_id: context.getNodeParameter("cardMoveByContactDestinationColumnId", i),
        order: context.getNodeParameter("cardMoveByContactOrder", i),
    };
    return context.helpers.httpRequest({
        method: "PUT",
        url: `${baseUrl}${utils_1.INTEGRATION}/chatlabs/card/move`,
        headers: headersJson,
        body,
        json: true,
    });
}
//# sourceMappingURL=moveByContact.js.map