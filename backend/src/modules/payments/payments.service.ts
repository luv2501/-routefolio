import crypto from "node:crypto";
import { env } from "../../config/env.js";
import type { AuthContext } from "../../middlewares/auth.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { timingSafeEqualHex } from "../../shared/hmac.js";
import {
  assertNonShowcaseActorId,
  scopeOwnedBookingWhere,
} from "../../shared/ownership.js";
import { getPrisma } from "../../shared/prisma.js";
import type {
  CreatePaymentOrderInput,
  MockPaymentMethod,
  SimulatePaymentInput,
} from "./payments.schema.js";

const ORDER_REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface PaymentEventDto {
  id: string;
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
  processedAt: string;
}

export interface PaymentOrderDto {
  id: string;
  bookingId: string;
  orderRef: string;
  amountPaise: number;
  status: "INITIATED" | "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  mockMethod: string;
  isSandbox: true;
  currency: "INR";
  createdAt: string;
  updatedAt: string;
  events: PaymentEventDto[];
}

export interface CreatePaymentOrderResult {
  paymentOrder: PaymentOrderDto;
  reused: boolean;
  bookingSummary: {
    id: string;
    bookingRef: string;
    status: "DRAFT" | "HELD" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
    totalPaise: number;
    holdExpiresAt: string | null;
  };
}

export interface SimulatePaymentResult {
  paymentOrder: PaymentOrderDto;
  bookingStatus: "DRAFT" | "HELD" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  bookingRef: string;
  retryable: boolean;
}

interface BookingParentShape {
  id: string;
  userId: string;
  bookingRef: string;
  status: "DRAFT" | "HELD" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  totalPaise: number;
  holdExpiresAt: Date | null;
  leadTravelerName: string;
}

interface PaymentOrderRecordShape {
  id: string;
  bookingId: string;
  orderRef: string;
  amountPaise: number;
  status: "INITIATED" | "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  mockMethod: string;
  hmacSignature: string;
  createdAt: Date;
  updatedAt: Date;
  booking?: BookingParentShape;
  events: Array<{
    id: string;
    eventId: string;
    eventType: string;
    payload: unknown;
    processedAt: Date;
  }>;
}

