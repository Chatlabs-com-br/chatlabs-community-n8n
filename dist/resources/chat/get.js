"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fields = void 0;
exports.execute = execute;
exports.fields = [
    {
        displayName: "ID do Chat",
        name: "chatId",
        type: "string",
        required: true,
        displayOptions: {
            show: { resource: ["chat"], operation: ["get", "listMessages"] },
        },
        default: "",
        description: "ID do chat",
    },
    {
        displayName: "Incluir Dados do WhatsApp",
        name: "includeWhatsappInformation",
        type: "boolean",
        displayOptions: { show: { resource: ["chat"], operation: ["get"] } },
        default: false,
        description: "Envia o header whatsapp-information: true para a resposta incluir whatsappInformation (telefone da empresa). Só vale para chats do canal WhatsApp",
    },
];
async function execute(context, i, baseUrl, headers) {
    const id = context.getNodeParameter("chatId", i);
    const headersWithWhatsapp = context.getNodeParameter("includeWhatsappInformation", i, false)
        ? { ...headers, "whatsapp-information": "true" }
        : headers;
    return context.helpers.httpRequest({
        method: "GET",
        url: `${baseUrl}/api/chat/${id}`,
        headers: headersWithWhatsapp,
        json: true,
    });
}
//# sourceMappingURL=get.js.map