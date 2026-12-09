import type { NextFunction, Request, Response } from "express";
import {
  createTripSchema,
  shareTokenParamsSchema,
  tripApplySuggestionSchema,
  tripCopilotSuggestSchema,
  tripIdParamsSchema,
  updateTripSchema,
} from "./trips.schema.js";
import {
  applyAiPatchForOwnedTrip,
  createOwnedTrip,
  createTripShareLink,
  deleteOwnedTrip,
  getOwnedTripById,
  getSharedTripByToken,
  listOwnedTrips,
  revokeTripShareLinks,
  suggestAiPatchForOwnedTrip,
  updateOwnedTrip,
} from "./trips.service.js";

export async function listTripsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listOwnedTrips(req.auth!);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function createTripHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = createTripSchema.parse(req.body);
    const trip = await createOwnedTrip(req.auth!, input);
    res.status(201).json({ trip });
  } catch (error) {
    next(error);
  }
}

export async function getTripHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tripId } = tripIdParamsSchema.parse(req.params);
    const trip = await getOwnedTripById(req.auth!, tripId);
    res.status(200).json({ trip });
  } catch (error) {
    next(error);
  }
}

export async function updateTripHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tripId } = tripIdParamsSchema.parse(req.params);
    const input = updateTripSchema.parse(req.body);
    const trip = await updateOwnedTrip(req.auth!, tripId, input);
    res.status(200).json({ trip });
  } catch (error) {
    next(error);
  }
}

export async function deleteTripHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tripId } = tripIdParamsSchema.parse(req.params);
    const result = await deleteOwnedTrip(req.auth!, tripId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function tripAiSuggestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tripId } = tripIdParamsSchema.parse(req.params);
    const input = tripCopilotSuggestSchema.parse(req.body);
    const pendingPatch = await suggestAiPatchForOwnedTrip(req.auth!, tripId, input);
    res.status(200).json({ pendingAiPatch: pendingPatch });
  } catch (error) {
    next(error);
  }
}

export async function tripApplySuggestionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tripId } = tripIdParamsSchema.parse(req.params);
    const { approve } = tripApplySuggestionSchema.parse(req.body);
    const trip = await applyAiPatchForOwnedTrip(req.auth!, tripId, approve);
    res.status(200).json({ trip });
  } catch (error) {
    next(error);
  }
}

export async function createTripShareHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tripId } = tripIdParamsSchema.parse(req.params);
    const share = await createTripShareLink(req.auth!, tripId);
    res.status(200).json(share);
  } catch (error) {
    next(error);
  }
}

export async function revokeTripShareHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { tripId } = tripIdParamsSchema.parse(req.params);
    const result = await revokeTripShareLinks(req.auth!, tripId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getSharedTripHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { shareToken } = shareTokenParamsSchema.parse(req.params);
    const snapshot = await getSharedTripByToken(shareToken);
    res.status(200).json({ snapshot });
  } catch (error) {
    next(error);
  }
}