export interface PaymentsTxClient {
  booking: {
    findFirst: (args: {
      where: Record<string, unknown>;
      select?: Record<string, unknown>;
    }) => Promise<BookingParentShape | null>;
    updateMany: (args: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => Promise<{ count: number }>;
  };
  paymentOrder: {
    findFirst: (args: {
      where: Record<string, unknown>;
      orderBy?: Record<string, unknown>[];
      include?: Record<string, unknown>;
    }) => Promise<PaymentOrderRecordShape | null>;
    create: (args: {
      data: Record<string, unknown>;
      include?: Record<string, unknown>;
    }) => Promise<PaymentOrderRecordShape>;
    updateMany: (args: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => Promise<{ count: number }>;
  };
  paymentEvent: {
    create: (args: { data: Record<string, unknown> }) => Promise<{
      id: string;
      eventId: string;
      eventType: string;
      payload: unknown;
      processedAt: Date;
    }>;
  };
  auditLog: {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
  };
}

export interface PaymentsDataClient extends PaymentsTxClient {
  $transaction: <T>(fn: (tx: PaymentsTxClient) => Promise<T>) => Promise<T>;
}

export interface PaymentsServiceDeps {
  prisma?: PaymentsDataClient;
  now?: () => Date;
  signingSecret?: string;
}

const ORDER_INCLUDE = {
  events: {
    orderBy: [{ processedAt: "asc" as const }],
  },
};

function getDataClient(deps?: PaymentsServiceDeps): PaymentsDataClient {
  return (deps?.prisma ?? getPrisma()) as unknown as PaymentsDataClient;
}

function getNow(deps?: PaymentsServiceDeps): Date {
  return deps?.now ? deps.now() : new Date();
}

function resolvePaymentSigningKey(deps?: PaymentsServiceDeps): string {
  const base =
    deps?.signingSecret ?? env.bffSharedSecret ?? "routefolio-sandbox-payment-key";
  return `${base}:sandbox-payment-v1`;
}

function computeOrderHmacSignature(
  signingKey: string,
  params: {
    bookingId: string;
    orderRef: string;
    amountPaise: number;
  }
): string {
  return crypto
    .createHmac("sha256", signingKey)
    .update(`${params.bookingId}.${params.orderRef}.${params.amountPaise}`)
    .digest("hex");
}

function generateOrderRef(): string {
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += ORDER_REF_ALPHABET[crypto.randomInt(0, ORDER_REF_ALPHABET.length)]!;
  }
  return `PAY-${suffix}`;
}

function toPaymentOrderDto(record: PaymentOrderRecordShape): PaymentOrderDto {
  return {
    id: record.id,
    bookingId: record.bookingId,
    orderRef: record.orderRef,
    amountPaise: record.amountPaise,
    status: record.status,
    mockMethod: record.mockMethod,
    isSandbox: true,
    currency: "INR",
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    events: record.events.map((ev) => ({
      id: ev.id,
      eventId: ev.eventId,
      eventType: ev.eventType,
      payload:
        ev.payload && typeof ev.payload === "object"
          ? (ev.payload as Record<string, unknown>)
          : {},
      processedAt: ev.processedAt.toISOString(),
    })),
  };
}

async function expireHoldIfNeeded(
  client: PaymentsTxClient,
  booking: BookingParentShape,
  safeUserId: string,
  now: Date
): Promise<BookingParentShape> {
  if (
    booking.status === "HELD" &&
    booking.holdExpiresAt &&
    booking.holdExpiresAt.getTime() <= now.getTime()
  ) {
    await client.booking.updateMany({
      where: {
        id: booking.id,
        userId: safeUserId,
        status: "HELD",
        holdExpiresAt: { lte: now },
      },
      data: {
        status: "EXPIRED",
        updatedAt: now,
      },
    });
    return {
      ...booking,
      status: "EXPIRED",
    };
  }
  return booking;
}

/**
 * Creates (or reuses an active) sandbox PaymentOrder for an owned, non-expired HELD booking.
 */
export async function createPaymentOrder(
  auth: AuthContext,
  input: CreatePaymentOrderInput,
  deps?: PaymentsServiceDeps
): Promise<CreatePaymentOrderResult> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const client = getDataClient(deps);
  const now = getNow(deps);
  const signingKey = resolvePaymentSigningKey(deps);

  const rawBooking = await client.booking.findFirst({
    where: {
      id: input.bookingId,
      ...scopeOwnedBookingWhere(safeUserId),
    },
    select: {
      id: true,
      userId: true,
      bookingRef: true,
      status: true,
      totalPaise: true,
      holdExpiresAt: true,
      leadTravelerName: true,
    },
  });

  if (!rawBooking) {
    throw new AppError(
      404,
      "BOOKING_NOT_FOUND",
      "Booking could not be found or you do not have access to it."
    );
  }

  const booking = await expireHoldIfNeeded(client, rawBooking, safeUserId, now);

  if (booking.status === "EXPIRED") {
    throw new AppError(
      409,
      "BOOKING_EXPIRED",
      "This 15-minute booking hold has expired. Create a new booking hold before paying."
    );
  }
  if (booking.status === "CONFIRMED") {
    throw new AppError(
      409,
      "BOOKING_ALREADY_CONFIRMED",
      "This booking is already confirmed."
    );
  }
  if (booking.status === "CANCELLED") {
    throw new AppError(409, "BOOKING_CANCELLED", "Cancelled bookings cannot be paid.");
  }
  if (booking.status !== "HELD") {
    throw new AppError(
      409,
      "BOOKING_NOT_PAYABLE",
      `Booking in status '${booking.status}' cannot accept simulated payment.`
    );
  }

