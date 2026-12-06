import { env } from "../../config/env.js";
import type { AuthContext } from "../../middlewares/auth.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { generateOpaqueToken, hashOpaqueToken } from "../../shared/hmac.js";
import { assertNonShowcaseActorId } from "../../shared/ownership.js";
import { getPrisma } from "../../shared/prisma.js";

export interface IssuedSession {
  sessionToken: string;
  csrfSecret: string;
  expiresAt: Date;
  sessionId: string;
}

export async function createSessionForUser(userId: string): Promise<IssuedSession> {
  const safeUserId = assertNonShowcaseActorId(userId);
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: safeUserId },
    select: { id: true, isActive: true, isDemo: true, demoExpiresAt: true },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, "ACCOUNT_INACTIVE", "Account is not active.");
  }

  const now = new Date();
  if (user.isDemo && (!user.demoExpiresAt || user.demoExpiresAt <= now)) {
    throw new AppError(401, "DEMO_EXPIRED", "Demo account has expired.");
  }

  const defaultExpiry = new Date(now.getTime() + env.sessionTtlHours * 60 * 60 * 1000);
  const expiresAt =
    user.isDemo && user.demoExpiresAt && user.demoExpiresAt < defaultExpiry
      ? user.demoExpiresAt
      : defaultExpiry;

  const sessionToken = generateOpaqueToken(32);
  const csrfSecret = generateOpaqueToken(24);
  const tokenHash = hashOpaqueToken(sessionToken);

  const created = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash,
      csrfSecret,
      expiresAt,
    },
    select: { id: true, expiresAt: true },
  });

  return {
    sessionId: created.id,
    sessionToken,
    csrfSecret,
    expiresAt: created.expiresAt,
  };
}

export function serializeActorProfile(auth: AuthContext) {
  return {
    user: {
      id: auth.userId,
      displayName: auth.displayName,
      email: auth.email,
      role: auth.role,
      isDemo: auth.isDemo,
      demoExpiresAt: auth.demoExpiresAt ? auth.demoExpiresAt.toISOString() : null,
    },
    session: {
      id: auth.sessionId,
      expiresAt: auth.sessionExpiresAt.toISOString(),
    },
  };
}

export async function rotateSessionForAuth(auth: AuthContext): Promise<IssuedSession> {
  const prisma = getPrisma();
  const now = new Date();
  await prisma.$transaction([
    prisma.session.updateMany({
      where: { id: auth.sessionId, userId: auth.userId, revokedAt: null },
      data: { revokedAt: now },
    }),
    prisma.auditLog.create({
      data: {
        actorUserId: auth.userId,
        actorIsDemo: auth.isDemo,
        action: "SESSION_ROTATED",
        resourceType: "session",
        resourceId: auth.sessionId,
      },
    }),
  ]);

  return createSessionForUser(auth.userId);
}

export async function revokeSessionById(auth: AuthContext): Promise<void> {
  const prisma = getPrisma();
  const now = new Date();
  await prisma.$transaction([
    prisma.session.updateMany({
      where: { id: auth.sessionId, userId: auth.userId, revokedAt: null },
      data: { revokedAt: now },
    }),
    prisma.auditLog.create({
      data: {
        actorUserId: auth.userId,
        actorIsDemo: auth.isDemo,
        action: "SESSION_LOGOUT",
        resourceType: "session",
        resourceId: auth.sessionId,
      },
    }),
  ]);
}

export async function deleteAccountAndData(auth: AuthContext): Promise<void> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const prisma = getPrisma();
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.session.updateMany({
      where: { userId: safeUserId, revokedAt: null },
      data: { revokedAt: now },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: null,
        actorIsDemo: auth.isDemo,
        action: "ACCOUNT_DELETED",
        resourceType: "user",
        resourceId: safeUserId,
      },
    });

    await tx.user.delete({
      where: { id: safeUserId },
    });
  });
}
