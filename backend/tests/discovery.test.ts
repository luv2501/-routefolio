import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { loadCuratedDestinations } from "../prisma/data/catalog-loader.js";
import {
  buildSandboxHotelsForDestination,
  buildSandboxTransportsForDestination,
} from "../prisma/data/sandbox-inventory.js";
import {
  type DiscoveryDataClient,
  type DiscoveryHotelRow,
  type DiscoveryTransportRow,
} from "../src/modules/discovery/discovery.adapter.js";
import {
  discoveryDetailContextQuerySchema,
  discoveryHotelsQuerySchema,
  discoveryQuoteRequestSchema,
  discoveryTransportsQuerySchema,
  resolveStayNights,
} from "../src/modules/discovery/discovery.schema.js";
import { computeBffSignature, sha256Hex } from "../src/shared/hmac.js";

const TEST_BFF_SECRET = "test-discovery-bff-secret-minimum-32-chars-01";
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "";
process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;

type InternalHotelRow = DiscoveryHotelRow & {
  destinationId: string;
  isActive: boolean;
};

type InternalTransportRow = DiscoveryTransportRow & {
  destinationId: string;
  isActive: boolean;
};

function matchesHotelWhere(
  row: InternalHotelRow,
  where: Record<string, unknown> | undefined
): boolean {
  if (!where) return true;
  if (Array.isArray(where.AND)) {
    return (where.AND as Array<Record<string, unknown>>).every((c) =>
      matchesHotelWhere(row, c)
    );
  }
  if (Array.isArray(where.OR)) {
    return (where.OR as Array<Record<string, unknown>>).some((c) =>
      matchesHotelWhere(row, c)
    );
  }
  for (const [key, cond] of Object.entries(where)) {
    if (key === "isActive" && row.isActive !== cond) return false;
    if (key === "id") {
      if (typeof cond === "string" && row.id !== cond) return false;
      if (cond && typeof cond === "object" && "not" in cond && row.id === cond.not) {
        return false;
      }
    }
    if (key === "code" && row.code !== cond) return false;
    if (key === "tier" && row.tier !== cond) return false;
    if (key === "destinationId" && row.destinationId !== cond) return false;
    if (key === "name" && cond && typeof cond === "object" && "contains" in cond) {
      const q = String(cond.contains).toLowerCase();
      if (!row.name.toLowerCase().includes(q)) return false;
    }
    if (key === "locality" && cond && typeof cond === "object" && "contains" in cond) {
      const q = String(cond.contains).toLowerCase();
      if (!row.locality.toLowerCase().includes(q)) return false;
    }
    if (
      key === "pricePerNightPaise" &&
      cond &&
      typeof cond === "object" &&
      "lte" in cond
    ) {
      if (row.pricePerNightPaise > Number(cond.lte)) return false;
    }
    if (key === "amenities" && cond && typeof cond === "object" && "has" in cond) {
      if (!row.amenities.includes(String(cond.has))) return false;
    }
    if (key === "destination" && cond && typeof cond === "object") {
      const dCond = cond as Record<string, unknown>;
      if ("slug" in dCond && row.destination.slug !== dCond.slug) return false;
      if (
        "name" in dCond &&
        dCond.name &&
        typeof dCond.name === "object" &&
        "contains" in dCond.name
      ) {
        const q = String(dCond.name.contains).toLowerCase();
        if (!row.destination.name.toLowerCase().includes(q)) return false;
      }
      if (
        "state" in dCond &&
        dCond.state &&
        typeof dCond.state === "object" &&
        "contains" in dCond.state
      ) {
        const q = String(dCond.state.contains).toLowerCase();
        if (!row.destination.state.toLowerCase().includes(q)) return false;
      }
    }
  }
  return true;
}

