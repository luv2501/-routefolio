export default function FoundationCheckPage() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-canvas text-ink">
      <div className="w-full max-w-xl rounded-xl border border-border-subtle bg-surface p-8 space-y-5">
        <div className="flex items-center gap-3">
          <svg
            className="h-7 w-7 shrink-0 text-ink"
            viewBox="0 0 80 80"
            aria-hidden="true"
          >
            <path
              d="M8 63 L23 17 Q64 5 64 28 Q64 47 23 42 Q42 45 53 61 Q60 70 72 53"
              fill="none"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="73" cy="44" r="4" fill="currentColor" />
          </svg>
          <span className="font-display text-2xl font-bold tracking-tight">
            Routefolio.
          </span>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.10em] text-terracotta">
            THE ART OF EXPLORING INDIA
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-brand">
            Frontend foundation ready.
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Carving routes, creating memories. Next.js App Router, strict TypeScript,
            Tailwind CSS tokens, and approved Google Fonts are configured for M1.2
            verification.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-sage px-3 py-1 text-sage-fg">
            M1.2 Scaffold Verified
          </span>
          <span className="rounded-full bg-muted-surface px-3 py-1 text-ink-muted tabular-nums">
            Sample INR: ₹14,500
          </span>
        </div>
      </div>
    </main>
  );
}
