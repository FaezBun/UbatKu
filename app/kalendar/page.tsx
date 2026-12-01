import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { KalendarClient } from "./kalendar-client";

// Protected page (FR-21).
export const instant = false;

export default async function KalendarPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return <KalendarClient />;
}
