"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Calendar, IndianRupee, MapPin, Navigation, Users } from "lucide-react";
import { Button, Card } from "@/components/ui";
import {
  BUDGET_PRESETS,
  ORIGIN_HUB_CITIES,
  PLANNER_DESTINATION_OPTIONS,
  resolvePlannerDestinationSlug,
} from "@/lib/featured-destinations";
import { addDaysIso, useTodayIso } from "@/lib/planner-dates";
import { cn } from "@/lib/utils";

type PlanningMode = "destination" | "budget";
type ActivePopover = "origin" | "second" | "dates" | "travelers" | null;

function formatDateSummary(startIso: string, endIso: string): string {
  if (!startIso || !endIso) {
    return "Upcoming trip (4 nights)";
  }
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return "Select valid dates";
  }
  const nights = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return `${fmt(start)} – ${fmt(end)} (${nights} night${nights === 1 ? "" : "s"})`;
}

function formatTravelerSummary(adults: number, children: number): string {
  const adultPart = `${adults} Adult${adults === 1 ? "" : "s"}`;
  if (children <= 0) return adultPart;
  return `${adultPart}, ${children} Child${children === 1 ? "" : "ren"}`;
}

export function HeroPlannerCard() {
  const router = useRouter();
  const cardRef = React.useRef<HTMLFormElement>(null);
  const originInputRef = React.useRef<HTMLInputElement>(null);

  const todayIso = useTodayIso();
  const defaultStartIso = todayIso ? addDaysIso(todayIso, 14) : "";
  const defaultEndIso = todayIso ? addDaysIso(todayIso, 18) : "";

  const [mode, setMode] = React.useState<PlanningMode>("destination");
  const [originCity, setOriginCity] = React.useState("");
  const [destinationInput, setDestinationInput] = React.useState("");
  const [budgetInput, setBudgetInput] = React.useState("");
  const [customStartDate, setCustomStartDate] = React.useState<string | null>(null);
  const [customEndDate, setCustomEndDate] = React.useState<string | null>(null);
  const [adults, setAdults] = React.useState(2);
  const [children, setChildren] = React.useState(0);
  const [activePopover, setActivePopover] = React.useState<ActivePopover>(null);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [navigating, setNavigating] = React.useState(false);

  const startDate = customStartDate ?? defaultStartIso;
  const endDate = customEndDate ?? defaultEndIso;
  const minEndIso = startDate
    ? addDaysIso(startDate, 1)
    : todayIso
      ? addDaysIso(todayIso, 1)
      : undefined;

  React.useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (cardRef.current && !cardRef.current.contains(event.target as Node)) {
        setActivePopover(null);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActivePopover(null);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const filteredOrigins = React.useMemo(() => {
    const q = originCity.trim().toLowerCase();
    if (!q || ORIGIN_HUB_CITIES.some((c) => c.toLowerCase() === q)) {
      return [...ORIGIN_HUB_CITIES];
    }
    return ORIGIN_HUB_CITIES.filter((c) => c.toLowerCase().includes(q));
  }, [originCity]);

  const filteredDestinations = React.useMemo(() => {
    const q = destinationInput.trim().toLowerCase();
    if (!q) return [...PLANNER_DESTINATION_OPTIONS];
    return PLANNER_DESTINATION_OPTIONS.filter((d) => d.label.toLowerCase().includes(q));
  }, [destinationInput]);

  const filteredBudgets = React.useMemo(() => {
    const digits = budgetInput.replace(/[^\d]/g, "");
    if (!digits || BUDGET_PRESETS.some((b) => String(b.inr) === digits)) {
      return [...BUDGET_PRESETS];
    }
    return BUDGET_PRESETS.filter(
      (b) => b.label.includes(digits) || String(b.inr).includes(digits)
    );
  }, [budgetInput]);

  function handleModeChange(nextMode: PlanningMode) {
    setMode(nextMode);
    setActivePopover(null);
    setValidationError(null);
  }

  function handleModeKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      handleModeChange(mode === "destination" ? "budget" : "destination");
    }
  }

  function handleStartDateChange(nextStart: string) {
    if (!nextStart) return;
    if (todayIso && nextStart < todayIso) {
      setValidationError("Departure date cannot be in the past.");
      return;
    }
    setValidationError(null);
    setCustomStartDate(nextStart);
    if (!endDate || endDate <= nextStart) {
      setCustomEndDate(addDaysIso(nextStart, 4));
    }
  }

  function handleEndDateChange(nextEnd: string) {
    if (!nextEnd) return;
    if (startDate && nextEnd <= startDate) {
      setValidationError("Return date must be at least one night after departure.");
      return;
    }
    setValidationError(null);
    setCustomEndDate(nextEnd);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidationError(null);

    const trimmedOrigin = originCity.trim();
    if (trimmedOrigin.length < 2) {
      setValidationError(
        "Enter your departure city in India (for example, New Delhi or Mumbai)."
      );
      originInputRef.current?.focus();
      return;
    }

    if (!startDate || !endDate) {
      setValidationError("Select valid departure and return dates.");
      return;
    }
    if (todayIso && startDate < todayIso) {
      setValidationError("Departure date cannot be in the past.");
      return;
    }
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      setValidationError("Return date must be at least one night after departure.");
      return;
    }

    const params = new URLSearchParams({
      mode,
      origin: trimmedOrigin,
      start: startDate,
      end: endDate,
      travelers: String(adults + children),
    });

    if (mode === "destination") {
      params.set(
        "destination",
        resolvePlannerDestinationSlug(destinationInput || "jaipur")
      );
    } else {
      const numericBudget = Number(budgetInput.replace(/[^\d]/g, "")) || 18000;
      if (numericBudget < 2000) {
        setValidationError("Stay and travel budget estimates start from ₹2,000 INR.");
        return;
      }
      params.set("budget", String(numericBudget));
    }

    setNavigating(true);
    router.push(`/plan?${params.toString()}`);
  }

  const dateSummary = formatDateSummary(startDate, endDate);
  const travelerSummary = formatTravelerSummary(adults, children);

  return (
    <Card className="p-5 relative">
      <form ref={cardRef} onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Segmented Planning Mode Switch */}
        <div
          role="tablist"
          aria-label="Planning mode"
          className="grid grid-cols-2 gap-1.5 rounded-md border border-border-subtle bg-muted-surface p-1"
        >
          <button
            type="button"
            role="tab"
            id="planner-tab-destination"
            aria-selected={mode === "destination"}
            onClick={() => handleModeChange("destination")}
            onKeyDown={handleModeKeyDown}
            className={cn(
              "rf-focus rounded py-2 px-3 text-xs transition-colors duration-150 cursor-pointer",
              mode === "destination"
                ? "bg-brand font-semibold text-brand-fg shadow-xs"
                : "font-medium text-ink-muted hover:text-ink"
            )}
          >
            By destination
          </button>
          <button
            type="button"
            role="tab"
            id="planner-tab-budget"
            aria-selected={mode === "budget"}
            onClick={() => handleModeChange("budget")}
            onKeyDown={handleModeKeyDown}
            className={cn(
              "rf-focus rounded py-2 px-3 text-xs transition-colors duration-150 cursor-pointer",
              mode === "budget"
                ? "bg-brand font-semibold text-brand-fg shadow-xs"
                : "font-medium text-ink-muted hover:text-ink"
            )}
          >
            By budget
          </button>
        </div>

        {/* 2x2 Planner Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Field 1: Starting From City */}
          <div className="relative min-w-0">
            <label className="block rounded-md border border-border-subtle bg-surface px-3.5 py-2.5 cursor-text transition-colors focus-within:border-brand">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <Navigation className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Starting from</span>
              </span>
              <input
                ref={originInputRef}
                id="hero-origin-input"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                value={originCity}
                autoComplete="off"
                aria-label="Starting city"
                aria-expanded={activePopover === "origin"}
                aria-controls="hero-origin-listbox"
                onFocus={() => setActivePopover("origin")}
                onClick={() => setActivePopover("origin")}
                onChange={(e) => {
                  setOriginCity(e.target.value);
                  setValidationError(null);
                  setActivePopover("origin");
                }}
                placeholder="e.g. New Delhi, Mumbai"
                className="mt-0.5 w-full bg-transparent text-sm font-medium text-ink placeholder:text-ink-muted/70 outline-none"
              />
            </label>
            {activePopover === "origin" ? (
              <div
                id="hero-origin-listbox"
                role="listbox"
                aria-label="Suggested origin cities"
                className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-md border border-border-subtle bg-surface py-1 text-xs shadow-[0_12px_32px_-16px_rgba(22,26,24,0.28)]"
              >
                {filteredOrigins.length > 0 ? (
                  filteredOrigins.map((city) => (
                    <button
                      key={city}
                      type="button"
                      role="option"
                      aria-selected={originCity === city}
                      onClick={() => {
                        setOriginCity(city);
                        setValidationError(null);
                        setActivePopover(null);
                      }}
                      className="rf-focus block w-full px-3 py-2 text-left text-ink hover:bg-muted-surface transition-colors cursor-pointer"
                    >
                      {city}
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-2 text-ink-muted">
                    Use &ldquo;{originCity.trim()}&rdquo; as departure city
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* Field 2: Destination OR INR Budget */}
          <div className="relative min-w-0">
            <label className="block rounded-md border border-border-subtle bg-surface px-3.5 py-2.5 cursor-text transition-colors focus-within:border-brand">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                {mode === "destination" ? (
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <IndianRupee className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {mode === "destination" ? "Destination" : "Stay & Travel Budget (INR)"}
                </span>
              </span>
              {mode === "destination" ? (
                <input
                  id="hero-destination-input"
                  type="text"
                  role="combobox"
                  aria-autocomplete="list"
                  value={destinationInput}
                  autoComplete="off"
                  aria-label="Destination"
                  aria-expanded={activePopover === "second"}
                  aria-controls="hero-second-listbox"
                  onFocus={() => setActivePopover("second")}
                  onClick={() => setActivePopover("second")}
                  onChange={(e) => {
                    setDestinationInput(e.target.value);
                    setActivePopover("second");
                  }}
                  placeholder="Where to?"
                  className="mt-0.5 w-full bg-transparent text-sm font-medium text-ink placeholder:text-ink-muted/70 outline-none"
                />
              ) : (
                <input
                  id="hero-budget-input"
                  type="text"
                  inputMode="numeric"
                  role="combobox"
                  aria-autocomplete="list"
                  value={budgetInput}
                  autoComplete="off"
                  aria-label="Stay and Travel Budget in INR"
                  aria-expanded={activePopover === "second"}
                  aria-controls="hero-second-listbox"
                  onFocus={() => setActivePopover("second")}
                  onClick={() => setActivePopover("second")}
                  onChange={(e) => {
                    setBudgetInput(e.target.value);
                    setActivePopover("second");
                  }}
                  placeholder="e.g. ₹18,000"
                  className="mt-0.5 w-full bg-transparent text-sm font-medium text-ink tabular-nums placeholder:text-ink-muted/70 outline-none"
                />
              )}
            </label>

            {activePopover === "second" ? (
              <div
                id="hero-second-listbox"
                role="listbox"
                aria-label={
                  mode === "destination" ? "Curated destinations" : "Budget presets"
                }
                className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-md border border-border-subtle bg-surface py-1 text-xs shadow-[0_12px_32px_-16px_rgba(22,26,24,0.28)]"
              >
                {mode === "destination" ? (
                  filteredDestinations.length > 0 ? (
                    filteredDestinations.map((dest) => (
                      <button
                        key={dest.slug}
                        type="button"
                        role="option"
                        aria-selected={destinationInput === dest.label}
                        onClick={() => {
                          setDestinationInput(dest.label);
                          setActivePopover(null);
                        }}
                        className="rf-focus block w-full px-3 py-2 text-left text-ink hover:bg-muted-surface transition-colors cursor-pointer"
                      >
                        {dest.label}
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-ink-muted">
                      No matching destination
                    </div>
                  )
                ) : (
                  filteredBudgets.map((preset) => (
                    <button
                      key={preset.inr}
                      type="button"
                      role="option"
                      aria-selected={budgetInput === preset.label}
                      onClick={() => {
                        setBudgetInput(preset.label);
                        setActivePopover(null);
                      }}
                      className="rf-focus block w-full px-3 py-2 text-left text-ink tabular-nums hover:bg-muted-surface transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>

          {/* Field 3: Travel Dates Popover */}
          <div className="relative min-w-0">
            <button
              id="hero-dates-trigger"
              type="button"
              aria-expanded={activePopover === "dates"}
              onClick={() =>
                setActivePopover((prev) => (prev === "dates" ? null : "dates"))
              }
              className="rf-focus w-full rounded-md border border-border-subtle bg-surface px-3.5 py-2.5 text-left transition-colors hover:border-border-strong cursor-pointer"
            >
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Travel dates</span>
              </span>
              <span className="mt-0.5 block truncate text-sm font-medium text-ink tabular-nums">
                {dateSummary}
              </span>
            </button>

            {activePopover === "dates" ? (
              <div
                role="dialog"
                aria-label="Select trip dates"
                className="absolute left-0 top-full z-30 mt-1.5 w-64 space-y-3 rounded-lg border border-border-subtle bg-surface p-3.5 text-xs shadow-[0_12px_32px_-16px_rgba(22,26,24,0.28)]"
              >
                <div className="font-semibold text-ink">Select Trip Dates</div>
                <div className="space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Departure
                    </span>
                    <input
                      id="hero-start-date-input"
                      type="date"
                      value={startDate}
                      min={todayIso || undefined}
                      onChange={(e) => handleStartDateChange(e.target.value)}
                      className="rf-focus w-full rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-ink tabular-nums outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-ink-muted">Return</span>
                    <input
                      id="hero-end-date-input"
                      type="date"
                      value={endDate}
                      min={minEndIso}
                      onChange={(e) => handleEndDateChange(e.target.value)}
                      className="rf-focus w-full rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-ink tabular-nums outline-none"
                    />
                  </label>
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  onClick={() => setActivePopover(null)}
                >
                  Done
                </Button>
              </div>
            ) : null}
          </div>

          {/* Field 4: Travelers Stepper Popover */}
          <div className="relative min-w-0">
            <button
              id="hero-travelers-trigger"
              type="button"
              aria-expanded={activePopover === "travelers"}
              onClick={() =>
                setActivePopover((prev) => (prev === "travelers" ? null : "travelers"))
              }
              className="rf-focus w-full rounded-md border border-border-subtle bg-surface px-3.5 py-2.5 text-left transition-colors hover:border-border-strong cursor-pointer"
            >
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Travelers</span>
              </span>
              <span className="mt-0.5 block truncate text-sm font-medium text-ink tabular-nums">
                {travelerSummary}
              </span>
            </button>

            {activePopover === "travelers" ? (
              <div
                role="dialog"
                aria-label="Select travelers"
                className="absolute left-0 sm:left-auto sm:right-0 top-full z-30 mt-1.5 w-60 space-y-3 rounded-lg border border-border-subtle bg-surface p-3.5 text-xs shadow-[0_12px_32px_-16px_rgba(22,26,24,0.28)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-ink">Adults</div>
                    <div className="text-[11px] text-ink-muted">Ages 13+</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease adults"
                      onClick={() => setAdults((n) => Math.max(1, n - 1))}
                      className="rf-focus inline-flex h-7 w-7 items-center justify-center rounded border border-border-subtle bg-surface font-semibold text-ink hover:border-border-strong cursor-pointer"
                    >
                      –
                    </button>
                    <span className="w-4 text-center font-semibold text-ink tabular-nums">
                      {adults}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase adults"
                      onClick={() => setAdults((n) => Math.min(8, n + 1))}
                      className="rf-focus inline-flex h-7 w-7 items-center justify-center rounded border border-border-subtle bg-surface font-semibold text-ink hover:border-border-strong cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-ink">Children</div>
                    <div className="text-[11px] text-ink-muted">Ages 2–12</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease children"
                      onClick={() => setChildren((n) => Math.max(0, n - 1))}
                      className="rf-focus inline-flex h-7 w-7 items-center justify-center rounded border border-border-subtle bg-surface font-semibold text-ink hover:border-border-strong cursor-pointer"
                    >
                      –
                    </button>
                    <span className="w-4 text-center font-semibold text-ink tabular-nums">
                      {children}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase children"
                      onClick={() => setChildren((n) => Math.min(6, n + 1))}
                      className="rf-focus inline-flex h-7 w-7 items-center justify-center rounded border border-border-subtle bg-surface font-semibold text-ink hover:border-border-strong cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <Button
                  size="sm"
                  className="w-full"
                  onClick={() => setActivePopover(null)}
                >
                  Apply
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        {validationError ? (
          <p
            role="alert"
            className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-xs font-medium text-danger"
          >
            {validationError}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={navigating}
          loadingText="Opening planner..."
          className="w-full h-11"
        >
          Plan my trip
        </Button>

        <p className="text-[11px] leading-relaxed text-ink-muted">
          Estimated stay and travel costs only — does not include food, local cabs, or
          sightseeing tickets.
        </p>
      </form>
    </Card>
  );
}
