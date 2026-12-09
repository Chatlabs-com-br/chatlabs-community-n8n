import { test } from "node:test";
import assert from "node:assert/strict";
import {
  constants,
  createCipheriv,
  createDecipheriv,
  createHmac,
  generateKeyPairSync,
  publicEncrypt,
  randomBytes,
} from "node:crypto";

import { decryptRequest, encryptResponse, FlowCredential } from "./crypto";

const APP_SECRET = "app-secret-de-teste";
const PASSPHRASE = "senha-de-teste";

const pemPair = (privateKeyEncoding: object) =>
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: privateKeyEncoding as never,
  });

const pkcs8 = pemPair({ type: "pkcs8", format: "pem" });
const pkcs8Encrypted = pemPair({ type: "pkcs8", format: "pem", cipher: "aes-256-cbc", passphrase: PASSPHRASE });
const pkcs1 = pemPair({ type: "pkcs1", format: "pem" });
const pkcs1Encrypted = pemPair({ type: "pkcs1", format: "pem", cipher: "aes-256-cbc", passphrase: PASSPHRASE });
const pkcs1Des = pemPair({ type: "pkcs1", format: "pem", cipher: "des-ede3-cbc", passphrase: PASSPHRASE });
const pkcs1Aes128 = pemPair({ type: "pkcs1", format: "pem", cipher: "aes-128-cbc", passphrase: PASSPHRASE });
const otherPair = pemPair({ type: "pkcs8", format: "pem" });

const credentialPkcs8: FlowCredential = { privateKey: pkcs8.privateKey, appSecret: APP_SECRET };

type Envelope = { encrypted_aes_key: string; encrypted_flow_data: string; initial_vector: string };

type Built = { body: Buffer; signature: string; aesKey: Buffer; iv: Buffer };

function sign(body: Buffer, secret: string): string {
  return "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
}

