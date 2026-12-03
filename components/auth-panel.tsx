"use client";

// UbatKu — unified auth panel as a flip card for the logged-out landing page.
// Login is the default face; the "Daftar Akaun"/"Sign Up" link under the other
// sign-in options flips to signup, and the "Log Masuk"/"Log In" link flips
// back. Both faces sit in the same grid cell so the card keeps one size.
// Handlers are the existing signIn credentials + POST /api/signup → signIn —
// no backend or contract changes.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { useLang } from "@/components/lang-provider";
import { apiErrorText } from "@/lib/i18n";
import { BottomGradient, LabelInputContainer } from "@/components/ui/auth-bits";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AuthMode = "login" | "signup";

export function AuthPanel({
  initialMode = "login",
}: {
  initialMode?: AuthMode;
}) {
  const router = useRouter();
  const { t } = useLang();
  const submitRef = useRef(false);
  const firstMode = useRef(true);

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoFilled, setDemoFilled] = useState(false);

  // Google OAuth is baked in at build time (Docker build arg via compose).
  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "1";

  // Open registration directly when arriving from /signup (?mode=signup).
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("mode");
    if (param === "signup") setMode("signup");
  }, []);

  // After a flip, move focus to the first field of the newly visible face.
  // The initial render is skipped so the page does not steal focus on load.
  useEffect(() => {
    if (firstMode.current) {
      firstMode.current = false;
      return;
    }
    const id = mode === "signup" ? "auth-name" : "auth-email";
    const timeout = window.setTimeout(() => {
      document.getElementById(id)?.focus();
    }, 60);
    return () => window.clearTimeout(timeout);
  }, [mode]);

  const flipTo = (next: AuthMode) => {
    if (busy) return;
    setMode(next);
    setError(null);
    setDemoFilled(false);
  };

  // Prefill the public demo account, but never sign in automatically — the
  // person still has to press the primary Log In button deliberately.
  const fillDemo = () => {
    if (busy) return;
    setMode("login");
    setEmail("demo@ubatku.my");
    setPassword("ubatku-demo");
    setError(null);
    setDemoFilled(true);
    window.setTimeout(() => {
      document.getElementById("auth-login-submit")?.focus();
    }, 80);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || submitRef.current) return;
    submitRef.current = true;
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        const res = await fetch("/api/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          // 409 = the email already exists (server sends BAD_REQUEST):
          // give the user an actionable message, not "invalid request".
          setError(
            res.status === 409
              ? t.emelSedia
              : apiErrorText(t, data?.error?.code),
          );
          setBusy(false);
          return;
        }
      }
      const login = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (login?.error) {
        setError(
          mode === "signup"
            ? t.signupOk + " " + t.invalidCreds
            : t.invalidCreds,
        );
        setBusy(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError(t.failed);
      setBusy(false);
    } finally {
      submitRef.current = false;
    }
  };

  const googleButton = googleEnabled ? (
    <button
      type="button"
      onClick={() => signIn("google", { callbackUrl: "/" })}
      className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-md border-2 border-gray-300 bg-white text-base font-semibold text-gray-800 transition-transform hover:bg-gray-50 active:translate-x-[2px] active:translate-y-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5">
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
        />
      </svg>
      {t.googleBtn}
    </button>
  ) : null;

  const otherOptions = (faceMode: AuthMode) => (
    <div className="mt-6 border-t border-gray-200 pt-4">
      {googleEnabled ? (
        <>
          <div className="flex items-center gap-3" aria-hidden>
            <span className="h-px flex-1 bg-gray-200" />
            <span className="text-sm text-gray-500">{t.logMasukLain}</span>
            <span className="h-px flex-1 bg-gray-200" />
          </div>
          {googleButton}
        </>
      ) : (
        <p className="text-center text-sm text-gray-500">
          {t.logMasukLain} — {t.akanDatang}
        </p>
      )}

      <p className="mt-4 text-center text-sm leading-relaxed text-gray-600">
        {faceMode === "login" ? t.belumAdaAkaun : t.sudahAdaAkaun}{" "}
        <button
          id={faceMode === "login" ? "show-signup" : "show-login"}
          type="button"
          disabled={busy}
          onClick={() => flipTo(faceMode === "login" ? "signup" : "login")}
          className="min-h-11 rounded px-1 font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 disabled:opacity-40"
        >
          {faceMode === "login" ? t.signupTitle : t.loginTitle}
        </button>
      </p>

      {faceMode === "login" && (
        <div className="mt-4 text-center">
          <p className="text-sm leading-relaxed text-gray-600">{t.demoHint}</p>
          <button
            type="button"
            disabled={busy}
            onClick={fillDemo}
            className="mt-2 min-h-11 rounded-lg border-2 border-teal-800 bg-white px-4 py-2 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 disabled:opacity-40"
          >
            {t.cubaDemo}
          </button>
          {demoFilled && (
            <p role="status" className="mt-1 text-sm text-teal-800">
              {t.demoDiisi}
            </p>
          )}
        </div>
      )}
    </div>
  );

  const face = (faceMode: AuthMode) => {
    const isSignup = faceMode === "signup";
    const emailId = isSignup ? "auth-signup-email" : "auth-email";
    const passwordId = isSignup ? "auth-signup-password" : "auth-password";
    const pwHintId = "auth-signup-pw-hint";

    return (
      <div
        aria-hidden={mode !== faceMode}
        inert={mode !== faceMode}
        className={`auth-face shadow-input rounded-2xl bg-white p-6 sm:p-8 ${
          isSignup ? "auth-back" : ""
        }`}
      >
        <h1 className="font-display text-2xl font-bold text-teal-900 sm:text-3xl">
          {isSignup ? t.ciptaAkaun : t.selamatKembali}
        </h1>
        <p className="mt-2 text-base leading-relaxed text-gray-600">
          {isSignup ? t.signupSupport : t.loginSupport}
        </p>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-base text-red-800"
          >
            {error}
          </p>
        )}

        <form onSubmit={submit} aria-busy={busy} className="mt-6 space-y-5">
          {isSignup && (
            <LabelInputContainer>
              <Label htmlFor="auth-name">{t.namaPenuh}</Label>
              <Input
                id="auth-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                placeholder={t.phName}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </LabelInputContainer>
          )}

          <LabelInputContainer>
            <Label htmlFor={emailId}>{t.email}</Label>
            <Input
              id={emailId}
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder={t.phEmail}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </LabelInputContainer>

          <LabelInputContainer>
            <Label htmlFor={passwordId}>{t.password}</Label>
            <div className="relative">
              <Input
                id={passwordId}
                name="password"
                type={showPw ? "text" : "password"}
                autoComplete={isSignup ? "new-password" : "current-password"}
                minLength={isSignup ? 8 : undefined}
                required
                spellCheck={false}
                autoCapitalize="none"
                className="pr-14"
                placeholder={t.phPw}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={isSignup ? pwHintId : undefined}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-controls={passwordId}
                aria-label={showPw ? t.sembunyiPw : t.tunjukPw}
                className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                {showPw ? (
                  <EyeOff className="h-5 w-5" aria-hidden />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden />
                )}
              </button>
            </div>
            {isSignup && (
              <p
                id={pwHintId}
                className="flex items-center gap-1.5 text-sm text-gray-500"
              >
                <CircleAlert className="h-4 w-4 shrink-0" aria-hidden />
                {t.pwHint}
              </p>
            )}
          </LabelInputContainer>

          {/* Primary submit — busy label is a real localized status, not a
              bare ellipsis; announced by the sr-only region below. */}
          <button
            id={isSignup ? "auth-signup-submit" : "auth-login-submit"}
            type="submit"
            disabled={busy}
            className="group/btn relative block min-h-12 w-full rounded-md border-2 border-teal-800 bg-teal-700 text-base font-semibold text-white shadow-[3px_3px_0_0_rgba(19,78,74,0.4)] transition-transform hover:bg-teal-800 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
          >
            {busy
              ? isSignup
                ? t.menciptaAkaun
                : t.sedangLogMasuk
              : isSignup
                ? t.signupBtn
                : t.loginBtn}
            <BottomGradient />
          </button>
        </form>

        {otherOptions(faceMode)}
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[420px]">
      <div className="auth-flip-shell">
        <div className={`form-flipper ${mode === "signup" ? "flipped" : ""}`}>
          {face("login")}
          {face("signup")}
        </div>
      </div>
      {/* Async feedback announced politely (WCAG 4.1.3). */}
      <p role="status" aria-live="polite" className="sr-only">
        {busy ? (mode === "signup" ? t.menciptaAkaun : t.sedangLogMasuk) : ""}
      </p>
    </div>
  );
}
