import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Fraunces } from "next/font/google";
import "./globals.css";
import { MotionConfig } from "motion/react";
import { SessionProvider } from "next-auth/react";
import { LangProvider } from "@/components/lang-provider";
import { NavBar } from "@/components/nav-bar";
import { GrainientBackground } from "@/components/ui/grainient-background";

// FE-01 typography: body = Atkinson Hyperlegible Next (Braille Institute —
// designed for low-vision letter distinction, slashed zero, tabular figures),
// display = Fraunces (warm soft serif for headings). Both variable, OFL.
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-atkinson",
  // Font terlalu baharu untuk cache metrik next/font — fallback Arial dari
  // globals.css stack digunakan semasa swap (font hanya 19KB, self-hosted).
  adjustFontFallback: false,
});

const fraunces = Fraunces({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-fraunces",
  axes: ["opsz", "SOFT", "WONK"],
});

export const metadata: Metadata = {
  title: {
    default: "UbatKu — Pembantu Rekod Ubat & Temujanji Klinik",
    template: "%s | UbatKu",
  },
  description:
    "Tukar gambar label ubat atau kad temujanji klinik menjadi jadual makan ubat harian yang jelas (BM/EN).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ms"
      className={`${atkinson.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* reducedMotion="user" — Motion animations (nav slider, input glow)
            are disabled for users who prefer reduced motion. */}
        <MotionConfig reducedMotion="user">
          <GrainientBackground>
            <SessionProvider>
              <LangProvider>
                {children}
                {/* Rendered once here so route changes keep the component
                    mounted — the nav pill slides instead of jumping. */}
                <NavBar />
              </LangProvider>
            </SessionProvider>
          </GrainientBackground>
        </MotionConfig>
      </body>
    </html>
  );
}
