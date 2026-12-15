/**
 * Audited domestic Indian transport gateway & corridor registry across all 100 seeded
 * Routefolio destinations.
 *
 * Verification Date: 2026-12-10
 * Public Reference Sources:
 * - Airports Authority of India (AAI) / IATA commercial airport codes & terminal names
 * - Indian Railways (IRCTC) station codes & passenger railhead connectivity
 * - State RTC / NHAI highway corridors & terrain travel durations
 *
 * Simulation Boundaries:
 * - Fares, carrier names, departure times, and booking inventory remain strictly
 *   simulated (`isSandbox: true`) in integer paise. No live airline/rail GDS APIs.
 */

export interface OriginHubProfile {
  city: string;
  lat: number;
  lng: number;
  airport: {
    iata: string;
    name: string;
  } | null;
  rail: {
    code: string;
    stationName: string;
  } | null;
  busStand: string;
}

export interface DestinationFlightGateway {
  city: string;
  iata: string;
  airportName: string;
  /** Major hubs with direct/frequent scheduled domestic connections to this airport */
  supportedOrigins: readonly string[];
  onwardNote: string | null;
}

export interface DestinationRailGateway {
  city: string;
  code: string;
  stationName: string;
  onwardNote: string | null;
  excludeOrigins?: readonly string[];
}

export interface DestinationBusCorridor {
  originCity: string;
  arrivalTerminal: string;
  durationMins: number;
  distanceKm: number;
  onwardNote?: string | null;
}

export interface DestinationTransportProfile {
  flightGateway: DestinationFlightGateway | null;
  railGateway: DestinationRailGateway | null;
  /** Verified mainland bus corridors (empty for island destinations) */
  busOriginCities: readonly string[];
  arrivalBusTerminal: string;
  terrain: "PLAINS" | "GHATS" | "HIMALAYAN" | "ISLAND";
}

export const ORIGIN_HUB_PROFILES: Record<string, OriginHubProfile> = {
  Delhi: {
    city: "Delhi",
    lat: 28.6139,
    lng: 77.209,
    airport: { iata: "DEL", name: "Indira Gandhi International Airport" },
    rail: { code: "NDLS", stationName: "New Delhi Railway Station" },
    busStand: "ISBT Kashmere Gate",
  },
  Mumbai: {
    city: "Mumbai",
    lat: 19.076,
    lng: 72.8777,
    airport: { iata: "BOM", name: "Chhatrapati Shivaji Maharaj Intl Airport" },
    rail: { code: "CSMT", stationName: "Mumbai CSMT" },
    busStand: "Dadar East / Borivali Bus Terminal",
  },
  Bengaluru: {
    city: "Bengaluru",
    lat: 12.9716,
    lng: 77.5946,
    airport: { iata: "BLR", name: "Kempegowda International Airport" },
    rail: { code: "SBC", stationName: "KSR Bengaluru City Junction" },
    busStand: "Kempegowda Bus Station (Majestic)",
  },
  Chennai: {
    city: "Chennai",
    lat: 13.0827,
    lng: 80.2707,
    airport: { iata: "MAA", name: "Chennai International Airport" },
    rail: { code: "MAS", stationName: "Puratchi Thalaivar Dr. MGR Central" },
    busStand: "CMBT Koyambedu / Kilambakkam",
  },
  Kolkata: {
    city: "Kolkata",
    lat: 22.5726,
    lng: 88.3639,
    airport: { iata: "CCU", name: "Netaji Subhas Chandra Bose Intl Airport" },
    rail: { code: "HWH", stationName: "Howrah Junction" },
    busStand: "Esplanade Bus Terminus",
  },
  Hyderabad: {
    city: "Hyderabad",
    lat: 17.385,
    lng: 78.4867,
    airport: { iata: "HYD", name: "Rajiv Gandhi International Airport" },
    rail: { code: "SC", stationName: "Secunderabad Junction" },
    busStand: "MGBS Imlibun",
  },
  Guwahati: {
    city: "Guwahati",
    lat: 26.1445,
    lng: 91.7362,
    airport: { iata: "GAU", name: "Lokpriya Gopinath Bordoloi Intl Airport" },
    rail: { code: "GHY", stationName: "Guwahati Railway Station" },
    busStand: "ISBT Guwahati",
  },
  Kochi: {
    city: "Kochi",
    lat: 9.9312,
    lng: 76.2673,
    airport: { iata: "COK", name: "Cochin International Airport" },
    rail: { code: "ERS", stationName: "Ernakulam Junction" },
    busStand: "Vyttila Mobility Hub",
  },
  Ahmedabad: {
    city: "Ahmedabad",
    lat: 23.0225,
    lng: 72.5714,
    airport: { iata: "AMD", name: "Sardar Vallabhbhai Patel Intl Airport" },
    rail: { code: "ADI", stationName: "Ahmedabad Junction" },
    busStand: "Gita Mandir ST Terminus",
  },
  Jaipur: {
    city: "Jaipur",
    lat: 26.9124,
    lng: 75.7873,
    airport: { iata: "JAI", name: "Jaipur International Airport" },
    rail: { code: "JP", stationName: "Jaipur Junction" },
    busStand: "Sindhi Camp Bus Stand",
  },
  Chandigarh: {
    city: "Chandigarh",
    lat: 30.7333,
    lng: 76.7794,
    airport: { iata: "IXC", name: "Shaheed Bhagat Singh Intl Airport" },
    rail: { code: "CDG", stationName: "Chandigarh Junction" },
    busStand: "ISBT Sector 43 Chandigarh",
  },
  Bhopal: {
    city: "Bhopal",
    lat: 23.2599,
    lng: 77.4126,
    airport: { iata: "BHO", name: "Raja Bhoj Airport" },
    rail: { code: "BPL", stationName: "Bhopal Junction" },
    busStand: "Nadra / ISBT Bhopal",
  },
  Bhubaneswar: {
    city: "Bhubaneswar",
    lat: 20.2961,
    lng: 85.8245,
    airport: { iata: "BBI", name: "Biju Patnaik International Airport" },
    rail: { code: "BBS", stationName: "Bhubaneswar Railway Station" },
    busStand: "Baramunda ISBT",
  },
  Patna: {
    city: "Patna",
    lat: 25.5941,
    lng: 85.1376,
    airport: { iata: "PAT", name: "Jay Prakash Narayan Airport" },
    rail: { code: "PNBE", stationName: "Patna Junction" },
    busStand: "Patliputra ISBT",
  },
  Lucknow: {
    city: "Lucknow",
    lat: 26.8467,
    lng: 80.9462,
    airport: { iata: "LKO", name: "Chaudhary Charan Singh Intl Airport" },
    rail: { code: "LKO", stationName: "Lucknow Charbagh NR" },
    busStand: "Alambagh ISBT",
  },
  Varanasi: {
    city: "Varanasi",
    lat: 25.3176,
    lng: 82.9739,
    airport: { iata: "VNS", name: "Lal Bahadur Shastri Intl Airport" },
    rail: { code: "BSB", stationName: "Varanasi Junction" },
    busStand: "Chaudhary Charan Singh Bus Stand",
  },
  Srinagar: {
    city: "Srinagar",
    lat: 34.0837,
    lng: 74.7973,
    airport: { iata: "SXR", name: "Sheikh ul-Alam International Airport" },
    // Mainline broad-gauge cross-Banihal connectivity is gatewayed via Jammu/Katra;
    // local Kashmir corridor travel uses NH-44/road buses and taxis.
    rail: null,
    busStand: "TRC / Parimpora Bus Terminal Srinagar",
  },
  Leh: {
    city: "Leh",
    lat: 34.1526,
    lng: 77.5771,
    airport: { iata: "IXL", name: "Kushok Bakula Rimpochee Airport" },
    // Ladakh has no railway network.
    rail: null,
    busStand: "Leh Main Bus Stand",
  },
  Ranchi: {
    city: "Ranchi",
    lat: 23.3441,
    lng: 85.3096,
    airport: { iata: "IXR", name: "Birsa Munda Airport" },
    rail: { code: "RNC", stationName: "Ranchi Junction" },
    busStand: "Khadgarha Bus Stand",
  },
};

const TRUNK_SIX = [
  "Delhi",
  "Mumbai",
  "Bengaluru",
  "Chennai",
  "Kolkata",
  "Hyderabad",
] as const;
const METRO_SOUTH = ["Delhi", "Mumbai", "Bengaluru", "Chennai", "Hyderabad"] as const;

