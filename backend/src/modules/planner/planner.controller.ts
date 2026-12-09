import type { NextFunction, Request, Response } from "express";
import {
  budgetMatchRequestSchema,
  copilotRequestSchema,
  generatePlanRequestSchema,
} from "./planner.schema.js";
import {
  generateTripPlan,
  getPlannerStatus,
  matchDestinationsByBudget,
  suggestCopilotPatch,
} from "./planner.service.js";

function extractCallerContext(req: Request) {
  const guestToken = req.header("x-guest-draft-token")?.trim();
  const forwarded = req.header("x-forwarded-for")?.split(",")[0]?.trim();
  const clientIp = forwarded || req.ip || "unknown";
  return {
    auth: req.auth,
    guestToken,
    clientIp,
  };
}

export function plannerStatusHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    res.status(200).json(getPlannerStatus());
  } catch (error) {
    next(error);
  }
}

export async function budgetMatchHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = budgetMatchRequestSchema.parse(req.body);
    const caller = extractCallerContext(req);
    const result = await matchDestinationsByBudget({
      input,
      auth: caller.auth,
      guestToken: caller.guestToken,
      clientIp: caller.clientIp,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function generatePlanHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = generatePlanRequestSchema.parse(req.body);
    const caller = extractCallerContext(req);
    const result = await generateTripPlan({
      input,
      auth: caller.auth,
      guestToken: caller.guestToken,
      clientIp: caller.clientIp,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function copilotSuggestHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = copilotRequestSchema.parse(req.body);
    const caller = extractCallerContext(req);
    const result = await suggestCopilotPatch({
      input,
      startDate: input.startDate,
      auth: caller.auth,
      guestToken: caller.guestToken,
      clientIp: caller.clientIp,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
