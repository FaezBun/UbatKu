import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ScanClient } from "./scan-client";

// Protected page (FR-21): unauthenticated visitors are sent to /login.
export const instant = false;

// Read `?manual=1` on the server so the client can initialise the existing
// manual-entry flow without a hydration-time setState (and without resetting
// a preserved page when Activity re-runs effects).
export default async function ScanPage({
  searchParams,
}: {
  searchParams: Promise<{ manual?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const params = await searchParams;
  return (
    <ScanClient
      key={session.user.id ?? "anon"}
      userName={session.user.name ?? null}
      userId={session.user.id ?? null}
      initialManual={params.manual === "1"}
    />
  );
}