function matchesTransportWhere(
  row: InternalTransportRow,
  where: Record<string, unknown> | undefined
): boolean {
  if (!where) return true;
  if (Array.isArray(where.AND)) {
    return (where.AND as Array<Record<string, unknown>>).every((c) =>
      matchesTransportWhere(row, c)
    );
  }
  if (Array.isArray(where.OR)) {
    return (where.OR as Array<Record<string, unknown>>).some((c) =>
      matchesTransportWhere(row, c)
    );
  }
  for (const [key, cond] of Object.entries(where)) {
    if (key === "isActive" && row.isActive !== cond) return false;
    if (key === "id") {
      if (typeof cond === "string" && row.id !== cond) return false;
      if (cond && typeof cond === "object" && "not" in cond && row.id === cond.not) {
        return false;
      }
    }
    if (key === "code" && row.code !== cond) return false;
    if (key === "mode" && row.mode !== cond) return false;
    if (key === "destinationId" && row.destinationId !== cond) return false;
    if (key === "originCode" && cond && typeof cond === "object" && "contains" in cond) {
      const q = String(cond.contains).toLowerCase();
      if (!(row.originCode ?? "").toLowerCase().includes(q)) return false;
    }
    if (key === "arrivalCity" && cond && typeof cond === "object" && "contains" in cond) {
      const q = String(cond.contains).toLowerCase();
      if (!(row.arrivalCity ?? "").toLowerCase().includes(q)) return false;
    }
    if (key === "arrivalCode" && cond && typeof cond === "object" && "contains" in cond) {
      const q = String(cond.contains).toLowerCase();
      if (!(row.arrivalCode ?? "").toLowerCase().includes(q)) return false;
    }
    if (key === "originCity" && cond && typeof cond === "object" && "contains" in cond) {
      const q = String(cond.contains).toLowerCase();
      if (!row.originCity.toLowerCase().includes(q)) return false;
    }
    if (key === "carrierName" && cond && typeof cond === "object" && "contains" in cond) {
      const q = String(cond.contains).toLowerCase();
      if (!row.carrierName.toLowerCase().includes(q)) return false;
    }
    if (
      key === "pricePerPersonPaise" &&
      cond &&
      typeof cond === "object" &&
      "lte" in cond
    ) {
      if (row.pricePerPersonPaise > Number(cond.lte)) return false;
    }
    if (key === "destination" && cond && typeof cond === "object") {
      const dCond = cond as Record<string, unknown>;
      if ("slug" in dCond && row.destination.slug !== dCond.slug) return false;
      if (
        "name" in dCond &&
        dCond.name &&
        typeof dCond.name === "object" &&
        "contains" in dCond.name
      ) {
        const q = String(dCond.name.contains).toLowerCase();
        if (!row.destination.name.toLowerCase().includes(q)) return false;
      }
      if (
        "state" in dCond &&
        dCond.state &&
        typeof dCond.state === "object" &&
        "contains" in dCond.state
      ) {
        const q = String(dCond.state.contains).toLowerCase();
        if (!row.destination.state.toLowerCase().includes(q)) return false;
      }
    }
  }
  return true;
}

