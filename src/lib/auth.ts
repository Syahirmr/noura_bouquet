export const SESSION_COOKIE_NAME = "noura_session";
export const SESSION_MAX_AGE = 2592000; // 30 days in seconds

const encoder = new TextEncoder();
const decoder = new TextDecoder();

type SessionPayload = {
  v: 1;
  iat: number;
  exp: number;
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLength));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(
  secret: string,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usage,
  );
}

const MIN_PROD_SECRET_LENGTH = 16;

function getValidatedSessionSecret(): string | null {
  const raw = process.env.SESSION_SECRET?.trim();
  if (!raw) {
    return null;
  }
  if (
    process.env.NODE_ENV === "production" &&
    raw.length < MIN_PROD_SECRET_LENGTH
  ) {
    return null;
  }
  return raw;
}

export async function signSessionToken(): Promise<string> {
  const secret = getValidatedSessionSecret();
  if (!secret) {
    throw new Error(
      "SESSION_SECRET is missing or too weak for signing sessions.",
    );
  }

  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    v: 1,
    iat: now,
    exp: now + SESSION_MAX_AGE,
  };

  const payloadB64 = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret, ["sign"]);
  const signature = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payloadB64),
  );
  const signatureB64 = bytesToBase64Url(new Uint8Array(signature));

  return `${payloadB64}.${signatureB64}`;
}

export async function verifySessionToken(
  token: string | null | undefined,
): Promise<boolean> {
  const secret = getValidatedSessionSecret();
  if (!token || !secret) {
    return false;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }

  const [payloadB64, signatureB64] = parts;
  if (!payloadB64 || !signatureB64) {
    return false;
  }

  try {
    const key = await importHmacKey(secret, ["verify"]);
    const signatureBytes = base64UrlToBytes(signatureB64);
    const isValidSignature = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes,
      encoder.encode(payloadB64),
    );
    if (!isValidSignature) {
      return false;
    }

    const payloadJson = decoder.decode(base64UrlToBytes(payloadB64));
    const payload = JSON.parse(payloadJson) as Partial<SessionPayload>;

    if (
      payload.v !== 1 ||
      typeof payload.exp !== "number" ||
      typeof payload.iat !== "number"
    ) {
      return false;
    }

    const now = Math.floor(Date.now() / 1000);
    return payload.exp > now;
  } catch {
    return false;
  }
}

export async function verifyPinConstantTime(
  inputPin: string,
  expectedPin: string,
): Promise<boolean> {
  const [inputDigest, expectedDigest] = await Promise.all([
    globalThis.crypto.subtle.digest("SHA-256", encoder.encode(inputPin)),
    globalThis.crypto.subtle.digest("SHA-256", encoder.encode(expectedPin)),
  ]);

  const a = new Uint8Array(inputDigest);
  const b = new Uint8Array(expectedDigest);

  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}
