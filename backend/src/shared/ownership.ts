export const SHOWCASE_FIXTURE_USER_ID = "00000000-0000-4000-8000-000000000001";

/**
 * Ensures seeded reference/showcase fixtures cannot be accessed by real,
 * demo, or guest user sessions.
 */
export function assertNonShowcaseActorId(actorUserId: string): string {
  if (actorUserId === SHOWCASE_FIXTURE_USER_ID) {
    throw new Error("Showcase fixture account cannot be used as an active actor.");
  }
  return actorUserId;
}

export function scopeOwnedTripWhere(actorUserId: string) {
  const safeUserId = assertNonShowcaseActorId(actorUserId);
  return {
    userId: safeUserId,
    user: { isActive: true },
  };
}

export function scopeOwnedBookingWhere(actorUserId: string) {
  const safeUserId = assertNonShowcaseActorId(actorUserId);
  return {
    userId: safeUserId,
    user: { isActive: true },
  };
}
