import type { NextFunction, Request, Response } from "express";
import {
  adminAuditLogsQuerySchema,
  adminBookingIdParamsSchema,
  adminBookingsQuerySchema,
  adminInventoryPatchParamsSchema,
  adminInventoryQuerySchema,
  adminUpdateBookingStatusSchema,
  adminUpdateInventorySchema,
} from "./admin.schema.js";
import {
  getAdminOverview,
  listAdminAuditLogs,
  listAdminBookings,
  listAdminInventory,
  updateAdminBookingStatus,
  updateAdminInventoryItem,
  type AdminServiceDeps,
} from "./admin.service.js";

export function createAdminController(deps?: AdminServiceDeps) {
  return {
    ping(req: Request, res: Response): void {
      res.status(200).json({
        ok: true,
        scope: "admin",
        adminUserId: req.auth?.userId ?? null,
        role: req.auth?.role ?? null,
      });
    },

    async overview(_req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const result = await getAdminOverview(deps);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    async listBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const query = adminBookingsQuerySchema.parse(req.query);
        const result = await listAdminBookings(query, deps);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    async updateBookingStatus(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const { bookingId } = adminBookingIdParamsSchema.parse(req.params);
        const input = adminUpdateBookingStatusSchema.parse(req.body);
        const result = await updateAdminBookingStatus(
          req.auth!,
          bookingId,
          input,
          deps
        );
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    async listInventory(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const query = adminInventoryQuerySchema.parse(req.query);
        const result = await listAdminInventory(query, deps);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    async updateInventory(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const { type, id } = adminInventoryPatchParamsSchema.parse(req.params);
        const input = adminUpdateInventorySchema.parse(req.body);
        const result = await updateAdminInventoryItem(
          req.auth!,
          type,
          id,
          input,
          deps
        );
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    async listAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const query = adminAuditLogsQuerySchema.parse(req.query);
        const result = await listAdminAuditLogs(query, deps);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  };
}
