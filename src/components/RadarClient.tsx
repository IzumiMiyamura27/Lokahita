"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Crosshair, Flame, Layers, Loader2, LocateFixed, MapPin, Navigation, Radar as RadarIcon } from "lucide-react";
import { CITIES, DEFAULT_LOCATION } from "@/lib/constants";
import { SectionHeading } from "./ui-bits";
import TopoBackground from "./topo-background";

interface Organisation {
  id: string;
  name: string;
  city: string;
  isVerified: boolean;
  mission: string | null;
  distanceKm: number;
  bearing: number;
  compass: string;
  openNeeds: number;
  urgentNeeds: number;
  categories: string[];
  topNeed: { id: string; title: string; fulfillmentPct: number; urgency: string } | null;
}

interface RadarResponse {
  origin: { lat: number; lng: number; radiusKm: number };
  counts: { organisations: number; openNeeds: number; urgentNeeds: number; nearestKm: number | null };
  organisations: Organisation[];
}

const RADIUS_OPTIONS = [2, 5, 10, 20];
const SIZE = 440;
const CENTRE = SIZE / 2;
const MAX_R = CENTRE - 26;

export default function RadarClient() {
  const [origin, setOrigin] = useState({ lat: DEFAULT_LOCATION.lat, lng: DEFAULT_LOCATION.lng });
  const [originLabel, setOriginLabel] = useState("Mumbai (default)");
  const [radiusKm, setRadiusKm] = useState(20);
  const [data, setData] = useState<RadarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/radar?lat=${origin.lat}&lng=${origin.lng}&radiusKm=${radiusKm}`);
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not scan your area");
      setData(payload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not scan your area");
    } finally {
      setLoading(false);
    }
  }, [origin, radiusKm]);

  useEffect(() => {
    const syncUserLocation = async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) return;
        const me = await res.json();
        const u = me?.user;
        if (typeof u?.lat === "number" && typeof u?.lng === "number") {
          setOrigin({ lat: u.lat, lng: u.lng });
          setOriginLabel(u.city || "Your saved location");
        }
      } catch {
        // Keep default location
      }
    };
    syncUserLocation();
    window.addEventListener("lokahita:auth-changed", syncUserLocation);
    return () => window.removeEventListener("lokahita:auth-changed", syncUserLocation);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setError("This browser cannot share a location. Pick a city instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setOriginLabel("Your current location");
        setLocating(false);
      },
      () => {
        setError("Location permission denied. Pick a city instead.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  const blips = useMemo(() => {
    if (!data) return [];
    return data.organisations.map((org) => {
      const ratio = Math.min(1, org.distanceKm / data.origin.radiusKm);
      const radians = (org.bearing * Math.PI) / 180;
      return {
        org,
        x: CENTRE + Math.sin(radians) * ratio * MAX_R,
        y: CENTRE - Math.cos(radians) * ratio * MAX_R,
      };
    });
  }, [data]);

  const rings = [0.25, 0.5, 0.75, 1];

  return (
    <div className="relative">
      <section className="relative border-b border-ink/10 bg-gradient-to-b from-parch/70 to-paper pt-32 pb-10 md:pt-40">
        {/* ThreeUI Topo Field — leaf-tinted topography behind the header */}
        <TopoBackground hue={145} saturation={1.1} speed={0.7} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-paper/92 via-paper/82 to-paper" />
        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <SectionHeading
            overline="Proximity radar"
            title={
              <>
                Who needs help <em className="display-italic text-saffron">near you</em>.
              </>
            }
            sub="Scan for verified organisations within range of where you actually are. Distance and direction are computed from live coordinates, not a curated list."
          />

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={useMyLocation}
              disabled={locating}
              className="flex items-center gap-2 rounded-full bg-night px-5 py-3 text-[0.8rem] font-semibold text-foam transition-all hover:bg-saffron disabled:opacity-50"
            >
              {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
              Use my location
            </button>

            <select
              value={originLabel.startsWith("Your") ? "" : originLabel}
              onChange={(e) => {
                const city = CITIES.find((c) => c.name === e.target.value);
                if (city) {
                  setOrigin({ lat: city.lat, lng: city.lng });
                  setOriginLabel(city.name);
                }
              }}
              aria-label="Scan from city"
              className="rounded-full border border-ink/12 bg-cream px-5 py-3 text-[0.8rem] font-semibold outline-none focus:border-marigold"
            >
              <option value="">Scan from a city…</option>
              {CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 rounded-full border border-ink/12 bg-cream p-1.5">
              {RADIUS_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadiusKm(r)}
                  className={`rounded-full px-3.5 py-1.5 text-[0.74rem] font-bold transition-all ${
                    radiusKm === r ? "bg-night text-foam" : "text-ink/55 hover:text-ink"
                  }`}
                >
                  {r} km
                </button>
              ))}
            </div>
          </div>

          <p className="mt-3 flex items-center gap-1.5 text-[0.75rem] text-ink/50">
            <MapPin className="h-3.5 w-3.5 text-saffron" />
            Scanning from <span className="font-semibold text-ink/70">{originLabel}</span> ·{" "}
            {origin.lat.toFixed(3)}, {origin.lng.toFixed(3)}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 md:px-8">
        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-terra/25 bg-terra/10 px-4 py-3 text-[0.82rem] font-medium text-terra">
            {error}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,480px)_1fr]">
          {/* ---------------- radar scope ---------------- */}
          <div className="mx-auto w-full max-w-[480px]">
            <div className="relative overflow-hidden rounded-[1.8rem] border border-ink/10 bg-night p-4 shadow-lift">
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full" role="img" aria-label="Radar of nearby organisations">
                <defs>
                  <radialGradient id="scopeGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#2E6B4F" stopOpacity="0.35" />
                    <stop offset="70%" stopColor="#0B1611" stopOpacity="0.1" />
                    <stop offset="100%" stopColor="#0B1611" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="sweepFade" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#E39A2D" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#E39A2D" stopOpacity="0" />
                  </linearGradient>
                </defs>

                <circle cx={CENTRE} cy={CENTRE} r={MAX_R} fill="url(#scopeGlow)" />

                {/* range rings */}
                {rings.map((ratio) => (
                  <g key={ratio}>
                    <circle
                      cx={CENTRE}
                      cy={CENTRE}
                      r={MAX_R * ratio}
                      fill="none"
                      stroke="#EFB04A"
                      strokeOpacity={ratio === 1 ? 0.45 : 0.16}
                      strokeWidth={ratio === 1 ? 1.5 : 1}
                      strokeDasharray={ratio === 1 ? "none" : "3 6"}
                    />
                    <text
                      x={CENTRE + 4}
                      y={CENTRE - MAX_R * ratio + 12}
                      fill="#EFB04A"
                      fillOpacity="0.5"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {Math.round(radiusKm * ratio)}km
                    </text>
                  </g>
                ))}

                {/* cross hairs */}
                <line x1={CENTRE} y1={CENTRE - MAX_R} x2={CENTRE} y2={CENTRE + MAX_R} stroke="#EFB04A" strokeOpacity="0.12" />
                <line x1={CENTRE - MAX_R} y1={CENTRE} x2={CENTRE + MAX_R} y2={CENTRE} stroke="#EFB04A" strokeOpacity="0.12" />
                {["N", "E", "S", "W"].map((dir, i) => {
                  const pos = [
                    { x: CENTRE, y: CENTRE - MAX_R - 8 },
                    { x: CENTRE + MAX_R + 10, y: CENTRE + 4 },
                    { x: CENTRE, y: CENTRE + MAX_R + 16 },
                    { x: CENTRE - MAX_R - 12, y: CENTRE + 4 },
                  ][i];
                  return (
                    <text key={dir} x={pos.x} y={pos.y} fill="#FBF8F0" fillOpacity="0.4" fontSize="10" textAnchor="middle" fontWeight="bold">
                      {dir}
                    </text>
                  );
                })}

                {/* sweeping beam — rotates strictly around the scope centre */}
                <g
                  className="radar-spin"
                  style={{ transformOrigin: `${CENTRE}px ${CENTRE}px` }}
                >
                  <path
                    d={`M ${CENTRE} ${CENTRE} L ${CENTRE} ${CENTRE - MAX_R} A ${MAX_R} ${MAX_R} 0 0 1 ${
                      CENTRE + MAX_R * Math.sin(Math.PI / 3)
                    } ${CENTRE - MAX_R * Math.cos(Math.PI / 3)} Z`}
                    fill="url(#sweepFade)"
                  />
                  <line x1={CENTRE} y1={CENTRE} x2={CENTRE} y2={CENTRE - MAX_R} stroke="#E39A2D" strokeWidth="1.5" strokeOpacity="0.8" />
                </g>

                {/* you */}
                <circle cx={CENTRE} cy={CENTRE} r="5" fill="#E39A2D" />
                <circle cx={CENTRE} cy={CENTRE} r="11" fill="none" stroke="#E39A2D" strokeOpacity="0.4">
                  <animate attributeName="r" values="7;17;7" dur="2.6s" repeatCount="indefinite" />
                  <animate attributeName="stroke-opacity" values="0.6;0;0.6" dur="2.6s" repeatCount="indefinite" />
                </circle>

                {/* organisation blips */}
                {blips.map(({ org, x, y }, index) => {
                  const isActive = active === org.id;
                  const colour = org.urgentNeeds > 0 ? "#C4553B" : org.openNeeds > 0 ? "#3E7C59" : "#8FA893";
                  return (
                    <motion.g
                      key={org.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.1 * index, duration: 0.5 }}
                      onMouseEnter={() => setActive(org.id)}
                      onMouseLeave={() => setActive(null)}
                      style={{ cursor: "pointer" }}
                    >
                      <circle cx={x} cy={y} r={isActive ? 9 : 6} fill={colour} />
                      {org.urgentNeeds > 0 && (
                        <circle cx={x} cy={y} r="6" fill="none" stroke={colour} strokeWidth="1.5">
                          <animate attributeName="r" values="6;15;6" dur="2s" repeatCount="indefinite" />
                          <animate attributeName="stroke-opacity" values="0.8;0;0.8" dur="2s" repeatCount="indefinite" />
                        </circle>
                      )}
                      <text
                        x={x}
                        y={y - 13}
                        fill="#FBF8F0"
                        fillOpacity={isActive ? 1 : 0.65}
                        fontSize="9.5"
                        textAnchor="middle"
                        fontWeight={isActive ? "bold" : "normal"}
                      >
                        {org.name.length > 18 ? `${org.name.slice(0, 17)}…` : org.name}
                      </text>
                    </motion.g>
                  );
                })}
              </svg>

              {loading && (
                <div className="absolute inset-0 grid place-items-center bg-night/70 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-3">
                    <RadarIcon className="h-7 w-7 animate-spin text-marigold" />
                    <p className="text-[0.74rem] font-semibold tracking-widest text-foam/70 uppercase">Scanning…</p>
                  </div>
                </div>
              )}
            </div>

            {data && (
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { label: "In range", value: data.counts.organisations, icon: Crosshair },
                  { label: "Open needs", value: data.counts.openNeeds, icon: Layers },
                  { label: "Urgent", value: data.counts.urgentNeeds, icon: Flame },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl border border-ink/10 bg-cream px-3 py-3 text-center shadow-card">
                    <s.icon className="mx-auto h-4 w-4 text-saffron" />
                    <p className="font-display mt-1.5 text-[1.35rem] leading-none font-semibold">{s.value}</p>
                    <p className="mt-1 text-[0.56rem] font-bold tracking-widest text-ink/45 uppercase">{s.label}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ---------------- contact list ---------------- */}
          <div>
            <h2 className="font-display text-[1.7rem] font-medium">
              {data?.organisations.length ?? 0} organisation{data?.organisations.length === 1 ? "" : "s"} within {radiusKm} km
            </h2>
            <p className="mt-1 text-[0.8rem] text-ink/50">Sorted by distance. Red blips have urgent needs open right now.</p>

            <div className="mt-6 space-y-3">
              <AnimatePresence mode="popLayout">
                {(data?.organisations ?? []).map((org, index) => (
                  <motion.div
                    key={org.id}
                    layout
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ delay: index * 0.04 }}
                    onMouseEnter={() => setActive(org.id)}
                    onMouseLeave={() => setActive(null)}
                    className={`rounded-2xl border bg-cream p-5 transition-all ${
                      active === org.id ? "border-marigold shadow-lift" : "border-ink/10 shadow-card"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-[1.15rem] leading-snug font-medium">{org.name}</p>
                        <p className="mt-0.5 truncate text-[0.74rem] text-ink/50">{org.mission || org.city}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-display text-[1.3rem] leading-none font-semibold text-saffron">
                          {org.distanceKm < 1 ? `${Math.round(org.distanceKm * 1000)} m` : `${org.distanceKm.toFixed(1)} km`}
                        </p>
                        <p className="mt-1 flex items-center justify-end gap-1 text-[0.62rem] font-bold tracking-widest text-ink/40 uppercase">
                          <Navigation className="h-2.5 w-2.5" style={{ transform: `rotate(${org.bearing}deg)` }} />
                          {org.compass}
                        </p>
                      </div>
                    </div>

                    {org.topNeed && (
                      <div className="mt-3 rounded-xl bg-parch/70 px-4 py-3">
                        <p className="text-[0.6rem] font-bold tracking-widest text-ink/45 uppercase">Most pressing</p>
                        <Link href={`/needs/${org.topNeed.id}`} className="font-display mt-1 block text-[0.95rem] font-medium hover:text-saffron">
                          {org.topNeed.title}
                        </Link>
                        <p className="mt-1 text-[0.68rem] text-ink/50">
                          {org.topNeed.fulfillmentPct}% fulfilled · {org.topNeed.urgency.toLowerCase()} urgency
                        </p>
                      </div>
                    )}

                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-ink/8 pt-3.5">
                      <span className="flex flex-wrap items-center gap-2 text-[0.7rem] text-ink/55">
                        <span className="font-semibold text-ink/75">{org.openNeeds} open</span>
                        {org.urgentNeeds > 0 && (
                          <span className="rounded-full bg-terra/12 px-2.5 py-1 text-[0.62rem] font-bold text-terra uppercase">
                            {org.urgentNeeds} urgent
                          </span>
                        )}
                        {org.categories.slice(0, 2).map((c) => (
                          <span key={c} className="rounded-full bg-ink/6 px-2.5 py-1 text-[0.6rem] font-semibold text-ink/55">
                            {c.replace("_", " ").toLowerCase()}
                          </span>
                        ))}
                      </span>
                      <Link
                        href={`/ngos/${org.id}`}
                        className="rounded-full bg-night px-4 py-2 text-[0.72rem] font-semibold text-foam transition-colors hover:bg-saffron"
                      >
                        View organisation
                      </Link>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>

              {!loading && data?.organisations.length === 0 && (
                <div className="rounded-2xl border border-dashed border-ink/20 bg-cream/60 px-6 py-14 text-center">
                  <RadarIcon className="mx-auto h-8 w-8 text-ink/25" />
                  <p className="font-display mt-4 text-xl text-ink/55">Nothing inside {radiusKm} km.</p>
                  <p className="mx-auto mt-2 max-w-xs text-sm text-ink/50">
                    Widen the range or scan from another city — organisations join every week.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
