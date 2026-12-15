"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Boxes,
  LayoutDashboard,
  ReceiptText,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/utils";

const ADMIN_TABS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/bookings", label: "Bookings", icon: ReceiptText },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: Activity },
] as const;

export function AdminPortalShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="sage" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
            ADMIN RBAC · Sandbox Operations Portal
          </Badge>
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {title}
        </h1>
        <p className="max-w-2xl text-sm text-ink-muted">{description}</p>
      </div>

      <nav
        aria-label="Admin sections"
        className="flex flex-wrap gap-2 border-b border-border-subtle pb-3"
      >
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rf-focus inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "border-brand bg-brand text-brand-fg"
                  : "border-border-subtle bg-surface text-ink-muted hover:border-border-strong hover:text-ink"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}
