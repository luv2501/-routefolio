import type { NextFunction, Request, Response } from "express";
import {
  createPaymentOrderSchema,
  paymentOrderIdParamsSchema,
  simulatePaymentSchema,
} from "./payments.schema.js";
import { createPaymentOrder, simulatePaymentOutcome } from "./payments.service.js";

export async function createPaymentOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = createPaymentOrderSchema.parse(req.body);
    const result = await createPaymentOrder(req.auth!, input);
    res.status(result.reused ? 200 : 201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function simulatePaymentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { orderId } = paymentOrderIdParamsSchema.parse(req.params);
    const input = simulatePaymentSchema.parse(req.body);
    const result = await simulatePaymentOutcome(req.auth!, orderId, input);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