function createSeededDiscoveryClient(): {
  hotels: InternalHotelRow[];
  transports: InternalTransportRow[];
  dataClient: DiscoveryDataClient;
} {
  const hotels: InternalHotelRow[] = [];
  const transports: InternalTransportRow[] = [];

  loadCuratedDestinations().forEach((item, idx) => {
    const destinationId = `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`;
    const destination = {
      id: destinationId,
      slug: item.slug,
      name: item.name,
      state: item.state,
      region: item.region,
      category: item.category,
      nearestHubCity: item.nearestHubCity,
      lat: item.lat,
      lng: item.lng,
      imageUrl: item.imageUrl,
    };

    buildSandboxHotelsForDestination(item).forEach((h, hIdx) => {
      hotels.push({
        id: `10000000-0000-4000-8000-${String(idx * 10 + hIdx + 1).padStart(12, "0")}`,
        code: h.code,
        name: h.name,
        tier: h.tier,
        locality: h.locality,
        pricePerNightPaise: h.pricePerNightPaise,
        amenities: h.amenities,
        isSandbox: true,
        destinationId,
        isActive: true,
        destination,
      });
    });

    buildSandboxTransportsForDestination(item).forEach((t, tIdx) => {
      transports.push({
        id: `20000000-0000-4000-8000-${String(idx * 10 + tIdx + 1).padStart(12, "0")}`,
        code: t.code,
        originCity: t.originCity,
        originCode: t.originCode,
        originTerminal: t.originTerminal,
        arrivalCity: t.arrivalCity,
        arrivalCode: t.arrivalCode,
        arrivalTerminal: t.arrivalTerminal,
        onwardTransferNote: t.onwardTransferNote,
        mode: t.mode,
        carrierName: t.carrierName,
        departureTime: t.departureTime,
        durationMins: t.durationMins,
        pricePerPersonPaise: t.pricePerPersonPaise,
        isSandbox: true,
        destinationId,
        isActive: true,
        destination,
      });
    });
  });

  const dataClient: DiscoveryDataClient = {
    sandboxHotel: {
      async count(args) {
        return hotels.filter((r) =>
          matchesHotelWhere(r, args.where as Record<string, unknown>)
        ).length;
      },
      async findMany(args) {
        let filtered = hotels.filter((r) =>
          matchesHotelWhere(r, args.where as Record<string, unknown>)
        );
        const orderBy = Array.isArray(args.orderBy) ? args.orderBy[0] : undefined;
        if (orderBy && "pricePerNightPaise" in orderBy) {
          const dir = orderBy.pricePerNightPaise === "desc" ? -1 : 1;
          filtered = [...filtered].sort(
            (a, b) =>
              (a.pricePerNightPaise - b.pricePerNightPaise) * dir ||
              a.name.localeCompare(b.name)
          );
        } else if (orderBy && "name" in orderBy) {
          filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
        }
        return typeof args.take === "number" ? filtered.slice(0, args.take) : filtered;
      },
      async findFirst(args) {
        return (
          hotels.find((r) =>
            matchesHotelWhere(r, args.where as Record<string, unknown>)
          ) ?? null
        );
      },
    },
    sandboxTransport: {
      async count(args) {
        return transports.filter((r) =>
          matchesTransportWhere(r, args.where as Record<string, unknown>)
        ).length;
      },
      async findMany(args) {
        let filtered = transports.filter((r) =>
          matchesTransportWhere(r, args.where as Record<string, unknown>)
        );
        const orderBy = Array.isArray(args.orderBy) ? args.orderBy[0] : undefined;
        if (orderBy && "pricePerPersonPaise" in orderBy) {
          const dir = orderBy.pricePerPersonPaise === "desc" ? -1 : 1;
          filtered = [...filtered].sort(
            (a, b) =>
              (a.pricePerPersonPaise - b.pricePerPersonPaise) * dir ||
              a.durationMins - b.durationMins
          );
        } else if (orderBy && "durationMins" in orderBy) {
          filtered = [...filtered].sort((a, b) => a.durationMins - b.durationMins);
        } else if (orderBy && "departureTime" in orderBy) {
          filtered = [...filtered].sort((a, b) =>
            a.departureTime.localeCompare(b.departureTime)
          );
        }
        return typeof args.take === "number" ? filtered.slice(0, args.take) : filtered;
      },
      async findFirst(args) {
        return (
          transports.find((r) =>
            matchesTransportWhere(r, args.where as Record<string, unknown>)
          ) ?? null
        );
      },
    },
  };

  return { hotels, transports, dataClient };
}

test("discovery Zod schemas enforce valid date spans, modes, and quote payloads", () => {
  const validHotels = discoveryHotelsQuerySchema.parse({
    destination: "Munnar",
    checkIn: "2027-01-10",
    checkOut: "2027-01-13",
    travelers: "3",
    tier: "balanced",
  });
  assert.equal(validHotels.destination, "munnar");
  assert.equal(validHotels.tier, "BALANCED");
  assert.equal(validHotels.travelers, 3);
  assert.equal(resolveStayNights(validHotels), 3);

  assert.throws(() =>
    discoveryHotelsQuerySchema.parse({
      checkIn: "2027-01-15",
      checkOut: "2027-01-12",
    })
  );

  assert.throws(() =>
    discoveryTransportsQuerySchema.parse({
      mode: "HELICOPTER",
    })
  );

  const validTransport = discoveryTransportsQuerySchema.parse({
    origin: "Bengaluru",
    mode: "train",
    roundTrip: "true",
    travelers: "4",
  });
  assert.equal(validTransport.mode, "TRAIN");
  assert.equal(validTransport.roundTrip, true);

  assert.throws(() => discoveryQuoteRequestSchema.parse({ nights: 3, travelers: 2 }));
  assert.doesNotThrow(() =>
    discoveryDetailContextQuerySchema.parse({
      nights: "4",
      travelers: "2",
      roundTrip: "1",
    })
  );
});

