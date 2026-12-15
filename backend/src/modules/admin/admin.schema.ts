import { z } from "zod";

export const ADMIN_BOOKING_STATUSES = [
  "DRAFT",
  "HELD",
  "CONFIRMED",
  "CANCELLED",
  "EXPIRED",
] as const;

export const ADMIN_MUTABLE_BOOKING_STATUSES = [
  "CANCELLED",
  "CONFIRMED",
  "EXPIRED",
] as const;

export const adminBookingsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(ADMIN_BOOKING_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;

export const adminBookingIdParamsSchema = z.object({
  bookingId: z.string().uuid("bookingId must be a valid UUID."),
});

export const adminUpdateBookingStatusSchema = z
  .object({
    status: z.enum(ADMIN_MUTABLE_BOOKING_STATUSES),
    reason: z
      .string()
      .trim()
      .min(2, "Reason must be at least 2 characters.")
      .max(200, "Reason cannot exceed 200 characters.")
      .optional(),
  })
  .strict();

export type AdminUpdateBookingStatusInput = z.infer<
  typeof adminUpdateBookingStatusSchema
>;

export const adminInventoryQuerySchema = z.object({
  type: z.enum(["all", "hotel", "transport"]).default("all"),
  q: z.string().trim().max(100).optional(),
  activeOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === "true" ? true : v === "false" ? false : undefined)),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type AdminInventoryQuery = z.infer<typeof adminInventoryQuerySchema>;

export const adminInventoryPatchParamsSchema = z.object({
  type: z
    .enum(["hotel", "hotels", "transport", "transports"])
    .transform((v): "hotel" | "transport" =>
      v === "hotel" || v === "hotels" ? "hotel" : "transport"
    ),
  id: z.string().uuid("Inventory ID must be a valid UUID."),
});

export const adminUpdateInventorySchema = z
  .object({
    isActive: z.boolean().optional(),
    pricePerNightPaise: z.number().int().min(10_000).max(50_000_000).optional(),
    baseFarePaise: z.number().int().min(10_000).max(50_000_000).optional(),
    pricePerPersonPaise: z.number().int().min(10_000).max(50_000_000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.isActive === undefined &&
      data.pricePerNightPaise === undefined &&
      data.baseFarePaise === undefined &&
      data.pricePerPersonPaise === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["isActive"],
        message:
          "Provide isActive or an integer-paise rate field to update inventory.",
      });
    }
  });

export type AdminUpdateInventoryInput = z.infer<typeof adminUpdateInventorySchema>;

export const adminAuditLogsQuerySchema = z.object({
  action: z.string().trim().max(80).optional(),
  resourceType: z.string().trim().max(80).optional(),
  actorUserId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

export type AdminAuditLogsQuery = z.infer<typeof adminAuditLogsQuerySchema>;
