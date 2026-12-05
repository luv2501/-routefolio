import crypto from "node:crypto";

export interface BffSignatureParams {
  timestamp: string;
  nonce: string;
  method: string;
  path: string;
  bodySha256: string;
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function hashOpaqueToken(rawToken: string): string {
  return sha256Hex(rawToken);
}

export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}

export function buildBffCanonicalString(params: BffSignatureParams): string {
  return `${params.timestamp}.${params.nonce}.${params.method.toUpperCase()}.${params.path}.${params.bodySha256}`;
}

export function computeBffSignature(secret: string, params: BffSignatureParams): string {
  const canonical = buildBffCanonicalString(params);
  return crypto.createHmac("sha256", secret).update(canonical).digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b)) {
    return false;
  }
  const bufA = Buffer.from(a.toLowerCase(), "hex");
  const bufB = Buffer.from(b.toLowerCase(), "hex");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
