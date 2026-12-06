import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../middlewares/errorHandler.js";
import {
  getActorPreferences,
  updateActorPreferences,
  wipeActorPreferences,
} from "./preferences.service.js";

const updatePreferencesSchema = z.object({
  optInConsent: z.boolean(),
  stayTier: z.enum(["BUDGET", "BALANCED", "COMFORT"]).default("BALANCED"),
  transportMode: z.enum(["ANY", "FLIGHT", "TRAIN", "BUS"]).default("ANY"),
  pace: z.enum(["RELAXED", "BALANCED", "FAST"]).default("BALANCED"),
  interests: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
});

export async function getPreferencesHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  const preferences = await getActorPreferences(req.auth);
  res.status(200).json({ preferences });
}

export async function updatePreferencesHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  const body = updatePreferencesSchema.parse(req.body);
  const preferences = await updateActorPreferences(req.auth, body);
  res.status(200).json({ preferences });
}

export async function deletePreferencesHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  const preferences = await wipeActorPreferences(req.auth);
  res.status(200).json({ preferences, status: "preferences_wiped" });
}
