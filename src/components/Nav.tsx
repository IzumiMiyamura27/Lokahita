"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, ChevronDown, Layers, LogOut, Menu, Settings, ShieldCheck, Sparkles, User, X } from "lucide-react";
import { ThemeToggleButton } from "./theme-toggle";
import LanguageSwitcher from "./LanguageSwitcher";

const PUBLIC_LINKS = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/radar", label: "Radar" },
  { href: "/ngos", label: "Organisations" },
  { href: "/about", label: "About" },
];

interface Me {
  user: { id: string; name: string; email: string; role: "DONOR" | "VOLUNTEER" | "NGO" | "ADMIN"; city: string | null; skills: string[] };
  ngo: { id: string; name: string; isVerified: boolean; badge: string } | null;
}

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <Link href="/" aria-label="Lokahita home" className="group flex min-w-0 items-center gap-2.5">
      <span className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-xl border border-marigold/35 bg-night text-marigold shadow-sm transition-transform duration-500 group-hover:scale-105">
        <svg viewBox="0 0 24 24" className="h-5.5 w-5.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3.5c2.2 2.4 3.4 4.7 3.4 7.1 0 2.1-1.5 3.9-3.4 4.4-1.9-.5-3.4-2.3-3.4-4.4 0-2.4 1.2-4.7 3.4-7.1Z" fill="currentColor" fillOpacity="0.2" />
          <path d="M5.2 11.5c2.6.2 4.9 1.6 6.8 4 1.9-2.4 4.2-3.8 6.8-4-.2 4.3-3.1 7-6.8 7-3.7 0-6.6-2.7-6.8-7Z" />
          <circle cx="12" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      </span>
      <span className="leading-none">
        <span className={`font-display text-[1.35rem] font-semibold tracking-tight ${dark ? "text-foam" : "text-ink"}`}>
          Lokahita
        </span>
        <span className={`block text-[0.55rem] font-medium tracking-[0.28em] uppercase ${dark ? "text-foam/60" : "text-ink/55"}`}>
          लोकहिताय · for all
        </span>
      </span>
    </Link>
  );
}

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const isAuthRoute = pathname === "/login" || pathname === "/register";

  const fetchMe = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      setMe(res.ok ? await res.json() : null);
    } catch {
      setMe(null);
    }
  }, []);

  useEffect(() => {
    fetchMe();
    const onChanged = () => fetchMe();
    window.addEventListener("lokahita:auth-changed", onChanged);
    return () => window.removeEventListener("lokahita:auth-changed", onChanged);
  }, [fetchMe]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
    setMenuOpen(false);
    fetchMe();
  }, [pathname, fetchMe]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    const uid = me?.user?.id;
    if (!uid || typeof window === "undefined" || !("geolocation" in navigator)) return;
    if (window.sessionStorage.getItem("lokahita_loc_synced") === uid) return;
    window.sessionStorage.setItem("lokahita_loc_synced", uid);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = Number(pos.coords.latitude.toFixed(5));
          const lng = Number(pos.coords.longitude.toFixed(5));
          const rev = await fetch(`/api/location/reverse?lat=${lat}&lng=${lng}`);
          const loc = rev.ok ? await rev.json() : null;
          await fetch("/api/auth/me", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              address: loc?.address ?? "",
              city: loc?.city ?? undefined,
              lat,
              lng,
              autoDetect: true,
            }),
          });
          fetchMe();
        } catch {
          // Ignore silent background location errors
        }
      },
      () => {
        // User denied or location unavailable; keep saved city
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300_000 },
    );
  }, [me?.user?.id, fetchMe]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("lokahita_loc_synced");
    }
    setMe(null);
    setMenuOpen(false);
    window.dispatchEvent(new CustomEvent("lokahita:auth-changed"));
    router.push("/");
    router.refresh();
  }

  const initials = me
    ? me.user.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()
    : "";

  const navLinks =
    me?.user.role === "NGO"
      ? [
          { href: "/", label: "Home" },
          { href: "/ngo/post-need", label: "Post a Need" },
          { href: "/ngo/dashboard", label: "NGO Portal" },
          { href: "/about", label: "About" },
        ]
      : [
          ...PUBLIC_LINKS,
          ...(me?.user.role === "DONOR" ? [{ href: "/giving", label: "My Giving" }] : []),
          ...(me?.user.role === "ADMIN" ? [{ href: "/admin/verifications", label: "Admin" }] : []),
        ];

  // Auth pages render their own minimal chrome — hide the global navbar there
  if (isAuthRoute) return null;

  const accountLinks: Array<{ href: string; label: string; icon: typeof User }> = me
    ? [
        ...(me.user.role === "NGO"
          ? [{ href: "/ngo/dashboard", label: "NGO portal", icon: Layers }, { href: "/ngo/post-need", label: "Post a need", icon: BadgeCheck }]
          : []),
        ...(me.user.role === "ADMIN" ? [{ href: "/admin/verifications", label: "Verification queue", icon: ShieldCheck }] : []),
        ...(me.user.role === "VOLUNTEER" ? [{ href: "/explore", label: "Find matched needs", icon: Sparkles }] : []),
        { href: "/settings", label: "Settings", icon: Settings },
      ]
    : [];

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
        scrolled ? "bg-paper/85 shadow-[0_1px_0_rgba(18,32,26,0.08)] backdrop-blur-xl" : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between px-5 md:px-8">
        <Logo />
        <nav className="hidden items-center gap-5 xl:flex">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`link-sweep whitespace-nowrap text-[0.78rem] font-medium tracking-[0.11em] uppercase transition-colors ${
                (l.href === "/" ? pathname === "/" : pathname.startsWith(l.href)) ? "text-saffron" : "text-ink/70 hover:text-ink"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <button
            onClick={() => window.dispatchEvent(new CustomEvent("lokahita:open-chat"))}
            className="group hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-ink/20 bg-parch/80 px-4 py-2 text-[0.78rem] font-semibold text-ink shadow-sm transition-all hover:border-marigold hover:bg-night hover:text-foam md:flex"
          >
            <span>Ask Lokahita</span>
            <span className="rounded-full bg-night px-2 py-0.5 text-[0.6rem] font-bold tracking-wider text-marigold uppercase transition-colors group-hover:bg-marigold group-hover:text-night">
              AI
            </span>
          </button>

          <LanguageSwitcher />
          <ThemeToggleButton className="hidden md:grid" />

          {me ? (
            <div ref={menuRef} className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-ink/12 bg-cream/80 py-1.5 pr-3 pl-1.5 transition-all hover:border-marigold hover:shadow-card"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-night text-[0.7rem] font-bold text-marigold">
                  {initials}
                </span>
                <span className="hidden max-w-24 truncate text-[0.78rem] font-semibold md:block">{me.user.name.split(" ")[0]}</span>
                <ChevronDown className={`h-3.5 w-3.5 text-ink/40 transition-transform ${menuOpen ? "rotate-180" : ""}`} />
              </button>
              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.18 }}
                    className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-ink/10 bg-cream shadow-lift"
                  >
                    <div className="border-b border-ink/8 bg-paper px-5 py-4">
                      <p className="truncate text-[0.88rem] font-semibold">{me.user.name}</p>
                      <p className="truncate text-[0.68rem] text-ink/45">{me.user.email}</p>
                      <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-marigold/15 px-2.5 py-1 text-[0.6rem] font-bold tracking-widest text-saffron uppercase">
                        {me.ngo?.isVerified && <ShieldCheck className="h-3 w-3" />}
                        {me.user.role}
                      </span>
                    </div>
                    <div className="p-2">
                      {accountLinks.map((l) => (
                        <Link key={l.href + l.label} href={l.href} onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[0.82rem] font-medium text-ink/75 transition-colors hover:bg-marigold/12 hover:text-ink">
                          <l.icon className="h-3.5 w-3.5 text-saffron" /> {l.label}
                        </Link>
                      ))}
                      <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[0.82rem] font-medium text-terra transition-colors hover:bg-terra/10">
                        <LogOut className="h-3.5 w-3.5" /> Sign out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <>
              <Link href="/login" className="hidden rounded-full px-4 py-2.5 text-[0.82rem] font-semibold text-ink/70 transition-colors hover:text-ink md:block">
                Sign in
              </Link>
              <Link href="/register" className="hidden rounded-full bg-night px-5 py-2.5 text-[0.82rem] font-semibold text-foam transition-all hover:bg-ink-2 hover:shadow-lift md:block">
                Create account
              </Link>
            </>
          )}

          <ThemeToggleButton className="md:hidden" />
          <button
            onClick={() => setOpen((v) => !v)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ink/15 xl:hidden"
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            type="button"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-navigation"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-ink/10 bg-paper/98 backdrop-blur-xl xl:hidden"
          >
            <div className="flex flex-col gap-1 px-5 py-4">
              {navLinks.map((l) => (
                <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink/80 hover:bg-marigold/15">
                  {l.label}
                </Link>
              ))}
              <div className="mt-3 flex gap-2 border-t border-ink/8 pt-4">
                {me ? (
                  <button onClick={logout} className="flex flex-1 items-center justify-center gap-2 rounded-full border border-terra/30 py-3 text-sm font-semibold text-terra">
                    <LogOut className="h-4 w-4" /> Sign out ({me.user.name.split(" ")[0]})
                  </button>
                ) : (
                  <>
                    <Link href="/login" className="flex-1 rounded-full border border-ink/15 py-3 text-center text-sm font-semibold">
                      Sign in
                    </Link>
                    <Link href="/register" className="flex-1 rounded-full bg-night py-3 text-center text-sm font-semibold text-foam">
                      Create account
                    </Link>
                  </>
                )}
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
