"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decryptRequest = decryptRequest;
exports.encryptResponse = encryptResponse;
const node_crypto_1 = require("node:crypto");
const node_util_1 = require("node:util");
const SIGNATURE_PATTERN = /^sha256=([0-9a-fA-F]{64})$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;
const TAG_LENGTH = 16;
function failure(httpStatus, errorCode) {
    return { ok: false, httpStatus, errorCode };
}
function decryptRequest(input) {
    const { rawBody, signatureHeader, credential } = input;
    if (!credential.appSecret)
        return failure(500, "CONFIGURATION_ERROR");
    if (!hasValidSignature(rawBody, signatureHeader, credential.appSecret)) {
        return failure(432, "INVALID_SIGNATURE");
    }
    const envelope = parseEnvelope(parseJson(rawBody.toString("utf8")));
    if (!envelope)
        return failure(400, "MALFORMED_ENVELOPE");
    let privateKey;
    try {
        privateKey = loadPrivateKey(credential);
    }
    catch {
        return failure(500, "CONFIGURATION_ERROR");
    }
    let aesKey;
    try {
        aesKey = unwrapAesKey(envelope, privateKey);
    }
    catch {
        return failure(421, "DECRYPTION_FAILED");
    }
    try {
        let plain;
        try {
            plain = openFlowData(envelope, aesKey);
        }
        catch {
            return failure(421, "DECRYPTION_FAILED");
        }
        const decryptedBody = parseFlowJson(plain);
        if (!decryptedBody)
            return failure(400, "INVALID_FLOW_JSON");
        return { ok: true, httpStatus: 200, decryptedBody, requestEnvelope: envelope };
    }
    finally {
        aesKey.fill(0);
    }
}
function encryptResponse(input) {
    var _a;
    const { response, credential } = input;
    const status = (_a = input.status) !== null && _a !== void 0 ? _a : 200;
    if (status !== 200 && status !== 427)
        return failure(500, "INVALID_RESPONSE_STATUS");
    const envelope = parseEnvelope(input.envelope);
    if (!envelope)
        return failure(400, "MALFORMED_ENVELOPE");
    if (!isPlainObject(response))
        return failure(400, "INVALID_RESPONSE_BODY");
    let privateKey;
    try {
        privateKey = loadPrivateKey(credential);
    }
    catch {
        return failure(500, "CONFIGURATION_ERROR");
    }
    let aesKey;
    try {
        aesKey = unwrapAesKey(envelope, privateKey);
    }
    catch {
        return failure(421, "DECRYPTION_FAILED");
    }
    try {
        // Meta espera o IV da resposta com todos os bits invertidos (XOR 0xFF).
        const iv = Buffer.from(envelope.initial_vector, "base64");
        const flippedIv = Buffer.from(iv.map((byte) => byte ^ 0xff));
        const cipher = (0, node_crypto_1.createCipheriv)("aes-128-gcm", aesKey, flippedIv, { authTagLength: TAG_LENGTH });
        const encrypted = Buffer.concat([cipher.update(JSON.stringify(response), "utf8"), cipher.final()]);
        const responseBody = Buffer.concat([encrypted, cipher.getAuthTag()]).toString("base64");
        return { ok: true, httpStatus: status, contentType: "text/plain; charset=utf-8", responseBody };
    }
    finally {
        aesKey.fill(0);
    }
}
function hasValidSignature(rawBody, header, appSecret) {
    if (typeof header !== "string")
        return false;
    const match = SIGNATURE_PATTERN.exec(header);
    if (!match)
        return false;
    const provided = Buffer.from(match[1], "hex");
    const expected = (0, node_crypto_1.createHmac)("sha256", appSecret).update(rawBody).digest();
    return (0, node_crypto_1.timingSafeEqual)(provided, expected);
}
function parseJson(text) {
    try {
        return JSON.parse(text);
    }
    catch {
        return undefined;
    }
}
function parseEnvelope(value) {
    if (!isPlainObject(value))
        return null;
    const { encrypted_aes_key, encrypted_flow_data, initial_vector } = value;
    const aesKey = decodeBase64(encrypted_aes_key);
    const flowData = decodeBase64(encrypted_flow_data);
    const iv = decodeBase64(initial_vector);
    if (!aesKey || !flowData || !iv)
        return null;
    if (flowData.length <= TAG_LENGTH)
        return null;
    return {
        encrypted_aes_key: encrypted_aes_key,
        encrypted_flow_data: encrypted_flow_data,
        initial_vector: initial_vector,
    };
}
// Buffer.from(x, "base64") nunca lança; por isso valida o alfabeto e confere o round-trip.
function decodeBase64(value) {
    if (typeof value !== "string" || value.length === 0 || value.length % 4 !== 0)
        return null;
    if (!BASE64_PATTERN.test(value))
        return null;
    const bytes = Buffer.from(value, "base64");
    return bytes.toString("base64") === value ? bytes : null;
}
// A UI de senha do n8n pode remover as quebras de linha ou deixar \n literal.
// Reconstrói o PEM no formato canônico; se não achar um PEM, devolve o texto original.
function normalizePem(raw) {
    var _a;
    const text = raw.replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
    const match = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/.exec(text);
    if (!match)
        return raw;
    const label = match[1];
    let inner = match[2];
    let headers = "";
    // PKCS#1 cifrado traz cabeçalhos (Proc-Type / DEK-Info) antes do corpo base64.
    // Pode vir sem separador (quebras removidas), então o IV é lido pelo tamanho do bloco:
    // 8 bytes (16 hex) para DES, 16 bytes (32 hex) para AES.
    const legacy = /^\s*Proc-Type:\s*4,ENCRYPTED\s*DEK-Info:\s*([A-Za-z0-9-]+),\s*/.exec(inner);
    if (legacy) {
        const cipher = legacy[1];
        const ivHexLength = /^AES/i.test(cipher) ? 32 : 16;
        const rest = inner.slice(legacy[0].length);
        const iv = rest.slice(0, ivHexLength);
        if (!/^[0-9A-Fa-f]+$/.test(iv) || iv.length !== ivHexLength) {
            return raw;
        }
        headers = `Proc-Type: 4,ENCRYPTED\nDEK-Info: ${cipher},${iv}\n\n`;
        inner = rest.slice(ivHexLength);
    }
    const lines = (_a = inner.replace(/\s+/g, "").match(/.{1,64}/g)) !== null && _a !== void 0 ? _a : [];
    return `-----BEGIN ${label}-----\n${headers}${lines.join("\n")}\n-----END ${label}-----\n`;
}
function loadPrivateKey(credential) {
    var _a;
    const key = (0, node_crypto_1.createPrivateKey)({
        key: normalizePem(credential.privateKey),
        format: "pem",
        passphrase: credential.passphrase || undefined,
    });
    if (key.asymmetricKeyType !== "rsa" || ((_a = key.asymmetricKeyDetails) === null || _a === void 0 ? void 0 : _a.modulusLength) !== 2048) {
        throw new Error("INVALID_RSA_KEY");
    }
    return key;
}
function unwrapAesKey(envelope, privateKey) {
    const aesKey = (0, node_crypto_1.privateDecrypt)({ key: privateKey, padding: node_crypto_1.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(envelope.encrypted_aes_key, "base64"));
    if (aesKey.length !== 16)
        throw new Error("INVALID_AES_KEY_LENGTH");
    return aesKey;
}
function openFlowData(envelope, aesKey) {
    const iv = Buffer.from(envelope.initial_vector, "base64");
    const flow = Buffer.from(envelope.encrypted_flow_data, "base64");
    const decipher = (0, node_crypto_1.createDecipheriv)("aes-128-gcm", aesKey, iv, { authTagLength: TAG_LENGTH });
    decipher.setAuthTag(flow.subarray(flow.length - TAG_LENGTH));
    return Buffer.concat([decipher.update(flow.subarray(0, flow.length - TAG_LENGTH)), decipher.final()]);
}
function parseFlowJson(plain) {
    try {
        const value = JSON.parse(new node_util_1.TextDecoder("utf-8", { fatal: true }).decode(plain));
        return isPlainObject(value) ? value : null;
    }
    catch {
        return null;
    }
}
function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
//# sourceMappingURL=crypto.js.map