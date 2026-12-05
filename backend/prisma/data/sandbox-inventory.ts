import type { DestinationSeed } from "./catalog-loader.js";

export interface SandboxHotelSeed {
  destinationSlug: string;
  code: string;
  name: string;
  tier: "BUDGET" | "BALANCED" | "COMFORT";
  locality: string;
  pricePerNightPaise: number;
  amenities: string[];
  isSandbox: true;
}

export interface SandboxTransportSeed {
  destinationSlug: string;
  code: string;
  originCity: string;
  mode: "FLIGHT" | "TRAIN" | "BUS";
  carrierName: string;
  departureTime: string;
  durationMins: number;
  pricePerPersonPaise: number;
  isSandbox: true;
}

const HUB_COORDS: Record<string, { lat: number; lng: number }> = {
  Delhi: { lat: 28.6139, lng: 77.209 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Kolkata: { lat: 22.5726, lng: 88.3639 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Guwahati: { lat: 26.1445, lng: 91.7362 },
  Kochi: { lat: 9.9312, lng: 76.2673 },
  Ahmedabad: { lat: 23.0225, lng: 72.5714 },
  Jaipur: { lat: 26.9124, lng: 75.7873 },
  Chandigarh: { lat: 30.7333, lng: 76.7794 },
  Bhopal: { lat: 23.2599, lng: 77.4126 },
  Bhubaneswar: { lat: 20.2961, lng: 85.8245 },
  Patna: { lat: 25.5941, lng: 85.1376 },
  Lucknow: { lat: 26.8467, lng: 80.9462 },
  Varanasi: { lat: 25.3176, lng: 82.9739 },
  Srinagar: { lat: 34.0837, lng: 74.7973 },
  Leh: { lat: 34.1526, lng: 77.5771 },
  Ranchi: { lat: 23.3441, lng: 85.3096 },
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

function roundTo50RupeesInPaise(paise: number): number {
  const unit = 5000; // ₹50 increments in paise
  return Math.max(unit, Math.round(paise / unit) * unit);
}

function hotelArchetypeNames(dest: DestinationSeed): {
  BUDGET: string;
  BALANCED: string;
  COMFORT: string;
} {
  switch (dest.category) {
    case "MOUNTAINS":
      return {
        BUDGET: `Pineview Backpacker Lodge — ${dest.name} (Sandbox)`,
        BALANCED: `Deccan Mist Ridge Hotel — ${dest.name} (Sandbox)`,
        COMFORT: `Himalayan Timber Retreat — ${dest.name} (Sandbox)`,
      };
    case "BEACHES":
      return {
        BUDGET: `Shoreside Coastal Stay — ${dest.name} (Sandbox)`,
        BALANCED: `Palm Breeze Boutique Villas — ${dest.name} (Sandbox)`,
        COMFORT: `Bayfront Horizon Resort — ${dest.name} (Sandbox)`,
      };
    case "HERITAGE":
      return {
        BUDGET: `Old Quarter Guesthouse — ${dest.name} (Sandbox)`,
        BALANCED: `Courtyard Heritage Inn — ${dest.name} (Sandbox)`,
        COMFORT: `Grand Stone Manor — ${dest.name} (Sandbox)`,
      };
    case "NATURE":
      return {
        BUDGET: `Trailhead Eco Hostel — ${dest.name} (Sandbox)`,
        BALANCED: `Canopy Meadow Cabins — ${dest.name} (Sandbox)`,
        COMFORT: `Reserve Edge Sanctuary Lodge — ${dest.name} (Sandbox)`,
      };
    case "SPIRITUAL":
      return {
        BUDGET: `Ghatside Pilgrim Inn — ${dest.name} (Sandbox)`,
        BALANCED: `Serene Courtyard Stay — ${dest.name} (Sandbox)`,
        COMFORT: `Riverbank Heritage Suites — ${dest.name} (Sandbox)`,
      };
    case "METRO":
      return {
        BUDGET: `Central Transit Pods — ${dest.name} (Sandbox)`,
        BALANCED: `Botanical Avenue Hotel — ${dest.name} (Sandbox)`,
        COMFORT: `City Skyline Residency — ${dest.name} (Sandbox)`,
      };
  }
}

export function buildSandboxHotelsForDestination(
  dest: DestinationSeed
): SandboxHotelSeed[] {
  const names = hotelArchetypeNames(dest);
  const baseNights = Math.max(2, dest.idealNightsMin);

  // Allocate ~58% of stay+travel budget estimate to stay across idealNightsMin
  const budgetNightPaise = roundTo50RupeesInPaise(
    (dest.budgetLowPaise * 0.55) / baseNights
  );
  const balancedNightPaise = roundTo50RupeesInPaise(
    (dest.budgetMidPaise * 0.6) / baseNights
  );
  const comfortNightPaise = roundTo50RupeesInPaise(
    (dest.budgetComfortPaise * 0.65) / baseNights
  );

  return [
    {
      destinationSlug: dest.slug,
      code: `htl-${dest.slug}-budget`,
      name: names.BUDGET,
      tier: "BUDGET",
      locality: `${dest.name} Town Centre (Simulated)`,
      pricePerNightPaise: budgetNightPaise,
      amenities: ["Wi-Fi", "Fan / Heater", "24h Desk"],
      isSandbox: true,
    },
    {
      destinationSlug: dest.slug,
      code: `htl-${dest.slug}-balanced`,
      name: names.BALANCED,
      tier: "BALANCED",
      locality: `${dest.name} Scenic Quarter (Simulated)`,
      pricePerNightPaise: balancedNightPaise,
      amenities: ["Wi-Fi", "Breakfast Option", "AC / Climate Control", "Parking"],
      isSandbox: true,
    },
    {
      destinationSlug: dest.slug,
      code: `htl-${dest.slug}-comfort`,
      name: names.COMFORT,
      tier: "COMFORT",
      locality: `${dest.name} Panorama Zone (Simulated)`,
      pricePerNightPaise: comfortNightPaise,
      amenities: [
        "Wi-Fi",
        "All-Day Dining",
        "Garden Terrace",
        "Airport / Hub Transfer Desk",
      ],
      isSandbox: true,
    },
  ];
}

function selectOriginHubs(dest: DestinationSeed): string[] {
  const hubs: string[] = [];
  if (HUB_COORDS[dest.nearestHubCity]) {
    hubs.push(dest.nearestHubCity);
  }
  const nationalConnectors =
    dest.region === "SOUTH"
      ? ["Bengaluru", "Chennai", "Mumbai"]
      : dest.region === "EAST" || dest.region === "NORTHEAST"
        ? ["Kolkata", "Delhi"]
        : dest.region === "WEST"
          ? ["Mumbai", "Delhi", "Ahmedabad"]
          : dest.region === "ISLANDS"
            ? ["Chennai", "Kolkata", "Kochi"]
            : ["Delhi", "Mumbai"];

  for (const h of nationalConnectors) {
    if (!hubs.includes(h)) hubs.push(h);
    if (hubs.length >= 3) break;
  }
  return hubs;
}

export function buildSandboxTransportsForDestination(
  dest: DestinationSeed
): SandboxTransportSeed[] {
  const routes: SandboxTransportSeed[] = [];
  const originHubs = selectOriginHubs(dest);
  const isIsland = dest.region === "ISLANDS";

  for (const originCity of originHubs) {
    const hub = HUB_COORDS[originCity];
    if (!hub) continue;
    const distanceKm = haversineKm(hub.lat, hub.lng, dest.lat, dest.lng);
    if (distanceKm < 35) {
      // Origin hub is the destination itself; skip zero-distance intercity legs
      continue;
    }

    const originSlug = originCity.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    // 1. Flight route for islands or longer corridors (> 260 km)
    if (isIsland || distanceKm >= 260) {
      const flightMins = Math.max(65, Math.round((distanceKm / 710) * 60 + 40));
      const baseAirPaise = isIsland
        ? roundTo50RupeesInPaise(550000 + distanceKm * 320)
        : roundTo50RupeesInPaise(280000 + distanceKm * 280);
      routes.push({
        destinationSlug: dest.slug,
        code: `trn-${dest.slug}-${originSlug}-flight`,
        originCity,
        mode: "FLIGHT",
        carrierName: "IndiAir Regional (Sandbox)",
        departureTime: isIsland ? "07:15" : "08:30",
        durationMins: flightMins,
        pricePerPersonPaise: baseAirPaise,
        isSandbox: true,
      });
    }

    // 2. Train route for mainland destinations within practical rail corridor
    if (!isIsland && distanceKm <= 2200) {
      const trainMins = Math.max(90, Math.round((distanceKm / 56) * 60 + 25));
      const trainPaise = roundTo50RupeesInPaise(45000 + distanceKm * 125);
      routes.push({
        destinationSlug: dest.slug,
        code: `trn-${dest.slug}-${originSlug}-train`,
        originCity,
        mode: "TRAIN",
        carrierName: "RailConnect Express (Sandbox)",
        departureTime: "06:40",
        durationMins: trainMins,
        pricePerPersonPaise: trainPaise,
        isSandbox: true,
      });
    }

    // 3. Bus route for mainland road corridors <= 700 km
    if (!isIsland && distanceKm <= 700) {
      const busMins = Math.max(90, Math.round((distanceKm / 40) * 60 + 30));
      const busPaise = roundTo50RupeesInPaise(40000 + distanceKm * 185);
      routes.push({
        destinationSlug: dest.slug,
        code: `trn-${dest.slug}-${originSlug}-bus`,
        originCity,
        mode: "BUS",
        carrierName: "DeccanHighway Volvo (Sandbox)",
        departureTime: "21:30",
        durationMins: busMins,
        pricePerPersonPaise: busPaise,
        isSandbox: true,
      });
    }
  }

  // Guarantee at least one regional connector route even for major hub cities themselves
  if (routes.length === 0) {
    const fallbackOrigin =
      dest.name === "Delhi" || dest.name === "New Delhi" ? "Jaipur" : "Delhi";
    const hub = HUB_COORDS[fallbackOrigin]!;
    const distanceKm = Math.max(180, haversineKm(hub.lat, hub.lng, dest.lat, dest.lng));
    const originSlug = fallbackOrigin.toLowerCase();
    routes.push({
      destinationSlug: dest.slug,
      code: `trn-${dest.slug}-${originSlug}-train`,
      originCity: fallbackOrigin,
      mode: "TRAIN",
      carrierName: "RailConnect Express (Sandbox)",
      departureTime: "07:00",
      durationMins: Math.round((distanceKm / 58) * 60 + 20),
      pricePerPersonPaise: roundTo50RupeesInPaise(45000 + distanceKm * 125),
      isSandbox: true,
    });
  }

  return routes;
}
