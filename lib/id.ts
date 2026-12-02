// UbatKu — client-side id generator. crypto.randomUUID() only exists in secure
// contexts (HTTPS / localhost); the app is also reachable over plain HTTP on the
// tailnet (http://seb:3100), so we need a fallback there.
export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return (
    "id-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 10)
  );
}
