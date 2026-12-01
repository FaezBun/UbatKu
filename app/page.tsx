import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "UbatKu — Pembantu Rekod Ubat & Temujanji Klinik",
  description:
    "Tukar gambar label ubat atau kad temujanji klinik menjadi jadual makan ubat harian yang jelas, dalam Bahasa Malaysia atau English.",
};

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-teal-50 px-6 font-sans">
      <main className="w-full max-w-xl text-center">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-teal-600 text-4xl">
          💊
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-teal-900">
          UbatKu
        </h1>
        <p className="mt-3 text-xl text-teal-800">
          Pembantu Rekod Ubat &amp; Temujanji Klinik
        </p>
        <p className="mt-6 text-base leading-relaxed text-teal-900">
          Ambil gambar plastik atau label ubat dari klinik — UbatKu akan
          menukarkannya kepada jadual makan ubat harian yang jelas, dengan
          terangan mudah dalam Bahasa Malaysia atau English.
        </p>

        <div className="mt-8 rounded-2xl border border-teal-200 bg-white p-6 text-left shadow-sm">
          <p className="text-sm leading-relaxed text-gray-700">
            <strong className="text-teal-900">Status:</strong> Backend sedia
            beroperasi. Antara muka (UI) sedang dibina — data demo boleh
            dilihat di{" "}
            <code className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[0.85em] text-teal-800">
              /api/rekod
            </code>
            .
          </p>
        </div>

        <p className="mt-6 text-xs leading-relaxed text-gray-500">
          UbatKu membantu membaca dan menyusun maklumat ubat anda. Ia bukan
          nasihat perubatan. Sahkan jadual dengan farmasi atau klinik anda.
        </p>
      </main>
    </div>
  );
}
