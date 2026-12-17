"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  verified?: boolean;
  onClick?: () => void;
}

function useIsDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const check = () => setDark(document.documentElement.classList.contains("dark"));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

function makePinIcon(color = "#d97706", size = 28) {
  return L.divIcon({
    className: "lokahita-map-pin",
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
    html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.35))"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="#ffffff" stroke="none"/></svg>`,
  });
}

export default function LeafletMapInner({
  lat,
  lng,
  zoom = 13,
  heightClass = "h-56",
  draggable = true,
  radiusKm,
  markers = [],
  onPick,
}: {
  lat: number;
  lng: number;
  zoom?: number;
  heightClass?: string;
  draggable?: boolean;
  radiusKm?: number;
  markers?: MapMarker[];
  onPick?: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const pinRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const extraLayerRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const isDark = useIsDark();

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom,
      zoomControl: true,
      attributionControl: true,
    });

    const tileUrl = isDark
      ? "/api/location/tile/{z}/{x}/{y}?theme=dark"
      : "/api/location/tile/{z}/{x}/{y}?theme=light";

    const tileLayer = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap &copy; Geoapify",
    }).addTo(map);

    const pin = L.marker([lat, lng], {
      draggable,
      icon: makePinIcon("#e07b19", 30),
    }).addTo(map);

    if (draggable) {
      pin.on("dragend", () => {
        const pos = pin.getLatLng();
        onPickRef.current?.(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
      });
    }

    if (onPickRef.current) {
      map.on("click", (e: L.LeafletMouseEvent) => {
        const { lat: cLat, lng: cLng } = e.latlng;
        pin.setLatLng([cLat, cLng]);
        onPickRef.current?.(Number(cLat.toFixed(5)), Number(cLng.toFixed(5)));
      });
    }

    const extraLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileRef.current = tileLayer;
    pinRef.current = pin;
    extraLayerRef.current = extraLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      pinRef.current = null;
      circleRef.current = null;
      extraLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch light/dark Carto tiles live
  useEffect(() => {
    if (!tileRef.current) return;
    tileRef.current.setUrl(
      isDark
        ? "/api/location/tile/{z}/{x}/{y}?theme=dark"
        : "/api/location/tile/{z}/{x}/{y}?theme=light",
    );
  }, [isDark]);

  // Sync center, main pin, and optional radius circle
  useEffect(() => {
    const map = mapRef.current;
    const pin = pinRef.current;
    if (!map || !pin) return;

    pin.setLatLng([lat, lng]);
    map.setView([lat, lng], map.getZoom(), { animate: true });

    if (radiusKm && radiusKm > 0) {
      if (!circleRef.current) {
        circleRef.current = L.circle([lat, lng], {
          radius: radiusKm * 1000,
          color: "#e07b19",
          weight: 1.5,
          fillColor: "#f59e0b",
          fillOpacity: 0.09,
        }).addTo(map);
      } else {
        circleRef.current.setLatLng([lat, lng]);
        circleRef.current.setRadius(radiusKm * 1000);
      }
    } else if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }
  }, [lat, lng, radiusKm]);

  // Sync extra markers (e.g., NGO pins on Radar)
  useEffect(() => {
    const group = extraLayerRef.current;
    if (!group) return;
    group.clearLayers();
    for (const m of markers) {
      const marker = L.marker([m.lat, m.lng], {
        icon: makePinIcon(m.verified ? "#15803d" : "#4c1d95", 26),
      });
      const safeTitle = m.title.replace(/</g, "&lt;");
      const safeSub = (m.subtitle ?? "").replace(/</g, "&lt;");
      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:140px"><strong>${safeTitle}</strong>${
          safeSub ? `<div style="font-size:12px;opacity:0.75;margin-top:2px">${safeSub}</div>` : ""
        }</div>`,
      );
      if (m.onClick) {
        marker.on("click", m.onClick);
      }
      marker.addTo(group);
    }
  }, [markers]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-2xl border border-ink/12 bg-parch ${heightClass}`}
      style={{ zIndex: 1 }}
    />
  );
}