test("SandboxDiscoveryProviderAdapter searches 300 hotels & 641 transports and computes integer-paise quotes", async () => {
  const { hotels, transports, dataClient } = createSeededDiscoveryClient();
  assert.equal(hotels.length, 300);
  assert.ok(transports.length >= 600);

  const { SandboxDiscoveryProviderAdapter } =
    await import("../src/modules/discovery/discovery.adapter.js");
  const adapter = new SandboxDiscoveryProviderAdapter(dataClient);

  const allHotels = await adapter.searchHotels(
    discoveryHotelsQuerySchema.parse({ page: 1, pageSize: 12 })
  );
  assert.equal(allHotels.catalogCount, 300);
  assert.equal(allHotels.totalCount, 300);
  assert.equal(allHotels.items.length, 12);
  assert.ok(allHotels.availableAmenities.length >= 3);
  assert.ok(allHotels.items.every((h) => h.isSandbox === true));

  const munnarBalanced = await adapter.searchHotels(
    discoveryHotelsQuerySchema.parse({
      destination: "munnar",
      tier: "BALANCED",
      nights: 4,
      travelers: 3,
    })
  );
  assert.equal(munnarBalanced.totalCount, 1);
  const hotel = munnarBalanced.items[0]!;
  // 3 travelers requires 2 rooms
  assert.equal(hotel.quote.rooms, 2);
  assert.equal(hotel.quote.nights, 4);
  assert.equal(hotel.quote.staySubtotalPaise, hotel.pricePerNightPaise * 4 * 2);

  const hotelDetail = await adapter.getHotelDetail(hotel.id, {
    nights: 4,
    travelers: 3,
  });
  assert.equal(hotelDetail.id, hotel.id);
  assert.equal(hotelDetail.alternatives.length, 2);
  assert.ok(hotelDetail.exclusions.length >= 3);

  const munnarTransports = await adapter.searchTransports(
    discoveryTransportsQuerySchema.parse({
      destination: "munnar",
      roundTrip: "true",
      travelers: 3,
      sort: "duration_asc",
    })
  );
  assert.ok(munnarTransports.totalCount >= 3);
  assert.ok(munnarTransports.availableOrigins.length >= 5);
  assert.equal(
    munnarTransports.modeCounts.FLIGHT +
      munnarTransports.modeCounts.TRAIN +
      munnarTransports.modeCounts.BUS,
    munnarTransports.totalCount
  );

  const munnarFlight = munnarTransports.items.find((t) => t.mode === "FLIGHT");
  assert.ok(munnarFlight);
  assert.ok(munnarFlight.originCoords);
  assert.ok(munnarFlight.arrivalCoords);
  assert.notEqual(
    munnarFlight.arrivalCoords.lat,
    munnarFlight.destination.lat,
    "Gateway airport COK coordinates must stay distinct from Munnar destination coordinates"
  );

  const transport = munnarTransports.items[0]!;
  assert.equal(
    transport.quote.transportSubtotalPaise,
    transport.pricePerPersonPaise * 3 * 2
  );

  const transportDetail = await adapter.getTransportDetail(transport.code, {
    travelers: 2,
    roundTrip: false,
  });
  assert.equal(transportDetail.code, transport.code);
  assert.ok(transportDetail.alternatives.length >= 1);

  const quote = await adapter.computeSelectionQuote({
    hotelId: hotel.id,
    transportId: transport.id,
    nights: 4,
    travelers: 3,
    roundTrip: true,
  });
  assert.equal(quote.currency, "INR");
  assert.equal(quote.isSandbox, true);
  assert.equal(quote.rooms, 2);
  assert.equal(quote.staySubtotalPaise, hotel.pricePerNightPaise * 4 * 2);
  assert.equal(quote.transportSubtotalPaise, transport.pricePerPersonPaise * 3 * 2);
  assert.equal(
    quote.estStayTravelPaise,
    quote.staySubtotalPaise + quote.transportSubtotalPaise
  );

  await assert.rejects(
    () =>
      adapter.getHotelDetail("00000000-0000-4000-8000-999999999999", {
        nights: 2,
        travelers: 2,
      }),
    (err: { code?: string; statusCode?: number }) =>
      err.statusCode === 404 && err.code === "HOTEL_NOT_FOUND"
  );
});

