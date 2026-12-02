import { redirect } from "next/navigation";

// The unified auth form now lives on the landing page (logged-out view).
// /login keeps working for old links and protected-page redirects —
// it opens the landing form in Log Masuk mode.
export default function LoginPage() {
  redirect("/?mode=login");
}
