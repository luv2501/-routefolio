export type LandingFilterCategory =
  "all" | "mountains" | "beaches" | "heritage" | "nature";

export interface FeaturedDestination {
  slug: string;
  name: string;
  state: string;
  label: string;
  tagLine: string;
  filterCategories: Exclude<LandingFilterCategory, "all">[];
  blurb: string;
  estBudgetPaise: number;
  priceDisplay: string;
  sampleMeta: string;
  image: string;
  alt: string;
  imagePositionClass?: string;
}

export interface PhotoCreditEntry {
  id: string;
  subject: string;
  usedIn: string;
  assetPath: string;
  photographer: string;
  licenseName: string;
  licenseUrl: string;
  sourcePageUrl: string;
  originalFileUrl: string;
  modificationNote: string;
}

export const ORIGIN_HUB_CITIES = [
  "New Delhi",
  "Mumbai",
  "Bengaluru",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Pune",
  "Lucknow",
  "Kochi",
  "Chandigarh",
  "Jaipur",
  "Ahmedabad",
] as const;

export const BUDGET_PRESETS = [
  { label: "₹10,000", inr: 10000 },
  { label: "₹15,000", inr: 15000 },
  { label: "₹18,000", inr: 18000 },
  { label: "₹25,000", inr: 25000 },
  { label: "₹40,000", inr: 40000 },
] as const;

/**
 * Curated showcase subset aligned with backend/prisma/data/destinations/*.json
 * and backend/prisma/data/ATTRIBUTIONS.md.
 */
export const FEATURED_DESTINATIONS: FeaturedDestination[] = [
  {
    slug: "jaipur",
    name: "Jaipur",
    state: "Rajasthan",
    label: "Jaipur, Rajasthan",
    tagLine: "Heritage · Oct–Mar",
    filterCategories: ["heritage"],
    blurb: "Sandstone forts, historic bazaars, and overnight rail links.",
    estBudgetPaise: 950000,
    priceDisplay: "₹9,500",
    sampleMeta: "Sample sandbox estimate · 3 nights · 2 adults",
    image: "/images/destinations/jaipur-hawa-mahal.jpg",
    alt: "Hawa Mahal rose-sandstone palace facade in Jaipur, Rajasthan",
    imagePositionClass: "object-center",
  },
  {
    slug: "manali",
    name: "Manali",
    state: "Himachal Pradesh",
    label: "Manali, Himachal Pradesh",
    tagLine: "Mountains · Mar–Jun",
    filterCategories: ["mountains", "nature"],
    blurb: "Pine-lined Beas river valleys, cedar forests, and riverside stays.",
    estBudgetPaise: 750000,
    priceDisplay: "₹7,500",
    sampleMeta: "Sample sandbox estimate · 3 nights · 2 adults",
    image: "/images/destinations/manali-beas-river.jpg",
    alt: "Clear Beas River flowing past pine slopes in Manali, Himachal Pradesh",
    imagePositionClass: "object-center",
  },
  {
    slug: "sonamarg",
    name: "Sonamarg & Zoji La",
    state: "Jammu and Kashmir",
    label: "Sonamarg, Jammu and Kashmir",
    tagLine: "Mountains · May–Sep",
    filterCategories: ["mountains", "nature"],
    blurb: "High-altitude Himalayan meadows, glacier walks, and alpine ridges.",
    estBudgetPaise: 950000,
    priceDisplay: "₹9,500",
    sampleMeta: "Sample sandbox estimate · 3 nights · 2 adults",
    image: "/images/destinations/zojila-himalayan-pass.jpg",
    alt: "Scenic mountain pass road above valley clouds near Zoji La and Sonamarg",
    imagePositionClass: "object-[50%_40%]",
  },
  {
    slug: "palolem-goa",
    name: "Palolem, South Goa",
    state: "Goa",
    label: "Palolem, South Goa",
    tagLine: "Beaches · Nov–Mar",
    filterCategories: ["beaches", "nature"],
    blurb: "Quiet palm-lined crescent bay ideal for unhurried coastal days.",
    estBudgetPaise: 950000,
    priceDisplay: "₹9,500",
    sampleMeta: "Sample sandbox estimate · 3 nights · 2 adults",
    image: "/images/destinations/goa-palolem-beach.jpg",
    alt: "Curved sandy shoreline and palms at Palolem Beach in South Goa",
    imagePositionClass: "object-center",
  },
  {
    slug: "udaipur",
    name: "Udaipur",
    state: "Rajasthan",
    label: "Udaipur, Rajasthan",
    tagLine: "Heritage · Sep–Mar",
    filterCategories: ["heritage"],
    blurb: "Walkable Lake Pichola ghats, Aravalli views, and courtyard stays.",
    estBudgetPaise: 950000,
    priceDisplay: "₹9,500",
    sampleMeta: "Sample sandbox estimate · 3 nights · 2 adults",
    image: "/images/destinations/udaipur-lake-pichola.jpg",
    alt: "Historic ghats and palaces reflected on Lake Pichola in Udaipur, Rajasthan",
    imagePositionClass: "object-center",
  },
  {
    slug: "hampi",
    name: "Hampi",
    state: "Karnataka",
    label: "Hampi, Karnataka",
    tagLine: "Nature & Ruins · Oct–Mar",
    filterCategories: ["nature", "heritage"],
    blurb: "Tungabhadra boulder valleys and Vijayanagara stone pavilions.",
    estBudgetPaise: 650000,
    priceDisplay: "₹6,500",
    sampleMeta: "Sample sandbox estimate · 3 nights · 2 adults",
    image: "/images/destinations/hampi-lotus-mahal.jpg",
    alt: "Lotus Mahal stone pavilion amid greenery in Hampi, Karnataka",
    imagePositionClass: "object-center",
  },
];

