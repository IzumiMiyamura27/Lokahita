"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Navigation, Search } from "lucide-react";

const LeafletMapInner = dynamic(() => import("./LeafletMapInner"), {
  ssr: false,
  loading: () => (
    <div className="grid h-56 w-full place-items-center rounded-2xl border border-ink/12 bg-parch text-xs text-ink/50">
      Loading interactive map…
    </div>
  ),
});

export interface PickedLocation {
  address: string;
  city: string;
  lat: number;
  lng: number;
  label?: string;
}

interface SearchHit {
  label: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
}

export default function LocationPicker({
  address,
  city,
  lat,
  lng,
  onChange,
  mapHeightClass = "h-56",
  showMap = true,
}: {
  address: string;
  city: string;
  lat: number;
  lng: number;
  onChange: (next: PickedLocation) => void;
  mapHeightClass?: string;
  showMap?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [open, setOpen] = useState(false);
  const [geoError, setGeoError] = useState("");
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/location/search?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as { results?: SearchHit[] };
        setHits(data.results ?? []);
        setOpen(true);
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);

  const reverseLookup = async (nextLat: number, nextLng: number) => {
    setReversing(true);
    setGeoError("");
    try {
      const res = await fetch(`/api/location/reverse?lat=${nextLat}&lng=${nextLng}`);
      const data = (await res.json()) as SearchHit;
      if (res.ok && data.city) {
        onChange({
          address: data.address || "",
          city: data.city,
          lat: nextLat,
          lng: nextLng,
          label: data.label,
        });
      } else {
        onChange({ address, city, lat: nextLat, lng: nextLng });
      }
    } catch {
      onChange({ address, city, lat: nextLat, lng: nextLng });
    } finally {
      setReversing(false);
    }
  };

  const detectCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeoError("Location detection is not supported in this browser.");
      return;
    }
    setLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5));
        const nextLng = Number(pos.coords.longitude.toFixed(5));
        await reverseLookup(nextLat, nextLng);
        setLocating(false);
      },
      () => {
        setGeoError("Location permission denied. Search or click on the map instead.");
        setLocating(false);
      },
      { timeout: 8000 },
    );
  };

  return (
    <div className="space-y-3" ref={wrapRef}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink/40" />
          <input
            type="text"
            value={search}
            onFocus={() => hits.length > 0 && setOpen(true)}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search area, street, or city (e.g. Kothrud, Pune)"
            className="w-full rounded-xl border border-ink/15 bg-paper py-2.5 pr-9 pl-10 text-sm text-ink placeholder:text-ink/40 outline-none focus:border-marigold"
          />
          {searching && (
            <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-saffron" />
          )}

          {open && hits.length > 0 && (
            <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-ink/12 bg-cream p-1.5 shadow-lift">
              {hits.map((h) => (
                <button
                  key={`${h.label}-${h.lat}-${h.lng}`}
                  type="button"
                  onClick={() => {
                    onChange({
                      address: h.address,
                      city: h.city,
                      lat: h.lat,
                      lng: h.lng,
                      label: h.label,
                    });
                    setSearch(h.label);
                    setOpen(false);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors hover:bg-marigold/15"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron" />
                  <span className="font-medium text-ink">{h.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={detectCurrentLocation}
          disabled={locating}
          className="inline-flex items-center gap-1.5 rounded-xl border border-ink/15 bg-paper px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:border-marigold hover:text-saffron disabled:opacity-50"
        >
          {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5 text-saffron" />}
          {locating ? "Locating…" : "Use GPS"}
        </button>
      </div>

      {showMap && (
        <div className="space-y-1.5">
          <LeafletMapInner
            lat={lat}
            lng={lng}
            heightClass={mapHeightClass}
            draggable
            onPick={(pLat, pLng) => reverseLookup(pLat, pLng)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[0.7rem] text-ink/55">
            <span>
              {reversing
                ? "Resolving address from pin…"
                : "Click anywhere on the map or drag the pin to fine-tune your exact location."}
            </span>
            <span className="font-mono">
              {lat.toFixed(4)}, {lng.toFixed(4)}
            </span>
          </div>
        </div>
      )}

      {geoError && <p className="text-xs font-medium text-terra">{geoError}</p>}
    </div>
  );
}