test("100-destination transport catalog removes impossible rail/air links and separates gateway airports", () => {
  const destinations = loadCuratedDestinations();
  assert.equal(destinations.length, 100);

  const bySlug = new Map(
    destinations.map((d) => [d.slug, buildSandboxTransportsForDestination(d)])
  );

  // Zero railways in Ladakh (Leh, Nubra Valley, Pangong Tso) & Islands
  for (const slug of [
    "leh",
    "nubra-valley",
    "pangong-tso",
    "port-blair",
    "havelock-island",
    "neil-island",
    "agatti-island",
  ]) {
    const routes = bySlug.get(slug) ?? [];
    assert.equal(
      routes.filter((r) => r.mode === "TRAIN").length,
      0,
      `Expected 0 rail routes for ${slug}`
    );
  }

  // Zero impossible trains from Srinagar to Sonamarg/Gulmarg/Pahalgam or Kochi to Munnar
  const sonamarg = bySlug.get("sonamarg") ?? [];
  assert.equal(
    sonamarg.some((r) => r.mode === "TRAIN" && r.originCity === "Srinagar"),
    false
  );
  const munnar = bySlug.get("munnar") ?? [];
  assert.equal(
    munnar.some((r) => r.mode === "TRAIN" && r.originCity === "Kochi"),
    false
  );
  assert.equal(
    munnar.some((r) => r.mode === "FLIGHT" && r.originCity === "Kochi"),
    false
  );

  // Gateway airport separation + IATA & onward transfer disclosures
  const munnarFlight = munnar.find((r) => r.mode === "FLIGHT");
  assert.ok(munnarFlight);
  assert.equal(munnarFlight.arrivalCode, "COK");
  assert.equal(munnarFlight.arrivalCity, "Kochi");
  assert.ok((munnarFlight.onwardTransferNote ?? "").includes("Munnar"));

  const nubraFlight = (bySlug.get("nubra-valley") ?? []).find((r) => r.mode === "FLIGHT");
  assert.ok(nubraFlight);
  assert.equal(nubraFlight.arrivalCode, "IXL");
  assert.equal(nubraFlight.arrivalCity, "Leh");
  assert.ok((nubraFlight.onwardTransferNote ?? "").includes("Khardung La"));

  // Every active flight/train route has real IATA / station code and clean names (no "(Sandbox)")
  for (const [slug, routes] of bySlug.entries()) {
    assert.ok(routes.length >= 1, `Expected >= 1 verified route for ${slug}`);
    for (const r of routes) {
      assert.equal(r.carrierName.includes("(Sandbox)"), false);
      if (r.mode !== "BUS") {
        assert.ok(r.originCode && r.originCode.length >= 2);
        assert.ok(r.arrivalCode && r.arrivalCode.length >= 2);
      }
    }
  }
});

test("computeStayAndTravelEstimate preserves exact selected hotelId & transportId from inventory", async () => {
  const { computeStayAndTravelEstimate } =
    await import("../src/modules/planner/planner.estimator.js");
  const { hotels, transports } = createSeededDiscoveryClient();
  const dest = loadCuratedDestinations().find((d) => d.slug === "munnar")!;
  const munnarHotels = hotels.filter((h) => h.destination.slug === "munnar");
  const munnarTransports = transports.filter((t) => t.destination.slug === "munnar");

  const comfortHotel = munnarHotels.find((h) => h.tier === "COMFORT")!;
  const busRoute = munnarTransports.find((t) => t.mode === "BUS")!;

  const breakdown = computeStayAndTravelEstimate({
    destination: dest,
    hotels: munnarHotels,
    transports: munnarTransports,
    originCity: "Delhi",
    nights: 4,
    travelersCount: 3,
    stayTier: "BUDGET", // intentionally different from selected Comfort hotel
    transportMode: "FLIGHT", // intentionally different from selected Bus route
    selectedHotelId: comfortHotel.id,
    selectedTransportId: busRoute.id,
  });

  assert.equal(breakdown.sampleHotel.id, comfortHotel.id);
  assert.equal(breakdown.sampleTransport.id, busRoute.id);
  assert.equal(breakdown.staySubtotalPaise, comfortHotel.pricePerNightPaise * 4 * 2);
  assert.equal(breakdown.transportSubtotalPaise, busRoute.pricePerPersonPaise * 3 * 2);
  assert.equal(
    breakdown.estStayTravelPaise,
    breakdown.staySubtotalPaise + breakdown.transportSubtotalPaise
  );
});

