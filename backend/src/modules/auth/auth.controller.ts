import type { Request, Response } from "express";
import { AppError } from "../../middlewares/errorHandler.js";
import {
  deleteAccountAndData,
  revokeSessionById,
  serializeActorProfile,
} from "./auth.service.js";

export function getMeHandler(req: Request, res: Response): void {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  res.status(200).json(serializeActorProfile(req.auth));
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
