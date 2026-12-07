"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatlabsCrm = void 0;
const n8n_workflow_1 = require("n8n-workflow");
const engine_1 = require("./resources/crm/engine");
const card_1 = require("./resources/crm/card");
const cardChatlabs_1 = require("./resources/crm/cardChatlabs");
const others_1 = require("./resources/crm/others");
const resources = [
    card_1.card,
    cardChatlabs_1.cardChatlabs,
    others_1.cardComment,
    others_1.cardTask,
    others_1.client,
    others_1.contact,
    others_1.clientTag,
    others_1.crmTag,
    others_1.customField,
    others_1.lossReason,
    others_1.company,
    others_1.user,
    others_1.workspace,
];
class ChatlabsCrm {
    constructor() {
        this.description = {
            displayName: "Chatlabs CRM",
            name: "chatlabsCrm",
            icon: "file:chatlabs.png",
            group: ["output"],
            version: 1,
            subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
            description: "Interaja com a API pública de integrações do CRM do Chatlabs",
            defaults: {
                name: "Chatlabs CRM",
            },
            inputs: ["main"],
            outputs: ["main"],
            credentials: [
                {
                    name: "chatlabsCrmApi",
                    required: true,
                },
            ],
            properties: [
                {
                    displayName: "Recurso",
                    name: "resource",
                    type: "options",
                    noDataExpression: true,
                    options: resources.map((r) => ({ name: r.label, value: r.value })),
                    default: "card",
                },
                ...resources.map(engine_1.resourceOperationOptions),
                ...resources.flatMap(engine_1.resourceFields),
            ],
        };
    }
    async execute() {
        const items = this.getInputData();
        const returnData = [];
        for (let i = 0; i < items.length; i++) {
            const resource = this.getNodeParameter("resource", i);
            const operation = this.getNodeParameter("operation", i);
            try {
                const def = resources.find((r) => r.value === resource);
                if (!def)
                    throw new Error(`Recurso desconhecido: ${resource}`);
                const responseData = await (0, engine_1.executeResource)(def, this, i, operation);
                // Listagens devolvem array no body: cada elemento vira um item.
                if (Array.isArray(responseData)) {
                    for (const entry of responseData) {
                        returnData.push({ json: entry, pairedItem: { item: i } });
                    }
                }
                else {
                    returnData.push({ json: responseData !== null && responseData !== void 0 ? responseData : {}, pairedItem: { item: i } });
                }
            }
            catch (error) {
                if (this.continueOnFail()) {
                    returnData.push({
                        json: { error: error.message },
                        pairedItem: { item: i },
                    });
                    continue;
                }
                if (error instanceof n8n_workflow_1.NodeApiError || error.name === "NodeOperationError")
                    throw error;
                throw new n8n_workflow_1.NodeApiError(this.getNode(), error, { itemIndex: i });
            }
        }
        return [returnData];
    }
}
exports.ChatlabsCrm = ChatlabsCrm;
//# sourceMappingURL=ChatlabsCrm.node.js.map