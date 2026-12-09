"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatlabsWhatsAppFlowCryptoApi = void 0;
class ChatlabsWhatsAppFlowCryptoApi {
    constructor() {
        this.name = "chatlabsWhatsAppFlowCryptoApi";
        this.displayName = "Chatlabs WhatsApp Flow Crypto API";
        this.documentationUrl = "https://developers.facebook.com/docs/whatsapp/flows/guides/implementingyourflowendpoint";
        this.properties = [
            {
                displayName: "RSA Private Key (PEM)",
                name: "privateKey",
                type: "string",
                typeOptions: { password: true, rows: 8 },
                default: "",
                required: true,
                description: "Chave privada RSA 2048 cuja pública foi cadastrada na Meta. Aceita PKCS#1 e PKCS#8, com ou sem senha",
            },
            {
                displayName: "Private Key Passphrase",
                name: "passphrase",
                type: "string",
                typeOptions: { password: true },
                default: "",
                description: "Senha da chave privada, se o PEM estiver protegido. Deixe vazio se não tiver",
            },
            {
                displayName: "Meta App Secret",
                name: "appSecret",
                type: "string",
                typeOptions: { password: true },
                default: "",
                required: true,
                description: "App Secret do app da Meta, usado para validar a assinatura X-Hub-Signature-256. Não é access token nem verify token",
            },
            {
                displayName: "WhatsApp Phone Number ID",
                name: "phoneNumberId",
                type: "string",
                default: "",
                description: "Opcional. Só para identificar o número; não é usado na criptografia",
            },
        ];
    }
}
exports.ChatlabsWhatsAppFlowCryptoApi = ChatlabsWhatsAppFlowCryptoApi;
//# sourceMappingURL=ChatlabsWhatsAppFlowCryptoApi.credentials.js.map