import * as React from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteNavbar } from "@/components/layout/SiteNavbar";

export interface SiteShellProps {
  children: React.ReactNode;
}

/** Shared Routefolio editorial application chrome preserving standalone /login and /auth/callback layouts. */
export function SiteShell({ children }: SiteShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <React.Suspense
        fallback={
          <div className="h-14 md:h-16 border-b border-border-subtle bg-surface" />
        }
      >
        <SiteNavbar />
      </React.Suspense>
      <main className="flex-1 min-w-0">{children}</main>
      <SiteFooter />
    </div>
  );
}
