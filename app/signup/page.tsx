"use client";

// UbatKu — signup: create an email+password account, then sign in.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { LangToggle, useLang } from "@/components/lang-provider";
import { inputCls, labelCls } from "@/lib/ui";

export default function SignupPage() {
  const router = useRouter();
  const { t } = useLang();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "1";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error?.message ?? t.failed);
        setBusy(false);
        return;
      }
      const login = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (login?.error) {
        setError(t.signupOk + " " + t.invalidCreds);
        setBusy(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError(t.failed);
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-teal-50">
      <header className="flex items-center justify-end border-b border-teal-200 bg-white px-5 py-3">
        <LangToggle />
      </header>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-teal-600 text-2xl">
            💊
          </div>
          <h1 className="font-display text-2xl font-bold text-teal-900 sm:text-3xl">
            {t.signupTitle}
          </h1>
        </div>

        {error && (
          <p className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className={labelCls} htmlFor="name">
              {t.name}
            </label>
            <input
              id="name"
              type="text"
              autoComplete="name"
              required
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="email">
              {t.email}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="password">
              {t.password}
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                required
                className={`${inputCls} pr-12`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xl"
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                {showPw ? "🙈" : "👁️"}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-teal-600 px-6 py-3 text-lg font-semibold text-white hover:bg-teal-700 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {t.signupBtn}
          </button>
        </form>

        {googleEnabled && (
          <>
            <div className="my-4 text-center text-xs text-gray-400">— or —</div>
            <button
              type="button"
              onClick={() => signIn("google", { callbackUrl: "/" })}
              className="w-full rounded-xl border border-teal-300 bg-white px-6 py-3 text-base font-semibold text-teal-900 hover:bg-teal-50"
            >
              🔵 {t.googleBtn}
            </button>
          </>
        )}

        <p className="mt-6 text-center text-sm text-gray-600">
          <Link
            href="/login"
            className="font-semibold text-teal-700 hover:underline"
          >
            {t.hasAccount}
          </Link>
        </p>
      </main>
    </div>
  );
}
