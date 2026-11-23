"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  HeartHandshake,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from "lucide-react";
import AuthShell from "./AuthShell";

type Role = "DONOR" | "NGO" | "ADMIN";

const ROLE_OPTIONS: Array<{
  key: Role;
  label: string;
  desc: string;
  icon: typeof HeartHandshake;
  image: string;
  destination: string;
}> = [
  { key: "DONOR", label: "Donor", desc: "Give money, goods or time", icon: HeartHandshake, image: "/images/role-donor.webp", destination: "/giving" },
  { key: "NGO", label: "NGO", desc: "Raise needs, close them with proof", icon: Building2, image: "/images/role-ngo.webp", destination: "/ngo/dashboard" },
  { key: "ADMIN", label: "Admin", desc: "Review and approve organisations", icon: ShieldCheck, image: "/images/role-admin.webp", destination: "/admin/verifications" },
];

/** Fallback for legacy seeded volunteer fixtures. */
const VOLUNTEER_DESTINATION = "/explore";

function destinationFor(role: string): string {
  return ROLE_OPTIONS.find((o) => o.key === role)?.destination ?? VOLUNTEER_DESTINATION;
}

export default function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const roleParam = (searchParams.get("role") ?? "").toUpperCase();

  const [role, setRole] = useState<Role>(
    (["DONOR", "NGO", "ADMIN"] as const).includes(roleParam as Role) ? (roleParam as Role) : "DONOR",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mismatchRole, setMismatchRole] = useState<Role | null>(null);
  const [flash, setFlash] = useState("");

  function finish(actualRole: string, name: string) {
    window.dispatchEvent(new CustomEvent("lokahita:auth-changed"));
    setFlash(`Signed in successfully as ${name}.`);
    window.setTimeout(() => {
      router.push(next && next.startsWith("/") ? next : destinationFor(actualRole));
      router.refresh();
    }, 650);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMismatchRole(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, role }),
      });
      const data = await res.json();
      if (res.status === 403 && data.expectedRole) {
        setMismatchRole(data.expectedRole);
        setError(data.error);
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "Sign in failed");
      finish(data.user.role, data.user.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  const registerHref = `/register?role=${role.toLowerCase()}${next ? `&next=${encodeURIComponent(next)}` : ""}`;

  return (
    <AuthShell
      overline="Member access"
      heading={
        <>
          Welcome <em className="display-italic text-saffron">back</em>.
        </>
      }
      sub="Sign in with the account type you registered with — each one opens its own workspace."
      footer={
        <span>
          New to Lokahita?{" "}
          <Link href={registerHref} className="font-semibold text-saffron underline underline-offset-4 hover:text-night">
            Create a {ROLE_OPTIONS.find((o) => o.key === role)?.label.toLowerCase()} account
          </Link>
        </span>
      }
    >
      {/* account type selector */}
      <div className="mt-8 grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Account type">
        {ROLE_OPTIONS.map((option) => {
          const active = role === option.key;
          return (
            <button
              key={option.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                setRole(option.key);
                setError("");
                setMismatchRole(null);
              }}
              className={`group overflow-hidden rounded-2xl border text-left transition-all ${
                active
                  ? "border-marigold bg-night text-foam shadow-lift"
                  : "border-ink/10 bg-paper hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-card"
              }`}
            >
              <span className="relative block aspect-[4/3] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={option.image}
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
                  <option.icon className="h-3 w-3" />
                </span>
              </span>
              <span className="block px-2.5 py-2.5">
                <span className="block text-[0.76rem] leading-tight font-semibold">{option.label}</span>
                <span className={`mt-0.5 block text-[0.58rem] leading-snug ${active ? "text-foam/55" : "text-ink/45"}`}>
                  {option.desc}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-[0.66rem] font-semibold tracking-widest text-ink/50 uppercase">
            {ROLE_OPTIONS.find((o) => o.key === role)?.label} account email
          </label>
          <div className="relative">
            <Mail className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-ink/30" />
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              aria-label="Email address"
              className="w-full rounded-xl border border-ink/10 bg-cream py-3.5 pr-4 pl-11 text-sm font-medium outline-none transition-colors focus:border-marigold"
            />
          </div>
        </div>
        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-[0.66rem] font-semibold tracking-widest text-ink/50 uppercase">
            Password
          </label>
          <div className="relative">
            <Lock className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-ink/30" />
            <input
              id="login-password"
              type={show ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              aria-label="Password"
              className="w-full rounded-xl border border-ink/10 bg-cream py-3.5 pr-11 pl-11 text-sm font-medium outline-none transition-colors focus:border-marigold"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute top-1/2 right-4 -translate-y-1/2 text-ink/35 hover:text-ink"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl bg-terra/10 px-4 py-3"
            >
              <p className="flex items-start gap-2 text-[0.8rem] font-medium text-terra">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
              {mismatchRole && (
                <button
                  type="button"
                  onClick={() => {
                    setRole(mismatchRole);
                    setError("");
                    setMismatchRole(null);
                  }}
                  className="mt-2.5 flex items-center gap-1.5 rounded-full bg-terra/15 px-3.5 py-2 text-[0.72rem] font-bold text-terra transition-colors hover:bg-terra hover:text-cream"
                >
                  Switch to {mismatchRole} <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </motion.div>
          )}
          {flash && (
            <motion.p
              role="status"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl bg-leaf/10 px-4 py-3 text-[0.8rem] font-medium text-leaf"
            >
              {flash}
            </motion.p>
          )}
        </AnimatePresence>

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-night py-4 text-[0.9rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
          Sign in as {ROLE_OPTIONS.find((o) => o.key === role)?.label}
        </button>
      </form>
    </AuthShell>
  );
}
