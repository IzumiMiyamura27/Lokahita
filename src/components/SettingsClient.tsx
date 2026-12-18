"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Save, Settings } from "lucide-react";
import { CITIES } from "@/lib/constants";
import LocationPicker from "./LocationPicker";

const SKILL_OPTIONS = [
  "Teaching",
  "Driving & Logistics",
  "Sorting & Packing",
  "Cooking",
  "Medical Aid",
  "Design & Media",
  "Fundraising",
];

interface SettingsUser {
  id: string;
  name: string;
  email: string;
  role: "DONOR" | "VOLUNTEER" | "NGO" | "ADMIN";
  city: string | null;
  lat: number | null;
  lng: number | null;
  skills: string[];
}

function splitCityAndAddress(fullCity: string | null): { address: string; city: string } {
  const raw = (fullCity ?? "").trim();
  if (!raw) return { address: "", city: "" };
  const matched = CITIES.find((c) => raw.toLowerCase().endsWith(c.name.toLowerCase()));
  if (matched) {
    const prefix = raw.slice(0, raw.length - matched.name.length).replace(/,\s*$/, "").trim();
    return { address: prefix, city: matched.name };
  }
  const lastComma = raw.lastIndexOf(",");
  if (lastComma > 0) {
    return {
      address: raw.slice(0, lastComma).trim(),
      city: raw.slice(lastComma + 1).trim(),
    };
  }
  return { address: "", city: raw };
}

export default function SettingsClient({ initialUser }: { initialUser: SettingsUser }) {
  const parsed = splitCityAndAddress(initialUser.city);
  const [name, setName] = useState(initialUser.name);
  const [address, setAddress] = useState(parsed.address);
  const [city, setCity] = useState(parsed.city);
  const [lat, setLat] = useState<number>(initialUser.lat ?? 19.076);
  const [lng, setLng] = useState<number>(initialUser.lng ?? 72.8777);
  const [skills, setSkills] = useState<string[]>(initialUser.skills ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const toggleSkill = (s: string) => {
    setSaved(false);
    setSkills((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim(),
          city,
          lat,
          lng,
          skills,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not save settings.");
      } else {
        setSaved(true);
        window.dispatchEvent(new CustomEvent("lokahita:auth-changed"));
      }
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 pt-32 pb-24 md:px-8">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-marigold/15 text-saffron">
          <Settings className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[0.68rem] font-semibold tracking-[0.22em] text-saffron uppercase">Account Settings</p>
          <h1 className="font-display text-3xl font-medium tracking-tight md:text-4xl">Your profile & address</h1>
        </div>
      </div>

      <p className="mt-3 text-sm text-ink/60">
        Update your name, street address or locality, city, and volunteer preferences so Lokahita can match nearby needs accurately.
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-6 rounded-3xl border border-ink/10 bg-cream p-6 shadow-sm md:p-8">
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label className="block text-[0.7rem] font-semibold tracking-wider text-ink/55 uppercase">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSaved(false);
              }}
              className="mt-1.5 w-full rounded-xl border border-ink/15 bg-paper px-4 py-2.5 text-sm font-medium text-ink outline-none focus:border-marigold"
            />
          </div>

          <div>
            <label className="block text-[0.7rem] font-semibold tracking-wider text-ink/55 uppercase">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={initialUser.email}
              className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-ink/10 bg-parch px-4 py-2.5 text-sm text-ink/50"
            />
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label className="block text-[0.7rem] font-semibold tracking-wider text-ink/55 uppercase">
              Street Address / Locality
            </label>
            <input
              type="text"
              placeholder="e.g. Bandra West, Hill Road"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setSaved(false);
              }}
              className="mt-1.5 w-full rounded-xl border border-ink/15 bg-paper px-4 py-2.5 text-sm font-medium text-ink outline-none focus:border-marigold"
            />
          </div>

          <div>
            <label className="block text-[0.7rem] font-semibold tracking-wider text-ink/55 uppercase">
              City
            </label>
            <input
              type="text"
              list="lokahita-cities"
              value={city}
              onChange={(e) => {
                const nextCity = e.target.value;
                setCity(nextCity);
                const found = CITIES.find((c) => c.name.toLowerCase() === nextCity.trim().toLowerCase());
                if (found) {
                  setLat(found.lat);
                  setLng(found.lng);
                }
                setSaved(false);
              }}
              placeholder="e.g. Mumbai, Pune, Thane"
              className="mt-1.5 w-full rounded-xl border border-ink/15 bg-paper px-4 py-2.5 text-sm font-medium text-ink outline-none focus:border-marigold"
            />
            <datalist id="lokahita-cities">
              {CITIES.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-[0.7rem] font-semibold tracking-wider text-ink/55 uppercase">
            Pin Location / Search Address
          </label>
          <LocationPicker
            address={address}
            city={city}
            lat={lat}
            lng={lng}
            onChange={(picked) => {
              setAddress(picked.address);
              setCity(picked.city);
              setLat(picked.lat);
              setLng(picked.lng);
              setSaved(false);
            }}
          />
        </div>

        {(initialUser.role === "DONOR" || initialUser.role === "VOLUNTEER") && (
          <div>
            <label className="block text-[0.7rem] font-semibold tracking-wider text-ink/55 uppercase">
              Skills & Ways You Can Help
            </label>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {SKILL_OPTIONS.map((s) => {
                const active = skills.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleSkill(s)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? "bg-night text-foam shadow-sm"
                        : "border border-ink/15 bg-paper text-ink/70 hover:border-marigold"
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && <p className="rounded-xl bg-terra/10 px-4 py-2.5 text-xs font-medium text-terra">{error}</p>}
        {saved && (
          <p className="flex items-center gap-2 rounded-xl bg-leaf/10 px-4 py-2.5 text-xs font-semibold text-leaf">
            <CheckCircle2 className="h-4 w-4" /> Your settings have been updated.
          </p>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-night px-7 py-3 text-sm font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
