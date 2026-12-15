import crypto from "node:crypto";
import type { AuthContext } from "../../middlewares/auth.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { getPrisma } from "../../shared/prisma.js";
import type {
  AdminAuditLogsQuery,
  AdminBookingsQuery,
  AdminInventoryQuery,
  AdminUpdateBookingStatusInput,
  AdminUpdateInventoryInput,
} from "./admin.schema.js";

export interface AdminAuditLogDto {
  id: string;
  actorUserId: string | null;
  actorIsDemo: boolean;
  actorRole: string | null;
  actorDisplayName: string | null;
  actorEmail: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminOverviewDto {
  metrics: {
    usersTotal: number;
    usersActive: number;
    usersDemo: number;
    tripsTotal: number;
    bookingsTotal: number;
    bookingsByStatus: {
      DRAFT: number;
      HELD: number;
      CONFIRMED: number;
      CANCELLED: number;
      EXPIRED: number;
    };
    succeededPaymentVolumePaise: number;
    hotelsActive: number;
    hotelsTotal: number;
    transportsActive: number;
    transportsTotal: number;
  };
  recentAuditLogs: AdminAuditLogDto[];
}

export interface AdminBookingItemSummaryDto {
  id: string;
  bookingRef: string;
  status: "DRAFT" | "HELD" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  staySubtotalPaise: number;
  transportSubtotalPaise: number;
  simulatedTaxPaise: number;
  totalPaise: number;
  leadTravelerName: string;
  holdExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  itemsCount: number;
  latestPaymentStatus: string | null;
  latestOrderRef: string | null;
  user: {
    id: string;
    email: string | null;
    displayName: string;
    role: string;
    isDemo: boolean;
  };
}

export interface AdminHotelInventoryDto {
  id: string;
  code: string;
  name: string;
  tier: string;
  locality: string;
  pricePerNightPaise: number;
  isActive: boolean;
  isSandbox: boolean;
  destination: {
    slug: string;
    name: string;
    state: string;
  };
  updatedAt: string;
}

export interface AdminTransportInventoryDto {
  id: string;
  code: string;
  mode: string;
  carrierName: string;
  originCity: string;
  arrivalCity: string | null;
  departureTime: string;
  durationMins: number;
  pricePerPersonPaise: number;
  isActive: boolean;
  isSandbox: boolean;
  destination: {
    slug: string;
    name: string;
    state: string;
  };
  updatedAt: string;
}

export interface AdminTxClient {
  user: {
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
  trip: {
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
  };
  booking: {
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
    findMany: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
    findFirst: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    update: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };
  paymentOrder: {
    aggregate: (args: Record<string, unknown>) => Promise<{
      _sum?: { amountPaise?: number | null };
    }>;
    updateMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
  };
  paymentEvent: {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
  };
  sandboxHotel: {
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
    findMany: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
    findUnique: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    update: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };
  sandboxTransport: {
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
    findMany: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
    findUnique: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    update: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };
  auditLog: {
    count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
    findMany: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
    create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  };
}

export interface AdminDataClient extends AdminTxClient {
  $transaction: <T>(fn: (tx: AdminTxClient) => Promise<T>) => Promise<T>;
}

export interface AdminServiceDeps {
  prisma?: AdminDataClient;
  now?: () => Date;
}

function getClient(deps?: AdminServiceDeps): AdminDataClient {
  return (deps?.prisma ?? getPrisma()) as unknown as AdminDataClient;
}

function getNow(deps?: AdminServiceDeps): Date {
  return deps?.now ? deps.now() : new Date();
}

function formatAuditLogRow(row: Record<string, unknown>): AdminAuditLogDto {
  const actorUser = row.actorUser as
    | { role?: string; displayName?: string; email?: string | null }
    | null
    | undefined;
  return {
    id: String(row.id),
    actorUserId: (row.actorUserId as string | null) ?? null,
    actorIsDemo: Boolean(row.actorIsDemo),
    actorRole: actorUser?.role ?? null,
    actorDisplayName: actorUser?.displayName ?? null,
    actorEmail: actorUser?.email ?? null,
    action: String(row.action),
    resourceType: String(row.resourceType),
    resourceId: String(row.resourceId),
    metadata:
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : null,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
  };
}

function formatHotelRow(row: Record<string, unknown>): AdminHotelInventoryDto {
  const dest = (row.destination ?? {}) as Record<string, unknown>;
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    tier: String(row.tier),
    locality: String(row.locality),
    pricePerNightPaise: Number(row.pricePerNightPaise),
    isActive: Boolean(row.isActive),
    isSandbox: Boolean(row.isSandbox),
    destination: {
      slug: String(dest.slug ?? ""),
      name: String(dest.name ?? ""),
      state: String(dest.state ?? ""),
    },
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

function formatTransportRow(row: Record<string, unknown>): AdminTransportInventoryDto {
  const dest = (row.destination ?? {}) as Record<string, unknown>;
  return {
    id: String(row.id),
    code: String(row.code),
    mode: String(row.mode),
    carrierName: String(row.carrierName),
    originCity: String(row.originCity),
    arrivalCity: (row.arrivalCity as string | null) ?? null,
    departureTime: String(row.departureTime),
    durationMins: Number(row.durationMins),
    pricePerPersonPaise: Number(row.pricePerPersonPaise),
    isActive: Boolean(row.isActive),
    isSandbox: Boolean(row.isSandbox),
    destination: {
      slug: String(dest.slug ?? ""),
      name: String(dest.name ?? ""),
      state: String(dest.state ?? ""),
    },
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

export async function getAdminOverview(
  deps?: AdminServiceDeps
): Promise<AdminOverviewDto> {
  const client = getClient(deps);

  const [
    usersTotal,
    usersActive,
    usersDemo,
    tripsTotal,
    draftCount,
    heldCount,
    confirmedCount,
    cancelledCount,
    expiredCount,
    paymentAgg,
    hotelsActive,
    hotelsTotal,
    transportsActive,
    transportsTotal,
    recentLogsRaw,
  ] = await Promise.all([
    client.user.count(),
    client.user.count({ where: { isActive: true } }),
    client.user.count({ where: { isDemo: true } }),
    client.trip.count(),
    client.booking.count({ where: { status: "DRAFT" } }),
    client.booking.count({ where: { status: "HELD" } }),
    client.booking.count({ where: { status: "CONFIRMED" } }),
    client.booking.count({ where: { status: "CANCELLED" } }),
    client.booking.count({ where: { status: "EXPIRED" } }),
    client.paymentOrder.aggregate({
      where: { status: "SUCCEEDED" },
      _sum: { amountPaise: true },
    }),
    client.sandboxHotel.count({ where: { isActive: true } }),
    client.sandboxHotel.count(),
    client.sandboxTransport.count({ where: { isActive: true } }),
    client.sandboxTransport.count(),
    client.auditLog.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 10,
      include: {
        actorUser: {
          select: {
            role: true,
            displayName: true,
            email: true,
          },
        },
      },
    }),
  ]);

  const bookingsTotal =
    draftCount + heldCount + confirmedCount + cancelledCount + expiredCount;

  return {
    metrics: {
      usersTotal,
      usersActive,
      usersDemo,
      tripsTotal,
      bookingsTotal,
      bookingsByStatus: {
        DRAFT: draftCount,
        HELD: heldCount,
        CONFIRMED: confirmedCount,
        CANCELLED: cancelledCount,
        EXPIRED: expiredCount,
      },
      succeededPaymentVolumePaise: paymentAgg._sum?.amountPaise ?? 0,
      hotelsActive,
      hotelsTotal,
      transportsActive,
      transportsTotal,
    },
    recentAuditLogs: recentLogsRaw.map(formatAuditLogRow),
  };
}

export async function listAdminBookings(
  query: AdminBookingsQuery,
  deps?: AdminServiceDeps
): Promise<{
  bookings: AdminBookingItemSummaryDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const client = getClient(deps);
  const where: Record<string, unknown> = {};

  if (query.status) {
    where.status = query.status;
  }
  if (query.q && query.q.trim()) {
    const q = query.q.trim();
    where.OR = [
      { bookingRef: { contains: q, mode: "insensitive" } },
      { leadTravelerName: { contains: q, mode: "insensitive" } },
      { user: { email: { contains: q, mode: "insensitive" } } },
      { user: { displayName: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [totalCount, rows] = await Promise.all([
    client.booking.count({ where }),
    client.booking.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            isDemo: true,
          },
        },
        items: { select: { id: true } },
        paymentOrders: {
          orderBy: [{ createdAt: "desc" }],
          take: 1,
          select: { status: true, orderRef: true },
        },
      },
    }),
  ]);

  const bookings: AdminBookingItemSummaryDto[] = rows.map((row) => {
    const u = (row.user ?? {}) as Record<string, unknown>;
    const items = (row.items as unknown[]) ?? [];
    const orders = (row.paymentOrders as Array<Record<string, unknown>>) ?? [];
    return {
      id: String(row.id),
      bookingRef: String(row.bookingRef),
      status: row.status as AdminBookingItemSummaryDto["status"],
      staySubtotalPaise: Number(row.staySubtotalPaise),
      transportSubtotalPaise: Number(row.transportSubtotalPaise),
      simulatedTaxPaise: Number(row.simulatedTaxPaise),
      totalPaise: Number(row.totalPaise),
      leadTravelerName: String(row.leadTravelerName),
      holdExpiresAt:
        row.holdExpiresAt instanceof Date
          ? row.holdExpiresAt.toISOString()
          : (row.holdExpiresAt as string | null) ?? null,
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : String(row.createdAt),
      updatedAt:
        row.updatedAt instanceof Date
          ? row.updatedAt.toISOString()
          : String(row.updatedAt),
      itemsCount: items.length,
      latestPaymentStatus: (orders[0]?.status as string | undefined) ?? null,
      latestOrderRef: (orders[0]?.orderRef as string | undefined) ?? null,
      user: {
        id: String(u.id ?? ""),
        email: (u.email as string | null) ?? null,
        displayName: String(u.displayName ?? "Traveler"),
        role: String(u.role ?? "USER"),
        isDemo: Boolean(u.isDemo),
      },
    };
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / query.pageSize));
  return {
    bookings,
    page: query.page,
    pageSize: query.pageSize,
    totalCount,
    totalPages,
  };
}

export async function updateAdminBookingStatus(
  adminAuth: AuthContext,
  bookingId: string,
  input: AdminUpdateBookingStatusInput,
  deps?: AdminServiceDeps
): Promise<{ booking: AdminBookingItemSummaryDto }> {
  const client = getClient(deps);
  const now = getNow(deps);

  return client.$transaction(async (tx) => {
    const existing = await tx.booking.findFirst({
      where: { id: bookingId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            isDemo: true,
          },
        },
        items: { select: { id: true } },
        paymentOrders: {
          orderBy: [{ createdAt: "desc" }],
          select: { id: true, status: true, orderRef: true, amountPaise: true },
        },
      },
    });

    if (!existing) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "Booking could not be found.");
    }