test("HTTP /api/v1/discovery/* enforces BFF signature and validates query/quote inputs", async () => {
  const prevSecret = process.env.BFF_SHARED_SECRET;
  const prevDbUrl = process.env.DATABASE_URL;
  const prevNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;
  const { env } = await import("../src/config/env.js");
  const { resetInMemoryStateForTests } = await import("../src/shared/stateStore.js");
  resetInMemoryStateForTests();
  const signingSecret = env.bffSharedSecret ?? TEST_BFF_SECRET;
  const { createApp } = await import("../src/app.js");
  const app = createApp();
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const unsignedRes = await fetch(`${baseUrl}/api/v1/discovery/hotels`);
    assert.equal(unsignedRes.status, 401);

    const signHeaders = (method: string, pathAndQuery: string, bodyText = "") => {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomUUID();
      const bodySha256 = sha256Hex(bodyText);
      const signature = computeBffSignature(signingSecret, {
        timestamp,
        nonce,
        method,
        path: pathAndQuery,
        bodySha256,
      });
      return {
        "Content-Type": "application/json",
        "X-BFF-Timestamp": timestamp,
        "X-BFF-Nonce": nonce,
        "X-BFF-Body-SHA256": bodySha256,
        "X-BFF-Signature": signature,
      };
    };

    const badHotelsPath =
      "/api/v1/discovery/hotels?checkIn=2027-02-10&checkOut=2027-02-05";
    const badHotelsRes = await fetch(`${baseUrl}${badHotelsPath}`, {
      headers: signHeaders("GET", badHotelsPath),
    });
    assert.equal(badHotelsRes.status, 400);
    const badHotelsJson = (await badHotelsRes.json()) as { error: { code: string } };
    assert.equal(badHotelsJson.error.code, "VALIDATION_ERROR");

    const badQuoteBody = JSON.stringify({ nights: 3, travelers: 2 });
    const badQuoteRes = await fetch(`${baseUrl}/api/v1/discovery/quote`, {
      method: "POST",
      headers: signHeaders("POST", "/api/v1/discovery/quote", badQuoteBody),
      body: badQuoteBody,
    });
    assert.equal(badQuoteRes.status, 400);
    const badQuoteJson = (await badQuoteRes.json()) as { error: { code: string } };
    assert.equal(badQuoteJson.error.code, "VALIDATION_ERROR");

    const badWeatherRes = await fetch(
      `${baseUrl}/api/v1/discovery/weather?slug=INVALID_SLUG`,
      {
        headers: signHeaders("GET", "/api/v1/discovery/weather?slug=INVALID_SLUG"),
      }
    );
    assert.equal(badWeatherRes.status, 400);

    const islandRouteBody = JSON.stringify({
      destinationSlug: "havelock-island",
      mode: "ROAD",
      waypoints: [
        { lat: 11.976, lng: 92.987 },
        { lat: 12.012, lng: 92.995 },
      ],
    });
    const islandRouteRes = await fetch(`${baseUrl}/api/v1/discovery/route-geometry`, {
      method: "POST",
      headers: signHeaders("POST", "/api/v1/discovery/route-geometry", islandRouteBody),
      body: islandRouteBody,
    });
    assert.equal(islandRouteRes.status, 200);
    const islandRouteJson = (await islandRouteRes.json()) as {
      route: { status: string; routeType: string; isTrafficAware: boolean };
    };
    assert.equal(islandRouteJson.route.status, "fallback");
    assert.equal(islandRouteJson.route.routeType, "illustrative_sequence");
    assert.equal(islandRouteJson.route.isTrafficAware, false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (prevSecret === undefined) delete process.env.BFF_SHARED_SECRET;
    else process.env.BFF_SHARED_SECRET = prevSecret;
  }
});

