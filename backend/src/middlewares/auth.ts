import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "../generated/prisma/enums.js";
import { hashOpaqueToken } from "../shared/hmac.js";
import { SHOWCASE_FIXTURE_USER_ID } from "../shared/ownership.js";
import { getPrisma } from "../shared/prisma.js";
import { AppError } from "./errorHandler.js";

export interface AuthContext {
  sessionId: string;
  userId: string;
  role: UserRole;
  isDemo: boolean;
  displayName: string;
  email: string | null;
  demoExpiresAt: Date | null;
  sessionExpiresAt: Date;
}

declare module "express-serve-static-core" {
  interface Request {
    rawBody?: Buffer;
    auth?: AuthContext;
  }
}

export async function resolveSessionMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawSessionToken = req.header("x-session-token")?.trim();
    if (!rawSessionToken) {
      next();
      return;
    }

    const tokenHash = hashOpaqueToken(rawSessionToken);
    const prisma = getPrisma();
    const now = new Date();

    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            isDemo: true,
            demoExpiresAt: true,
            isActive: true,
          },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt <= now) {
      next();
      return;
    }

    if (!session.user.isActive || session.user.id === SHOWCASE_FIXTURE_USER_ID) {
      next();
      return;
    }

    if (
      session.user.isDemo &&
      (!session.user.demoExpiresAt || session.user.demoExpiresAt <= now)
    ) {
      next();
      return;
    }

    req.auth = {
      sessionId: session.id,
      userId: session.user.id,
      role: session.user.role,
      isDemo: session.user.isDemo,
      displayName: session.user.displayName,
      email: session.user.isDemo ? null : session.user.email,
      demoExpiresAt: session.user.demoExpiresAt,
      sessionExpiresAt: session.expiresAt,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(
      new AppError(
        401,
        "UNAUTHENTICATED",
        "Authentication is required to access this resource."
      )
    );
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return function roleGuardMiddleware(
    req: Request,
    _res: Response,
    next: NextFunction
  ): void {
    if (!req.auth) {
      next(
        new AppError(
          401,
          "UNAUTHENTICATED",
          "Authentication is required to access this resource."
        )
      );
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to perform this action."
        )
      );
      return;
    }
    next();
  };
}

export function requireNonDemo(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(
      new AppError(
        401,
        "UNAUTHENTICATED",
        "Authentication is required to access this resource."
      )
    );
    return;
  }
  if (req.auth.isDemo || req.auth.role === "DEMO_USER") {
    next(
      new AppError(
        403,
        "DEMO_ACCESS_FORBIDDEN",
        "Demo accounts cannot access this resource."
      )
    );
    return;
  }
  next();
}

export const requireAdmin = [
  requireAuth,
  requireNonDemo,
  requireRole("ADMIN"),
] as const;
