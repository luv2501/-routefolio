import Image from "next/image";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { SiteShell } from "@/components/layout/SiteShell";
import { CatalogPhotoCreditsRegistry } from "@/components/legal/CatalogPhotoCreditsRegistry";
import { Badge, Card, Eyebrow, buttonClasses } from "@/components/ui";
import { PHOTO_CREDITS } from "@/lib/featured-destinations";

export default function PhotoCreditsPage() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
        <header className="space-y-3">
          <Eyebrow>OPEN-LICENSE IMAGE ATTRIBUTIONS</Eyebrow>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-hero-heading">
            Photography Credits &amp; Licenses
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
            Routefolio uses authentic Indian photography sourced from Wikimedia Commons
            under open Creative Commons and Public Domain licenses. Full creator credits,
            original Wikimedia Commons source pages, license deeds, and web-optimization
            disclosures are listed below.
          </p>
        </header>

        <div className="space-y-4">
          {PHOTO_CREDITS.map((item) => (
            <Card key={item.id} className="overflow-hidden p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-center">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-border-subtle bg-muted-surface sm:col-span-4 lg:col-span-3">
                  <Image
                    src={item.assetPath}
                    alt={item.subject}
                    fill
                    sizes="(max-width: 640px) 100vw, 240px"
                    className="object-cover"
                  />
                </div>

                <div className="space-y-2.5 sm:col-span-8 lg:col-span-9 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <h2 className="font-display text-lg font-bold tracking-tight text-ink">
                        {item.subject}
                      </h2>
                      <p className="text-xs text-ink-muted">Used in: {item.usedIn}</p>
                    </div>
                    <Badge variant="sage">{item.licenseName}</Badge>
                  </div>

                  <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="font-semibold text-ink">Photographer / Author</dt>
                      <dd className="text-ink-muted">{item.photographer}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-ink">Modifications</dt>
                      <dd className="text-ink-muted leading-relaxed">
                        {item.modificationNote}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border-subtle pt-2.5 text-xs">
                    <a
                      href={item.sourcePageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rf-focus inline-flex items-center gap-1 rounded font-semibold text-brand underline underline-offset-2 hover:opacity-85"
                    >
                      <span>Wikimedia Commons Source</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                    <a
                      href={item.originalFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rf-focus inline-flex items-center gap-1 rounded font-medium text-ink-muted underline underline-offset-2 hover:text-ink"
                    >
                      <span>Original File</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                    <a
                      href={item.licenseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rf-focus inline-flex items-center gap-1 rounded font-medium text-ink-muted underline underline-offset-2 hover:text-ink"
                    >
                      <span>License Deed ({item.licenseName})</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <CatalogPhotoCreditsRegistry />

        <section
          aria-labelledby="data-credits-heading"
          className="space-y-3 rounded-xl border border-border-subtle bg-surface p-5 sm:p-6"
        >
          <h2
            id="data-credits-heading"
            className="font-display text-xl font-bold tracking-tight text-ink"
          >
            Maps, Weather &amp; Open Reference Data Licenses
          </h2>
          <ul className="space-y-2 text-xs leading-relaxed text-ink-muted">
            <li>
              <strong className="text-ink">Maps &amp; Basemap Tiles:</strong> MapLibre GL
              JS (BSD-3-Clause), OpenFreeMap &amp; OpenMapTiles (CC BY 4.0), and map data{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-ink"
              >
                © OpenStreetMap contributors (ODbL)
              </a>
              .
            </li>
            <li>
              <strong className="text-ink">Weather Forecasts:</strong> Weather data by{" "}
              <a
                href="https://open-meteo.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-ink"
              >
                Open-Meteo.com (CC BY 4.0)
              </a>{" "}
              using national meteorological models (non-commercial usage, up to 16-day
              horizon).
            </li>
            <li>
              <strong className="text-ink">Road Route Geometry:</strong> Driving routes
              and distances computed with OSRM (BSD-2-Clause) over OpenStreetMap ODbL road
              networks (excludes live traffic).
            </li>
            <li>
              <strong className="text-ink">Airports &amp; Property References:</strong>{" "}
              Indian airport names and coordinates sourced from{" "}
              <a
                href="https://ourairports.com/data/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-ink"
              >
                OurAirports (CC0 Public Domain)
              </a>
              ; nearby property names and locations sourced from OpenStreetMap (ODbL).
            </li>
          </ul>
        </section>

        <Card variant="muted" className="p-5 text-xs leading-relaxed text-ink-muted">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <p className="max-w-2xl">
              Full catalog-wide attributions for all 100 curated Indian destinations are
              maintained alongside each destination&apos;s Wikimedia Commons source and
              open license URI.
            </p>
            <div className="flex shrink-0 gap-2.5">
              <Link
                href="/destinations"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                Browse Destinations
              </Link>
              <Link
                href="/legal/terms"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                Sandbox Terms
              </Link>
              <Link
                href="/"
                className={buttonClasses({ variant: "primary", size: "sm" })}
              >
                Back to Home
              </Link>
            </div>
          </div>
        </Card>
      </div>
    </SiteShell>
  );
}
