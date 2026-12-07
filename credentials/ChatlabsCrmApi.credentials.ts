import {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from "n8n-workflow";

export class ChatlabsCrmApi implements ICredentialType {
  name = "chatlabsCrmApi";
  displayName = "Chatlabs CRM API";
  documentationUrl = "https://integrations-crm.chatlabs.com.br/docs";
  properties: INodeProperties[] = [
    {
      displayName: "Base URL",
      name: "baseUrl",
      type: "string",
      default: "https://integrations-crm.chatlabs.com.br",
      required: true,
      description:
        "URL base da API pública de integrações do CRM (sem /api no final). As rotas ficam em {baseUrl}/api/...",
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

  authenticate: IAuthenticateGeneric = {
    type: "generic",
    properties: {
      headers: {
        "system-token": "={{$credentials.systemToken}}",
        "tenant-token": "={{$credentials.tenantToken}}",
      },
    },
  };

  test: ICredentialTestRequest = {
    request: {
      baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
      url: "/api/agiuz-workspace/list",
      method: "GET",
    },
  };
}
