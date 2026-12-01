"use client";

// UbatKu — bottom navigation (Utama / Imbas / Kalendar).
// Elderly-friendly: large touch targets, fixed to the bottom on phones.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "./lang-provider";

export function NavBar() {
  const pathname = usePathname();
  const { t } = useLang();

  const items = [
    { href: "/", icon: "🏠", label: t.navHome },
    { href: "/scan", icon: "📷", label: t.navScan },
    { href: "/kalendar", icon: "📅", label: t.navKalendar },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-teal-200 bg-white shadow-[0_-2px_8px_rgba(0,0,0,0.06)] print:hidden">
      {items.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex min-h-[64px] flex-1 flex-col items-center justify-center gap-0.5 pt-1 pb-2 text-xs font-semibold ${
              active ? "text-teal-700" : "text-gray-500 hover:text-teal-600"
            }`}
          >
            <span className="text-2xl" aria-hidden>
              {item.icon}
            </span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
