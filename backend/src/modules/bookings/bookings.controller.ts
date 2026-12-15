import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middlewares/errorHandler.js";
import {
  bookingIdParamsSchema,
  cancelBookingSchema,
  createBookingSchema,
  idempotencyKeySchema,
} from "./bookings.schema.js";
import {
  cancelOwnedBooking,
  createHeldBooking,
  getOwnedBookingById,
  listOwnedBookings,
} from "./bookings.service.js";

export async function createBookingHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawKey = req.header("idempotency-key");
    const parsedKey = idempotencyKeySchema.safeParse(rawKey);
    if (!parsedKey.success) {
      throw new AppError(
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
        parsedKey.error.issues[0]?.message ??
          "A valid Idempotency-Key header is required to create a booking."
      );
    }

    const input = createBookingSchema.parse(req.body);
    const result = await createHeldBooking(req.auth!, input, parsedKey.data);
    res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function listBookingsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listOwnedBookings(req.auth!);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getBookingHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { bookingId } = bookingIdParamsSchema.parse(req.params);
    const booking = await getOwnedBookingById(req.auth!, bookingId);
    res.status(200).json({ booking });
  } catch (error) {
    next(error);
  }
}

export async function cancelBookingHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { bookingId } = bookingIdParamsSchema.parse(req.params);
    const input = cancelBookingSchema.parse(req.body);
    const result = await cancelOwnedBooking(req.auth!, bookingId, {
      reason: input.reason,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
