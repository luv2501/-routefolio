import { bffFetch } from "@/lib/api-client";
import { readApiError } from "@/lib/auth/types";
import type { BookingStatus } from "@/lib/bookings-api";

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
    bookingsByStatus: Record<BookingStatus, number>;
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
  status: BookingStatus;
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

export async function getAdminOverviewBff(
  signal?: AbortSignal
): Promise<AdminOverviewDto> {
  const res = await bffFetch("/admin/overview", { method: "GET", signal });
  if (!res.ok) {
    const err = await readApiError(res, "Could not load admin overview metrics.");
    throw new Error(err.message);
  }
  return (await res.json()) as AdminOverviewDto;
}

export async function listAdminBookingsBff(
  params: {
    q?: string;
    status?: BookingStatus | "";
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal
): Promise<{
  bookings: AdminBookingItemSummaryDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.status) qs.set("status", params.status);
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));

  const res = await bffFetch(`/admin/bookings?${qs.toString()}`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not load platform bookings.");
    throw new Error(err.message);
  }
  return (await res.json()) as {
    bookings: AdminBookingItemSummaryDto[];
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
}

export async function updateAdminBookingStatusBff(
  bookingId: string,
  payload: { status: "CANCELLED" | "CONFIRMED" | "EXPIRED"; reason?: string }
): Promise<AdminBookingItemSummaryDto> {
  const res = await bffFetch(
    `/admin/bookings/${encodeURIComponent(bookingId)}/status`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    const err = await readApiError(res, "Could not update booking status.");
    throw new Error(err.message);
  }
  const data = (await res.json()) as { booking: AdminBookingItemSummaryDto };
  return data.booking;
}

export async function listAdminInventoryBff(
  params: {
    type?: "all" | "hotel" | "transport";
    q?: string;
    activeOnly?: boolean;
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal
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
  const qs = new URLSearchParams();
  if (params.type) qs.set("type", params.type);
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.activeOnly !== undefined) {
    qs.set("activeOnly", params.activeOnly ? "true" : "false");
  }
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));

  const res = await bffFetch(`/admin/inventory?${qs.toString()}`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not load sandbox inventory.");
    throw new Error(err.message);
  }
  return (await res.json()) as {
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
  };
}

export async function updateAdminInventoryItemBff(
  type: "hotel" | "transport",
  id: string,
  payload: {
    isActive?: boolean;
    pricePerNightPaise?: number;
    baseFarePaise?: number;
  }
): Promise<{
  type: "hotel" | "transport";
  item: AdminHotelInventoryDto | AdminTransportInventoryDto;
}> {
  const res = await bffFetch(
    `/admin/inventory/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    const err = await readApiError(res, "Could not update inventory record.");
    throw new Error(err.message);
  }
  return (await res.json()) as {
    type: "hotel" | "transport";
    item: AdminHotelInventoryDto | AdminTransportInventoryDto;
  };
}

export async function listAdminAuditLogsBff(
  params: {
    action?: string;
    resourceType?: string;
    actorUserId?: string;
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal
): Promise<{
  logs: AdminAuditLogDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const qs = new URLSearchParams();
  if (params.action?.trim()) qs.set("action", params.action.trim());
  if (params.resourceType?.trim()) qs.set("resourceType", params.resourceType.trim());
  if (params.actorUserId?.trim()) qs.set("actorUserId", params.actorUserId.trim());
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));

  const res = await bffFetch(`/admin/audit-logs?${qs.toString()}`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not load audit logs.");
    throw new Error(err.message);
  }
  return (await res.json()) as {
    logs: AdminAuditLogDto[];
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
}
