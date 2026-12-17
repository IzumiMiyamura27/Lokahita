"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  Eye,
  EyeOff,
  HandHeart,
  HeartHandshake,
  Loader2,
  LocateFixed,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import { CITIES } from "@/lib/constants";
import AuthShell from "./AuthShell";

type Role = "DONOR" | "NGO" | "ADMIN";

const ROLES: Array<{ key: Role; title: string; desc: string; icon: typeof HeartHandshake; image: string }> = [
  { key: "DONOR", title: "Donor", desc: "Give money, goods or time", icon: HeartHandshake, image: "/images/role-donor.webp" },
  { key: "NGO", title: "NGO", desc: "Raise needs, close them with proof", icon: Building2, image: "/images/role-ngo.webp" },
  { key: "ADMIN", title: "Admin", desc: "Review and approve organisations", icon: ShieldCheck, image: "/images/role-admin.webp" },
];

const ALL_SKILLS = ["Teaching", "Driving & Logistics", "Medical Aid", "Cooking", "Sorting & Packing", "Design & Media", "Accounting", "Field Work"];

const DESTINATIONS: Record<Role, string> = {
  DONOR: "/explore",
  NGO: "/ngo/verify",
  ADMIN: "/admin/verifications",
};

export default function RegisterClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [role, setRole] = useState<Role>("DONOR");
  const [city, setCity] = useState("Mumbai");
  const [locality, setLocality] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMsg, setLocationMsg] = useState("");
  const [skills, setSkills] = useState<string[]>(["Teaching"]);
  const [adminCode, setAdminCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const strength = password.length === 0 ? 0 : password.length < 8 ? 1 : /[A-Z]/.test(password) && /\d/.test(password) ? 3 : 2;

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocationMsg("Geolocation is not supported by your browser.");
      return;
    }
    setLocating(true);
    setLocationMsg("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng });
        // Find nearest known city as default
        let nearest = CITIES[0];
        let bestDist = Infinity;
        for (const c of CITIES) {
          const d = Math.hypot(c.lat - lat, c.lng - lng);
          if (d < bestDist) {
            bestDist = d;
            nearest = c;
          }
        }
        setCity(nearest.name);
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
            { headers: { Accept: "application/json" } },
          );
          if (res.ok) {
            const geo = (await res.json()) as {
              address?: { suburb?: string; neighbourhood?: string; city_district?: string; city?: string; town?: string; state_district?: string };
            };
            const area = geo.address?.suburb || geo.address?.neighbourhood || geo.address?.city_district || "";
            const detectedCity = geo.address?.city || geo.address?.town || geo.address?.state_district || "";
            const matchedCity = CITIES.find((c) => detectedCity.toLowerCase().includes(c.name.toLowerCase()));
            if (matchedCity) setCity(matchedCity.name);
            if (area) setLocality(area);
          }
        } catch {
          // Reverse geocoding is optional; coordinates and nearest city are already set
        }
        setLocationMsg(`GPS location captured (${lat.toFixed(3)}, ${lng.toFixed(3)})`);
        setLocating(false);
      },
      () => {
        setLocationMsg("Could not access GPS — please select your city and area manually.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          city,
          locality: role === "DONOR" || role === "NGO" ? locality : undefined,
          lat: role === "DONOR" || role === "NGO" ? coords?.lat : undefined,
          lng: role === "DONOR" || role === "NGO" ? coords?.lng : undefined,
          skills,
          adminCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Registration failed");
      window.dispatchEvent(new CustomEvent("lokahita:auth-changed"));
      setSuccess("Account created successfully. Preparing your workspace.");
      window.setTimeout(() => {
        router.push(next && next.startsWith("/") ? next : DESTINATIONS[role]);
        router.refresh();
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      layout="stacked"
      overline="Join Lokahita"
      heading={
        <>
          Take a seat at the <em className="display-italic text-leaf">ledger of good</em>.
        </>
      }
      sub="One account for giving, volunteering or running your NGO — every action you take lands on the public trust ledger."
      footer={
        <span>
          Already a member?{" "}
          <Link
            href={`/login?role=${role.toLowerCase()}${next ? `&next=${encodeURIComponent(next)}` : ""}`}
            className="font-semibold text-saffron underline underline-offset-4 hover:text-night"
          >
            Sign in as {ROLES.find((r) => r.key === role)?.title.toLowerCase()}
          </Link>
        </span>
      }
    >
      {/* role cards */}
      <div className="mt-8 grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Account type">
        {ROLES.map((r) => {
          const active = role === r.key;
          return (
            <button
              key={r.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setRole(r.key)}
              className={`group flex flex-col items-center justify-center rounded-2xl border p-4 text-center transition-all ${
                active
                  ? "border-marigold bg-night text-foam shadow-lift"
                  : "border-ink/10 bg-paper hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-card text-ink"
              }`}
            >
              <span
                className={`grid h-12 w-12 place-items-center rounded-2xl transition-all duration-300 ${
                  active
                    ? "bg-marigold text-night shadow-sm scale-105"
                    : "bg-ink/5 text-ink/70 group-hover:bg-marigold/20 group-hover:text-saffron"
                }`}
              >
                <r.icon className="h-6 w-6" />
              </span>
              <span className="mt-2.5 block text-xs font-bold leading-tight">{r.title}</span>
              <span className={`mt-0.5 block text-[0.62rem] leading-snug ${active ? "text-foam/60" : "text-ink/45"}`}>
                {r.desc}
              </span>
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} className="mt-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-[0.66rem] font-semibold tracking-widest text-ink/50 uppercase">Full name</label>
          <div className="relative">
            <User className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-ink/30" />
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-ink/10 bg-cream py-3.5 pr-4 pl-11 text-sm font-medium outline-none placeholder:text-ink/30 focus:border-marigold"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[0.66rem] font-semibold tracking-widest text-ink/50 uppercase">Email</label>
            <div className="relative">
              <Mail className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-ink/30" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                aria-label="Email address"
                className="w-full rounded-xl border border-ink/10 bg-cream py-3.5 pr-4 pl-11 text-sm font-medium outline-none focus:border-marigold"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-[0.66rem] font-semibold tracking-widest text-ink/50 uppercase">City</label>
            <select
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setCoords(null);
                setLocationMsg("");
              }}
              className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3.5 text-sm font-medium outline-none focus:border-marigold"
            >
              {CITIES.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

        {(role === "DONOR" || role === "NGO") && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="rounded-2xl border border-ink/12 bg-parch/45 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="register-locality" className="text-[0.66rem] font-semibold tracking-widest text-ink/55 uppercase">
                {role === "NGO" ? "Organisation Location / Area" : "Your Location / Area"}
              </label>
              <button
                type="button"
                onClick={detectLocation}
                disabled={locating}
                className="inline-flex items-center gap-1.5 rounded-full bg-night px-3 py-1 text-[0.68rem] font-semibold text-foam transition-colors hover:bg-saffron disabled:opacity-50"
              >
                {locating ? <Loader2 className="h-3 w-3 animate-spin" /> : <LocateFixed className="h-3 w-3 text-marigold" />}
                {locating ? "Detecting..." : "Use my location"}
              </button>
            </div>
            <div className="relative mt-2">
              <MapPin className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-saffron" />
              <input
                id="register-locality"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                placeholder={`Locality or area in ${city} (e.g. ${CITIES.find((c) => c.name === city)?.localities[0] ?? "Andheri"})`}
                className="w-full rounded-xl border border-ink/10 bg-cream py-2.5 pr-4 pl-10 text-sm font-medium outline-none placeholder:text-ink/35 focus:border-marigold"
              />
            </div>
            {locationMsg && (
              <p className={`mt-1.5 text-[0.68rem] font-medium ${coords ? "text-leaf" : "text-terra"}`}>
                {locationMsg}
              </p>
            )}
          </motion.div>
        )}

        <div>
          <label className="mb-1.5 block text-[0.66rem] font-semibold tracking-widest text-ink/50 uppercase">Password</label>
          <div className="relative">
            <Lock className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-ink/30" />
            <input
              type={show ? "text" : "password"}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              aria-label="Password, minimum 8 characters"
              className="w-full rounded-xl border border-ink/10 bg-cream py-3.5 pr-11 pl-11 text-sm font-medium outline-none focus:border-marigold"
            />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute top-1/2 right-4 -translate-y-1/2 text-ink/35 hover:text-ink" aria-label="Toggle password visibility">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {password.length > 0 && (
            <div className="mt-2 flex items-center gap-1.5">
              {[1, 2, 3].map((i) => (
                <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${strength >= i ? (strength === 1 ? "bg-terra" : strength === 2 ? "bg-marigold" : "bg-leaf") : "bg-ink/10"}`} />
              ))}
              <span className="ml-1 text-[0.62rem] font-semibold text-ink/45">{strength === 1 ? "Weak" : strength === 2 ? "Good" : "Strong"}</span>
            </div>
          )}
        </div>

        {role === "DONOR" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}>
            <label className="mb-1.5 block text-[0.66rem] font-semibold tracking-widest text-ink/50 uppercase">Skills you can volunteer (optional)</label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_SKILLS.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setSkills((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))}
                  className={`rounded-full border px-3 py-1.5 text-[0.68rem] font-semibold transition-all ${
                    skills.includes(s) ? "border-leaf bg-leaf/12 text-leaf" : "border-ink/12 bg-cream text-ink/55 hover:border-ink/30"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {role === "NGO" && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-start gap-2 rounded-xl bg-marigold/10 px-4 py-3 text-[0.76rem] text-ink/65">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-saffron" />
            After creating your account you&apos;ll continue to the verification wizard for PAN, Darpan, 80G and bank proof checks.
          </motion.p>
        )}

        {role === "ADMIN" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}>
            <label htmlFor="admin-code" className="mb-1.5 block text-[0.66rem] font-semibold tracking-widest text-ink/50 uppercase">
              Operations access code
            </label>
            <input
              id="admin-code"
              value={adminCode}
              onChange={(e) => setAdminCode(e.target.value.toUpperCase())}
              aria-label="Operations access code"
              className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3.5 font-mono text-sm font-medium tracking-wider outline-none focus:border-marigold"
            />
            <p className="mt-1.5 text-[0.68rem] text-ink/45">
              Admin accounts can read applicant identity documents, so they require a code issued by Lokahita operations.
            </p>
          </motion.div>
        )}

        <AnimatePresence>
          {error && (
            <motion.p role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-start gap-2 rounded-xl bg-terra/10 px-4 py-3 text-[0.8rem] font-medium text-terra">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </motion.p>
          )}
          {success && (
            <motion.p role="status" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 rounded-xl bg-leaf/10 px-4 py-3 text-[0.8rem] font-medium text-leaf">
              <ShieldCheck className="h-4 w-4 shrink-0" /> {success}
            </motion.p>
          )}
        </AnimatePresence>

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-marigold py-4 text-[0.9rem] font-bold text-night transition-all hover:bg-marigold-2 hover:shadow-lift disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          Create my account
        </button>
      </form>
    </AuthShell>
  );
}