    const previousStatus = String(existing.status);
    if (previousStatus === input.status) {
      throw new AppError(
        409,
        "BOOKING_STATUS_UNCHANGED",
        `Booking is already in status '${input.status}'.`
      );
    }

    if (previousStatus === "CANCELLED" && input.status === "CONFIRMED") {
      throw new AppError(
        409,
        "INVALID_STATUS_TRANSITION",
        "Cancelled bookings cannot be restored directly to CONFIRMED."
      );
    }

    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: input.status,
        updatedAt: now,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            isDemo: true,
          },
        },
        items: { select: { id: true } },
        paymentOrders: {
          orderBy: [{ createdAt: "desc" }],
          take: 1,
          select: { status: true, orderRef: true },
        },
      },
    });

    const orders = (existing.paymentOrders as Array<Record<string, unknown>>) ?? [];
    if (input.status === "CANCELLED") {
      const openOrderIds = orders
        .filter((o) => o.status === "INITIATED" || o.status === "PENDING")
        .map((o) => String(o.id));
      if (openOrderIds.length > 0) {
        await tx.paymentOrder.updateMany({
          where: { id: { in: openOrderIds }, bookingId },
          data: { status: "CANCELLED", updatedAt: now },
        });
      }

      const succeededOrder = orders.find((o) => o.status === "SUCCEEDED");
      if (succeededOrder) {
        await tx.paymentEvent.create({
          data: {
            paymentOrderId: String(succeededOrder.id),
            eventId: `evt_admin_refund_${crypto.randomUUID()}`,
            eventType: "PAYMENT_REFUND_SIMULATED",
            payload: {
              bookingId,
              bookingRef: String(existing.bookingRef),
              orderRef: String(succeededOrder.orderRef),
              refundAmountPaise: Number(succeededOrder.amountPaise),
              adminUserId: adminAuth.userId,
              reason: input.reason ?? "Admin cancellation",
              simulated: true,
            },
          },
        });

        await tx.auditLog.create({
          data: {
            actorUserId: adminAuth.userId,
            actorIsDemo: false,
            action: "PAYMENT_REFUNDED",
            resourceType: "PAYMENT_ORDER",
            resourceId: String(succeededOrder.id),
            metadata: {
              bookingId,
              bookingRef: String(existing.bookingRef),
              refundAmountPaise: Number(succeededOrder.amountPaise),
              initiatedBy: "ADMIN",
              reason: input.reason ?? "Admin cancellation",
            },
          },
        });
      }
    }

    await tx.auditLog.create({
      data: {
        actorUserId: adminAuth.userId,
        actorIsDemo: false,
        action: "ADMIN_BOOKING_STATUS_UPDATED",
        resourceType: "BOOKING",
        resourceId: bookingId,
        metadata: {
          bookingRef: String(existing.bookingRef),
          previousStatus,
          newStatus: input.status,
          reason: input.reason ?? null,
        },
      },
    });

    const u = (updated.user ?? {}) as Record<string, unknown>;
    const latestOrders = (updated.paymentOrders as Array<Record<string, unknown>>) ?? [];
    const items = (updated.items as unknown[]) ?? [];

    return {
      booking: {
        id: String(updated.id),
        bookingRef: String(updated.bookingRef),
        status: updated.status as AdminBookingItemSummaryDto["status"],
        staySubtotalPaise: Number(updated.staySubtotalPaise),
        transportSubtotalPaise: Number(updated.transportSubtotalPaise),
        simulatedTaxPaise: Number(updated.simulatedTaxPaise),
        totalPaise: Number(updated.totalPaise),
        leadTravelerName: String(updated.leadTravelerName),
        holdExpiresAt:
          updated.holdExpiresAt instanceof Date
            ? updated.holdExpiresAt.toISOString()
            : (updated.holdExpiresAt as string | null) ?? null,
        createdAt:
          updated.createdAt instanceof Date
            ? updated.createdAt.toISOString()
            : String(updated.createdAt),
        updatedAt:
          updated.updatedAt instanceof Date
            ? updated.updatedAt.toISOString()
            : String(updated.updatedAt),
        itemsCount: items.length,
        latestPaymentStatus:
          (latestOrders[0]?.status as string | undefined) ?? null,
        latestOrderRef: (latestOrders[0]?.orderRef as string | undefined) ?? null,
        user: {
          id: String(u.id ?? ""),
          email: (u.email as string | null) ?? null,
          displayName: String(u.displayName ?? "Traveler"),
          role: String(u.role ?? "USER"),
          isDemo: Boolean(u.isDemo),
        },
      },
    };
  });
}

