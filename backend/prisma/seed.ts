import "dotenv/config";
import crypto from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { normalizePostgresSslUrl } from "../src/shared/dbUrl.js";
import { SHOWCASE_FIXTURE_USER_ID } from "../src/shared/ownership.js";
import { loadCuratedDestinations } from "./data/catalog-loader.js";
import {
  buildSandboxHotelsForDestination,
  buildSandboxTransportsForDestination,
} from "./data/sandbox-inventory.js";

function requireSeedDatabaseUrl(): string {
  const url = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
  if (!url) {
    throw new Error(
      "Missing DATABASE_URL / DIRECT_URL in backend/.env. Set Neon PostgreSQL credentials before running prisma seed."
    );
  }
  return normalizePostgresSslUrl(url);
}

export async function runSeed(externalPrisma?: PrismaClient): Promise<{
  destinations: number;
  spots: number;
  hotels: number;
  transports: number;
}> {
  const url = externalPrisma ? undefined : requireSeedDatabaseUrl();
  const pool = url
    ? new pg.Pool({
        connectionString: url,
        max: 5,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 15_000,
      })
    : undefined;

  const prisma =
    externalPrisma ??
    new PrismaClient({
      adapter: new PrismaPg(pool!),
    });

  try {
    const curatedDestinations = loadCuratedDestinations();
    let totalSpots = 0;
    let totalHotels = 0;
    let totalTransports = 0;

    for (const dest of curatedDestinations) {
      const savedDest = await prisma.destination.upsert({
        where: { slug: dest.slug },
        create: {
          slug: dest.slug,
          name: dest.name,
          state: dest.state,
          region: dest.region,
          category: dest.category,
          secondaryCategories: dest.secondaryCategories,
          summary: dest.summary,
          description: dest.description,
          bestMonths: dest.bestMonths,
          idealNightsMin: dest.idealNightsMin,
          idealNightsMax: dest.idealNightsMax,
          nearestHubCity: dest.nearestHubCity,
          budgetLowPaise: dest.budgetLowPaise,
          budgetMidPaise: dest.budgetMidPaise,
          budgetComfortPaise: dest.budgetComfortPaise,
          budgetNotes: dest.budgetNotes,
          activities: dest.activities,
          lat: dest.lat,
          lng: dest.lng,
          imageUrl: dest.imageUrl,
          imageSourcePage: dest.imageSourcePage,
          imageAttribution: dest.imageAttribution,
          imageLicense: dest.imageLicense,
          imageLicenseUrl: dest.imageLicenseUrl,
          isFeatured: dest.isFeatured,
          isActive: true,
        },
        update: {
          name: dest.name,
          state: dest.state,
          region: dest.region,
          category: dest.category,
          secondaryCategories: dest.secondaryCategories,
          summary: dest.summary,
          description: dest.description,
          bestMonths: dest.bestMonths,
          idealNightsMin: dest.idealNightsMin,
          idealNightsMax: dest.idealNightsMax,
          nearestHubCity: dest.nearestHubCity,
          budgetLowPaise: dest.budgetLowPaise,
          budgetMidPaise: dest.budgetMidPaise,
          budgetComfortPaise: dest.budgetComfortPaise,
          budgetNotes: dest.budgetNotes,
          activities: dest.activities,
          lat: dest.lat,
          lng: dest.lng,
          imageUrl: dest.imageUrl,
          imageSourcePage: dest.imageSourcePage,
          imageAttribution: dest.imageAttribution,
          imageLicense: dest.imageLicense,
          imageLicenseUrl: dest.imageLicenseUrl,
          isFeatured: dest.isFeatured,
          isActive: true,
        },
      });

      for (const spot of dest.spots) {
        await prisma.curatedSpot.upsert({
          where: {
            destinationId_slug: {
              destinationId: savedDest.id,
              slug: spot.slug,
            },
          },
          create: {
            destinationId: savedDest.id,
            slug: spot.slug,
            name: spot.name,
            category: spot.category,
            description: spot.description,
            defaultDurationMins: spot.defaultDurationMins,
            lat: spot.lat,
            lng: spot.lng,
            sourceUrl: spot.sourceUrl,
            isActive: true,
          },
          update: {
            name: spot.name,
            category: spot.category,
            description: spot.description,
            defaultDurationMins: spot.defaultDurationMins,
            lat: spot.lat,
            lng: spot.lng,
            sourceUrl: spot.sourceUrl,
            isActive: true,
          },
        });
        totalSpots += 1;
      }

      const hotels = buildSandboxHotelsForDestination(dest);
      for (const hotel of hotels) {
        await prisma.sandboxHotel.upsert({
          where: { code: hotel.code },
          create: {
            destinationId: savedDest.id,
            code: hotel.code,
            name: hotel.name,
            tier: hotel.tier,
            locality: hotel.locality,
            pricePerNightPaise: hotel.pricePerNightPaise,
            amenities: hotel.amenities,
            isSandbox: true,
            isActive: true,
          },
          update: {
            destinationId: savedDest.id,
            name: hotel.name,
            tier: hotel.tier,
            locality: hotel.locality,
            pricePerNightPaise: hotel.pricePerNightPaise,
            amenities: hotel.amenities,
            isSandbox: true,
            isActive: true,
          },
        });
        totalHotels += 1;
      }

      const transports = buildSandboxTransportsForDestination(dest);
      const validTransportCodes: string[] = [];
      for (const tr of transports) {
        validTransportCodes.push(tr.code);
        await prisma.sandboxTransport.upsert({
          where: { code: tr.code },
          create: {
            destinationId: savedDest.id,
            code: tr.code,
            originCity: tr.originCity,
            originCode: tr.originCode,
            originTerminal: tr.originTerminal,
            arrivalCity: tr.arrivalCity,
            arrivalCode: tr.arrivalCode,
            arrivalTerminal: tr.arrivalTerminal,
            onwardTransferNote: tr.onwardTransferNote,
            mode: tr.mode,
            carrierName: tr.carrierName,
            departureTime: tr.departureTime,
            durationMins: tr.durationMins,
            pricePerPersonPaise: tr.pricePerPersonPaise,
            isSandbox: true,
            isActive: true,
          },
          update: {
            destinationId: savedDest.id,
            originCity: tr.originCity,
            originCode: tr.originCode,
            originTerminal: tr.originTerminal,
            arrivalCity: tr.arrivalCity,
            arrivalCode: tr.arrivalCode,
            arrivalTerminal: tr.arrivalTerminal,
            onwardTransferNote: tr.onwardTransferNote,
            mode: tr.mode,
            carrierName: tr.carrierName,
            departureTime: tr.departureTime,
            durationMins: tr.durationMins,
            pricePerPersonPaise: tr.pricePerPersonPaise,
            isSandbox: true,
            isActive: true,
          },
        });
        totalTransports += 1;
      }

      // Safely retire removed/unrealistic historical route codes without deleting FK references
      await prisma.sandboxTransport.updateMany({
        where: {
          destinationId: savedDest.id,
          code: { notIn: validTransportCodes },
          isActive: true,
        },
        data: { isActive: false },
      });
    }

    // Seed non-login showcase invariant fixture (3-night Munnar trip + balanced sandbox booking)
    const munnarDest = await prisma.destination.findUnique({
      where: { slug: "munnar" },
      include: {
        curatedSpots: { take: 3, orderBy: { slug: "asc" } },
        sandboxHotels: { where: { tier: "BALANCED" }, take: 1 },
        sandboxTransports: { take: 1, orderBy: { code: "asc" } },
      },
    });

    if (munnarDest && munnarDest.sandboxHotels[0] && munnarDest.sandboxTransports[0]) {
      const showcaseUserId = SHOWCASE_FIXTURE_USER_ID;
      const showcaseTripId = "00000000-0000-4000-8000-000000000101";
      const showcaseHotel = munnarDest.sandboxHotels[0];
      const showcaseTransport = munnarDest.sandboxTransports[0];
      const nights = 3;
      const travelersCount = 2;
      const startDate = new Date("2026-12-18T00:00:00.000Z");
      const endDate = new Date("2026-12-21T00:00:00.000Z");

      const staySubtotalPaise = showcaseHotel.pricePerNightPaise * nights;
      const transportSubtotalPaise =
        showcaseTransport.pricePerPersonPaise * travelersCount;
      const simulatedTaxPaise = Math.round(
        (staySubtotalPaise + transportSubtotalPaise) * 0.05
      );
      const totalPaise = staySubtotalPaise + transportSubtotalPaise + simulatedTaxPaise;

      await prisma.user.upsert({
        where: { id: showcaseUserId },
        create: {
          id: showcaseUserId,
          email: null,
          displayName: "Routefolio Reference Showcase",
          role: "USER",
          isDemo: false,
          isActive: false, // non-interactive fixture owner only
        },
        update: {
          displayName: "Routefolio Reference Showcase",
          isActive: false,
        },
      });

      await prisma.trip.upsert({
        where: { id: showcaseTripId },
        create: {
          id: showcaseTripId,
          userId: showcaseUserId,
          destinationId: munnarDest.id,
          originCity: showcaseTransport.originCity,
          startDate,
          endDate,
          nights,
          travelersCount,
          planningMode: "DESTINATION_FIRST",
          estStayTravelPaise: staySubtotalPaise + transportSubtotalPaise,
          recommendationReason:
            "Sample 3-night Munnar reference itinerary illustrating Stay + Travel estimate arithmetic.",
        },
        update: {
          destinationId: munnarDest.id,
          originCity: showcaseTransport.originCity,
          startDate,
          endDate,
          nights,
          travelersCount,
          estStayTravelPaise: staySubtotalPaise + transportSubtotalPaise,
        },
      });

      for (let d = 1; d <= nights + 1; d++) {
        const tripDate = new Date(startDate.getTime() + (d - 1) * 24 * 60 * 60 * 1000);
        const day = await prisma.tripDay.upsert({
          where: {
            tripId_dayNumber: { tripId: showcaseTripId, dayNumber: d },
          },
          create: {
            tripId: showcaseTripId,
            dayNumber: d,
            tripDate,
          },
          update: {
            tripDate,
          },
        });

        const existingStops = await prisma.tripStop.count({
          where: { tripDayId: day.id },
        });
        if (existingStops === 0) {
          const spot = munnarDest.curatedSpots[(d - 1) % munnarDest.curatedSpots.length];
          await prisma.tripStop.create({
            data: {
              tripDayId: day.id,
              sortOrder: 1,
              timeSlot: "Morning",
              title: spot ? spot.name : `Explore ${munnarDest.name}`,
              notes: spot?.description ?? munnarDest.summary,
              lat: spot?.lat ?? munnarDest.lat,
              lng: spot?.lng ?? munnarDest.lng,
              isAiGenerated: false,
            },
          });
        }
      }

      const bookingRef = "RF-SANDBOX-SAMPLE-001";
      const idempotencyKey = "seed-showcase-booking-munnar-v1";
      const existingBooking = await prisma.booking.findUnique({
        where: { idempotencyKey },
      });

      if (!existingBooking) {
        const hmacDigest = crypto
          .createHmac("sha256", "seed-showcase-non-secret")
          .update(`${bookingRef}:${totalPaise}`)
          .digest("hex");

        await prisma.booking.create({
          data: {
            userId: showcaseUserId,
            tripId: showcaseTripId,
            idempotencyKey,
            bookingRef,
            status: "CONFIRMED",
            staySubtotalPaise,
            transportSubtotalPaise,
            simulatedTaxPaise,
            totalPaise,
            leadTravelerName: "Sample Explorer",
            items: {
              create: [
                {
                  itemType: "HOTEL",
                  sandboxHotelId: showcaseHotel.id,
                  titleSnapshot: showcaseHotel.name,
                  quantity: nights,
                  unitPricePaise: showcaseHotel.pricePerNightPaise,
                  lineTotalPaise: staySubtotalPaise,
                },
                {
                  itemType: "TRANSPORT",
                  sandboxTransportId: showcaseTransport.id,
                  titleSnapshot: `${showcaseTransport.originCity} -> ${munnarDest.name} (${showcaseTransport.mode})`,
                  quantity: travelersCount,
                  unitPricePaise: showcaseTransport.pricePerPersonPaise,
                  lineTotalPaise: transportSubtotalPaise,
                },
              ],
            },
            paymentOrders: {
              create: {
                orderRef: "PAY-SANDBOX-SAMPLE-001",
                amountPaise: totalPaise,
                status: "SUCCEEDED",
                mockMethod: "SIMULATED_UPI",
                hmacSignature: hmacDigest,
                events: {
                  create: {
                    eventId: "evt-seed-showcase-sample-001",
                    eventType: "PAYMENT_SIMULATED_SUCCEEDED",
                    payload: {
                      sandbox: true,
                      amountPaise: totalPaise,
                    },
                  },
                },
              },
            },
          },
        });
      }
    }

    console.log(
      JSON.stringify({
        status: "seed_complete",
        destinations: curatedDestinations.length,
        spots: totalSpots,
        sandboxHotels: totalHotels,
        sandboxTransports: totalTransports,
      })
    );

    return {
      destinations: curatedDestinations.length,
      spots: totalSpots,
      hotels: totalHotels,
      transports: totalTransports,
    };
  } finally {
    if (!externalPrisma) {
      await prisma.$disconnect();
    }
    if (pool) {
      await pool.end();
    }
  }
}

if (require.main === module) {
  runSeed().catch((err) => {
    console.error("Seed failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