// Fixture independente: OAEP-SHA256 + AES-128-GCM (ciphertext || tag), IV de 16 bytes.
function buildRequest(
  payload: unknown,
  opts: {
    publicKey?: string;
    appSecret?: string;
    mutate?: (envelope: Record<string, string | undefined>) => void;
    signBody?: Buffer;
  } = {},
): Built {
  const aesKey = randomBytes(16);
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-128-gcm", aesKey, iv, { authTagLength: 16 });
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const flow = Buffer.concat([ciphertext, cipher.getAuthTag()]);
  const encryptedKey = publicEncrypt(
    { key: opts.publicKey ?? pkcs8.publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    aesKey,
  );
  const envelope: Record<string, string | undefined> = {
    encrypted_aes_key: encryptedKey.toString("base64"),
    encrypted_flow_data: flow.toString("base64"),
    initial_vector: iv.toString("base64"),
  };
  opts.mutate?.(envelope);
  const body = Buffer.from(JSON.stringify(envelope), "utf8");
  return {
    body,
    signature: sign(opts.signBody ?? body, opts.appSecret ?? APP_SECRET),
    aesKey,
    iv,
  };
}

// Decifra a resposta como a Meta faria: AES-128-GCM com IV invertido (XOR 0xFF).
function decryptResponse(responseBody: string, aesKey: Buffer, iv: Buffer): unknown {
  const flippedIv = Buffer.from(iv.map((byte) => byte ^ 0xff));
  const bytes = Buffer.from(responseBody, "base64");
  const decipher = createDecipheriv("aes-128-gcm", aesKey, flippedIv, { authTagLength: 16 });
  decipher.setAuthTag(bytes.subarray(bytes.length - 16));
  const plain = Buffer.concat([decipher.update(bytes.subarray(0, bytes.length - 16)), decipher.final()]);
  return JSON.parse(plain.toString("utf8"));
}

function decrypt(req: Built, credential: FlowCredential = credentialPkcs8) {
  return decryptRequest({ rawBody: req.body, signatureHeader: req.signature, credential });
}

test("Decifrar requisição válida", () => {
  const payload = { version: "3.0", action: "ping" };
  const req = buildRequest(payload);

  const result = decrypt(req);

  assert.equal(result.ok, true);
  assert.equal(result.httpStatus, 200);
  assert.deepEqual(result.decryptedBody, payload);
  assert.deepEqual(Object.keys(result.requestEnvelope!).sort(), [
    "encrypted_aes_key",
    "encrypted_flow_data",
    "initial_vector",
  ]);
});

test("Cifrar resposta decifrável pela Meta", () => {
  const req = buildRequest({ action: "ping" });
  const decrypted = decrypt(req);

  const result = encryptResponse({
    envelope: decrypted.requestEnvelope,
    response: { data: { status: "active" } },
    credential: credentialPkcs8,
  });

  assert.equal(result.ok, true);
  assert.equal(result.httpStatus, 200);
  assert.equal(result.contentType, "text/plain; charset=utf-8");
  assert.match(result.responseBody!, /^[A-Za-z0-9+/]+={0,2}$/);
  assert.equal(Buffer.from(result.responseBody!, "base64").toString("base64"), result.responseBody);
  assert.deepEqual(decryptResponse(result.responseBody!, req.aesKey, req.iv), { data: { status: "active" } });
});

test("Cifrar resposta com status 427 para token inválido", () => {
  const req = buildRequest({ action: "data_exchange" });
  const decrypted = decrypt(req);

  const result = encryptResponse({
    envelope: decrypted.requestEnvelope,
    response: { error_msg: "Token expirado" },
    status: 427,
    credential: credentialPkcs8,
  });

  assert.equal(result.ok, true);
  assert.equal(result.httpStatus, 427);
  assert.deepEqual(decryptResponse(result.responseBody!, req.aesKey, req.iv), { error_msg: "Token expirado" });
});

test("Acentos e emoji preservados", () => {
  const text = "Olá, avaliação 👍";
  const req = buildRequest({ mensagem: text });

  const decrypted = decrypt(req);
  assert.deepEqual(decrypted.decryptedBody, { mensagem: text });

  const encrypted = encryptResponse({
    envelope: decrypted.requestEnvelope,
    response: { mensagem: text },
    credential: credentialPkcs8,
  });
  assert.deepEqual(decryptResponse(encrypted.responseBody!, req.aesKey, req.iv), { mensagem: text });
});

const signatureCases: Array<[string, (req: Built) => Built]> = [
  ["ausente", (req) => ({ ...req, signature: undefined as unknown as string })],
  ["truncado", (req) => ({ ...req, signature: req.signature.slice(0, -2) })],
  ["não hexadecimal", (req) => ({ ...req, signature: "sha256=" + "z".repeat(64) })],
  [
    "de um corpo alterado",
    (req) => ({ ...req, signature: sign(Buffer.concat([req.body, Buffer.from(" ")]), APP_SECRET) }),
  ],
];

for (const [name, tamper] of signatureCases) {
  test(`Assinatura inválida (${name}) → 432 sem decifrar`, () => {
    const req = tamper(buildRequest({ action: "ping" }));

    const result = decrypt(req);

    assert.equal(result.ok, false);
    assert.equal(result.httpStatus, 432);
    assert.equal(result.decryptedBody, undefined);
    assert.equal(result.requestEnvelope, undefined);
  });
}

test("Chave privada de outro par → 421 sem dados decifrados", () => {
  const req = buildRequest({ action: "ping" }, { publicKey: otherPair.publicKey });

  const result = decrypt(req);

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 421);
  assert.equal(result.decryptedBody, undefined);
});

test("Tag GCM adulterada → 421 sem plaintext", () => {
  const req = buildRequest(
    { action: "ping" },
    {
      mutate: (envelope) => {
        const flow = Buffer.from(envelope.encrypted_flow_data!, "base64");
        flow[flow.length - 1] ^= 0x01;
        envelope.encrypted_flow_data = flow.toString("base64");
      },
    },
  );

  const result = decrypt(req);

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 421);
  assert.equal(result.decryptedBody, undefined);
});

test("Envelope malformado (Base64 inválido) → 400", () => {
  const req = buildRequest(
    { action: "ping" },
    { mutate: (envelope) => (envelope.encrypted_aes_key = "@@@not-base64@@@") },
  );

  const result = decrypt(req);

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 400);
});

test("Envelope malformado (campo ausente) → 400", () => {
  const req = buildRequest({ action: "ping" }, { mutate: (envelope) => delete envelope.initial_vector });

  const result = decrypt(req);

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 400);
});