export async function listAdminInventory(
  query: AdminInventoryQuery,
  deps?: AdminServiceDeps
): Promise<{
  hotels: AdminHotelInventoryDto[];
  transports: AdminTransportInventoryDto[];
  counts: {
    hotelsTotal: number;
    hotelsActive: number;
    transportsTotal: number;
    transportsActive: number;
  };
  page: number;
  pageSize: number;
}> {
  const client = getClient(deps);
  const hotelWhere: Record<string, unknown> = {};
  const transportWhere: Record<string, unknown> = {};

  if (query.activeOnly !== undefined) {
    hotelWhere.isActive = query.activeOnly;
    transportWhere.isActive = query.activeOnly;
  }

  if (query.q && query.q.trim()) {
    const q = query.q.trim();
    hotelWhere.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { code: { contains: q, mode: "insensitive" } },
      { locality: { contains: q, mode: "insensitive" } },
      { destination: { name: { contains: q, mode: "insensitive" } } },
    ];
    transportWhere.OR = [
      { code: { contains: q, mode: "insensitive" } },
      { carrierName: { contains: q, mode: "insensitive" } },
      { originCity: { contains: q, mode: "insensitive" } },
      { arrivalCity: { contains: q, mode: "insensitive" } },
      { destination: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const skip = (query.page - 1) * query.pageSize;

  const [hotelsTotal, hotelsActive, transportsTotal, transportsActive, hotelsRaw, transportsRaw] =
    await Promise.all([
      client.sandboxHotel.count({ where: hotelWhere }),
      client.sandboxHotel.count({ where: { ...hotelWhere, isActive: true } }),
      client.sandboxTransport.count({ where: transportWhere }),
      client.sandboxTransport.count({ where: { ...transportWhere, isActive: true } }),
      query.type === "transport"
        ? Promise.resolve([])
        : client.sandboxHotel.findMany({
            where: hotelWhere,
            orderBy: [{ name: "asc" }],
            skip,
            take: query.pageSize,
            include: {
              destination: { select: { slug: true, name: true, state: true } },
            },
          }),
      query.type === "hotel"
        ? Promise.resolve([])
        : client.sandboxTransport.findMany({
            where: transportWhere,
            orderBy: [{ code: "asc" }],
            skip,
            take: query.pageSize,
            include: {
              destination: { select: { slug: true, name: true, state: true } },
            },
          }),
    ]);

  return {
    hotels: hotelsRaw.map(formatHotelRow),
    transports: transportsRaw.map(formatTransportRow),
    counts: {
      hotelsTotal,
      hotelsActive,
      transportsTotal,
      transportsActive,
    },
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function updateAdminInventoryItem(
  adminAuth: AuthContext,
  type: "hotel" | "transport",
  id: string,
  input: AdminUpdateInventoryInput,
  deps?: AdminServiceDeps
): Promise<{
  type: "hotel" | "transport";
  item: AdminHotelInventoryDto | AdminTransportInventoryDto;
}> {
  const client = getClient(deps);
  const now = getNow(deps);

  return client.$transaction(async (tx) => {
    if (type === "hotel") {
      const existing = await tx.sandboxHotel.findUnique({
        where: { id },
        include: {
          destination: { select: { slug: true, name: true, state: true } },
        },
      });
      if (!existing) {
        throw new AppError(404, "HOTEL_NOT_FOUND", "Sandbox hotel not found.");
      }

      const nextRate = input.pricePerNightPaise;
      const updateData: Record<string, unknown> = { updatedAt: now };
      if (input.isActive !== undefined) updateData.isActive = input.isActive;
      if (nextRate !== undefined) updateData.pricePerNightPaise = nextRate;

      const updated = await tx.sandboxHotel.update({
        where: { id },
        data: updateData,
        include: {
          destination: { select: { slug: true, name: true, state: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: adminAuth.userId,
          actorIsDemo: false,
          action: "ADMIN_INVENTORY_UPDATED",
          resourceType: "SANDBOX_HOTEL",
          resourceId: id,
          metadata: {
            code: String(existing.code),
            name: String(existing.name),
            before: {
              isActive: Boolean(existing.isActive),
              pricePerNightPaise: Number(existing.pricePerNightPaise),
            },
            after: {
              isActive: Boolean(updated.isActive),
              pricePerNightPaise: Number(updated.pricePerNightPaise),
            },
          },
        },
      });

      return { type: "hotel", item: formatHotelRow(updated) };
    }

    const existing = await tx.sandboxTransport.findUnique({
      where: { id },
      include: {
        destination: { select: { slug: true, name: true, state: true } },
      },
    });
    if (!existing) {
      throw new AppError(404, "TRANSPORT_NOT_FOUND", "Sandbox transport route not found.");
    }

    const nextFare = input.baseFarePaise ?? input.pricePerPersonPaise;
    const updateData: Record<string, unknown> = { updatedAt: now };
    if (input.isActive !== undefined) updateData.isActive = input.isActive;
    if (nextFare !== undefined) updateData.pricePerPersonPaise = nextFare;

    const updated = await tx.sandboxTransport.update({
      where: { id },
      data: updateData,
      include: {
        destination: { select: { slug: true, name: true, state: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: adminAuth.userId,
        actorIsDemo: false,
        action: "ADMIN_INVENTORY_UPDATED",
        resourceType: "SANDBOX_TRANSPORT",
        resourceId: id,
        metadata: {
          code: String(existing.code),
          carrierName: String(existing.carrierName),
          before: {
            isActive: Boolean(existing.isActive),
            pricePerPersonPaise: Number(existing.pricePerPersonPaise),
          },
          after: {
            isActive: Boolean(updated.isActive),
            pricePerPersonPaise: Number(updated.pricePerPersonPaise),
          },
        },
      },
    });

    return { type: "transport", item: formatTransportRow(updated) };
  });
}

export async function listAdminAuditLogs(
  query: AdminAuditLogsQuery,
  deps?: AdminServiceDeps
): Promise<{
  logs: AdminAuditLogDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const client = getClient(deps);
  const where: Record<string, unknown> = {};
  if (query.action) where.action = query.action;
  if (query.resourceType) where.resourceType = query.resourceType;
  if (query.actorUserId) where.actorUserId = query.actorUserId;

  const [totalCount, rows] = await Promise.all([
    client.auditLog.count({ where }),
    client.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        actorUser: {
          select: {
            role: true,
            displayName: true,
            email: true,
          },
        },
      },
    }),
  ]);

  return {
    logs: rows.map(formatAuditLogRow),
    page: query.page,
    pageSize: query.pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / query.pageSize)),
  };
}
