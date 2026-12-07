import Link from "next/link";
import { Badge, Card, Eyebrow, buttonClasses } from "@/components/ui";
import { SiteShell } from "@/components/layout/SiteShell";

export interface MilestonePlaceholderProps {
  eyebrow: string;
  title: string;
  description: string;
  badgeText: string;
  primaryCtaHref: string;
  primaryCtaLabel: string;
  secondaryCtaHref?: string;
  secondaryCtaLabel?: string;
  withoutShell?: boolean;
}

/** Shared honest route placeholder for upcoming M3.3–M6 modules so all nav/footer links resolve 200 without dead 404s. */
export function MilestonePlaceholder({
  eyebrow,
  title,
  description,
  badgeText,
  primaryCtaHref,
  primaryCtaLabel,
  secondaryCtaHref = "/",
  secondaryCtaLabel = "Back to Home",
  withoutShell = false,
}: MilestonePlaceholderProps) {
  const content = (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Card className="p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Eyebrow>{eyebrow}</Eyebrow>
          <Badge variant="sage">{badgeText}</Badge>
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-hero-heading">
            {title}
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href={primaryCtaHref}
            className={buttonClasses({ variant: "primary", size: "md" })}
          >
            {primaryCtaLabel}
          </Link>
          <Link
            href={secondaryCtaHref}
            className={buttonClasses({ variant: "outline", size: "md" })}
          >
            {secondaryCtaLabel}
          </Link>
        </div>
      </Card>
    </div>
  );

  if (withoutShell) {
    return content;
  }

  return <SiteShell>{content}</SiteShell>;
}
