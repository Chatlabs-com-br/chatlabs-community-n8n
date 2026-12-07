"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatlabsCrmApi = void 0;
class ChatlabsCrmApi {
    constructor() {
        this.name = "chatlabsCrmApi";
        this.displayName = "Chatlabs CRM API";
        this.documentationUrl = "https://integrations-crm.chatlabs.com.br/docs";
        this.properties = [
            {
                displayName: "Base URL",
                name: "baseUrl",
                type: "string",
                default: "https://integrations-crm.chatlabs.com.br",
                required: true,
                description: "URL base da API pública de integrações do CRM (sem /api no final). As rotas ficam em {baseUrl}/api/...",
            },
            {
                displayName: "System Token",
                name: "systemToken",
                type: "string",
                typeOptions: { password: true },
                default: "",
                required: true,
                description: "Token do sistema integrador, enviado no header system-token",
            },
            {
                displayName: "Tenant Token",
                name: "tenantToken",
                type: "string",
                typeOptions: { password: true },
                default: "",
                required: true,
                description: "Token da empresa (tenant), enviado no header tenant-token",
            },
        ];
        this.authenticate = {
            type: "generic",
            properties: {
                headers: {
                    "system-token": "={{$credentials.systemToken}}",
                    "tenant-token": "={{$credentials.tenantToken}}",
                },
            },
        };
        this.test = {
            request: {
                baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
                url: "/api/agiuz-workspace/list",
                method: "GET",
            },
        };
    }
}
exports.ChatlabsCrmApi = ChatlabsCrmApi;
//# sourceMappingURL=ChatlabsCrmApi.credentials.js.map