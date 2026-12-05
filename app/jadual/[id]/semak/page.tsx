import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SemakClient } from "./semak-client";

// Protected page (FR-21): unauthenticated visitors are sent to /login.
export const instant = false;

// Server component: read the dynamic segment, then hand off to the client
// (useParams() cannot be prerendered with Cache Components enabled).
export default async function SemakPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { id } = await params;
  return <SemakClient id={id} />;
}
