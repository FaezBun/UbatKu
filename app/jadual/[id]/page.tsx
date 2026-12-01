import { JadualClient } from "./jadual-client";

// This route renders per-record at request time (dynamic segment), so allow a
// blocking route instead of a prefetch shell (Next 16 Cache Components).
export const instant = false;

// Server component: reads the dynamic segment, then hands off to the client
// (useParams() cannot be prerendered with Cache Components enabled).
export default async function JadualPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <JadualClient id={id} />;
}
