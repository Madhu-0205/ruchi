"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — shared auth card (email code · Google)
// ─────────────────────────────────────────────────────────────
// Clerk is the only authentication authority. The card keeps the product's
// existing look and voice; what changed is the mechanism (Phase 3.1):
//
//   • Email is passwordless: an address receives a one-time code, the code is
//     verified, and the session is created. There is no password to store,
//     reset or migrate.
//   • The flow is "sign in or sign up" in one step (`signUpIfMissing`), which
//     is also non-enumerating: it never reveals whether the address already
//     has an account.
//   • Google is a redirect flow; `/sso-callback` completes it.
//
// What the card must NOT do:
//   • persist the email or the code anywhere — both are component state and
//     must die with the component;
//   • decide identity. It only ends an authentication attempt; the bridge
//     resolves the RUCHI UUID and the store applies it.
//   • render provider text. Every failure is classified (see failures.ts).

import { useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { useSignIn, useSignUp } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import {
  diagnoseTransferOutcome,
  logClerkVerificationDiagnostic,
  readClerkStatuses,
} from "@/lib/auth/clerk-verification-diagnostic";
import { useRouter } from "next/navigation";
import { Button, Note } from "@/components/ui";
import { RuchiLogo } from "@/components/RuchiLogo";
import { useRuchi } from "@/lib/store";
import { isClerkEnabled } from "@/lib/auth/clerk-config";
import { isSupabaseConfigured } from "@/lib/auth/supabase";
import { authErrorMessage, type AuthFailure } from "@/lib/auth/failures";

type Step = "email" | "code";

const inputClass =
  "w-full rounded-2xl border border-line bg-surface px-4 py-3.5 text-[16px] shadow-soft outline-none transition-colors focus:border-ink/40 sm:text-[15px]";

/**
 * Map a Clerk error to RUCHI's failure vocabulary.
 * Codes are matched by substring because Clerk adds prefixes/variants
 * (`form_code_incorrect`, `verification_expired`, `code_expired`, …).
 */
export function classifyClerkError(error: unknown): AuthFailure {
  if (isClerkAPIResponseError(error)) {
    const code = (error.errors[0]?.code ?? "").toLowerCase();
    if (code.includes("too_many") || error.status === 429) return "too-many-attempts";
    if (code.includes("expired")) return "code-expired";
    if (
      code.includes("code_incorrect") ||
      code.includes("code_invalid") ||
      code.includes("incorrect_code") ||
      code.includes("verification_failed") ||
      code.includes("form_code")
    ) {
      return "code-invalid";
    }
    if (code.includes("session") || error.status === 401) return "session-expired";
    if (code.includes("network") || code.includes("fetch")) return "network";
    return "error";
  }
  if (error instanceof Error && /fetch|network|offline/i.test(error.message)) return "network";
  return "error";
}

/**
 * What the card shows when accounts are switched off in this build.
 *
 * Deliberately plain and local-first: the product works without an account, so
 * this is a statement of the current build, not an error.
 */
function AccountsDisabledNote() {
  return (
    <div>
      <p className="text-[15px] font-bold">Save your cooking progress.</p>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">
        Accounts aren&apos;t set up in this build yet — everything still works on this device,
        and your progress is saved locally.
      </p>
    </div>
  );
}

/**
 * Accounts are an explicit opt-in, and the Clerk provider is only mounted when
 * that opt-in is present. Clerk's hooks would throw without the provider, so
 * the switch is read HERE — above every hook — and the provider-dependent card
 * lives in its own component.
 */
export default function AuthCard() {
  // Provider choice follows the project's configuration conventions:
  // Clerk wins when explicitly enabled (dev key + opt-in flag); otherwise
  // Supabase Auth is the identity authority whenever it is configured.
  // The disabled note shows only when neither provider has its required
  // configuration.
  if (isClerkEnabled()) return <ClerkAuthCard />;
  if (isSupabaseConfigured()) return <SupabaseAuthCard />;
  return <AccountsDisabledNote />;
}

function SupabaseAuthCard() {
  const { account, authReady, authInitFailed, retryAuthInit, signIn, signUp, signOut } =
    useRuchi();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!authReady) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mt-4 flex items-center justify-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-4 text-[13px] text-muted"
      >
        <Loader2 size={14} className="animate-spin" aria-hidden />
        Checking your session…
      </div>
    );
  }

  if (account) {
    return (
      <div>
        <p className="text-[15px] font-bold">{account.displayName ?? account.email}</p>
        {account.email && (
          <p className="mt-0.5 text-[12px] text-muted">{account.email}</p>
        )}
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
          Signed in — your meals and preferences sync to your account.
        </p>
        <Button
          variant="ghost"
          onClick={() => void signOut()}
          className="mt-4 w-full"
        >
          <LogOut size={15} /> Sign out
        </Button>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setLocalError(null);
    setNotice(null);
    try {
      if (mode === "signin") {
        const result = await signIn(email.trim(), password);
        if (result !== "signed-in") {
          const failure = useRuchi.getState().authError;
          setLocalError(failure ? authErrorMessage(failure) : "Couldn't sign in. Try again.");
        }
      } else {
        const result = await signUp(email.trim(), password);
        if (result === "needs-email-confirmation") {
          setNotice(`We sent a confirmation link to ${email.trim()}.`);
        } else if (result !== "signed-in") {
          const failure = useRuchi.getState().authError;
          setLocalError(failure ? authErrorMessage(failure) : "Couldn't create the account. Try again.");
        }
      }
    } catch {
      setLocalError("Couldn't reach the account service. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-3 flex justify-center">
        <RuchiLogo size={44} />
      </div>
      <p className="text-center font-display text-[19px] font-semibold tracking-tight">
        {mode === "signup" ? "Create your account." : "Save your cooking progress."}
      </p>
      <p className="mt-1.5 text-center text-[13px] leading-relaxed text-muted">
        {mode === "signup"
          ? "A password keeps your meals and preferences with you."
          : "Sign in to keep your meals and preferences on every device."}
      </p>

      {notice && (
        <div className="mt-3">
          <Note tone="sage">{notice}</Note>
        </div>
      )}
      {(localError || useRuchi.getState().authError) && (
        <div className="mt-3" role="alert">
          <Note tone="flame">
            {localError ??
              authErrorMessage(useRuchi.getState().authError as never)}
          </Note>
        </div>
      )}

      {authInitFailed && (
        <div className="mt-4">
          <Note tone="flame">
            We couldn&apos;t check your account. You can still cook on this device.
          </Note>
          <button
            type="button"
            onClick={retryAuthInit}
            className="mt-1.5 w-full text-center text-[12px] font-semibold text-ink hover:text-flame-deep"
          >
            Try again
          </button>
        </div>
      )}

      <form onSubmit={submit} className="mt-4 space-y-2.5">
        <div>
          <label
            htmlFor="ruchi-auth-email"
            className="mb-1 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted"
          >
            Email
          </label>
          <input
            id="ruchi-auth-email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={`${inputClass} scroll-mt-28`}
            disabled={busy}
          />
        </div>
        <div>
          <label
            htmlFor="ruchi-auth-password"
            className="mb-1 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted"
          >
            Password
          </label>
          <input
            id="ruchi-auth-password"
            type="password"
            required
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className={`${inputClass} scroll-mt-28`}
            disabled={busy}
          />
        </div>
        <Button type="submit" className="mt-1 w-full py-3.5" disabled={busy}>
          {busy && <Loader2 size={15} className="animate-spin" aria-hidden />}
          {mode === "signup" ? "Create account" : "Sign in"}
        </Button>
      </form>

      <div className="mt-3 text-center">
        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setLocalError(null);
            setNotice(null);
          }}
          className="text-[12px] text-muted hover:text-ink"
        >
          {mode === "signin"
            ? "New here? Create an account"
            : "Already have an account? Sign in"}
        </button>
      </div>

      <p className="pt-1 text-center text-[11px] leading-relaxed text-muted">
        Optional — you can keep cooking without an account.
      </p>
    </div>
  );
}

