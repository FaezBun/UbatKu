"use client";

// UbatKu — bottom navigation (Utama / Imbas / Kalendar).
// Rendered ONCE from the root layout so it never unmounts during route
// changes — that persistence is what lets the Motion layoutId pill SLIDE
// between tabs instead of jumping (a per-page NavBar remounts and loses
// the animation). Soft-UI surface + teal active capsule are a nav-only visual
// treatment; page content keeps the teal/amber identity. Hidden on the auth
// pages. Elderly-friendly: 64px targets, 24px icons at 2.5 stroke,
// aria-current="page", MotionConfig reducedMotion="user" (app layout)
// disables the slide for reduced motion.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion } from "motion/react";
import { Calendar, Camera, House } from "lucide-react";
import { useLang } from "./lang-provider";

const HIDDEN_ROUTES = ["/login", "/signup"];

export function NavBar() {
  const pathname = usePathname();
  const { status } = useSession();
  const { lang, t } = useLang();

  if (HIDDEN_ROUTES.includes(pathname)) return null;

  // Session unresolved: hide the nav instead of flashing protected tabs
  // (or a logged-out set) that will change a moment later. The auth view is
  // the logged-out landing page (/login and /signup redirect to /), so the
  // nav — including the lone Home tab — only appears after sign-in.
  if (status === "loading") return null;
  if (status !== "authenticated") return null;

  const items = [
    { href: "/", icon: House, label: t.navHome },
    { href: "/scan", icon: Camera, label: t.navScan },
    {
      // Carry the schedule's record id into Calendar so the patient context
      // never falls back to the first list entry. The id is an identifier,
      // not authorisation — the Calendar validates it against /api/rekod.
      href: /^\/jadual\/([^/]+)/.test(pathname)
        ? `/kalendar?rekod=${encodeURIComponent(
            pathname.match(/^\/jadual\/([^/]+)/)?.[1] ?? "",
          )}`
        : "/kalendar",
      icon: Calendar,
      label: t.navKalendar,
    },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-xl rounded-t-[26px] border-t border-x border-teal-900/10 border-x-white/70 bg-gradient-to-b from-white to-[#f4faf7] px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_32px_rgba(15,118,110,0.12),inset_0_1px_0_rgba(255,255,255,0.95)] print:hidden"
      aria-label={lang === "bm" ? "Navigasi utama" : "Main navigation"}
    >
      {items.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={(event) => {
              // Clicking the tab you are already on must not reset local
              // state (e.g. Calendar's selected patient/day query).
              if (active) event.preventDefault();
            }}
            aria-current={active ? "page" : undefined}
            className="relative flex min-h-[64px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl pb-2 pt-2 transition-colors duration-200 hover:bg-white/50 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-teal-900"
          >
            {active && (
              <motion.span
                layoutId="nav-active-pill"
                transition={{
                  type: "tween",
                  duration: 0.26,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="absolute inset-1 rounded-2xl bg-teal-100 shadow-[4px_4px_12px_rgba(19,78,74,0.12),-4px_-4px_12px_rgba(255,255,255,0.8)] ring-1 ring-white/60"
                aria-hidden
              />
            )}
            <Icon
              className="relative z-10 h-7 w-7 transition-colors duration-200"
              strokeWidth={active ? 2.5 : 2}
              aria-hidden
              color={active ? "#115e59" : "#6b7280"}
            />
            <span
              className={`relative z-10 text-sm font-semibold transition-colors duration-200 ${
                active ? "text-teal-900" : "text-gray-500"
              }`}
            >
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
