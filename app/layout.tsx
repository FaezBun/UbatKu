import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "next-auth/react";
import { LangProvider } from "@/components/lang-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
      <SessionProvider>
        <LangProvider>{children}</LangProvider>
      </SessionProvider>
    </body>
    </html>
  );
}
