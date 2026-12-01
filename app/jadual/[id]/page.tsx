import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { JadualClient } from "./jadual-client";

// Protected page (FR-21): unauthenticated visitors are sent to /login.
export const instant = false;

// Server component: reads the dynamic segment, then hands off to the client
// (useParams() cannot be prerendered with Cache Components enabled).
export default async function JadualPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { id } = await params;
  return <JadualClient id={id} userName={session.user.name ?? null} />;
}