export const PLANNER_DESTINATION_OPTIONS = [
  { slug: "jaipur", label: "Jaipur, Rajasthan", estBudgetPaise: 950000 },
  { slug: "manali", label: "Manali, Himachal Pradesh", estBudgetPaise: 750000 },
  { slug: "munnar", label: "Munnar, Kerala", estBudgetPaise: 1450000 },
  { slug: "palolem-goa", label: "Palolem, South Goa", estBudgetPaise: 950000 },
  { slug: "udaipur", label: "Udaipur, Rajasthan", estBudgetPaise: 950000 },
  { slug: "hampi", label: "Hampi, Karnataka", estBudgetPaise: 650000 },
  { slug: "sonamarg", label: "Sonamarg, Jammu and Kashmir", estBudgetPaise: 950000 },
] as const;

export const PHOTO_CREDITS: PhotoCreditEntry[] = [
  {
    id: "munnar-hero",
    subject: "Munnar Tea Plantations, Kerala",
    usedIn: "Landing Page Hero (/)",
    assetPath: "/images/hero/munnar-tea-plantation-hero.jpg",
    photographer: "Shameemadhikarath",
    licenseName: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourcePageUrl:
      "https://commons.wikimedia.org/wiki/File:View_of_Munnar_Tea_Plantation.jpg",
    originalFileUrl:
      "https://upload.wikimedia.org/wikipedia/commons/0/09/View_of_Munnar_Tea_Plantation.jpg",
    modificationNote:
      "Resized and web-compressed to JPEG (1200×800); framed for responsive hero aspect display. Derivative crop/display remains under CC BY-SA 4.0.",
  },
  {
    id: "munnar-auth",
    subject: "Winding Tea Estate Trail, Munnar, Kerala",
    usedIn: "Sign In & Sign Up (/login)",
    assetPath: "/images/auth/munnar-tea-fields-auth.jpg",
    photographer: "Midhun Subhash",
    licenseName: "CC0 1.0 Public Domain Dedication",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
    sourcePageUrl:
      "https://commons.wikimedia.org/wiki/File:Tea_Fields_Of_Munnar,_Kerala,_India.jpg",
    originalFileUrl:
      "https://upload.wikimedia.org/wikipedia/commons/4/48/Tea_Fields_Of_Munnar%2C_Kerala%2C_India.jpg",
    modificationNote:
      "Resized and web-compressed to JPEG (1000×750); subtle bottom gradient overlay applied for legibility.",
  },
  {
    id: "jaipur",
    subject: "Hawa Mahal, Jaipur, Rajasthan",
    usedIn: "Featured Destination Card (/)",
    assetPath: "/images/destinations/jaipur-hawa-mahal.jpg",
    photographer: "Wikimedia Commons Contributor (Unattributed Public Domain)",
    licenseName: "Public Domain Mark 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Hawa_Mahal_Jaipur.jpg",
    originalFileUrl:
      "https://upload.wikimedia.org/wikipedia/commons/c/c3/Hawa_Mahal_Jaipur.jpg",
    modificationNote:
      "Resized and web-compressed to JPEG (960×720); displayed in 4:3 card frame.",
  },
  {
    id: "manali",
    subject: "Beas River & Pine Slopes, Manali, Himachal Pradesh",
    usedIn: "Featured Destination Card (/)",
    assetPath: "/images/destinations/manali-beas-river.jpg",
    photographer: "Nidhi.1994",
    licenseName: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourcePageUrl:
      "https://commons.wikimedia.org/wiki/File:Peaceful_Beas_River_in_Manali.jpg",
    originalFileUrl:
      "https://upload.wikimedia.org/wikipedia/commons/9/96/Peaceful_Beas_River_in_Manali.jpg",
    modificationNote:
      "Resized and web-compressed to JPEG (1000×750); displayed in 4:3 card frame. Derivative remains under CC BY-SA 4.0.",
  },
  {
    id: "sonamarg",
    subject: "View from Zoji La Pass, Kashmir & Ladakh",
    usedIn: "Featured Destination Card (/)",
    assetPath: "/images/destinations/zojila-himalayan-pass.jpg",
    photographer: "Wikimedia Commons Contributor (Unattributed Public Domain)",
    licenseName: "Public Domain Mark 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:A_view_from_Zoji_La.jpg",
    originalFileUrl:
      "https://upload.wikimedia.org/wikipedia/commons/5/50/A_view_from_Zoji_La.jpg",
    modificationNote:
      "Resized and web-compressed to JPEG (1000×750); cropped/framed in 4:3 card view.",
  },
  {
    id: "palolem",
    subject: "Palolem Beach, South Goa",
    usedIn: "Featured Destination Card (/)",
    assetPath: "/images/destinations/goa-palolem-beach.jpg",
    photographer: "iMahesh",
    licenseName: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Palolem_Beach,_South_Goa.jpg",
    originalFileUrl:
      "https://upload.wikimedia.org/wikipedia/commons/9/9c/Palolem_Beach%2C_South_Goa.jpg",
    modificationNote:
      "Resized and web-compressed to JPEG (960×540); center-cropped to 4:3 card frame. Derivative remains under CC BY-SA 4.0.",
  },
  {
    id: "udaipur",
    subject: "Lake Pichola & Historic Ghats, Udaipur, Rajasthan",
    usedIn: "Featured Destination Card (/)",
    assetPath: "/images/destinations/udaipur-lake-pichola.jpg",
    photographer: "Vyacheslav Argenberg",
    licenseName: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0",
    sourcePageUrl:
      "https://commons.wikimedia.org/wiki/File:Udaipur,_India,_Lake_Pichola.jpg",
    originalFileUrl:
      "https://upload.wikimedia.org/wikipedia/commons/6/67/Udaipur%2C_India%2C_Lake_Pichola.jpg",
    modificationNote:
      "Resized and web-compressed to JPEG (960×640); center-cropped to 4:3 card frame.",
  },
  {
    id: "hampi",
    subject: "Lotus Mahal, Hampi Royal Area, Karnataka",
    usedIn: "Featured Destination Card (/)",
    assetPath: "/images/destinations/hampi-lotus-mahal.jpg",
    photographer: "Swifant",
    licenseName: "CC BY-SA 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    sourcePageUrl:
      "https://commons.wikimedia.org/wiki/File:Hampi_Royal_Area,_Vijayanagara_Empire,_Karnataka.jpg",
    originalFileUrl:
      "https://upload.wikimedia.org/wikipedia/commons/9/94/Hampi_Royal_Area%2C_Vijayanagara_Empire%2C_Karnataka.jpg",
    modificationNote:
      "Resized and web-compressed to JPEG (960×640); center-cropped to 4:3 card frame. Derivative remains under CC BY-SA 2.0.",
  },
];

const EXACT_SLUG_RE = /^[a-z0-9-]+$/;

export function resolvePlannerDestinationSlug(rawInput: string | null): string {
  const normalized = (rawInput ?? "").trim().toLowerCase();
  if (!normalized) return "jaipur";

  const exactSlug = PLANNER_DESTINATION_OPTIONS.find((d) => d.slug === normalized);
  if (exactSlug) return exactSlug.slug;

  if (EXACT_SLUG_RE.test(normalized)) {
    return normalized;
  }

  const partialMatch = PLANNER_DESTINATION_OPTIONS.find(
    (d) =>
      d.label.toLowerCase().includes(normalized) ||
      normalized.includes(d.slug.split("-")[0] ?? d.slug)
  );
  return partialMatch ? partialMatch.slug : "jaipur";
}
