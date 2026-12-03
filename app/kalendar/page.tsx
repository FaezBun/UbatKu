import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { KalendarClient } from "./kalendar-client";

// Protected page (FR-21).
export const instant = false;

// The schedule passes the originating record (and appointment date) as
// search params: `?rekod=<id>&tarikh=YYYY-MM-DD`. Reading them on the server
// avoids a client useSearchParams Suspense requirement and survives reload.
export default async function KalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ rekod?: string; tarikh?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const params = await searchParams;
  const rekod =
    typeof params.rekod === "string" && params.rekod.length > 0
      ? params.rekod
      : null;
  const tarikh =
    typeof params.tarikh === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.tarikh) &&
    !Number.isNaN(new Date(params.tarikh + "T00:00:00").getTime())
      ? params.tarikh
      : null;
  return <KalendarClient initialRekodId={rekod} initialTarikh={tarikh} />;
}