function ClerkAuthCard() {
  const { authReady, authInitFailed, retryAuthInit } = useRuchi();
  const { signIn, fetchStatus } = useSignIn();
  const { signUp } = useSignUp();
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const working = busy || fetchStatus === "fetching";

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (working) return;
    setBusy(true);
    setFailure(null);
    setNotice(null);
    try {
      // One entry point for both sign-in and sign-up: the code is sent either
      // way, so the response never discloses whether the account exists.
      const { error: createError } = await signIn.create({
        identifier: email.trim(),
        signUpIfMissing: true,
      });
      if (createError) {
        setFailure(classifyClerkError(createError));
        return;
      }
      const { error: sendError } = await signIn.emailCode.sendCode();
      if (sendError) {
        setFailure(classifyClerkError(sendError));
        return;
      }
      setStep("code");
      setCode("");
      setNotice(`We sent a code to ${email.trim()}.`);
    } catch (err) {
      setFailure(classifyClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  const finalize = async (kind: "sign-in" | "sign-up") => {
    const navigate = ({
      session,
      decorateUrl,
    }: {
      session: { currentTask?: unknown } | null;
      decorateUrl: (path: string) => string;
    }) => {
      const target = decorateUrl("/");
      // A pending task is not a RUCHI concept; land in the app and let the
      // session settle there.
      void session;
      if (target.startsWith("http")) window.location.href = target;
      else router.replace(target);
    };

    if (kind === "sign-in") await signIn.finalize({ navigate });
    else await signUp.finalize({ navigate });
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (working) return;
    setBusy(true);
    setFailure(null);
    try {
      const { error } = await signIn.emailCode.verifyCode({ code: code.trim() });

      const statuses = readClerkStatuses({ signIn, signUp });

      if (error) {
        logClerkVerificationDiagnostic({
          phase: "verify_code_response",
          failureKind: classifyClerkError(error),
          sanitizedSdkError: isClerkAPIResponseError(error)
            ? {
                kind: "clerk_api_response_error",
                code: error.errors[0]?.code ?? "",
                status: error.status,
                message:
                  error.errors[0]?.message ?? error.message ?? "",
              }
            : null,
          signInStatus: statuses.signInStatus,
          signUpStatus: statuses.signUpStatus,
          branch: "classified_error",
        });

        // The address has no account yet: the verified identification is
        // transferred to a sign-up, which then completes immediately.
        if (
          isClerkAPIResponseError(error) &&
          error.errors[0]?.code === "sign_up_if_missing_transfer"
        ) {
          logClerkVerificationDiagnostic({
            phase: "transfer_create_request",
            failureKind: null,
            sanitizedSdkError: null,
            signInStatus: statuses.signInStatus,
            signUpStatus: statuses.signUpStatus,
            branch: "transfer_then_complete",
          });

          const { error: createError } = await signUp.create({ transfer: true });

          const transferStatuses = readClerkStatuses({ signIn, signUp });
          const transferDiag = diagnoseTransferOutcome({
            signUpStatus: transferStatuses.signUpStatus,
          });

          logClerkVerificationDiagnostic({
            phase: "transfer_create_response",
            failureKind: createError ? classifyClerkError(createError) : null,
            sanitizedSdkError: createError
              ? isClerkAPIResponseError(createError)
                ? {
                    kind: "clerk_api_response_error",
                    code: createError.errors[0]?.code ?? "",
                    status: createError.status,
                    message:
                      createError.errors[0]?.message ?? createError.message ?? "",
                  }
                : null
              : null,
            signInStatus: transferStatuses.signInStatus,
            signUpStatus: transferStatuses.signUpStatus,
            branch: transferDiag.branch,
          });

          if (createError) {
            setFailure(classifyClerkError(createError));
            return;
          }

          if (transferDiag.branch === "transfer_then_complete") {
            await finalize("sign-up");
            return;
          }

          // The sign-up exists, but the provider still wants something this
          // card does not collect — most often a password the Clerk instance
          // requires even though RUCHI is deliberately passwordless. That is
          // an actionable state, not the catch-all: say what the person can do
          // instead of "Something went wrong."
          if (transferStatuses.signUpStatus === "missing_requirements") {
            setFailure("sign-up-incomplete");
            return;
          }

          // A transfer sign-up did not complete for any other reason. That is
          // not a success, and it is also not necessarily a generic SDK error
          // — the sign-up may be pending verification this build does not
          // handle. Be honest instead of claiming success.
          setFailure("error");
          return;
        }
        setFailure(classifyClerkError(error));
        return;
      }

      logClerkVerificationDiagnostic({
        phase: "finalize_decision",
        failureKind: null,
        sanitizedSdkError: null,
        signInStatus: statuses.signInStatus,
        signUpStatus: statuses.signUpStatus,
        branch:
          statuses.signInStatus === "complete"
            ? "success_sign_in"
            : "no_error_unexpected_signin_state",
      });

      if (statuses.signInStatus === "complete") {
        await finalize("sign-in");
        return;
      }
      setFailure("error");
    } catch (err) {
      setFailure(classifyClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (working) return;
    setBusy(true);
    setFailure(null);
    setNotice(null);
    try {
      const { error } = await signIn.emailCode.sendCode();
      setNotice(error ? null : "A new code is on its way.");
      if (error) setFailure(classifyClerkError(error));
    } catch (err) {
      setFailure(classifyClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    if (working) return;
    setBusy(true);
    setFailure(null);
    try {
      const { error } = await signIn.sso({
        strategy: "oauth_google",
        redirectCallbackUrl: "/sso-callback",
        redirectUrl: "/",
      });
      if (error) {
        setFailure(classifyClerkError(error));
        setBusy(false);
      }
      // On success the browser leaves for Google; the callback page finishes
      // the flow, so there is no local success state to set here.
    } catch (err) {
      setFailure(classifyClerkError(err));
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-3 flex justify-center">
        <RuchiLogo size={44} />
      </div>
      <p className="text-center font-display text-[19px] font-semibold tracking-tight">
        {step === "code" ? "Check your email." : "Save your cooking progress."}
      </p>
      <p className="mt-1.5 text-center text-[13px] leading-relaxed text-muted">
        {step === "code"
          ? "Enter the six-digit code we just sent you."
          : "Keep your meals and preferences on every device you cook with."}
      </p>
      {step === "email" && (
        <p className="mt-1 text-center text-[12px] text-muted">
          Optional — you can keep cooking without an account.
        </p>
      )}

      {notice && (
        <div className="mt-3">
          <Note tone="sage">{notice}</Note>
        </div>
      )}
      {failure && (
        <div className="mt-3" role="alert">
          <Note tone="flame">{authErrorMessage(failure)}</Note>
        </div>
      )}

      {!authReady ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-center justify-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-4 text-[13px] text-muted"
        >
          <Loader2 size={14} className="animate-spin" aria-hidden />
          Checking your session…
        </div>
      ) : (
        <>
          {authInitFailed && (
            <div className="mt-4">
              <Note tone="flame">
                We couldn&apos;t check your account. You can still cook on this device.
              </Note>
              <button
                type="button"
                onClick={retryAuthInit}
                className="mt-1.5 w-full text-center text-[12px] font-semibold text-ink hover:text-flame-deep"
              >
                Try again
              </button>
            </div>
          )}

          {step === "email" ? (
            <form onSubmit={sendCode} className="mt-4 space-y-2">
              <label htmlFor="ruchi-auth-email" className="sr-only">
                Email
              </label>
              <input
                id="ruchi-auth-email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
              <Button type="submit" className="mt-1 w-full py-3.5" disabled={working}>
                {working && <Loader2 size={15} className="animate-spin" aria-hidden />}
                Email me a code
              </Button>

              <div className="flex items-center gap-3 py-1.5">
                <span className="h-px flex-1 bg-line" />
                <span className="text-[11px] uppercase tracking-wide text-muted">or</span>
                <span className="h-px flex-1 bg-line" />
              </div>

              <button
                type="button"
                onClick={google}
                disabled={working}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3.5 text-[15px] font-semibold shadow-soft transition-colors hover:border-ink/30 disabled:opacity-60"
              >
                <span aria-hidden className="font-display text-[15px] font-bold">
                  G
                </span>
                Continue with Google
              </button>
              <p className="pt-1 text-center text-[11px] leading-relaxed text-muted">
                We&apos;ll email a one-time code. No password to remember.
              </p>
              {/* Required by Clerk when legacy bot protection is enabled. */}
              <div id="clerk-captcha" />
            </form>
          ) : (
            <form onSubmit={verifyCode} className="mt-4 space-y-2">
              <label htmlFor="ruchi-auth-code" className="sr-only">
                Verification code
              </label>
              <input
                id="ruchi-auth-code"
                type="text"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className={`${inputClass} tracking-[0.4em]`}
              />
              <Button type="submit" className="mt-1 w-full py-3.5" disabled={working}>
                {working && <Loader2 size={15} className="animate-spin" aria-hidden />}
                Verify and continue
              </Button>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={resend}
                  disabled={working}
                  className="text-[12px] text-muted hover:text-ink disabled:opacity-60"
                >
                  Send a new code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                    setFailure(null);
                    setNotice(null);
                  }}
                  className="text-[12px] text-muted hover:text-ink"
                >
                  Use a different email
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
