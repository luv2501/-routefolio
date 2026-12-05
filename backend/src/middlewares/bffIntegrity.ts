import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { computeBffSignature, sha256Hex, timingSafeEqualHex } from "../shared/hmac.js";
import { consumeNonceOnce } from "../shared/stateStore.js";
import { AppError } from "./errorHandler.js";

const NONCE_PATTERN = /^[a-zA-Z0-9_-]{16,128}$/;

export async function bffIntegrityMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!env.bffSharedSecret) {
      throw new AppError(
        503,
        "BFF_CONFIG_MISSING",
        "BFF integrity secret is not configured on the backend."
      );
    }

    const timestamp = req.header("x-bff-timestamp");
    const nonce = req.header("x-bff-nonce");
    const bodySha256 = req.header("x-bff-body-sha256");
    const signature = req.header("x-bff-signature");

    if (!timestamp || !nonce || !bodySha256 || !signature) {
      throw new AppError(
        401,
        "BFF_INTEGRITY_MISSING",
        "Missing required BFF integrity headers."
      );
    }

    if (!NONCE_PATTERN.test(nonce)) {
      throw new AppError(401, "BFF_NONCE_INVALID", "Invalid BFF request nonce format.");
    }

    if (!/^\d{10,13}$/.test(timestamp)) {
      throw new AppError(401, "BFF_TIMESTAMP_INVALID", "Invalid BFF timestamp format.");
    }

    const tsSeconds =
      timestamp.length > 10 ? Math.floor(Number(timestamp) / 1000) : Number(timestamp);
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (
      !Number.isFinite(tsSeconds) ||
      Math.abs(nowSeconds - tsSeconds) > env.bffMaxSkewSeconds
    ) {
      throw new AppError(
        401,
        "BFF_TIMESTAMP_EXPIRED",
        "BFF request timestamp is outside the allowed clock skew window."
      );
    }

    const rawBody = req.rawBody ?? Buffer.alloc(0);
    const actualBodyHash = sha256Hex(rawBody);
    if (!timingSafeEqualHex(actualBodyHash, bodySha256)) {
      throw new AppError(401, "BFF_BODY_TAMPERED", "Request body digest mismatch.");
    }

    const expectedSig = computeBffSignature(env.bffSharedSecret, {
      timestamp,
      nonce,
      method: req.method,
      path: req.originalUrl,
      bodySha256: actualBodyHash,
    });

    if (!timingSafeEqualHex(expectedSig, signature)) {
      throw new AppError(401, "BFF_SIGNATURE_INVALID", "Invalid BFF request signature.");
    }

    const isFreshNonce = await consumeNonceOnce(nonce, env.bffMaxSkewSeconds * 2);
    if (!isFreshNonce) {
      throw new AppError(
        401,
        "BFF_NONCE_REPLAYED",
        "Duplicate BFF request nonce rejected."
      );
    }

    next();
  } catch (error) {
    next(error);
  }
}