  return client.$transaction(async (tx) => {
    const existingActive = await tx.paymentOrder.findFirst({
      where: {
        bookingId: booking.id,
        status: { in: ["INITIATED", "PENDING"] },
        amountPaise: booking.totalPaise,
      },
      orderBy: [{ createdAt: "desc" }],
      include: ORDER_INCLUDE,
    });

    if (existingActive) {
      return {
        paymentOrder: toPaymentOrderDto(existingActive),
        reused: true,
        bookingSummary: {
          id: booking.id,
          bookingRef: booking.bookingRef,
          status: booking.status,
          totalPaise: booking.totalPaise,
          holdExpiresAt: booking.holdExpiresAt
            ? booking.holdExpiresAt.toISOString()
            : null,
        },
      };
    }

    let orderRef = generateOrderRef();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const clash = await tx.paymentOrder.findFirst({
        where: { orderRef },
      });
      if (!clash) break;
      orderRef = generateOrderRef();
    }

    const hmacSignature = computeOrderHmacSignature(signingKey, {
      bookingId: booking.id,
      orderRef,
      amountPaise: booking.totalPaise,
    });

    const created = await tx.paymentOrder.create({
      data: {
        bookingId: booking.id,
        orderRef,
        amountPaise: booking.totalPaise,
        status: "PENDING",
        mockMethod: input.mockMethod,
        hmacSignature,
        events: {
          create: [
            {
              eventId: `evt_create_${crypto.randomUUID()}`,
              eventType: "PAYMENT_ORDER_CREATED",
              payload: {
                bookingId: booking.id,
                bookingRef: booking.bookingRef,
                orderRef,
                amountPaise: booking.totalPaise,
                mockMethod: input.mockMethod,
                simulated: true,
              },
            },
          ],
        },
      },
      include: ORDER_INCLUDE,
    });

    await tx.auditLog.create({
      data: {
        actorUserId: safeUserId,
        actorIsDemo: auth.isDemo,
        action: "PAYMENT_ORDER_CREATED",
        resourceType: "PAYMENT_ORDER",
        resourceId: created.id,
        metadata: {
          bookingId: booking.id,
          bookingRef: booking.bookingRef,
          orderRef: created.orderRef,
          amountPaise: created.amountPaise,
          mockMethod: created.mockMethod,
        },
      },
    });

    return {
      paymentOrder: toPaymentOrderDto(created),
      reused: false,
      bookingSummary: {
        id: booking.id,
        bookingRef: booking.bookingRef,
        status: booking.status,
        totalPaise: booking.totalPaise,
        holdExpiresAt: booking.holdExpiresAt ? booking.holdExpiresAt.toISOString() : null,
      },
    };
  });
}

/**
 * Deterministically simulates SUCCEEDED, FAILED, or CANCELLED payment outcomes inside a
 * single ACID transaction, verifying ownership, hold expiry, and HMAC integrity.
 */
