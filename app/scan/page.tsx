import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ScanClient } from "./scan-client";

// Protected page (FR-21): unauthenticated visitors are sent to /login.
export const instant = false;

export default async function ScanPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return (
    <ScanClient
      userName={session.user.name ?? null}
      userId={session.user.id ?? null}
    />
  );
}
