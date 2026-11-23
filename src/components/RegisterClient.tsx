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
  Lock,
  Mail,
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
  const [skills, setSkills] = useState<string[]>(["Teaching"]);
  const [adminCode, setAdminCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const strength = password.length === 0 ? 0 : password.length < 8 ? 1 : /[A-Z]/.test(password) && /\d/.test(password) ? 3 : 2;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, role, city, skills, adminCode }),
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
              className={`group overflow-hidden rounded-2xl border text-left transition-all ${
                active
                  ? "border-marigold bg-night text-foam shadow-lift"
                  : "border-ink/10 bg-paper hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-card"
              }`}
            >
              <span className="relative block aspect-[4/3] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={r.image}
                  alt=""
                  width={640}
                  height={640}
                  className={`h-full w-full object-cover transition-all duration-500 ${
                    active ? "scale-105" : "opacity-85 group-hover:scale-105 group-hover:opacity-100"
                  }`}
                />
                {active && <span className="absolute inset-0 bg-marigold/15" />}
                <span
                  className={`absolute right-1.5 bottom-1.5 grid h-6 w-6 place-items-center rounded-full ${
                    active ? "bg-marigold text-night" : "bg-paper/85 text-saffron"
                  }`}
                >
                  <r.icon className="h-3 w-3" />
                </span>
              </span>
              <span className="block px-2.5 py-2.5">
                <span className="block text-[0.76rem] leading-tight font-semibold">{r.title}</span>
                <span className={`mt-0.5 block text-[0.58rem] leading-snug ${active ? "text-foam/55" : "text-ink/45"}`}>
                  {r.desc}
                </span>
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
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3.5 text-sm font-medium outline-none focus:border-marigold"
            >
              {CITIES.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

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
