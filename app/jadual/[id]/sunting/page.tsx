import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SuntingClient } from "./sunting-client";

// Protected page (FR-21).
export const instant = false;

export default async function SuntingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { id } = await params;
  return <SuntingClient id={id} userName={session.user.name ?? null} />;
}
