import type { DestinationSeed } from "./catalog-loader.js";
import {
  DESTINATION_TRANSPORT_PROFILES,
  ORIGIN_HUB_PROFILES,
  type DestinationTransportProfile,
} from "./transport-registry.js";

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
  originCode: string;
  originTerminal: string;
  arrivalCity: string;
  arrivalCode: string;
  arrivalTerminal: string;
  onwardTransferNote: string | null;
  mode: "FLIGHT" | "TRAIN" | "BUS";
  carrierName: string;
  departureTime: string;
  durationMins: number;
  pricePerPersonPaise: number;
  isSandbox: true;
}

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
  const isHimalayan = dest.region === "NORTH" || dest.region === "NORTHEAST";
  const isSouthernHills = dest.region === "SOUTH" || dest.region === "WEST";

  switch (dest.category) {
    case "MOUNTAINS":
      if (isHimalayan) {
        return {
          BUDGET: `Himalayan Pine Lodge — ${dest.name}`,
          BALANCED: `Alpine Crest Hotel — ${dest.name}`,
          COMFORT: `Himalayan Timber Retreat — ${dest.name}`,
        };
      }
      if (isSouthernHills) {
        return {
          BUDGET: `Mist Valley Hostel — ${dest.name}`,
          BALANCED: `Highland Ridge Hotel — ${dest.name}`,
          COMFORT: `Plantation Estate Retreat — ${dest.name}`,
        };
      }
      return {
        BUDGET: `Pineview Backpacker Lodge — ${dest.name}`,
        BALANCED: `Valley Ridge Hotel — ${dest.name}`,
        COMFORT: `Hilltop Timber Retreat — ${dest.name}`,
      };
    case "BEACHES":
      return {
        BUDGET: `Shoreside Coastal Stay — ${dest.name}`,
        BALANCED: `Palm Breeze Boutique Villas — ${dest.name}`,
        COMFORT: `Seaview Horizon Resort — ${dest.name}`,
      };
    case "HERITAGE":
      return {
        BUDGET: `Old Quarter Guesthouse — ${dest.name}`,
        BALANCED: `Courtyard Heritage Inn — ${dest.name}`,
        COMFORT: `Grand Stone Manor — ${dest.name}`,
      };
    case "NATURE":
      return {
        BUDGET: `Trailhead Eco Hostel — ${dest.name}`,
        BALANCED: `Canopy Meadow Cabins — ${dest.name}`,
        COMFORT: `Reserve Edge Sanctuary Lodge — ${dest.name}`,
      };
    case "SPIRITUAL":
      return {
        BUDGET: `Pilgrim Courtyard Inn — ${dest.name}`,
        BALANCED: `Serene Heritage Stay — ${dest.name}`,
        COMFORT: `Sanctuary Garden Suites — ${dest.name}`,
      };
    case "METRO":
      return {
        BUDGET: `Central Transit Pods — ${dest.name}`,
        BALANCED: `Botanical Avenue Hotel — ${dest.name}`,
        COMFORT: `City Skyline Residency — ${dest.name}`,
      };
  }
}

