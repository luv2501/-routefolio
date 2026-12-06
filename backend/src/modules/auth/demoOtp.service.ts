import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { timingSafeEqualHex } from "../../shared/hmac.js";
import { getPrisma } from "../../shared/prisma.js";
import { createSessionForUser } from "./auth.service.js";
import { attachGuestDraftsToUser, cleanupExpiredAuthArtifacts } from "./guest.service.js";

const MAX_OTP_ATTEMPTS = 5;

function getOtpPepper(): string {
  if (env.otpPepper) return env.otpPepper;
  if (env.bffSharedSecret) {
    return crypto
      .createHmac("sha256", env.bffSharedSecret)
      .update("routefolio:demo-otp-pepper-v1")
      .digest("hex");
  }
  throw new AppError(
    503,
    "OTP_PEPPER_MISSING",
    "Server integrity secret is not configured for Demo OTP hashing."
  );
}

export function normalizeDemoPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/[\s\-()+]/g, "");
  const tenDigit =
    digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(tenDigit)) {
    throw new AppError(
      400,
      "INVALID_DEMO_PHONE",
      "Enter a valid 10-digit Indian sandbox mobile number (starts with 6–9)."
    );
  }
  return tenDigit;
}

function hashDemoOtp(visitorKey: string, demoPhone: string, otp: string): string {
  return crypto
    .createHmac("sha256", getOtpPepper())
    .update(`${visitorKey}:${demoPhone}:${otp}`)
    .digest("hex");
}

export async function requestDemoOtpChallenge(input: {
  demoPhone: string;
  visitorKey: string;
}) {
  const normalizedPhone = normalizeDemoPhone(input.demoPhone);
  const visitorKey = input.visitorKey.trim();
  if (visitorKey.length < 16) {
    throw new AppError(400, "INVALID_VISITOR_KEY", "Missing demo visitor isolation key.");
  }

  await cleanupExpiredAuthArtifacts().catch(() => {});

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashDemoOtp(visitorKey, normalizedPhone, otpCode);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.demoOtpTtlSeconds * 1000);
  const prisma = getPrisma();

  const challenge = await prisma.$transaction(async (tx) => {
    await tx.demoOtpChallenge.updateMany({
      where: {
        visitorKey,
        demoPhone: normalizedPhone,
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    return tx.demoOtpChallenge.create({
      data: {
        demoPhone: normalizedPhone,
        visitorKey,
        otpHash,
        attempts: 0,
        expiresAt,
      },
      select: { id: true, expiresAt: true },
    });
  });

  return {
    challengeId: challenge.id,
    demoOtpCode: otpCode,
    expiresInSeconds: env.demoOtpTtlSeconds,
    expiresAt: challenge.expiresAt.toISOString(),
    isDemoOnly: true,
    notice:
      "Simulated Demo OTP only — no SMS is sent. Grants an isolated 24h demo session.",
  };
}

export async function verifyDemoOtpChallenge(input: {
  challengeId: string;
  demoPhone: string;
  otp: string;
  visitorKey: string;
  guestDraftToken?: string;
}) {
  const normalizedPhone = normalizeDemoPhone(input.demoPhone);
  const visitorKey = input.visitorKey.trim();
  const otp = input.otp.trim();

  if (!/^\d{6}$/.test(otp)) {
    throw new AppError(400, "INVALID_OTP_FORMAT", "OTP must be 6 digits.");
  }

  const prisma = getPrisma();
  const challenge = await prisma.demoOtpChallenge.findUnique({
    where: { id: input.challengeId },
  });

  if (
    !challenge ||
    challenge.visitorKey !== visitorKey ||
    challenge.demoPhone !== normalizedPhone ||
    challenge.consumedAt !== null
  ) {
    throw new AppError(
      401,
      "DEMO_OTP_INVALID",
      "Demo verification code is invalid or has already been used."
    );
  }

  const now = new Date();
  if (challenge.expiresAt <= now) {
    throw new AppError(
      401,
      "DEMO_OTP_EXPIRED",
      "Demo verification code has expired. Request a new code."
    );
  }

  if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
    throw new AppError(
      429,
      "DEMO_OTP_MAX_ATTEMPTS",
      "Maximum demo verification attempts exceeded. Request a new code."
    );
  }

  const expectedHash = hashDemoOtp(visitorKey, normalizedPhone, otp);
  if (!timingSafeEqualHex(expectedHash, challenge.otpHash)) {
    await prisma.demoOtpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError(401, "DEMO_OTP_INVALID", "Incorrect demo verification code.");
  }

  const demoExpiresAt = new Date(now.getTime() + env.demoUserTtlHours * 60 * 60 * 1000);

  const authOutcome = await prisma.$transaction(async (tx) => {
    const consumed = await tx.demoOtpChallenge.updateMany({
      where: {
        id: challenge.id,
        consumedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: MAX_OTP_ATTEMPTS },
      },
      data: { consumedAt: now },
    });

    if (consumed.count !== 1) {
      throw new AppError(
        401,
        "DEMO_OTP_INVALID",
        "Demo verification code was already used or expired."
      );
    }

    // Create a strictly isolated ephemeral DEMO_USER per verified visitor login
    const demoUser = await tx.user.create({
      data: {
        email: null,
        displayName: `Demo Traveler (${normalizedPhone.slice(-4)})`,
        role: "DEMO_USER",
        isDemo: true,
        demoExpiresAt,
        isActive: true,
      },
    });

    const mergedGuestTripsCount = await attachGuestDraftsToUser(
      tx,
      demoUser.id,
      input.guestDraftToken
    );

    await tx.auditLog.create({
      data: {
        actorUserId: demoUser.id,
        actorIsDemo: true,
        action: "DEMO_OTP_LOGIN",
        resourceType: "user",
        resourceId: demoUser.id,
        metadata: { mergedGuestTripsCount },
      },
    });

    return { demoUser, mergedGuestTripsCount };
  });

  const issuedSession = await createSessionForUser(authOutcome.demoUser.id);

  return {
    user: {
      id: authOutcome.demoUser.id,
      displayName: authOutcome.demoUser.displayName,
      email: null,
      role: authOutcome.demoUser.role,
      isDemo: true,
      demoExpiresAt: authOutcome.demoUser.demoExpiresAt
        ? authOutcome.demoUser.demoExpiresAt.toISOString()
        : null,
    },
    session: issuedSession,
    mergedGuestTripsCount: authOutcome.mergedGuestTripsCount,
  };
}
