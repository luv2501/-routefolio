import assert from "node:assert/strict";
import test from "node:test";
import { loadCuratedDestinations } from "../prisma/data/catalog-loader.js";
import {
  buildSandboxHotelsForDestination,
  buildSandboxTransportsForDestination,
} from "../prisma/data/sandbox-inventory.js";

test("Curated destination catalog has >= 100 destinations across all regions and broad Indian States/UTs", () => {
  const destinations = loadCuratedDestinations();
  assert.ok(
    destinations.length >= 100,
    `Expected >= 100 destinations, got ${destinations.length}`
  );

  const statesAndUts = new Set(destinations.map((d) => d.state));
  assert.ok(
    statesAndUts.size >= 34,
    `Expected >= 34 Indian States & UTs, got ${statesAndUts.size}`
  );

  const regions = new Set(destinations.map((d) => d.region));
  for (const expectedRegion of [
    "NORTH",
    "SOUTH",
    "EAST",
    "WEST",
    "CENTRAL",
    "NORTHEAST",
    "ISLANDS",
  ] as const) {
    assert.ok(regions.has(expectedRegion), `Missing region ${expectedRegion}`);
  }

  for (const dest of destinations) {
    assert.ok(
      Number.isInteger(dest.budgetLowPaise),
      `${dest.slug} low paise must be integer`
    );
    assert.ok(
      Number.isInteger(dest.budgetMidPaise),
      `${dest.slug} mid paise must be integer`
    );
    assert.ok(
      Number.isInteger(dest.budgetComfortPaise),
      `${dest.slug} comfort paise must be integer`
    );
    assert.ok(
      dest.budgetLowPaise <= dest.budgetMidPaise &&
        dest.budgetMidPaise <= dest.budgetComfortPaise
    );
    assert.ok(
      dest.lat >= 6.0 && dest.lat <= 38.0 && dest.lng >= 68.0 && dest.lng <= 98.0,
      `${dest.slug} coordinates out of India bounds`
    );
    assert.ok(dest.spots.length >= 2, `${dest.slug} needs >= 2 curated spots`);
    assert.ok(dest.imageAttribution.trim().length >= 2);
    assert.ok(
      dest.imageLicenseUrl.startsWith("https://") ||
        dest.imageLicenseUrl.startsWith("http://")
    );
  }
});

test("Sandbox hotel and transport inventory generates deterministic unique records in integer paise", () => {
  const destinations = loadCuratedDestinations();
  const hotelCodes = new Set<string>();
  const transportCodes = new Set<string>();

  for (const dest of destinations) {
    const hotels = buildSandboxHotelsForDestination(dest);
    assert.equal(
      hotels.length,
      3,
      `${dest.slug} must have BUDGET/BALANCED/COMFORT sandbox stays`
    );
    for (const h of hotels) {
      assert.equal(hotelCodes.has(h.code), false, `Duplicate hotel code ${h.code}`);
      hotelCodes.add(h.code);
      assert.equal(h.isSandbox, true);
      assert.ok(Number.isInteger(h.pricePerNightPaise) && h.pricePerNightPaise > 0);
    }

    const transports = buildSandboxTransportsForDestination(dest);
    assert.ok(
      transports.length >= 1,
      `${dest.slug} must have >= 1 sandbox transport option`
    );
    for (const tr of transports) {
      assert.equal(
        transportCodes.has(tr.code),
        false,
        `Duplicate transport code ${tr.code}`
      );
      transportCodes.add(tr.code);
      assert.equal(tr.isSandbox, true);
      assert.ok(Number.isInteger(tr.pricePerPersonPaise) && tr.pricePerPersonPaise > 0);
      assert.ok(Number.isInteger(tr.durationMins) && tr.durationMins > 0);
    }
  }

  assert.ok(
    hotelCodes.size >= 300,
    `Expected >= 300 sandbox hotels, got ${hotelCodes.size}`
  );
  assert.ok(
    transportCodes.size >= 250,
    `Expected >= 250 sandbox transports, got ${transportCodes.size}`
  );
});
