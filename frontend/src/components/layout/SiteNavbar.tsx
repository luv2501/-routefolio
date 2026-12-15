"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Compass,
  Heart,
  LogOut,
  Menu,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Skeleton,
  buttonClasses,
} from "@/components/ui";
import { cn } from "@/lib/utils";

const PUBLIC_NAV_ITEMS = [
  { href: "/destinations", label: "Destinations" },
  { href: "/plan", label: "AI Planner" },
  { href: "/discover", label: "Stays & Transport" },
] as const;

export function SiteNavbar() {
  const pathname = usePathname();
  const { user, isLoading, logout } = useAuth();
  const [openedPath, setOpenedPath] = React.useState<string | null>(null);
  const mobileMenuOpen = openedPath === pathname;
  const mobileMenuBtnRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenedPath(null);
        mobileMenuBtnRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  function isRouteActive(href: string): boolean {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const navItems =
    !isLoading && user
      ? [
          ...PUBLIC_NAV_ITEMS,
          { href: "/trips", label: "My Trips" },
          { href: "/bookings", label: "My Bookings" },
        ]
      : PUBLIC_NAV_ITEMS;

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-surface">
      <div className="mx-auto flex h-14 md:h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand Wordmark & Approved Signature Mark */}
        <Link
          href="/"
          className="rf-focus shrink-0 rounded-md hover:opacity-90 transition-opacity"
        >
          <RoutefolioLogo
            markClassName="h-6 w-6 md:h-7 md:w-7"
            wordmarkClassName="font-display text-lg md:text-xl font-bold tracking-tight"
          />
        </Link>

        {/* Primary Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-4 lg:gap-6 xl:gap-7 text-sm"
        >
          {navItems.map((item) => {
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rf-focus py-1.5 border-b-2 transition-colors duration-150 whitespace-nowrap",
                  active
                    ? "border-brand font-semibold text-brand"
                    : "border-transparent font-medium text-ink-muted hover:text-ink"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Utility & Auth-Aware Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {!isLoading ? (
            user?.isDemo ? (
              <span className="hidden lg:inline-flex">
                <Badge variant="sage">Demo Only</Badge>
              </span>
            ) : !user ? (
              <span className="hidden lg:inline-flex">
                <Badge variant="sage">Sandbox Demo</Badge>
              </span>
            ) : null
          ) : null}

          <ThemeToggle iconOnly />

          {isLoading ? (
            <Skeleton className="h-9 w-20 sm:w-24 rounded-md" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-2.5 lg:px-3"
                  aria-label="Account menu"
                >
                  <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline max-w-[116px] truncate">
                    {user.displayName}
                  </span>
                  <ChevronDown
                    className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="space-y-0.5 normal-case tracking-normal">
                  <div className="truncate text-xs font-semibold text-ink">
                    {user.displayName}
                  </div>
                  <div className="text-[11px] font-normal text-ink-muted">
                    {user.isDemo ? "Isolated Demo Profile" : `Signed in · ${user.role}`}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem asChild>
                    <Link href="/trips">
                      <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>My Trips</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/bookings">
                      <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>My Bookings</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/saved">
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Saved Places</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/onboarding">
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Profile &amp; Preferences</span>
                    </Link>
                  </DropdownMenuItem>
                  {user.role === "ADMIN" && !user.isDemo ? (
                    <DropdownMenuItem asChild>
                      <Link href="/admin">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Admin Dashboard</span>
                      </Link>
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={() => void logout("/login")}>
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              href="/login"
              className={buttonClasses({
                variant: "primary",
                size: "sm",
                className: "h-9 px-3 sm:px-4",
              })}
            >
              Sign in
            </Link>
          )}

          {/* Mobile Drawer Trigger */}
          <div className="md:hidden">
            <Button
              ref={mobileMenuBtnRef}
              variant="outline"
              size="icon"
              className="h-9 w-9"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={
                mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
              }
              onClick={() =>
                setOpenedPath((prev) => (prev === pathname ? null : pathname))
              }
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div
          id="mobile-nav-drawer"
          className="md:hidden border-t border-border-subtle bg-surface px-4 py-4 space-y-3"
        >
          <nav aria-label="Mobile navigation" className="space-y-1">
            {navItems.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpenedPath(null)}
                  className={cn(
                    "rf-focus block rounded-md px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-sage font-semibold text-sage-fg"
                      : "font-medium text-ink-muted hover:bg-muted-surface hover:text-ink"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}

            {!isLoading && user ? (
              <>
                <Link
                  href="/saved"
                  onClick={() => setOpenedPath(null)}
                  className={cn(
                    "rf-focus block rounded-md px-3 py-2 text-sm transition-colors",
                    isRouteActive("/saved")
                      ? "bg-sage font-semibold text-sage-fg"
                      : "font-medium text-ink-muted hover:bg-muted-surface hover:text-ink"
                  )}
                >
                  Saved Places
                </Link>
                <Link
                  href="/onboarding"
                  onClick={() => setOpenedPath(null)}
                  className={cn(
                    "rf-focus block rounded-md px-3 py-2 text-sm transition-colors",
                    isRouteActive("/onboarding")
                      ? "bg-sage font-semibold text-sage-fg"
                      : "font-medium text-ink-muted hover:bg-muted-surface hover:text-ink"
                  )}
                >
                  Profile &amp; Preferences
                </Link>
                {user.role === "ADMIN" && !user.isDemo ? (
                  <Link
                    href="/admin"
                    onClick={() => setOpenedPath(null)}
                    className={cn(
                      "rf-focus block rounded-md px-3 py-2 text-sm transition-colors",
                      isRouteActive("/admin")
                        ? "bg-sage font-semibold text-sage-fg"
                        : "font-medium text-ink-muted hover:bg-muted-surface hover:text-ink"
                    )}
                  >
                    Admin Dashboard
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setOpenedPath(null);
                    void logout("/login");
                  }}
                  className="rf-focus block w-full rounded-md px-3 py-2 text-left text-sm font-medium text-danger hover:bg-danger-bg cursor-pointer"
                >
                  Sign out
                </button>
              </>
            ) : null}
          </nav>

          <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-ink-muted">
            <span>Sandbox preview · Sample stay &amp; travel estimates</span>
            {!isLoading && user?.isDemo ? <Badge variant="sage">Demo Only</Badge> : null}
          </div>
        </div>
      ) : null}
    </header>
  );
}
