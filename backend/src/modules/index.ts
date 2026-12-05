export const DOMAIN_MODULES = [
  "auth",
  "preferences",
  "destinations",
  "planner",
  "trips",
  "discovery",
  "bookings",
  "payments",
  "admin",
] as const;

export type DomainModule = (typeof DOMAIN_MODULES)[number];
