"use client";

import { useEffect, useRef, useState } from "react";
import { ConstellationField } from "@designcodeio/threeui";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* ConstellationField — Topo Field                                     */
/* Exact registered source via @designcodeio/threeui (MIT).            */
/* The shader emits white elevation bands on dark; the final-frame     */
/* grade re-tints them toward the site palette via hue/saturation/     */
/* brightness props. Employer brand: marigold ≈ hue 36, leaf ≈ 145.    */
/* ------------------------------------------------------------------ */

export default function TopoBackground({
  className,
  hue = 36,
  saturation = 1.15,
  speed = 1,
  mode = "dark",
}: {
  className?: string;
  /** Final-frame hue rotation in degrees. 36 = marigold, 145 = leaf. */
  hue?: number;
  saturation?: number;
  speed?: number;
  mode?: "dark" | "light" | "auto";
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [inView, setInView] = useState(true);

  useEffect(() => setMounted(true), []);

  // Deviation only in lifecycle: the WebGL frame mounts when visible and
  // eases off-screen rendering, mirroring the library's lazy pattern.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: "160px" },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const reduceMotion = typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  return (
    <div ref={hostRef} className={cn("t3ui-frame", className)} aria-hidden="true">
      {mounted && inView && (
        <ConstellationField
          variant="topo-field"
          mode={mode}
          speed={reduceMotion ? 0 : speed}
          size={1.0}
          gap={2}
          length={1.0}
          density={1.0}
          strokeWidth={1}
          opacity={1.0}
          hue={hue}
          saturation={saturation}
          brightness={1.0}
          className="h-full w-full"
        />
      )}
    </div>
  );
}
