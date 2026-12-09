export type FlowCredential = {
    privateKey: string;
    passphrase?: string;
    appSecret?: string;
};
export type Envelope = {
    encrypted_aes_key: string;
    encrypted_flow_data: string;
    initial_vector: string;
};
export type DecryptResult = {
    ok: boolean;
    httpStatus: number;
    errorCode?: string;
    decryptedBody?: Record<string, unknown>;
    requestEnvelope?: Envelope;
};
export type EncryptResult = {
    ok: boolean;
    httpStatus: number;
    errorCode?: string;
    contentType?: string;
    responseBody?: string;
};
export declare function decryptRequest(input: {
    rawBody: Buffer;
    signatureHeader: unknown;
    credential: FlowCredential;
}): DecryptResult;
export declare function encryptResponse(input: {
    envelope: unknown;
    response: unknown;
    status?: number;
    credential: FlowCredential;
}): EncryptResult;
//# sourceMappingURL=crypto.d.ts.map