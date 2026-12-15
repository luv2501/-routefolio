import { bffFetch } from "@/lib/api-client";
import { readApiError } from "@/lib/auth/types";

export type BookingStatus =
  | "DRAFT"
  | "HELD"
  | "CONFIRMED"
  | "CANCELLED"
  | "EXPIRED";

export type PaymentOrderStatus =
  | "INITIATED"
  | "PENDING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";

export type MockPaymentMethod =
  | "SIM_UPI"
  | "SIM_CARD"
  | "SIM_NETBANKING"
  | "SIM_WALLET";

export type PaymentSimulationOutcome = "SUCCEEDED" | "FAILED" | "CANCELLED";

export interface BookingPaymentSummaryDto {
  id: string;
  orderRef: string;
  amountPaise: number;
  status: PaymentOrderStatus;
  mockMethod: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookingItemDto {
  id: string;
  itemType: "HOTEL" | "TRANSPORT";
  sandboxHotelId: string | null;
  sandboxTransportId: string | null;
  titleSnapshot: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface BookingDto {
  id: string;
  userId: string;
  tripId: string | null;
  bookingRef: string;
  status: BookingStatus;
  isSandbox: true;
  currency: "INR";
  staySubtotalPaise: number;
  transportSubtotalPaise: number;
  simulatedTaxPaise: number;
  totalPaise: number;
  leadTravelerName: string;
  holdExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: BookingItemDto[];
  paymentOrders?: BookingPaymentSummaryDto[];
}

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
  status: PaymentOrderStatus;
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
    status: BookingStatus;
    totalPaise: number;
    holdExpiresAt: string | null;
  };
}

export interface SimulatePaymentResult {
  paymentOrder: PaymentOrderDto;
  bookingStatus: BookingStatus;
  bookingRef: string;
  retryable: boolean;
}

export interface CancelBookingResult {
  booking: BookingDto;
  simulatedRefund: {
    refunded: boolean;
    amountPaise: number;
    orderRef: string | null;
    note: string;
  };
}

export interface CreateBookingPayload {
  hotelId?: string | null;
  transportId?: string | null;
  tripId?: string | null;
  leadTravelerName: string;
  startDate?: string;
  endDate?: string;
  nights?: number;
  travelersCount?: number;
  rooms?: number;
  roundTrip?: boolean;
}

export interface CreateBookingResult {
  booking: BookingDto;
  replayed: boolean;
  expiresInSeconds: number | null;
}

export function formatBookingItemTitle(titleSnapshot: string): string {
  return titleSnapshot
    .replace(/\s+\b(?:trn|htl)-[a-z0-9-]+\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function createBookingAttemptKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `rf_hold_${crypto.randomUUID()}`;
  }
  return `rf_hold_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Mirrors backend simulated tax estimation (12% stay GST + 5% transit GST) for
 * pre-hold checkout previews; final booking amounts are always recalculated server-side.
 */
export function estimateSimulatedTaxPaise(
  staySubtotalPaise: number,
  transportSubtotalPaise: number
): number {
  return (
    Math.round(staySubtotalPaise * 0.12) + Math.round(transportSubtotalPaise * 0.05)
  );
}

export async function createHeldBookingBff(
  payload: CreateBookingPayload,
  idempotencyKey: string
): Promise<CreateBookingResult> {
  const res = await bffFetch("/bookings", {
    method: "POST",
    headers: {
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await readApiError(res, "Could not create simulated booking hold.");
    throw new Error(err.message);
  }

  return (await res.json()) as CreateBookingResult;
}

export async function listBookingsBff(
  signal?: AbortSignal
): Promise<BookingDto[]> {
  const res = await bffFetch("/bookings", {
    method: "GET",
    signal,
  });

  if (!res.ok) {
    const err = await readApiError(res, "Could not load your simulated bookings.");
    throw new Error(err.message);
  }

  const data = (await res.json()) as { bookings: BookingDto[] };
  return data.bookings ?? [];
}

export async function getBookingByIdBff(
  bookingId: string,
  signal?: AbortSignal
): Promise<BookingDto> {
  const res = await bffFetch(`/bookings/${encodeURIComponent(bookingId)}`, {
    method: "GET",
    signal,
  });

  if (!res.ok) {
    const err = await readApiError(res, "Could not load booking details.");
    throw new Error(err.message);
  }

  const data = (await res.json()) as { booking: BookingDto };
  return data.booking;
}

export async function createPaymentOrderBff(payload: {
  bookingId: string;
  mockMethod: MockPaymentMethod;
}): Promise<CreatePaymentOrderResult> {
  const res = await bffFetch("/payments/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await readApiError(res, "Could not initialize simulated payment order.");
    throw new Error(err.message);
  }

  return (await res.json()) as CreatePaymentOrderResult;
}

export async function simulatePaymentBff(
  orderId: string,
  payload: {
    outcome: PaymentSimulationOutcome;
    mockMethod?: MockPaymentMethod;
    reason?: string;
  }
): Promise<SimulatePaymentResult> {
  const res = await bffFetch(
    `/payments/orders/${encodeURIComponent(orderId)}/simulate`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );

  if (!res.ok) {
    const err = await readApiError(res, "Simulated payment action could not be completed.");
    throw new Error(err.message);
  }

  return (await res.json()) as SimulatePaymentResult;
}

export async function cancelBookingBff(
  bookingId: string,
  reason?: string
): Promise<CancelBookingResult> {
  const res = await bffFetch(`/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: "POST",
    body: JSON.stringify(reason ? { reason } : {}),
  });

  if (!res.ok) {
    const err = await readApiError(res, "Could not cancel this booking.");
    throw new Error(err.message);
  }

  return (await res.json()) as CancelBookingResult;
}
