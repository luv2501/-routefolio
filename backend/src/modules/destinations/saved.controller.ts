import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../middlewares/errorHandler.js";
import {
  listSavedDestinations,
  saveDestinationForActor,
  unsaveDestinationForActor,
} from "./saved.service.js";

const savedDestinationParamsSchema = z.object({
  destinationId: z.string().uuid("Destination ID must be a valid UUID."),
});

export async function listSavedHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  const result = await listSavedDestinations(req.auth);
  res.status(200).json(result);
}

export async function saveDestinationHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  const { destinationId } = savedDestinationParamsSchema.parse(req.params);
  const result = await saveDestinationForActor(req.auth, destinationId);
  res.status(200).json(result);
}

export async function unsaveDestinationHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  const { destinationId } = savedDestinationParamsSchema.parse(req.params);
  const result = await unsaveDestinationForActor(req.auth, destinationId);
  res.status(200).json(result);
}
