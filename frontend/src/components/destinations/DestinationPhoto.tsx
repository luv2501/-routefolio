"use client";

import * as React from "react";
import Image from "next/image";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DestinationPhotoProps {
  src: string;
  alt: string;
  name: string;
  state: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}

/**
 * Renders verified open-licensed destination photography with zero-cost static delivery
 * and a calm editorial fallback if an external host fails temporarily.
 */
export function DestinationPhoto({
  src,
  alt,
  name,
  state,
  sizes,
  priority = false,
  className,
}: DestinationPhotoProps) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const hasFailed = !src || failedSrc === src;

  if (hasFailed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted-surface p-4 text-center text-ink-muted"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sage text-sage-fg">
          <MapPin className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-ink">{name}</p>
          <p className="text-[11px] text-ink-muted">{state}</p>
        </div>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      unoptimized
      priority={priority}
      referrerPolicy="no-referrer"
      sizes={sizes}
      onError={() => setFailedSrc(src)}
      className={cn("object-cover object-center", className)}
    />
  );
}
