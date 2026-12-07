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
      <SiteNavbar />
      <main className="flex-1 min-w-0">{children}</main>
      <SiteFooter />
    </div>
  );
}
