import { redirect } from "next/navigation";

// The unified auth form now lives on the landing page (logged-out view).
// /signup keeps working for old links — it opens the landing form in
// Daftar Akaun mode.
export default function SignupPage() {
  redirect("/?mode=signup");
}