export async function simulatePaymentOutcome(
  auth: AuthContext,
  orderId: string,
  input: SimulatePaymentInput,
  deps?: PaymentsServiceDeps
): Promise<SimulatePaymentResult> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const client = getDataClient(deps);
  const now = getNow(deps);
  const signingKey = resolvePaymentSigningKey(deps);

  const order = await client.paymentOrder.findFirst({
    where: {
      id: orderId,
      booking: scopeOwnedBookingWhere(safeUserId),
    },
    include: {
      booking: {
        select: {
          id: true,
          userId: true,
          bookingRef: true,
          status: true,
          totalPaise: true,
          holdExpiresAt: true,
          leadTravelerName: true,
        },
      },
      ...ORDER_INCLUDE,
    },
  });

  if (!order || !order.booking) {
    throw new AppError(
      404,
      "PAYMENT_ORDER_NOT_FOUND",
      "Payment order could not be found or you do not have access to it."
    );
  }

  const booking = await expireHoldIfNeeded(client, order.booking, safeUserId, now);

  if (booking.status === "EXPIRED") {
    if (order.status === "INITIATED" || order.status === "PENDING") {
      await client.paymentOrder.updateMany({
        where: {
          id: order.id,
          status: { in: ["INITIATED", "PENDING"] },
        },
        data: {
          status: "CANCELLED",
          updatedAt: now,
        },
      });
    }
    throw new AppError(
      409,
      "BOOKING_EXPIRED",
      "Cannot simulate payment because the 15-minute booking hold has expired."
    );
  }

  if (booking.status === "CANCELLED") {
    throw new AppError(
      409,
      "BOOKING_CANCELLED",
      "Cannot simulate payment on a cancelled booking."
    );
  }

  if (order.status === "SUCCEEDED" || booking.status === "CONFIRMED") {
    throw new AppError(
      409,
      "PAYMENT_ALREADY_SUCCEEDED",
      "This booking payment has already succeeded and cannot be replayed."
    );
  }

  if (order.status !== "INITIATED" && order.status !== "PENDING") {
    throw new AppError(
      409,
      "PAYMENT_ORDER_NOT_ACTIVE",
      `Payment order is already '${order.status}'. Start a new simulated payment attempt while your hold is active.`
    );
  }

  const expectedSig = computeOrderHmacSignature(signingKey, {
    bookingId: booking.id,
    orderRef: order.orderRef,
    amountPaise: order.amountPaise,
  });

  if (
    order.amountPaise !== booking.totalPaise ||
    !timingSafeEqualHex(expectedSig, order.hmacSignature)
  ) {
    throw new AppError(
      409,
      "PAYMENT_INTEGRITY_MISMATCH",
      "Payment order integrity check failed; please start a fresh payment order."
    );
  }

  const effectiveMethod: MockPaymentMethod | string =
    input.mockMethod ?? order.mockMethod;

  return client.$transaction(async (tx) => {
    const orderUpdated = await tx.paymentOrder.updateMany({
      where: {
        id: order.id,
        status: { in: ["INITIATED", "PENDING"] },
      },
      data: {
        status: input.outcome,
        mockMethod: effectiveMethod,
        updatedAt: now,
      },
    });

    if (orderUpdated.count === 0) {
      throw new AppError(
        409,
        "PAYMENT_STATE_CONFLICT",
        "Payment order state changed concurrently; refresh and retry."
      );
    }

    const eventRecord = await tx.paymentEvent.create({
      data: {
        paymentOrderId: order.id,
        eventId: `evt_sim_${crypto.randomUUID()}`,
        eventType: `PAYMENT_${input.outcome}_SIMULATED`,
        payload: {
          bookingId: booking.id,
          bookingRef: booking.bookingRef,
          orderRef: order.orderRef,
          amountPaise: order.amountPaise,
          outcome: input.outcome,
          mockMethod: effectiveMethod,
          reason: input.reason ?? null,
          simulated: true,
        },
      },
    });

    let nextBookingStatus = booking.status;

    if (input.outcome === "SUCCEEDED") {
      const bookingUpdated = await tx.booking.updateMany({
        where: {
          id: booking.id,
          userId: safeUserId,
          status: "HELD",
          OR: [{ holdExpiresAt: null }, { holdExpiresAt: { gt: now } }],
        },
        data: {
          status: "CONFIRMED",
          updatedAt: now,
        },
      });

      if (bookingUpdated.count === 0) {
        throw new AppError(
          409,
          "BOOKING_STATE_CONFLICT",
          "Booking hold expired or changed status before confirmation could complete."
        );
      }

      nextBookingStatus = "CONFIRMED";

      await tx.auditLog.create({
        data: {
          actorUserId: safeUserId,
          actorIsDemo: auth.isDemo,
          action: "BOOKING_CONFIRMED",
          resourceType: "BOOKING",
          resourceId: booking.id,
          metadata: {
            bookingRef: booking.bookingRef,
            orderId: order.id,
            orderRef: order.orderRef,
            amountPaise: order.amountPaise,
            mockMethod: effectiveMethod,
            simulated: true,
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: safeUserId,
          actorIsDemo: auth.isDemo,
          action: "PAYMENT_SUCCEEDED",
          resourceType: "PAYMENT_ORDER",
          resourceId: order.id,
          metadata: {
            bookingId: booking.id,
            bookingRef: booking.bookingRef,
            orderRef: order.orderRef,
            amountPaise: order.amountPaise,
            mockMethod: effectiveMethod,
          },
        },
      });
    } else {
      await tx.auditLog.create({
        data: {
          actorUserId: safeUserId,
          actorIsDemo: auth.isDemo,
          action: `PAYMENT_${input.outcome}`,
          resourceType: "PAYMENT_ORDER",
          resourceId: order.id,
          metadata: {
            bookingId: booking.id,
            bookingRef: booking.bookingRef,
            orderRef: order.orderRef,
            mockMethod: effectiveMethod,
            reason: input.reason ?? null,
          },
        },
      });
    }

    const updatedDto = toPaymentOrderDto({
      ...order,
      status: input.outcome,
      mockMethod: effectiveMethod,
      updatedAt: now,
      events: [...order.events, eventRecord],
    });

    return {
      paymentOrder: updatedDto,
      bookingStatus: nextBookingStatus,
      bookingRef: booking.bookingRef,
      retryable: input.outcome !== "SUCCEEDED" && nextBookingStatus === "HELD",
    };
  });
}
