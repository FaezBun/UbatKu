"use client";

// UbatKu — bottom navigation (Utama / Imbas / Kalendar).
// Rendered ONCE from the root layout so it never unmounts during route
// changes — that persistence is what lets the Motion layoutId pill SLIDE
// between tabs instead of jumping (a per-page NavBar remounts and loses
// the animation). Hidden on the auth pages. Elderly-friendly: 64px targets,
// 24px icons at 2.5 stroke, aria-current="page", MotionConfig
// reducedMotion="user" (app layout) disables the slide for reduced motion.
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
      className="fixed inset-x-0 bottom-0 z-40 flex border-t-2 border-teal-900/15 bg-white/95 shadow-[0_-2px_8px_rgba(0,0,0,0.06)] backdrop-blur print:hidden"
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
            className="relative flex min-h-[64px] flex-1 flex-col items-center justify-center gap-1 pb-2 pt-2 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-teal-900"
          >
            {active && (
              <motion.span
                layoutId="nav-active-pill"
                transition={{ type: "spring", bounce: 0.25, duration: 0.5 }}
                className="absolute inset-1 rounded-xl bg-teal-100"
                aria-hidden
              />
            )}
            <Icon
              className="relative z-10 h-7 w-7"
              strokeWidth={active ? 2.5 : 2}
              aria-hidden
              color={active ? "#115e59" : "#6b7280"}
            />
            <span
              className={`relative z-10 text-sm font-semibold ${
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