export const DESTINATION_TRANSPORT_PROFILES: Record<string, DestinationTransportProfile> =
  {
    // ===== CENTRAL =====
    khajuraho: {
      flightGateway: {
        city: "Khajuraho",
        iata: "HJR",
        airportName: "Khajuraho Airport",
        supportedOrigins: ["Delhi", "Varanasi"],
        onwardNote: null,
      },
      railGateway: {
        city: "Khajuraho",
        code: "KURJ",
        stationName: "Khajuraho Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Bhopal"],
      arrivalBusTerminal: "Khajuraho Bus Stand",
      terrain: "PLAINS",
    },
    bhopal: {
      flightGateway: {
        city: "Bhopal",
        iata: "BHO",
        airportName: "Raja Bhoj Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Hyderabad", "Ahmedabad"],
        onwardNote: null,
      },
      railGateway: {
        city: "Bhopal",
        code: "BPL",
        stationName: "Bhopal Junction",
        onwardNote: null,
      },
      busOriginCities: [],
      arrivalBusTerminal: "ISBT Bhopal",
      terrain: "PLAINS",
    },
    ujjain: {
      flightGateway: {
        city: "Indore",
        iata: "IDR",
        airportName: "Devi Ahilya Bai Holkar Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Hyderabad", "Ahmedabad"],
        onwardNote:
          "Gateway airport: Onward ~55 km highway transfer from Indore to Ujjain.",
      },
      railGateway: {
        city: "Ujjain",
        code: "UJN",
        stationName: "Ujjain Junction",
        onwardNote: null,
      },
      busOriginCities: ["Bhopal"],
      arrivalBusTerminal: "Nanakheda Bus Stand Ujjain",
      terrain: "PLAINS",
    },
    pachmarhi: {
      flightGateway: {
        city: "Bhopal",
        iata: "BHO",
        airportName: "Raja Bhoj Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~195 km road transfer from Bhopal to Pachmarhi.",
      },
      railGateway: {
        city: "Pipariya",
        code: "PPI",
        stationName: "Pipariya Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~52 km ghat road transfer from Pipariya to Pachmarhi.",
      },
      busOriginCities: ["Bhopal"],
      arrivalBusTerminal: "Pachmarhi Bus Stand",
      terrain: "GHATS",
    },
    kanha: {
      flightGateway: {
        city: "Jabalpur",
        iata: "JLR",
        airportName: "Jabalpur Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~160 km forest road transfer from Jabalpur to Kanha gates.",
      },
      railGateway: {
        city: "Jabalpur",
        code: "JBP",
        stationName: "Jabalpur Junction",
        onwardNote:
          "Gateway railhead: Onward ~165 km road transfer from Jabalpur to Kanha.",
      },
      busOriginCities: ["Bhopal"],
      arrivalBusTerminal: "Mandla / Khatia Bus Point",
      terrain: "PLAINS",
    },
    orchha: {
      flightGateway: {
        city: "Gwalior",
        iata: "GWL",
        airportName: "Rajmata Vijaya Raje Scindia Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~125 km road transfer from Gwalior to Orchha.",
      },
      railGateway: {
        city: "Jhansi",
        code: "VGLJ",
        stationName: "Virangana Lakshmibai Jhansi Jn",
        onwardNote:
          "Nearest railhead: Onward ~18 km auto/cab transfer from Jhansi to Orchha.",
      },
      busOriginCities: ["Bhopal", "Delhi"],
      arrivalBusTerminal: "Orchha Town Stand",
      terrain: "PLAINS",
    },
    "chitrakote-falls": {
      flightGateway: {
        city: "Jagdalpur",
        iata: "JGB",
        airportName: "Maa Danteswari Airport, Jagdalpur",
        supportedOrigins: ["Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~38 km road transfer from Jagdalpur to Chitrakote.",
      },
      railGateway: {
        city: "Jagdalpur",
        code: "JDB",
        stationName: "Jagdalpur Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~38 km local cab transfer to Chitrakote Falls.",
      },
      busOriginCities: ["Bhubaneswar"],
      arrivalBusTerminal: "Jagdalpur Bus Stand",
      terrain: "PLAINS",
    },
    mainpat: {
      flightGateway: {
        city: "Raipur",
        iata: "RPR",
        airportName: "Swami Vivekananda Airport, Raipur",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~380 km road transfer via Ambikapur to Mainpat.",
      },
      railGateway: {
        city: "Ambikapur",
        code: "ABKP",
        stationName: "Ambikapur Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~50 km plateau climb from Ambikapur to Mainpat.",
      },
      busOriginCities: ["Ranchi"],
      arrivalBusTerminal: "Ambikapur / Mainpat Stand",
      terrain: "GHATS",
    },

    // ===== EAST =====
    kolkata: {
      flightGateway: {
        city: "Kolkata",
        iata: "CCU",
        airportName: "Netaji Subhas Chandra Bose Intl Airport",
        supportedOrigins: [...TRUNK_SIX, "Guwahati", "Bhubaneswar", "Patna"],
        onwardNote: null,
      },
      railGateway: {
        city: "Kolkata",
        code: "HWH",
        stationName: "Howrah Junction",
        onwardNote: null,
      },
      busOriginCities: ["Bhubaneswar", "Ranchi"],
      arrivalBusTerminal: "Esplanade Bus Terminus",
      terrain: "PLAINS",
    },
    darjeeling: {
      flightGateway: {
        city: "Siliguri (Bagdogra)",
        iata: "IXB",
        airportName: "Bagdogra International Airport",
        supportedOrigins: ["Kolkata", "Delhi", "Mumbai", "Bengaluru", "Guwahati"],
        onwardNote:
          "Gateway airport: Onward ~70 km mountain road transfer from Bagdogra to Darjeeling.",
      },
      railGateway: {
        city: "Siliguri",
        code: "NJP",
        stationName: "New Jalpaiguri Junction",
        onwardNote:
          "Gateway railhead: Onward ~75 km hill cab or Darjeeling Himalayan Railway to Darjeeling.",
      },
      busOriginCities: ["Kolkata"],
      arrivalBusTerminal: "Siliguri Tenzing Norgay Terminus",
      terrain: "HIMALAYAN",
    },
    sundarbans: {
      flightGateway: {
        city: "Kolkata",
        iata: "CCU",
        airportName: "Netaji Subhas Chandra Bose Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Chennai", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~105 km road to Godkhali + boat transfer into Sundarbans.",
      },
      railGateway: {
        city: "Canning",
        code: "CG",
        stationName: "Canning Railway Station",
        onwardNote:
          "Suburban railhead from Sealdah: Onward road/boat transfer to Sundarbans jetties.",
        excludeOrigins: ["Kolkata"],
      },
      busOriginCities: ["Kolkata"],
      arrivalBusTerminal: "Godkhali / Sonakhali Jetty Stand",
      terrain: "PLAINS",
    },
    kalimpong: {
      flightGateway: {
        city: "Siliguri (Bagdogra)",
        iata: "IXB",
        airportName: "Bagdogra International Airport",
        supportedOrigins: ["Kolkata", "Delhi", "Bengaluru", "Guwahati"],
        onwardNote:
          "Gateway airport: Onward ~78 km Teesta valley road transfer from Bagdogra to Kalimpong.",
      },
      railGateway: {
        city: "Siliguri",
        code: "NJP",
        stationName: "New Jalpaiguri Junction",
        onwardNote:
          "Gateway railhead: Onward ~70 km mountain road transfer from NJP to Kalimpong.",
      },
      busOriginCities: ["Kolkata"],
      arrivalBusTerminal: "Kalimpong Motor Stand",
      terrain: "HIMALAYAN",
    },
    konark: {
      flightGateway: {
        city: "Bhubaneswar",
        iata: "BBI",
        airportName: "Biju Patnaik International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~65 km coastal road transfer from Bhubaneswar to Konark.",
      },
      railGateway: {
        city: "Puri",
        code: "PURI",
        stationName: "Puri Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~36 km Marine Drive road transfer from Puri to Konark.",
      },
      busOriginCities: ["Bhubaneswar", "Kolkata"],
      arrivalBusTerminal: "Konark Bus Stand",
      terrain: "PLAINS",
    },
    "chilika-lake": {
      flightGateway: {
        city: "Bhubaneswar",
        iata: "BBI",
        airportName: "Biju Patnaik International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~100 km NH-16 road transfer from Bhubaneswar to Barkul/Satapada.",
      },
      railGateway: {
        city: "Balugaon",
        code: "BALU",
        stationName: "Balugaon Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~10 km road transfer to Chilika Lake (Barkul Jetty).",
      },
      busOriginCities: ["Bhubaneswar"],
      arrivalBusTerminal: "Balugaon / Barkul Stand",
      terrain: "PLAINS",
    },
    "bodh-gaya": {
      flightGateway: {
        city: "Gaya",
        iata: "GAY",
        airportName: "Gaya Airport",
        supportedOrigins: ["Delhi", "Kolkata"],
        onwardNote: "Onward ~12 km local cab transfer from Gaya Airport to Bodh Gaya.",
      },
      railGateway: {
        city: "Gaya",
        code: "GAYA",
        stationName: "Gaya Junction",
        onwardNote:
          "Nearest railhead: Onward ~15 km transfer from Gaya Junction to Bodh Gaya.",
      },
      busOriginCities: ["Patna", "Varanasi"],
      arrivalBusTerminal: "Bodh Gaya Bus Stand",
      terrain: "PLAINS",
    },
    "nalanda-rajgir": {
      flightGateway: {
        city: "Patna",
        iata: "PAT",
        airportName: "Jay Prakash Narayan Airport, Patna",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~95 km road transfer from Patna to Nalanda & Rajgir.",
      },
      railGateway: {
        city: "Rajgir",
        code: "RGD",
        stationName: "Rajgir Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Patna"],
      arrivalBusTerminal: "Rajgir Bus Stand",
      terrain: "PLAINS",
    },
    ranchi: {
      flightGateway: {
        city: "Ranchi",
        iata: "IXR",
        airportName: "Birsa Munda Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote: null,
      },
      railGateway: {
        city: "Ranchi",
        code: "RNC",
        stationName: "Ranchi Junction",
        onwardNote: null,
      },
      busOriginCities: ["Patna", "Kolkata"],
      arrivalBusTerminal: "Khadgarha Bus Stand",
      terrain: "PLAINS",
    },
    netarhat: {
      flightGateway: {
        city: "Ranchi",
        iata: "IXR",
        airportName: "Birsa Munda Airport, Ranchi",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata"],
        onwardNote:
          "Gateway airport: Onward ~155 km plateau road transfer from Ranchi to Netarhat.",
      },
      railGateway: {
        city: "Tori",
        code: "TORI",
        stationName: "Tori Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~85 km forest climb via Latehar to Netarhat.",
      },
      busOriginCities: ["Ranchi"],
      arrivalBusTerminal: "Netarhat Hill Stand",
      terrain: "GHATS",
    },
    puri: {
      flightGateway: {
        city: "Bhubaneswar",
        iata: "BBI",
        airportName: "Biju Patnaik International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~60 km NH-316 transfer from Bhubaneswar to Puri.",
      },
      railGateway: {
        city: "Puri",
        code: "PURI",
        stationName: "Puri Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Bhubaneswar", "Kolkata"],
      arrivalBusTerminal: "Puri Malatipatpur ISBT",
      terrain: "PLAINS",
    },

    // ===== ISLANDS (Zero Rail, Zero Mainland Bus) =====
    "port-blair": {
      flightGateway: {
        city: "Sri Vijaya Puram (Port Blair)",
        iata: "IXZ",
        airportName: "Veer Savarkar International Airport",
        supportedOrigins: ["Chennai", "Kolkata", "Delhi", "Bengaluru", "Hyderabad"],
        onwardNote: null,
      },
      railGateway: null,
      busOriginCities: [],
      arrivalBusTerminal: "Airport Transfer Zone",
      terrain: "ISLAND",
    },
    "havelock-island": {
      flightGateway: {
        city: "Sri Vijaya Puram (Port Blair)",
        iata: "IXZ",
        airportName: "Veer Savarkar International Airport",
        supportedOrigins: ["Chennai", "Kolkata", "Delhi", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~1.5–2h catamaran/govt ferry from Port Blair Haddo Jetty to Swaraj Dweep.",
      },
      railGateway: null,
      busOriginCities: [],
      arrivalBusTerminal: "Swaraj Dweep Jetty",
      terrain: "ISLAND",
    },
    "neil-island": {
      flightGateway: {
        city: "Sri Vijaya Puram (Port Blair)",
        iata: "IXZ",
        airportName: "Veer Savarkar International Airport",
        supportedOrigins: ["Chennai", "Kolkata", "Delhi", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~1.5h inter-island ferry from Port Blair to Shaheed Dweep.",
      },
      railGateway: null,
      busOriginCities: [],
      arrivalBusTerminal: "Shaheed Dweep Jetty",
      terrain: "ISLAND",
    },
    "agatti-island": {
      flightGateway: {
        city: "Agatti Island",
        iata: "AGX",
        airportName: "Agatti Aerodrome",
        // Scheduled Lakshadweep air link operates exclusively via Kochi (COK).
        supportedOrigins: ["Kochi"],
        onwardNote:
          "Lakshadweep entry permit required alongside Kochi (COK) air connection.",
      },
      railGateway: null,
      busOriginCities: [],
      arrivalBusTerminal: "Agatti Jetty Transfer",
      terrain: "ISLAND",
    },

    // ===== NORTH =====
    srinagar: {
      flightGateway: {
        city: "Srinagar",
        iata: "SXR",
        airportName: "Sheikh ul-Alam International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Chandigarh", "Bengaluru", "Leh"],
        onwardNote: null,
      },
      railGateway: {
        city: "Jammu",
        code: "JAT",
        stationName: "Jammu Tawi Railway Station",
        onwardNote:
          "Mainline railhead: Onward ~250 km NH-44 highway transfer across Banihal to Srinagar.",
      },
      busOriginCities: [],
      arrivalBusTerminal: "TRC Bus Terminal Srinagar",
      terrain: "HIMALAYAN",
    },
    gulmarg: {
      flightGateway: {
        city: "Srinagar",
        iata: "SXR",
        airportName: "Sheikh ul-Alam International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Chandigarh", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~52 km Tangmarg hill drive from Srinagar Airport to Gulmarg.",
      },
      railGateway: {
        city: "Jammu",
        code: "JAT",
        stationName: "Jammu Tawi Railway Station",
        onwardNote:
          "Mainline railhead: Onward ~295 km NH-44 transfer via Srinagar to Gulmarg.",
      },
      // No rail from Srinagar; onward is road/bus only.
      busOriginCities: ["Srinagar"],
      arrivalBusTerminal: "Gulmarg / Tangmarg Stand",
      terrain: "HIMALAYAN",
    },
    pahalgam: {
      flightGateway: {
        city: "Srinagar",
        iata: "SXR",
        airportName: "Sheikh ul-Alam International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Chandigarh", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~90 km Lidder Valley road transfer from Srinagar to Pahalgam.",
      },
      railGateway: {
        city: "Jammu",
        code: "JAT",
        stationName: "Jammu Tawi Railway Station",
        onwardNote:
          "Mainline railhead: Onward ~245 km NH-44 transfer via Anantnag to Pahalgam.",
      },
      busOriginCities: ["Srinagar"],
      arrivalBusTerminal: "Pahalgam Nunwan Stand",
      terrain: "HIMALAYAN",
    },
    sonamarg: {
      flightGateway: {
        city: "Srinagar",
        iata: "SXR",
        airportName: "Sheikh ul-Alam International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Chandigarh"],
        onwardNote:
          "Gateway airport: Onward ~82 km Sindh Valley road transfer from Srinagar to Sonamarg.",
      },
      railGateway: {
        city: "Jammu",
        code: "JAT",
        stationName: "Jammu Tawi Railway Station",
        onwardNote:
          "Mainline railhead: Onward ~325 km road transfer via Srinagar to Sonamarg.",
      },
      // Note: Zero railway connects Srinagar to Sonamarg — overland road transfer ONLY!
      busOriginCities: ["Srinagar"],
      arrivalBusTerminal: "Sonamarg Taxi & Coach Stand",
      terrain: "HIMALAYAN",
    },
    leh: {
      flightGateway: {
        city: "Leh",
        iata: "IXL",
        airportName: "Kushok Bakula Rimpochee Airport",
        supportedOrigins: ["Delhi", "Srinagar", "Chandigarh", "Mumbai"],
        onwardNote: null,
      },
      // Ladakh UT has no railway network; reach Leh via Kushok Bakula Airport (IXL) or seasonal overland highways.
      railGateway: null,
      busOriginCities: ["Srinagar"],
      arrivalBusTerminal: "Leh Main Bus Stand",
      terrain: "HIMALAYAN",
    },
    "nubra-valley": {
      flightGateway: {
        city: "Leh",
        iata: "IXL",
        airportName: "Kushok Bakula Rimpochee Airport",
        supportedOrigins: ["Delhi", "Srinagar", "Chandigarh"],
        onwardNote:
          "Gateway airport: Onward ~125 km overland transfer from Leh across Khardung La Pass to Nubra Valley.",
      },
      // Zero railway in Ladakh; Leh -> Nubra has NO train route!
      railGateway: null,
      busOriginCities: ["Leh"],
      arrivalBusTerminal: "Diskit Bus Stand (Nubra)",
      terrain: "HIMALAYAN",
    },
    "pangong-tso": {
      flightGateway: {
        city: "Leh",
        iata: "IXL",
        airportName: "Kushok Bakula Rimpochee Airport",
        supportedOrigins: ["Delhi", "Srinagar", "Chandigarh"],
        onwardNote:
          "Gateway airport: Onward ~160 km high-altitude drive from Leh across Chang La Pass to Pangong Tso.",
      },
      // Zero railway in Ladakh; Leh -> Pangong has NO train route!
      railGateway: null,
      busOriginCities: ["Leh"],
      arrivalBusTerminal: "Spangmik / Lukung Point",
      terrain: "HIMALAYAN",
    },
    manali: {
      flightGateway: {
        city: "Chandigarh",
        iata: "IXC",
        airportName: "Shaheed Bhagat Singh Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~270 km four-lane & mountain road transfer from Chandigarh (or regional flights to Kullu Bhuntar KUU).",
      },
      railGateway: {
        city: "Chandigarh",
        code: "CDG",
        stationName: "Chandigarh Junction",
        onwardNote:
          "Gateway railhead: Onward ~270 km Volvo bus / cab transfer via Mandi to Manali.",
      },
      busOriginCities: ["Chandigarh", "Delhi"],
      arrivalBusTerminal: "Manali ISBT",
      terrain: "HIMALAYAN",
    },
    shimla: {
      flightGateway: {
        city: "Chandigarh",
        iata: "IXC",
        airportName: "Shaheed Bhagat Singh Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~115 km Himalayan expressway drive from Chandigarh to Shimla.",
      },
      railGateway: {
        city: "Kalka",
        code: "KLK",
        stationName: "Kalka Railway Station",
        onwardNote:
          "Broad-gauge railhead: Onward UNESCO Kalka–Shimla heritage narrow-gauge train (96 km) or hill road.",
        excludeOrigins: ["Chandigarh"],
      },
      busOriginCities: ["Chandigarh", "Delhi"],
      arrivalBusTerminal: "Tutikandi ISBT Shimla",
      terrain: "HIMALAYAN",
    },
    dharamshala: {
      flightGateway: {
        city: "Dharamshala (Kangra)",
        iata: "DHM",
        airportName: "Kangra Airport, Gaggal",
        supportedOrigins: ["Delhi", "Chandigarh"],
        onwardNote:
          "Onward ~15 km drive from Gaggal Airport to McLeod Ganj / Dharamshala.",
      },
      railGateway: {
        city: "Pathankot",
        code: "PTKC",
        stationName: "Pathankot Cantt Railway Station",
        onwardNote:
          "Broad-gauge railhead: Onward ~85 km hill road transfer from Pathankot Cantt to Dharamshala.",
      },
      busOriginCities: ["Chandigarh", "Delhi"],
      arrivalBusTerminal: "Dharamshala ISBT",
      terrain: "HIMALAYAN",
    },
    "spiti-valley": {
      flightGateway: {
        city: "Chandigarh",
        iata: "IXC",
        airportName: "Shaheed Bhagat Singh Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai"],
        onwardNote:
          "Gateway airport: Onward ~415 km two-stage Himalayan drive via Shimla/Kinnaur or Manali/Atal Tunnel to Kaza.",
      },
      railGateway: {
        city: "Chandigarh",
        code: "CDG",
        stationName: "Chandigarh Junction",
        onwardNote:
          "Gateway railhead: Onward ~415 km HRTC bus / mountain road transfer to Spiti (Kaza).",
      },
      busOriginCities: ["Chandigarh"],
      arrivalBusTerminal: "Kaza Bus Stand (Spiti)",
      terrain: "HIMALAYAN",
    },
    rishikesh: {
      flightGateway: {
        city: "Dehradun",
        iata: "DED",
        airportName: "Jolly Grant Airport, Dehradun",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~22 km road transfer from Jolly Grant Airport to Rishikesh.",
      },
      railGateway: {
        city: "Rishikesh",
        code: "RKSH",
        stationName: "Yog Nagari Rishikesh",
        onwardNote: null,
      },
      busOriginCities: ["Delhi", "Chandigarh"],
      arrivalBusTerminal: "Rishikesh ISBT",
      terrain: "PLAINS",
    },
    nainital: {
      flightGateway: {
        city: "Pantnagar",
        iata: "PGH",
        airportName: "Pantnagar Airport",
        supportedOrigins: ["Delhi"],
        onwardNote:
          "Gateway airport: Onward ~70 km hill road climb from Pantnagar to Nainital.",
      },
      railGateway: {
        city: "Kathgodam",
        code: "KGM",
        stationName: "Kathgodam Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~35 km uphill cab/bus transfer from Kathgodam to Nainital.",
      },
      busOriginCities: ["Delhi", "Lucknow"],
      arrivalBusTerminal: "Tallital Bus Stand Nainital",
      terrain: "HIMALAYAN",
    },
    mussoorie: {
      flightGateway: {
        city: "Dehradun",
        iata: "DED",
        airportName: "Jolly Grant Airport, Dehradun",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~58 km hill drive via Dehradun to Mussoorie.",
      },
      railGateway: {
        city: "Dehradun",
        code: "DDN",
        stationName: "Dehradun Terminal",
        onwardNote:
          "Nearest railhead: Onward ~35 km uphill road transfer from Dehradun to Mussoorie.",
      },
      busOriginCities: ["Delhi", "Chandigarh"],
      arrivalBusTerminal: "Library / Picture Palace Stand",
      terrain: "HIMALAYAN",
    },
    auli: {
      flightGateway: {
        city: "Dehradun",
        iata: "DED",
        airportName: "Jolly Grant Airport, Dehradun",
        supportedOrigins: ["Delhi", "Mumbai"],
        onwardNote:
          "Gateway airport: Onward ~270 km Alaknanda valley mountain drive via Rishikesh to Joshimath/Auli.",
      },
      railGateway: {
        city: "Rishikesh",
        code: "RKSH",
        stationName: "Yog Nagari Rishikesh",
        onwardNote:
          "Nearest railhead: Onward ~255 km Garhwal highway transfer to Joshimath + ropeway to Auli.",
      },
      busOriginCities: ["Delhi"],
      arrivalBusTerminal: "Joshimath Bus Stand",
      terrain: "HIMALAYAN",
    },
    "jim-corbett": {
      flightGateway: {
        city: "Pantnagar",
        iata: "PGH",
        airportName: "Pantnagar Airport",
        supportedOrigins: ["Delhi"],
        onwardNote:
          "Gateway airport: Onward ~85 km road transfer from Pantnagar to Ramnagar / Corbett gates.",
      },
      railGateway: {
        city: "Ramnagar",
        code: "RMR",
        stationName: "Ramnagar Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~12 km safari cab transfer to Jim Corbett gates.",
      },
      busOriginCities: ["Delhi", "Lucknow"],
      arrivalBusTerminal: "Ramnagar Bus Stand",
      terrain: "PLAINS",
    },
    amritsar: {
      flightGateway: {
        city: "Amritsar",
        iata: "ATQ",
        airportName: "Sri Guru Ram Dass Jee Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Srinagar"],
        onwardNote: null,
      },
      railGateway: {
        city: "Amritsar",
        code: "ASR",
        stationName: "Amritsar Junction",
        onwardNote: null,
      },
      busOriginCities: ["Chandigarh", "Delhi"],
      arrivalBusTerminal: "Amritsar ISBT",
      terrain: "PLAINS",
    },
    kurukshetra: {
      flightGateway: {
        city: "Chandigarh",
        iata: "IXC",
        airportName: "Shaheed Bhagat Singh Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~90 km NH-44 expressway transfer from Chandigarh to Kurukshetra.",
      },
      railGateway: {
        city: "Kurukshetra",
        code: "KKDE",
        stationName: "Kurukshetra Junction",
        onwardNote: null,
      },
      busOriginCities: ["Delhi", "Chandigarh"],
      arrivalBusTerminal: "Kurukshetra New Bus Stand",
      terrain: "PLAINS",
    },
    chandigarh: {
      flightGateway: {
        city: "Chandigarh",
        iata: "IXC",
        airportName: "Shaheed Bhagat Singh Intl Airport",
        supportedOrigins: [
          "Delhi",
          "Mumbai",
          "Bengaluru",
          "Hyderabad",
          "Srinagar",
          "Leh",
        ],
        onwardNote: null,
      },
      railGateway: {
        city: "Chandigarh",
        code: "CDG",
        stationName: "Chandigarh Junction",
        onwardNote: null,
      },
      busOriginCities: ["Delhi", "Jaipur"],
      arrivalBusTerminal: "ISBT Sector 43 Chandigarh",
      terrain: "PLAINS",
    },
    "new-delhi": {
      flightGateway: {
        city: "Delhi",
        iata: "DEL",
        airportName: "Indira Gandhi International Airport",
        supportedOrigins: [
          "Mumbai",
          "Bengaluru",
          "Chennai",
          "Kolkata",
          "Hyderabad",
          "Kochi",
          "Jaipur",
          "Leh",
          "Srinagar",
          "Guwahati",
        ],
        onwardNote: null,
      },
      railGateway: {
        city: "Delhi",
        code: "NDLS",
        stationName: "New Delhi Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Jaipur", "Chandigarh", "Lucknow"],
      arrivalBusTerminal: "ISBT Kashmere Gate",
      terrain: "PLAINS",
    },
    agra: {
      flightGateway: {
        city: "Delhi",
        iata: "DEL",
        airportName: "Indira Gandhi International Airport",
        supportedOrigins: ["Mumbai", "Bengaluru", "Chennai", "Kolkata", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~210 km Yamuna Expressway drive/rail from Delhi to Agra.",
      },
      railGateway: {
        city: "Agra",
        code: "AGC",
        stationName: "Agra Cantt Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Delhi", "Jaipur", "Lucknow"],
      arrivalBusTerminal: "Idgah ISBT Agra",
      terrain: "PLAINS",
    },
    varanasi: {
      flightGateway: {
        city: "Varanasi",
        iata: "VNS",
        airportName: "Lal Bahadur Shastri Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote: null,
      },
      railGateway: {
        city: "Varanasi",
        code: "BSB",
        stationName: "Varanasi Junction",
        onwardNote: null,
      },
      busOriginCities: ["Lucknow", "Patna"],
      arrivalBusTerminal: "Varanasi Cantt Bus Stand",
      terrain: "PLAINS",
    },
    lucknow: {
      flightGateway: {
        city: "Lucknow",
        iata: "LKO",
        airportName: "Chaudhary Charan Singh Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote: null,
      },
      railGateway: {
        city: "Lucknow",
        code: "LKO",
        stationName: "Lucknow Charbagh NR",
        onwardNote: null,
      },
      busOriginCities: ["Delhi", "Varanasi"],
      arrivalBusTerminal: "Alambagh ISBT",
      terrain: "PLAINS",
    },

    // ===== NORTHEAST =====
    gangtok: {
      flightGateway: {
        city: "Siliguri (Bagdogra)",
        iata: "IXB",
        airportName: "Bagdogra International Airport",
        supportedOrigins: ["Kolkata", "Delhi", "Bengaluru", "Guwahati"],
        onwardNote:
          "Gateway airport: Onward ~125 km Teesta NH-10 road transfer from Bagdogra to Gangtok.",
      },
      railGateway: {
        city: "Siliguri",
        code: "NJP",
        stationName: "New Jalpaiguri Junction",
        onwardNote:
          "Nearest railhead: Onward ~120 km Sikkim road transfer from New Jalpaiguri to Gangtok.",
      },
      busOriginCities: ["Kolkata"],
      arrivalBusTerminal: "SNT Bus Terminus Gangtok",
      terrain: "HIMALAYAN",
    },
    pelling: {
      flightGateway: {
        city: "Siliguri (Bagdogra)",
        iata: "IXB",
        airportName: "Bagdogra International Airport",
        supportedOrigins: ["Kolkata", "Delhi", "Bengaluru", "Guwahati"],
        onwardNote:
          "Gateway airport: Onward ~140 km West Sikkim mountain road transfer from Bagdogra to Pelling.",
      },
      railGateway: {
        city: "Siliguri",
        code: "NJP",
        stationName: "New Jalpaiguri Junction",
        onwardNote:
          "Nearest railhead: Onward ~135 km mountain cab/shared jeep transfer from NJP to Pelling.",
      },
      busOriginCities: [],
      arrivalBusTerminal: "Pelling Upper Stand",
      terrain: "HIMALAYAN",
    },
    kaziranga: {
      flightGateway: {
        city: "Guwahati",
        iata: "GAU",
        airportName: "Lokpriya Gopinath Bordoloi Intl Airport",
        supportedOrigins: ["Delhi", "Kolkata", "Mumbai", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~215 km NH-715 highway transfer from Guwahati (or Jorhat JRH ~95 km) to Kohora.",
      },
      railGateway: {
        city: "Furkating",
        code: "FKG",
        stationName: "Furkating Junction",
        onwardNote:
          "Nearest railhead: Onward ~75 km road transfer from Furkating to Kaziranga National Park.",
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Kohora Chariali Bus Point",
      terrain: "PLAINS",
    },
    majuli: {
      flightGateway: {
        city: "Jorhat",
        iata: "JRH",
        airportName: "Jorhat Airport",
        supportedOrigins: ["Kolkata", "Guwahati"],
        onwardNote:
          "Gateway airport: Onward road to Neemati Ghat + Brahmaputra river ferry (~1.5h) to Majuli Island.",
      },
      railGateway: {
        city: "Jorhat",
        code: "JTTN",
        stationName: "Jorhat Town Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~14 km to Neemati Ghat + ferry crossing to Majuli.",
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Kamalabari / Garamur Stand",
      terrain: "PLAINS",
    },
    shillong: {
      flightGateway: {
        city: "Guwahati",
        iata: "GAU",
        airportName: "Lokpriya Gopinath Bordoloi Intl Airport",
        supportedOrigins: ["Delhi", "Kolkata", "Mumbai", "Bengaluru"],
        onwardNote:
          "Primary gateway airport: Onward ~120 km NH-6 hill expressway transfer from Guwahati Airport to Shillong.",
      },
      railGateway: {
        city: "Guwahati",
        code: "GHY",
        stationName: "Guwahati Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~100 km shared cab or MTC bus transfer from Guwahati to Shillong.",
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Police Bazar / ISBT Mawiong",
      terrain: "HIMALAYAN",
    },
    cherrapunji: {
      flightGateway: {
        city: "Guwahati",
        iata: "GAU",
        airportName: "Lokpriya Gopinath Bordoloi Intl Airport",
        supportedOrigins: ["Delhi", "Kolkata", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~170 km East Khasi Hills transfer via Shillong to Sohra.",
      },
      railGateway: {
        city: "Guwahati",
        code: "GHY",
        stationName: "Guwahati Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~150 km road transfer via Shillong to Cherrapunji (Sohra).",
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Sohra Market Stand",
      terrain: "HIMALAYAN",
    },
    tawang: {
      flightGateway: {
        city: "Guwahati",
        iata: "GAU",
        airportName: "Lokpriya Gopinath Bordoloi Intl Airport",
        supportedOrigins: ["Delhi", "Kolkata", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~445 km scenic Balipara–Bomdila–Sela Tunnel mountain transfer to Tawang.",
      },
      railGateway: {
        city: "Rangapara North",
        code: "RPAN",
        stationName: "Rangapara North Junction",
        onwardNote:
          "Nearest railhead: Onward ~315 km mountain road ascent via Bomdila & Sela to Tawang.",
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Tawang ASTC Stand",
      terrain: "HIMALAYAN",
    },
    "ziro-valley": {
      flightGateway: {
        city: "Itanagar (Hollongi)",
        iata: "HGI",
        airportName: "Donyi Polo Airport, Itanagar",
        supportedOrigins: ["Delhi", "Kolkata", "Guwahati"],
        onwardNote:
          "Gateway airport: Onward ~135 km hill drive from Donyi Polo Airport to Hapoli/Ziro.",
      },
      railGateway: {
        city: "Naharlagun",
        code: "NHLN",
        stationName: "Naharlagun Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~100 km mountain road transfer from Naharlagun to Ziro.",
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Hapoli (Ziro) Sumo Stand",
      terrain: "HIMALAYAN",
    },
    kohima: {
      flightGateway: {
        city: "Dimapur",
        iata: "DMU",
        airportName: "Dimapur Airport",
        supportedOrigins: ["Delhi", "Kolkata", "Guwahati"],
        onwardNote:
          "Gateway airport: Onward ~72 km NH-29 climb from Dimapur Airport to Kohima.",
      },
      railGateway: {
        city: "Dimapur",
        code: "DMV",
        stationName: "Dimapur Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~70 km cab/NST bus climb from Dimapur to Kohima.",
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Kohima NST ISBT",
      terrain: "HIMALAYAN",
    },
    "loktak-lake": {
      flightGateway: {
        city: "Imphal",
        iata: "IMF",
        airportName: "Bir Tikendrajit International Airport",
        supportedOrigins: ["Delhi", "Kolkata", "Guwahati", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~42 km highway transfer from Imphal Airport to Moirang / Loktak Lake.",
      },
      railGateway: null,
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Imphal / Moirang Stand",
      terrain: "HIMALAYAN",
    },
    agartala: {
      flightGateway: {
        city: "Agartala",
        iata: "IXA",
        airportName: "Maharaja Bir Bikram Airport",
        supportedOrigins: ["Kolkata", "Delhi", "Guwahati", "Bengaluru"],
        onwardNote: null,
      },
      railGateway: {
        city: "Agartala",
        code: "AGTL",
        stationName: "Agartala Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Nagerjala ISBT Agartala",
      terrain: "PLAINS",
    },
    aizawl: {
      flightGateway: {
        city: "Aizawl",
        iata: "AJL",
        airportName: "Lengpui Airport",
        supportedOrigins: ["Kolkata", "Delhi", "Guwahati"],
        onwardNote:
          "Onward ~32 km hill road transfer from Lengpui Airport to Aizawl city.",
      },
      railGateway: {
        city: "Silchar",
        code: "SCL",
        stationName: "Silchar Railway Station",
        onwardNote:
          "Major regional railhead: Onward ~165 km NH-306 hill transfer from Silchar to Aizawl.",
      },
      busOriginCities: ["Guwahati"],
      arrivalBusTerminal: "Aizawl Zarkawt / Thuampui Stand",
      terrain: "HIMALAYAN",
    },

    // ===== SOUTH =====
    munnar: {
      flightGateway: {
        city: "Kochi",
        iata: "COK",
        airportName: "Cochin International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Chennai", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~110 km Western Ghats hill road transfer from Kochi Airport to Munnar.",
      },
      railGateway: {
        city: "Aluva / Ernakulam",
        code: "AWY",
        stationName: "Aluva Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~110 km KSRTC/cab mountain transfer from Aluva/Ernakulam to Munnar.",
        excludeOrigins: ["Kochi"],
      },
      // Kochi -> Munnar is hill road ONLY (~130 km), zero train!
      busOriginCities: ["Kochi", "Bengaluru"],
      arrivalBusTerminal: "Munnar KSRTC Bus Stand",
      terrain: "GHATS",
    },
    alleppey: {
      flightGateway: {
        city: "Kochi",
        iata: "COK",
        airportName: "Cochin International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Chennai", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~85 km NH-66 coastal drive from Kochi Airport to Alappuzha.",
      },
      railGateway: {
        city: "Alappuzha",
        code: "ALLP",
        stationName: "Alappuzha Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Kochi", "Bengaluru", "Chennai"],
      arrivalBusTerminal: "Alappuzha KSRTC Stand",
      terrain: "PLAINS",
    },
    kochi: {
      flightGateway: {
        city: "Kochi",
        iata: "COK",
        airportName: "Cochin International Airport",
        supportedOrigins: [...METRO_SOUTH, "Kolkata", "Ahmedabad"],
        onwardNote: null,
      },
      railGateway: {
        city: "Kochi",
        code: "ERS",
        stationName: "Ernakulam Junction",
        onwardNote: null,
      },
      busOriginCities: ["Bengaluru", "Chennai"],
      arrivalBusTerminal: "Vyttila Mobility Hub",
      terrain: "PLAINS",
    },
    wayanad: {
      flightGateway: {
        city: "Kozhikode",
        iata: "CCJ",
        airportName: "Calicut International Airport",
        supportedOrigins: ["Mumbai", "Bengaluru", "Chennai", "Hyderabad", "Delhi"],
        onwardNote:
          "Gateway airport: Onward ~95 km Thamarassery ghat road climb from Kozhikode to Kalpetta/Wayanad.",
      },
      railGateway: {
        city: "Kozhikode",
        code: "CLT",
        stationName: "Kozhikode Main",
        onwardNote:
          "Nearest railhead: Onward ~75 km ghat road climb from Kozhikode to Wayanad.",
      },
      busOriginCities: ["Bengaluru", "Kochi"],
      arrivalBusTerminal: "Kalpetta KSRTC Depot",
      terrain: "GHATS",
    },
    thekkady: {
      flightGateway: {
        city: "Madurai",
        iata: "IXM",
        airportName: "Madurai Airport",
        supportedOrigins: ["Chennai", "Bengaluru", "Mumbai", "Delhi"],
        onwardNote:
          "Gateway airport: Onward ~140 km road transfer from Madurai (or ~160 km from Kochi COK) to Kumily/Thekkady.",
      },
      railGateway: {
        city: "Kottayam",
        code: "KTYM",
        stationName: "Kottayam Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~110 km Cardamom Hills road transfer from Kottayam to Thekkady.",
      },
      busOriginCities: ["Kochi", "Bengaluru"],
      arrivalBusTerminal: "Kumily (Thekkady) Bus Stand",
      terrain: "GHATS",
    },
    varkala: {
      flightGateway: {
        city: "Thiruvananthapuram",
        iata: "TRV",
        airportName: "Thiruvananthapuram Intl Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Chennai", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~45 km coastal drive from Trivandrum Airport to Varkala Cliff.",
      },
      railGateway: {
        city: "Varkala",
        code: "VAK",
        stationName: "Varkala Sivagiri Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Kochi"],
      arrivalBusTerminal: "Varkala Maidan Stand",
      terrain: "PLAINS",
    },
    hampi: {
      flightGateway: {
        city: "Hubballi",
        iata: "HBX",
        airportName: "Hubballi Airport",
        supportedOrigins: ["Bengaluru", "Mumbai", "Hyderabad", "Delhi"],
        onwardNote:
          "Gateway airport: Onward ~165 km NH-67 road transfer from Hubballi to Hampi.",
      },
      railGateway: {
        city: "Hosapete",
        code: "HPT",
        stationName: "Hosapete Junction",
        onwardNote:
          "Nearest railhead: Onward ~13 km auto/local cab transfer from Hosapete to Hampi Bazaar.",
      },
      busOriginCities: ["Bengaluru", "Hyderabad"],
      arrivalBusTerminal: "Hosapete / Hampi Stand",
      terrain: "PLAINS",
    },
    coorg: {
      flightGateway: {
        city: "Mangaluru",
        iata: "IXE",
        airportName: "Mangaluru International Airport",
        supportedOrigins: ["Mumbai", "Delhi", "Hyderabad", "Chennai"],
        onwardNote:
          "Gateway airport: Onward ~145 km Western Ghats drive from Mangaluru Airport (or ~260 km from Bengaluru BLR) to Madikeri.",
      },
      railGateway: {
        city: "Mysuru",
        code: "MYS",
        stationName: "Mysuru Junction",
        onwardNote:
          "Nearest major railhead: Onward ~120 km road transfer from Mysuru to Madikeri (Coorg).",
      },
      // Bengaluru -> Coorg uses direct KSRTC road coaches (or Mysuru train gateway for outside states).
      busOriginCities: ["Bengaluru", "Kochi"],
      arrivalBusTerminal: "Madikeri KSRTC Bus Stand",
      terrain: "GHATS",
    },
    bengaluru: {
      flightGateway: {
        city: "Bengaluru",
        iata: "BLR",
        airportName: "Kempegowda International Airport",
        supportedOrigins: [
          "Delhi",
          "Mumbai",
          "Chennai",
          "Kolkata",
          "Hyderabad",
          "Kochi",
          "Jaipur",
          "Ahmedabad",
        ],
        onwardNote: null,
      },
      railGateway: {
        city: "Bengaluru",
        code: "SBC",
        stationName: "KSR Bengaluru City Junction",
        onwardNote: null,
      },
      busOriginCities: ["Chennai", "Hyderabad", "Kochi"],
      arrivalBusTerminal: "Kempegowda Bus Station (Majestic)",
      terrain: "PLAINS",
    },
    mysuru: {
      flightGateway: {
        city: "Bengaluru",
        iata: "BLR",
        airportName: "Kempegowda International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Chennai", "Kolkata", "Hyderabad"],
        onwardNote:
          "Primary gateway airport: Onward ~170 km Bengaluru–Mysuru Expressway / Vande Bharat rail transfer to Mysuru.",
      },
      railGateway: {
        city: "Mysuru",
        code: "MYS",
        stationName: "Mysuru Junction",
        onwardNote: null,
      },
      busOriginCities: ["Bengaluru", "Kochi", "Chennai"],
      arrivalBusTerminal: "Mysuru Suburban KSRTC Terminus",
      terrain: "PLAINS",
    },
    gokarna: {
      flightGateway: {
        city: "Dabolim (Goa)",
        iata: "GOI",
        airportName: "Goa International Airport, Dabolim",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~140 km NH-66 coastal road transfer from Goa Airport to Gokarna.",
      },
      railGateway: {
        city: "Gokarna Road",
        code: "GOK",
        stationName: "Gokarna Road (Konkan Railway)",
        onwardNote:
          "Onward ~10 km local cab transfer from Gokarna Road Station to Gokarna beaches.",
      },
      busOriginCities: ["Bengaluru", "Mumbai"],
      arrivalBusTerminal: "Gokarna KSRTC Bus Stand",
      terrain: "GHATS",
    },
    chikmagalur: {
      flightGateway: {
        city: "Mangaluru",
        iata: "IXE",
        airportName: "Mangaluru International Airport",
        supportedOrigins: ["Mumbai", "Delhi", "Hyderabad", "Chennai"],
        onwardNote:
          "Gateway airport: Onward ~155 km Western Ghats drive from Mangaluru to Chikmagalur.",
      },
      railGateway: {
        city: "Kadur",
        code: "DRU",
        stationName: "Kadur Junction",
        onwardNote:
          "Major mainline railhead: Onward ~40 km road transfer from Kadur Junction to Chikmagalur.",
      },
      busOriginCities: ["Bengaluru"],
      arrivalBusTerminal: "Chikmagalur KSRTC Stand",
      terrain: "GHATS",
    },
    chennai: {
      flightGateway: {
        city: "Chennai",
        iata: "MAA",
        airportName: "Chennai International Airport",
        supportedOrigins: [
          "Delhi",
          "Mumbai",
          "Bengaluru",
          "Kolkata",
          "Hyderabad",
          "Kochi",
        ],
        onwardNote: null,
      },
      railGateway: {
        city: "Chennai",
        code: "MAS",
        stationName: "Puratchi Thalaivar Dr. MGR Central",
        onwardNote: null,
      },
      busOriginCities: ["Bengaluru", "Hyderabad"],
      arrivalBusTerminal: "CMBT Koyambedu",
      terrain: "PLAINS",
    },
    ooty: {
      flightGateway: {
        city: "Coimbatore",
        iata: "CJB",
        airportName: "Coimbatore International Airport",
        supportedOrigins: ["Chennai", "Bengaluru", "Mumbai", "Delhi", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~88 km Nilgiri ghat climb from Coimbatore to Ooty.",
      },
      railGateway: {
        city: "Mettupalayam",
        code: "MTP",
        stationName: "Mettupalayam Railway Station",
        onwardNote:
          "Broad-gauge railhead: Connects directly to Nilgiri Mountain Railway (UAM) or ~52 km hill drive to Ooty.",
      },
      busOriginCities: ["Bengaluru", "Chennai"],
      arrivalBusTerminal: "Ooty Central Bus Stand",
      terrain: "GHATS",
    },
    kodaikanal: {
      flightGateway: {
        city: "Madurai",
        iata: "IXM",
        airportName: "Madurai Airport",
        supportedOrigins: ["Chennai", "Bengaluru", "Mumbai", "Delhi"],
        onwardNote:
          "Gateway airport: Onward ~135 km Palani Hills road climb from Madurai to Kodaikanal.",
      },
      railGateway: {
        city: "Kodai Road",
        code: "KQN",
        stationName: "Kodaikanal Road Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~80 km ghat road transfer from Kodai Road to Kodaikanal.",
      },
      busOriginCities: ["Bengaluru", "Chennai"],
      arrivalBusTerminal: "Kodaikanal Central Bus Stand",
      terrain: "GHATS",
    },
    madurai: {
      flightGateway: {
        city: "Madurai",
        iata: "IXM",
        airportName: "Madurai Airport",
        supportedOrigins: ["Chennai", "Bengaluru", "Mumbai", "Delhi", "Hyderabad"],
        onwardNote: null,
      },
      railGateway: {
        city: "Madurai",
        code: "MDU",
        stationName: "Madurai Junction",
        onwardNote: null,
      },
      busOriginCities: ["Chennai", "Bengaluru", "Kochi"],
      arrivalBusTerminal: "Mattuthavani (MGR) Bus Terminus",
      terrain: "PLAINS",
    },
    mahabalipuram: {
      flightGateway: {
        city: "Chennai",
        iata: "MAA",
        airportName: "Chennai International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~55 km East Coast Road (ECR) drive from Chennai Airport to Mahabalipuram.",
      },
      railGateway: {
        city: "Chengalpattu",
        code: "CGL",
        stationName: "Chengalpattu Junction",
        onwardNote:
          "Nearest railhead: Onward ~30 km local transfer from Chengalpattu (or Chennai MAS ~58 km) to Mahabalipuram.",
      },
      busOriginCities: ["Chennai", "Bengaluru"],
      arrivalBusTerminal: "Mamallapuram Bus Stand",
      terrain: "PLAINS",
    },
    puducherry: {
      flightGateway: {
        city: "Chennai",
        iata: "MAA",
        airportName: "Chennai International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Kolkata", "Hyderabad"],
        onwardNote:
          "Primary gateway airport: Onward ~150 km East Coast Road drive from Chennai Airport to Puducherry.",
      },
      railGateway: {
        city: "Puducherry",
        code: "PDY",
        stationName: "Puducherry Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Chennai", "Bengaluru"],
      arrivalBusTerminal: "Puducherry New Bus Stand",
      terrain: "PLAINS",
    },
    visakhapatnam: {
      flightGateway: {
        city: "Visakhapatnam",
        iata: "VTZ",
        airportName: "Visakhapatnam International Airport",
        supportedOrigins: [
          "Hyderabad",
          "Bengaluru",
          "Chennai",
          "Delhi",
          "Mumbai",
          "Kolkata",
        ],
        onwardNote: null,
      },
      railGateway: {
        city: "Visakhapatnam",
        code: "VSKP",
        stationName: "Visakhapatnam Junction",
        onwardNote: null,
      },
      busOriginCities: ["Hyderabad", "Bhubaneswar"],
      arrivalBusTerminal: "Dwaraka Bus Station (RTC Complex)",
      terrain: "PLAINS",
    },
    "araku-valley": {
      flightGateway: {
        city: "Visakhapatnam",
        iata: "VTZ",
        airportName: "Visakhapatnam International Airport",
        supportedOrigins: ["Hyderabad", "Bengaluru", "Chennai", "Delhi", "Kolkata"],
        onwardNote:
          "Gateway airport: Onward ~115 km Eastern Ghats climb (or scenic Vistadome rail) from Visakhapatnam to Araku.",
      },
      railGateway: {
        city: "Araku",
        code: "ARK",
        stationName: "Araku Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Hyderabad"],
      arrivalBusTerminal: "Araku Tribal Stand",
      terrain: "GHATS",
    },
    hyderabad: {
      flightGateway: {
        city: "Hyderabad",
        iata: "HYD",
        airportName: "Rajiv Gandhi International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Chennai", "Kolkata"],
        onwardNote: null,
      },
      railGateway: {
        city: "Hyderabad",
        code: "SC",
        stationName: "Secunderabad Junction",
        onwardNote: null,
      },
      busOriginCities: ["Bengaluru", "Chennai"],
      arrivalBusTerminal: "MGBS Imlibun",
      terrain: "PLAINS",
    },
    warangal: {
      flightGateway: {
        city: "Hyderabad",
        iata: "HYD",
        airportName: "Rajiv Gandhi International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Chennai", "Kolkata"],
        onwardNote:
          "Gateway airport: Onward ~165 km NH-163 expressway transfer from Hyderabad Airport to Warangal.",
      },
      railGateway: {
        city: "Warangal",
        code: "WL",
        stationName: "Warangal / Kazipet Junction",
        onwardNote: null,
      },
      busOriginCities: ["Hyderabad"],
      arrivalBusTerminal: "Hanamkonda Bus Stand",
      terrain: "PLAINS",
    },

    // ===== WEST =====
    jaipur: {
      flightGateway: {
        city: "Jaipur",
        iata: "JAI",
        airportName: "Jaipur International Airport",
        supportedOrigins: [
          "Delhi",
          "Mumbai",
          "Bengaluru",
          "Hyderabad",
          "Kolkata",
          "Ahmedabad",
        ],
        onwardNote: null,
      },
      railGateway: {
        city: "Jaipur",
        code: "JP",
        stationName: "Jaipur Junction",
        onwardNote: null,
      },
      busOriginCities: ["Delhi", "Ahmedabad"],
      arrivalBusTerminal: "Sindhi Camp Bus Stand",
      terrain: "PLAINS",
    },
    udaipur: {
      flightGateway: {
        city: "Udaipur",
        iata: "UDR",
        airportName: "Maharana Pratap Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Hyderabad", "Jaipur"],
        onwardNote: null,
      },
      railGateway: {
        city: "Udaipur",
        code: "UDZ",
        stationName: "Udaipur City Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Ahmedabad", "Jaipur"],
      arrivalBusTerminal: "Udaipole RSRTC Stand",
      terrain: "PLAINS",
    },
    jodhpur: {
      flightGateway: {
        city: "Jodhpur",
        iata: "JDH",
        airportName: "Jodhpur Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Ahmedabad", "Jaipur"],
        onwardNote: null,
      },
      railGateway: {
        city: "Jodhpur",
        code: "JU",
        stationName: "Jodhpur Junction",
        onwardNote: null,
      },
      busOriginCities: ["Jaipur", "Ahmedabad"],
      arrivalBusTerminal: "Paota Bus Stand Jodhpur",
      terrain: "PLAINS",
    },
    jaisalmer: {
      flightGateway: {
        city: "Jaisalmer",
        iata: "JSA",
        airportName: "Jaisalmer Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Jaipur"],
        onwardNote:
          "Seasonal winter flight operations (Oct–Mar); onward ~14 km transfer to Jaisalmer Fort.",
      },
      railGateway: {
        city: "Jaisalmer",
        code: "JSM",
        stationName: "Jaisalmer Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Jaipur"],
      arrivalBusTerminal: "Jaisalmer RSRTC Stand",
      terrain: "PLAINS",
    },
    pushkar: {
      flightGateway: {
        city: "Kishangarh (Ajmer)",
        iata: "KQH",
        airportName: "Kishangarh Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~40 km transfer from Kishangarh Airport (or ~145 km from Jaipur JAI) to Pushkar.",
      },
      railGateway: {
        city: "Ajmer",
        code: "AII",
        stationName: "Ajmer Junction",
        onwardNote:
          "Nearest mainline railhead: Onward ~15 km Snake Mountain road transfer from Ajmer to Pushkar.",
      },
      busOriginCities: ["Jaipur", "Delhi"],
      arrivalBusTerminal: "Ajmer / Pushkar Stand",
      terrain: "PLAINS",
    },
    "mount-abu": {
      flightGateway: {
        city: "Udaipur",
        iata: "UDR",
        airportName: "Maharana Pratap Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~175 km NH-27 transfer from Udaipur Airport to Mount Abu.",
      },
      railGateway: {
        city: "Abu Road",
        code: "ABR",
        stationName: "Abu Road Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~28 km Aravalli ghat ascent from Abu Road Station to Mount Abu.",
      },
      busOriginCities: ["Ahmedabad", "Jaipur"],
      arrivalBusTerminal: "Mount Abu RSRTC Stand",
      terrain: "GHATS",
    },
    ranthambore: {
      flightGateway: {
        city: "Jaipur",
        iata: "JAI",
        airportName: "Jaipur International Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~155 km road transfer from Jaipur Airport to Sawai Madhopur / Ranthambore.",
      },
      railGateway: {
        city: "Sawai Madhopur",
        code: "SWM",
        stationName: "Sawai Madhopur Junction",
        onwardNote:
          "Onward ~12 km transfer from Sawai Madhopur Station to Ranthambore zone gates.",
      },
      busOriginCities: ["Jaipur", "Delhi"],
      arrivalBusTerminal: "Sawai Madhopur Bus Stand",
      terrain: "PLAINS",
    },
    "rann-of-kutch": {
      flightGateway: {
        city: "Bhuj",
        iata: "BHJ",
        airportName: "Bhuj Airport",
        supportedOrigins: ["Mumbai", "Delhi", "Ahmedabad"],
        onwardNote:
          "Gateway airport: Onward ~85 km highway drive across Banni grasslands from Bhuj to Dhordo (White Rann).",
      },
      railGateway: {
        city: "Bhuj",
        code: "BHUJ",
        stationName: "Bhuj Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~85 km road transfer from Bhuj Station to Dhordo Tent City.",
      },
      busOriginCities: ["Ahmedabad"],
      arrivalBusTerminal: "Bhuj GSRTC Stand",
      terrain: "PLAINS",
    },
    "gir-forest": {
      flightGateway: {
        city: "Rajkot",
        iata: "HSR",
        airportName: "Rajkot International Airport",
        supportedOrigins: ["Mumbai", "Delhi", "Bengaluru", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~165 km road transfer from Rajkot (or ~105 km from Diu Airport DIU) to Sasan Gir.",
      },
      railGateway: {
        city: "Veraval / Junagadh",
        code: "VRL",
        stationName: "Veraval Junction",
        onwardNote:
          "Nearest mainline railhead: Onward ~45 km road transfer from Veraval to Sasan Gir.",
      },
      busOriginCities: ["Ahmedabad"],
      arrivalBusTerminal: "Sasan Gir / Junagadh Stand",
      terrain: "PLAINS",
    },
    dwarka: {
      flightGateway: {
        city: "Jamnagar",
        iata: "JGA",
        airportName: "Jamnagar Airport",
        supportedOrigins: ["Mumbai", "Bengaluru", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~135 km NH-947 highway transfer from Jamnagar Airport to Dwarka.",
      },
      railGateway: {
        city: "Dwarka",
        code: "DWK",
        stationName: "Dwarka Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Ahmedabad"],
      arrivalBusTerminal: "Dwarka GSRTC Bus Stand",
      terrain: "PLAINS",
    },
    ahmedabad: {
      flightGateway: {
        city: "Ahmedabad",
        iata: "AMD",
        airportName: "Sardar Vallabhbhai Patel Intl Airport",
        supportedOrigins: [...TRUNK_SIX, "Jaipur"],
        onwardNote: null,
      },
      railGateway: {
        city: "Ahmedabad",
        code: "ADI",
        stationName: "Ahmedabad Junction",
        onwardNote: null,
      },
      busOriginCities: ["Mumbai", "Jaipur"],
      arrivalBusTerminal: "Gita Mandir ST Terminus",
      terrain: "PLAINS",
    },
    kevadia: {
      flightGateway: {
        city: "Vadodara",
        iata: "BDQ",
        airportName: "Vadodara Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Bengaluru", "Hyderabad"],
        onwardNote:
          "Gateway airport: Onward ~90 km expressway drive from Vadodara Airport to Ekta Nagar (Statue of Unity).",
      },
      railGateway: {
        city: "Ekta Nagar",
        code: "EKNR",
        stationName: "Ekta Nagar (Kevadia) Station",
        onwardNote: null,
      },
      busOriginCities: ["Ahmedabad", "Mumbai"],
      arrivalBusTerminal: "Ekta Nagar Bus Terminus",
      terrain: "PLAINS",
    },
    mumbai: {
      flightGateway: {
        city: "Mumbai",
        iata: "BOM",
        airportName: "Chhatrapati Shivaji Maharaj Intl Airport",
        supportedOrigins: [
          "Delhi",
          "Bengaluru",
          "Chennai",
          "Kolkata",
          "Hyderabad",
          "Kochi",
          "Jaipur",
          "Ahmedabad",
        ],
        onwardNote: null,
      },
      railGateway: {
        city: "Mumbai",
        code: "CSMT",
        stationName: "Mumbai CSMT",
        onwardNote: null,
      },
      busOriginCities: ["Ahmedabad"],
      arrivalBusTerminal: "Dadar / Borivali Terminus",
      terrain: "PLAINS",
    },
    lonavala: {
      flightGateway: {
        city: "Pune",
        iata: "PNQ",
        airportName: "Pune International Airport",
        supportedOrigins: ["Delhi", "Bengaluru", "Hyderabad", "Chennai"],
        onwardNote:
          "Gateway airport: Onward ~70 km Mumbai–Pune Expressway transfer from Pune (or ~90 km from Mumbai BOM) to Lonavala.",
      },
      railGateway: {
        city: "Lonavala",
        code: "LNL",
        stationName: "Lonavala Railway Station",
        onwardNote: null,
      },
      busOriginCities: ["Mumbai"],
      arrivalBusTerminal: "Lonavala ST Bus Stand",
      terrain: "GHATS",
    },
    mahabaleshwar: {
      flightGateway: {
        city: "Pune",
        iata: "PNQ",
        airportName: "Pune International Airport",
        supportedOrigins: ["Delhi", "Bengaluru", "Hyderabad", "Chennai"],
        onwardNote:
          "Gateway airport: Onward ~130 km Sahyadri road transfer from Pune Airport to Mahabaleshwar.",
      },
      railGateway: {
        city: "Satara / Pune",
        code: "STR",
        stationName: "Satara Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~60 km mountain drive via Medha/Wai from Satara to Mahabaleshwar.",
      },
      busOriginCities: ["Mumbai"],
      arrivalBusTerminal: "Mahabaleshwar ST Bus Stand",
      terrain: "GHATS",
    },
    "ellora-ajanta": {
      flightGateway: {
        city: "Chhatrapati Sambhajinagar",
        iata: "IXU",
        airportName: "Chhatrapati Sambhajinagar Airport",
        supportedOrigins: ["Delhi", "Mumbai", "Hyderabad", "Bengaluru"],
        onwardNote:
          "Gateway airport: Onward ~35 km to Ellora Caves and ~100 km highway transfer to Ajanta Caves.",
      },
      railGateway: {
        city: "Chhatrapati Sambhajinagar",
        code: "AWB",
        stationName: "Aurangabad Railway Station",
        onwardNote:
          "Onward ~30 km to Ellora / ~100 km to Ajanta via Jalgaon/Sillod corridor.",
      },
      busOriginCities: ["Mumbai"],
      arrivalBusTerminal: "Cidco Bus Stand",
      terrain: "PLAINS",
    },
    alibaug: {
      flightGateway: {
        city: "Mumbai",
        iata: "BOM",
        airportName: "Chhatrapati Shivaji Maharaj Intl Airport",
        supportedOrigins: ["Delhi", "Bengaluru", "Hyderabad", "Chennai", "Kolkata"],
        onwardNote:
          "Gateway airport: Onward Ro-Ro / speedboat ferry from Gateway of India or Mandwa + ~18 km transfer to Alibaug.",
      },
      railGateway: {
        city: "Pen",
        code: "PEN",
        stationName: "Pen Railway Station",
        onwardNote:
          "Nearest railhead: Onward ~30 km local road transfer from Pen Station to Alibaug.",
        excludeOrigins: ["Mumbai"],
      },
      busOriginCities: ["Mumbai"],
      arrivalBusTerminal: "Alibaug ST Stand",
      terrain: "PLAINS",
    },
    "palolem-goa": {
      flightGateway: {
        city: "Dabolim (South Goa)",
        iata: "GOI",
        airportName: "Goa International Airport, Dabolim",
        supportedOrigins: [
          "Delhi",
          "Mumbai",
          "Bengaluru",
          "Hyderabad",
          "Chennai",
          "Ahmedabad",
        ],
        onwardNote:
          "Onward ~65 km coastal drive south from Dabolim Airport to Palolem Beach.",
      },
      railGateway: {
        city: "Madgaon (Margao)",
        code: "MAO",
        stationName: "Madgaon Junction",
        onwardNote:
          "Major Konkan railhead: Onward ~38 km cab/bus drive south to Palolem Beach.",
      },
      busOriginCities: ["Mumbai", "Bengaluru"],
      arrivalBusTerminal: "Canacona / Margao KTC Stand",
      terrain: "GHATS",
    },
    "panaji-goa": {
      flightGateway: {
        city: "Goa (Mopa / Dabolim)",
        iata: "GOX",
        airportName: "Manohar International Airport (Mopa)",
        supportedOrigins: [
          "Delhi",
          "Mumbai",
          "Bengaluru",
          "Hyderabad",
          "Chennai",
          "Ahmedabad",
          "Kolkata",
        ],
        onwardNote:
          "Onward ~35 km NH-66 transfer from Mopa (GOX) or ~28 km from Dabolim (GOI) to Panaji.",
      },
      railGateway: {
        city: "Karmali (Old Goa)",
        code: "KRMI",
        stationName: "Karmali Railway Station",
        onwardNote: "Onward ~12 km transfer from Karmali Station to Fontainhas / Panaji.",
      },
      busOriginCities: ["Mumbai", "Bengaluru"],
      arrivalBusTerminal: "Panaji Kadamba Bus Stand",
      terrain: "GHATS",
    },
    diu: {
      flightGateway: {
        city: "Diu",
        iata: "DIU",
        airportName: "Diu Airport",
        supportedOrigins: ["Mumbai", "Ahmedabad"],
        onwardNote: null,
      },
      railGateway: {
        city: "Veraval",
        code: "VRL",
        stationName: "Veraval Junction",
        onwardNote:
          "Nearest mainline railhead: Onward ~90 km coastal highway transfer from Veraval to Diu Island bridge.",
      },
      busOriginCities: ["Ahmedabad"],
      arrivalBusTerminal: "Diu Jethibai Bus Stand",
      terrain: "PLAINS",
    },
  };
