import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../middlewares/errorHandler.js";
import {
  deleteAccountAndData,
  revokeSessionById,
  rotateSessionForAuth,
  serializeActorProfile,
} from "./auth.service.js";
import { requestDemoOtpChallenge, verifyDemoOtpChallenge } from "./demoOtp.service.js";
import {
  completeGoogleOAuthCallback,
  createGoogleAuthorizationUrl,
} from "./googleOAuth.service.js";
import {
  cleanupExpiredAuthArtifacts,
  createGuestTripDraft,
  issueSignedGuestDraftToken,
  listGuestTripDrafts,
  verifySignedGuestDraftToken,
} from "./guest.service.js";

const googleUrlQuerySchema = z.object({
  returnTo: z.string().max(300).optional(),
});

const googleCallbackSchema = z.object({
  code: z.string().min(4).max(2048),
  state: z.string().min(16).max(512),
  expectedStateHash: z.string().length(64).optional(),
  guestDraftToken: z.string().max(512).optional(),
});

const demoOtpRequestSchema = z.object({
  demoPhone: z.string().min(10).max(20),
  visitorKey: z.string().min(16).max(256),
});

const demoOtpVerifySchema = z.object({
  challengeId: z.string().uuid(),
  demoPhone: z.string().min(10).max(20),
  otp: z.string().length(6),
  visitorKey: z.string().min(16).max(256),
  guestDraftToken: z.string().max(512).optional(),
});

const guestSessionSchema = z.object({
  guestDraftToken: z.string().max(512).optional(),
});

const createGuestDraftSchema = z.object({
  destinationSlug: z.string().regex(/^[a-z0-9-]+$/),
  originCity: z.string().trim().min(2).max(80),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  travelersCount: z.number().int().min(1).max(12),
  planningMode: z.enum(["DESTINATION_FIRST", "BUDGET_FIRST"]),
  estStayTravelPaise: z.number().int().nonnegative(),
});

export async function getGoogleUrlHandler(req: Request, res: Response): Promise<void> {
  const query = googleUrlQuerySchema.parse(req.query);
  const result = await createGoogleAuthorizationUrl(query.returnTo);
  res.status(200).json(result);
}

export async function googleCallbackHandler(req: Request, res: Response): Promise<void> {
  const body = googleCallbackSchema.parse(req.body);
  const result = await completeGoogleOAuthCallback(body);
  res.status(200).json({
    user: result.user,
    sessionToken: result.session.sessionToken,
    expiresAt: result.session.expiresAt.toISOString(),
    returnTo: result.returnTo,
    mergedGuestTripsCount: result.mergedGuestTripsCount,
  });
}

export async function demoOtpRequestHandler(req: Request, res: Response): Promise<void> {
  const body = demoOtpRequestSchema.parse(req.body);
  const result = await requestDemoOtpChallenge(body);
  res.status(200).json(result);
}

export async function demoOtpVerifyHandler(req: Request, res: Response): Promise<void> {
  const body = demoOtpVerifySchema.parse(req.body);
  const result = await verifyDemoOtpChallenge(body);
  res.status(200).json({
    user: result.user,
    sessionToken: result.session.sessionToken,
    expiresAt: result.session.expiresAt.toISOString(),
    mergedGuestTripsCount: result.mergedGuestTripsCount,
  });
}

export async function guestSessionHandler(req: Request, res: Response): Promise<void> {
  const body = guestSessionSchema.parse(req.body ?? {});
  await cleanupExpiredAuthArtifacts().catch(() => {});

  const existingValid = verifySignedGuestDraftToken(body.guestDraftToken);
  if (existingValid && body.guestDraftToken) {
    res.status(200).json({
      guestDraftToken: body.guestDraftToken,
      isNew: false,
    });
    return;
  }

  const issued = issueSignedGuestDraftToken();
  res.status(200).json({
    guestDraftToken: issued.token,
    expiresAt: issued.expiresAt.toISOString(),
    isNew: true,
  });
}

export async function listGuestDraftsHandler(req: Request, res: Response): Promise<void> {
  const guestDraftToken = req.header("x-guest-draft-token")?.trim();
  if (!guestDraftToken) {
    res.status(200).json({ drafts: [] });
    return;
  }
  const drafts = await listGuestTripDrafts(guestDraftToken);
  res.status(200).json({ drafts });
}

export async function createGuestDraftHandler(
  req: Request,
  res: Response
): Promise<void> {
  const guestDraftToken = req.header("x-guest-draft-token")?.trim();
  if (!guestDraftToken) {
    throw new AppError(
      401,
      "GUEST_TOKEN_MISSING",
      "Guest draft session token is required."
    );
  }
  const body = createGuestDraftSchema.parse(req.body);
  const draft = await createGuestTripDraft({
    guestDraftToken,
    ...body,
  });
  res.status(201).json({ draft });
}

export function getMeHandler(req: Request, res: Response): void {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  res.status(200).json(serializeActorProfile(req.auth));
}

export async function rotateSessionHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  const issued = await rotateSessionForAuth(req.auth);
  res.status(200).json({
    sessionToken: issued.sessionToken,
    expiresAt: issued.expiresAt.toISOString(),
  });
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  await revokeSessionById(req.auth);
  res.status(200).json({ status: "logged_out" });
}

export async function deleteAccountHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  await deleteAccountAndData(req.auth);
  res.status(200).json({ status: "account_deleted" });
}