test("Open-Meteo weather validates forecast window, caches responses, and handles failures", async () => {
  const { getDestinationWeather } =
    await import("../src/modules/discovery/weather.service.js");
  const { createDefaultPlannerCacheStore } =
    await import("../src/modules/planner/aiQuotaAndCache.js");
  const cacheStore = createDefaultPlannerCacheStore();

  let fetchCalls = 0;
  const mockFetch = (async () => {
    fetchCalls += 1;
    return new Response(
      JSON.stringify({
        current: {
          time: "2026-12-10T10:00",
          temperature_2m: 21.4,
          relative_humidity_2m: 74,
          weather_code: 2,
          wind_speed_10m: 9.2,
        },
        daily: {
          time: ["2026-12-10", "2026-12-11", "2026-12-12"],
          weather_code: [2, 61, 0],
          temperature_2m_max: [24.2, 22.8, 25.1],
          temperature_2m_min: [14.1, 13.7, 13.9],
          precipitation_probability_max: [20, 75, 5],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as unknown as typeof fetch;

  const first = await getDestinationWeather({
    slug: "munnar-test",
    name: "Munnar",
    lat: 10.0889,
    lng: 77.0595,
    startDate: "2026-12-10",
    endDate: "2026-12-29",
    fetchFn: mockFetch,
    cacheStore,
  });

  assert.equal(first.status, "ok");
  assert.equal(first.cached, false);
  assert.equal(first.current?.tempC, 21);
  assert.equal(first.current?.conditionLabel, "Partly cloudy");
  assert.equal(first.daily.length, 3);
  assert.equal(first.requestedRange.hasDatesOutsideForecastWindow, true);
  assert.ok(first.requestedRange.note?.includes("16 days"));
  assert.equal(fetchCalls, 1);

  const second = await getDestinationWeather({
    slug: "munnar-test",
    name: "Munnar",
    lat: 10.0889,
    lng: 77.0595,
    startDate: "2026-12-10",
    endDate: "2026-12-12",
    fetchFn: mockFetch,
    cacheStore,
  });
  assert.equal(second.cached, true);
  assert.equal(fetchCalls, 1);
  assert.equal(second.requestedRange.hasDatesOutsideForecastWindow, false);

  const failed = await getDestinationWeather({
    slug: "munnar-fail-test",
    name: "Munnar",
    lat: 10.1,
    lng: 77.1,
    fetchFn: (async () =>
      new Response("error", { status: 503 })) as unknown as typeof fetch,
    cacheStore,
  });
  assert.equal(failed.status, "unavailable");
  assert.equal(failed.daily.length, 0);
});

test("OSRM road routing returns GeoJSON geometry, respects island/failure fallbacks, and checks references", async () => {
  const { getRoadRouteGeometry } =
    await import("../src/modules/discovery/routing.service.js");
  const { createDefaultPlannerCacheStore } =
    await import("../src/modules/planner/aiQuotaAndCache.js");
  const { getOsmHotelReferencesForSlug, resolveAirportByIata } =
    await import("../src/shared/referenceData.js");
  const cacheStore = createDefaultPlannerCacheStore();

  let osrmCalls = 0;
  const mockOsrm = (async () => {
    osrmCalls += 1;
    return new Response(
      JSON.stringify({
        code: "Ok",
        routes: [
          {
            distance: 18420,
            duration: 2140,
            geometry: {
              type: "LineString",
              coordinates: [
                [77.0595, 10.0889],
                [77.081, 10.112],
                [77.102, 10.141],
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as unknown as typeof fetch;

  const road = await getRoadRouteGeometry(
    {
      destinationSlug: "munnar",
      mode: "ROAD",
      waypoints: [
        { lat: 10.0889, lng: 77.0595 },
        { lat: 10.141, lng: 77.102 },
      ],
    },
    { fetchFn: mockOsrm, cacheStore, skipThrottle: true }
  );

  assert.equal(road.status, "ok");
  assert.equal(road.routeType, "osrm_road");
  assert.equal(road.isTrafficAware, false);
  assert.equal(road.distanceKm, 18.4);
  assert.equal(road.durationMins, 36);
  assert.equal(road.coordinates.length, 3);
  assert.equal(osrmCalls, 1);

  const island = await getRoadRouteGeometry(
    {
      destinationSlug: "havelock-island",
      mode: "ROAD",
      waypoints: [
        { lat: 11.976, lng: 92.987 },
        { lat: 12.012, lng: 92.995 },
      ],
    },
    { fetchFn: mockOsrm, cacheStore, skipThrottle: true }
  );
  assert.equal(island.status, "fallback");
  assert.equal(island.routeType, "illustrative_sequence");
  assert.equal(osrmCalls, 1);

  const airport = resolveAirportByIata("COK");
  assert.ok(airport);
  assert.equal(airport.iata, "COK");
  assert.ok(airport.name.toLowerCase().includes("cochin"));

  const refs = getOsmHotelReferencesForSlug("munnar");
  for (const r of refs) {
    assert.equal(r.isSimulatedBooking, false);
    assert.equal(r.source, "OpenStreetMap");
  }
});
