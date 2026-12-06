export type UserRole = "USER" | "ADMIN" | "DEMO_USER";

export interface AuthUser {
  id: string;
  displayName: string;
  email: string | null;
  role: UserRole;
  isDemo: boolean;
  demoExpiresAt: string | null;
}

export interface AuthSession {
  id: string;
  expiresAt: string;
}

export interface ActorProfileResponse {
  user: AuthUser;
  session: AuthSession;
}

export interface TravelPreferences {
  optInConsent: boolean;
  version: number;
  stayTier: "BUDGET" | "BALANCED" | "COMFORT";
  transportMode: "ANY" | "FLIGHT" | "TRAIN" | "BUS";
  pace: "RELAXED" | "BALANCED" | "FAST";
  interests: string[];
  updatedAt: string | null;
}

export interface GuestDraft {
  id: string;
  originCity: string;
  startDate: string;
  endDate: string;
  nights: number;
  travelersCount: number;
  planningMode: "DESTINATION_FIRST" | "BUDGET_FIRST";
  estStayTravelPaise: number;
  guestExpiresAt: string;
  destination: {
    slug: string;
    name: string;
    state: string;
  };
}

export interface ApiErrorDetail {
  code: string;
  message: string;
}

const ALLOWED_RETURN_PREFIXES = [
  "/",
  "/explore",
  "/destinations",
  "/plan",
  "/saved",
  "/trips",
  "/onboarding",
  "/bookings",
  "/admin",
] as const;

/** Validates internal navigation return paths on the client to prevent open redirects. */
export function sanitizeClientReturnTo(raw: string | null | undefined): string {
  if (!raw) return "/plan";
  const candidate = raw.trim();
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.startsWith("/\\") ||
    candidate.includes("@")
  ) {
    return "/plan";
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate, "http://localhost");
  } catch {
    return "/plan";
  }

  if (parsed.origin !== "http://localhost") {
    return "/plan";
  }

  const pathname = parsed.pathname;
  const isAllowed = ALLOWED_RETURN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (!isAllowed) {
    return "/plan";
  }

  return `${pathname}${parsed.search}${parsed.hash}`;
}

export async function readApiError(
  res: Response,
  fallbackMessage = "Something went wrong. Please try again."
): Promise<ApiErrorDetail> {
  try {
    const body = (await res.json()) as {
      error?: { code?: string; message?: string };
    };
    return {
      code: body.error?.code || `HTTP_${res.status}`,
      message: body.error?.message || fallbackMessage,
    };
  } catch {
    return {
      code: `HTTP_${res.status}`,
      message: fallbackMessage,
    };
  }
}

export function formatInrFromPaise(paise: number): string {
  const rupees = Math.round(paise / 100);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(rupees);
}