export function buildSandboxHotelsForDestination(
  dest: DestinationSeed
): SandboxHotelSeed[] {
  const names = hotelArchetypeNames(dest);
  const baseNights = Math.max(2, dest.idealNightsMin);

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
      locality: `${dest.name} Town Centre`,
      pricePerNightPaise: budgetNightPaise,
      amenities: ["Wi-Fi", "Fan / Heater", "24h Desk"],
      isSandbox: true,
    },
    {
      destinationSlug: dest.slug,
      code: `htl-${dest.slug}-balanced`,
      name: names.BALANCED,
      tier: "BALANCED",
      locality: `${dest.name} Scenic Quarter`,
      pricePerNightPaise: balancedNightPaise,
      amenities: ["Wi-Fi", "Breakfast Option", "AC / Climate Control", "Parking"],
      isSandbox: true,
    },
    {
      destinationSlug: dest.slug,
      code: `htl-${dest.slug}-comfort`,
      name: names.COMFORT,
      tier: "COMFORT",
      locality: `${dest.name} Panorama Zone`,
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

const GATEWAY_COORDS: Record<string, { lat: number; lng: number }> = {
  Jammu: { lat: 32.7064, lng: 74.8806 },
  Siliguri: { lat: 26.6836, lng: 88.4437 },
  "Siliguri (Bagdogra)": { lat: 26.6812, lng: 88.3286 },
  Dehradun: { lat: 30.1897, lng: 78.1803 },
  Pantnagar: { lat: 29.0334, lng: 79.4737 },
  Kathgodam: { lat: 29.2636, lng: 79.5469 },
  Ramnagar: { lat: 29.3948, lng: 79.1265 },
  Kalka: { lat: 30.8371, lng: 76.9396 },
  Pathankot: { lat: 32.2654, lng: 75.6526 },
  Gaya: { lat: 24.7443, lng: 84.9512 },
  Raipur: { lat: 21.1804, lng: 81.7388 },
  Jagdalpur: { lat: 19.0715, lng: 82.0434 },
  Jabalpur: { lat: 23.1778, lng: 80.052 },
  Indore: { lat: 22.7218, lng: 75.8011 },
  Gwalior: { lat: 26.2933, lng: 78.2278 },
  Jhansi: { lat: 25.4484, lng: 78.5685 },
  "Aluva / Ernakulam": { lat: 10.1076, lng: 76.3516 },
  Kozhikode: { lat: 11.1368, lng: 75.9553 },
  Madurai: { lat: 9.8345, lng: 78.0934 },
  Thiruvananthapuram: { lat: 8.4821, lng: 76.9201 },
  Coimbatore: { lat: 11.03, lng: 77.0434 },
  Mettupalayam: { lat: 11.2994, lng: 76.9347 },
  "Kodai Road": { lat: 10.172, lng: 77.893 },
  Mangaluru: { lat: 12.9613, lng: 74.8901 },
  Hubballi: { lat: 15.3617, lng: 75.0849 },
  Hosapete: { lat: 15.2689, lng: 76.3909 },
  Pune: { lat: 18.5821, lng: 73.9197 },
  "Chhatrapati Sambhajinagar": { lat: 19.8627, lng: 75.3981 },
  "Dabolim (Goa)": { lat: 15.3808, lng: 73.8314 },
  "Dabolim (South Goa)": { lat: 15.3808, lng: 73.8314 },
  "Goa (Mopa / Dabolim)": { lat: 15.7364, lng: 73.8636 },
  "Madgaon (Margao)": { lat: 15.2698, lng: 73.9693 },
  Bhuj: { lat: 23.2878, lng: 69.6702 },
  Jamnagar: { lat: 22.4655, lng: 70.0126 },
  Rajkot: { lat: 22.3092, lng: 70.7795 },
  Vadodara: { lat: 22.3362, lng: 73.2263 },
  "Sawai Madhopur": { lat: 26.0211, lng: 76.3519 },
  "Abu Road": { lat: 24.477, lng: 72.782 },
  "Kishangarh (Ajmer)": { lat: 26.5906, lng: 74.8125 },
  Jorhat: { lat: 26.7315, lng: 94.1755 },
  Dimapur: { lat: 25.8839, lng: 93.7711 },
  Imphal: { lat: 24.76, lng: 93.8967 },
  "Itanagar (Hollongi)": { lat: 26.9708, lng: 93.7775 },
  "Sri Vijaya Puram (Port Blair)": { lat: 11.6412, lng: 92.7297 },
};

function resolveGatewayCoords(
  gatewayCity: string,
  dest: DestinationSeed
): { lat: number; lng: number } {
  if (ORIGIN_HUB_PROFILES[gatewayCity]) {
    return {
      lat: ORIGIN_HUB_PROFILES[gatewayCity]!.lat,
      lng: ORIGIN_HUB_PROFILES[gatewayCity]!.lng,
    };
  }
  if (GATEWAY_COORDS[gatewayCity]) {
    return GATEWAY_COORDS[gatewayCity]!;
  }
  return { lat: dest.lat, lng: dest.lng };
}

function resolveBusDurationMins(
  straightKm: number,
  terrain: DestinationTransportProfile["terrain"]
): number {
  // Real Indian road winding factor vs straight-line distance
  const windingFactor =
    terrain === "HIMALAYAN"
      ? 2.1
      : terrain === "GHATS"
        ? 1.55
        : 1.22;
  const roadKm = straightKm * windingFactor;
  const speedKmH =
    terrain === "HIMALAYAN"
      ? 31
      : terrain === "GHATS"
        ? 38
        : 50;
  return Math.max(95, Math.round((roadKm / speedKmH) * 60 + 20));
}

function resolveTrainDurationMins(
  straightKm: number,
  terrain: DestinationTransportProfile["terrain"]
): number {
  const trackKm = straightKm * 1.18;
  const speedKmH =
    terrain === "HIMALAYAN"
      ? 52
      : terrain === "GHATS"
        ? 56
        : 64;
  return Math.max(105, Math.round((trackKm / speedKmH) * 60 + 15));
}

function selectRailOrigins(
  dest: DestinationSeed,
  profile: DestinationTransportProfile
): string[] {
  const rail = profile.railGateway;
  if (!rail) return [];

  const candidates: string[] = [];
  const regionalDefaults =
    dest.region === "SOUTH"
      ? ["Bengaluru", "Chennai", "Hyderabad", "Kochi", "Mumbai"]
      : dest.region === "EAST"
        ? ["Kolkata", "Patna", "Bhubaneswar", "Delhi"]
        : dest.region === "NORTHEAST"
          ? ["Guwahati", "Kolkata", "Delhi"]
          : dest.region === "WEST"
            ? ["Mumbai", "Ahmedabad", "Jaipur", "Delhi"]
            : dest.region === "CENTRAL"
              ? ["Delhi", "Bhopal", "Mumbai", "Hyderabad"]
              : ["Delhi", "Chandigarh", "Jaipur", "Lucknow"];

  if (ORIGIN_HUB_PROFILES[dest.nearestHubCity]?.rail) {
    candidates.push(dest.nearestHubCity);
  }
  for (const hub of regionalDefaults) {
    if (!candidates.includes(hub) && ORIGIN_HUB_PROFILES[hub]?.rail) {
      candidates.push(hub);
    }
    if (candidates.length >= 3) break;
  }

  return candidates.filter((originCity) => {
    const hub = ORIGIN_HUB_PROFILES[originCity];
    if (!hub || !hub.rail) return false;
    if (hub.rail.code === rail.code) return false;
    if (originCity.toLowerCase() === rail.city.toLowerCase()) return false;
    if (rail.excludeOrigins?.includes(originCity)) return false;

    const distanceKm = haversineKm(hub.lat, hub.lng, dest.lat, dest.lng);
    return distanceKm >= 55 && distanceKm <= 2200;
  });
}

export function buildSandboxTransportsForDestination(
  dest: DestinationSeed
): SandboxTransportSeed[] {
  const profile = DESTINATION_TRANSPORT_PROFILES[dest.slug];
  if (!profile) {
    throw new Error(
      `Missing verified transport profile in transport-registry.ts for '${dest.slug}'.`
    );
  }

  const routes: SandboxTransportSeed[] = [];
  const isIsland = dest.region === "ISLANDS" || profile.terrain === "ISLAND";

  // 1. Geographically verified FLIGHTS (only supported domestic airport pairs)
  if (profile.flightGateway) {
    const fg = profile.flightGateway;
    for (const originCity of fg.supportedOrigins) {
      const originHub = ORIGIN_HUB_PROFILES[originCity];
      if (!originHub?.airport) continue;
      if (originHub.airport.iata === fg.iata) continue;
      if (originCity.toLowerCase() === fg.city.toLowerCase()) continue;

      const arrivalCoords = resolveGatewayCoords(fg.city, dest);
      const distanceKm = Math.max(
        180,
        haversineKm(originHub.lat, originHub.lng, arrivalCoords.lat, arrivalCoords.lng)
      );
      const flightMins = Math.max(55, Math.round((distanceKm / 710) * 60 + 35));
      const baseAirPaise = isIsland
        ? roundTo50RupeesInPaise(550000 + distanceKm * 320)
        : roundTo50RupeesInPaise(280000 + distanceKm * 280);
      const originSlug = originCity.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      routes.push({
        destinationSlug: dest.slug,
        code: `trn-${dest.slug}-${originSlug}-flight`,
        originCity,
        originCode: originHub.airport.iata,
        originTerminal: originHub.airport.name,
        arrivalCity: fg.city,
        arrivalCode: fg.iata,
        arrivalTerminal: fg.airportName,
        onwardTransferNote: fg.onwardNote,
        mode: "FLIGHT",
        carrierName: "IndiAir Regional",
        departureTime: isIsland ? "07:15" : "08:30",
        durationMins: flightMins,
        pricePerPersonPaise: baseAirPaise,
        isSandbox: true,
      });
    }
  }

  // 2. Geographically verified TRAINS (real station codes + gateway transfer notes)
  if (profile.railGateway && !isIsland) {
    const rg = profile.railGateway;
    const railOrigins = selectRailOrigins(dest, profile);
    for (const originCity of railOrigins) {
      const originHub = ORIGIN_HUB_PROFILES[originCity]!;
      const arrivalCoords = resolveGatewayCoords(rg.city, dest);
      const distanceKm = Math.max(
        60,
        haversineKm(originHub.lat, originHub.lng, arrivalCoords.lat, arrivalCoords.lng)
      );
      const originSlug = originCity.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      routes.push({
        destinationSlug: dest.slug,
        code: `trn-${dest.slug}-${originSlug}-train`,
        originCity,
        originCode: originHub.rail!.code,
        originTerminal: originHub.rail!.stationName,
        arrivalCity: rg.city,
        arrivalCode: rg.code,
        arrivalTerminal: rg.stationName,
        onwardTransferNote: rg.onwardNote,
        mode: "TRAIN",
        carrierName: "RailConnect Express",
        departureTime: "06:40",
        durationMins: resolveTrainDurationMins(distanceKm, profile.terrain),
        pricePerPersonPaise: roundTo50RupeesInPaise(45000 + distanceKm * 125),
        isSandbox: true,
      });
    }
  }

  // 3. Geographically verified BUSES (mainland only, <= 720 km highway/mountain distance)
  if (!isIsland) {
    for (const originCity of profile.busOriginCities) {
      const originHub = ORIGIN_HUB_PROFILES[originCity];
      if (!originHub) continue;
      if (originCity.toLowerCase() === dest.name.toLowerCase()) continue;

      const distanceKm = haversineKm(originHub.lat, originHub.lng, dest.lat, dest.lng);
      if (distanceKm < 30 || distanceKm > 720) continue;

      const originSlug = originCity.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const busMins = resolveBusDurationMins(distanceKm, profile.terrain);
      const busPaise = roundTo50RupeesInPaise(40000 + distanceKm * 185);

      routes.push({
        destinationSlug: dest.slug,
        code: `trn-${dest.slug}-${originSlug}-bus`,
        originCity,
        originCode: "BUS",
        originTerminal: originHub.busStand,
        arrivalCity: dest.name,
        arrivalCode: "BUS",
        arrivalTerminal: profile.arrivalBusTerminal,
        onwardTransferNote: null,
        mode: "BUS",
        carrierName:
          profile.terrain === "HIMALAYAN"
            ? "MountainLine Coach"
            : "DeccanHighway Volvo",
        departureTime: distanceKm > 280 ? "21:30" : "07:30",
        durationMins: busMins,
        pricePerPersonPaise: busPaise,
        isSandbox: true,
      });
    }
  }

  return routes;
}