test("PEM com e sem senha (PKCS#8 e PKCS#1) funcionam", () => {
  const cases: Array<[string, FlowCredential, string]> = [
    ["PKCS#8 sem senha", credentialPkcs8, pkcs8.publicKey],
    ["PKCS#8 com senha", { privateKey: pkcs8Encrypted.privateKey, passphrase: PASSPHRASE, appSecret: APP_SECRET }, pkcs8Encrypted.publicKey],
    ["PKCS#1", { privateKey: pkcs1.privateKey, appSecret: APP_SECRET }, pkcs1.publicKey],
  ];

  for (const [name, credential, publicKey] of cases) {
    const payload = { formato: name };
    const req = buildRequest(payload, { publicKey });

    const result = decrypt(req, credential);

    assert.equal(result.ok, true, name);
    assert.equal(result.httpStatus, 200, name);
    assert.deepEqual(result.decryptedBody, payload, name);
  }
});

// Formatos que a UI do n8n pode entregar: quebras reais, \n literal ou tudo numa linha só.
const pemFormats: Array<[string, (pem: string) => string]> = [
  ["quebras reais", (pem) => pem],
  ["\\n literal", (pem) => pem.replace(/\n/g, "\\n")],
  ["linha única com espaços", (pem) => pem.replace(/\n/g, " ")],
  ["linha única com \\n literal", (pem) => pem.replace(/\n/g, "\\n").replace(/^(-----BEGIN [^-]+-----)\\n/, "$1 ")],
  ["quebras removidas sem separador", (pem) => pem.replace(/\n/g, "")],
];

const pemKeys: Array<[string, { privateKey: string; publicKey: string; passphrase?: string }]> = [
  ["PKCS#8 sem senha", pkcs8],
  ["PKCS#8 com senha", { ...pkcs8Encrypted, passphrase: PASSPHRASE }],
  ["PKCS#1 sem senha", pkcs1],
  ["PKCS#1 com senha", { ...pkcs1Encrypted, passphrase: PASSPHRASE }],
  ["PKCS#1 DES-EDE3-CBC", { ...pkcs1Des, passphrase: PASSPHRASE }],
  ["PKCS#1 AES-128-CBC", { ...pkcs1Aes128, passphrase: PASSPHRASE }],
];

for (const [keyName, pair] of pemKeys) {
  for (const [formatName, format] of pemFormats) {
    test(`PEM ${keyName} em formato ${formatName} decifra`, () => {
      const payload = { formato: formatName };
      const req = buildRequest(payload, { publicKey: pair.publicKey });
      const credential: FlowCredential = {
        privateKey: format(pair.privateKey),
        passphrase: pair.passphrase,
        appSecret: APP_SECRET,
      };

      const result = decrypt(req, credential);

      assert.equal(result.ok, true);
      assert.equal(result.httpStatus, 200);
      assert.deepEqual(result.decryptedBody, payload);
    });
  }
}

test("Senha da chave errada → 500 sem revelar a senha", () => {
  const req = buildRequest({ action: "ping" }, { publicKey: pkcs8Encrypted.publicKey });
  const credential = { privateKey: pkcs8Encrypted.privateKey, passphrase: "senha-errada", appSecret: APP_SECRET };

  const result = decrypt(req, credential);

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 500);
  assert.equal(JSON.stringify(result).includes("senha-errada"), false);
});

test("App Secret vazio → 500 (configuração)", () => {
  const req = buildRequest({ action: "ping" });

  const result = decrypt(req, { privateKey: pkcs8.privateKey, appSecret: "" });

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 500);
});

test("Nada sensível na saída", () => {
  const payload = { action: "ping" };
  const req = buildRequest(payload);
  const decrypted = decrypt(req);
  const encrypted = encryptResponse({
    envelope: decrypted.requestEnvelope,
    response: { data: { status: "active" } },
    credential: credentialPkcs8,
  });
  assert.equal(encrypted.ok, true);
  const failed = decrypt(buildRequest(payload, { appSecret: "outro-secret" }));

  const privateKeyBody = pkcs8.privateKey.split("\n")[2];
  const aesKeyBase64 = req.aesKey.toString("base64");
  const aesKeyHex = req.aesKey.toString("hex");
  const outputs = JSON.stringify([decrypted, encrypted, failed]);

  for (const secret of [privateKeyBody, PASSPHRASE, APP_SECRET, aesKeyBase64, aesKeyHex]) {
    assert.equal(outputs.includes(secret), false);
  }
});
