"use client";

// Back control for document pages reached from inside the app (Profile →
// Privacy). It returns to the previous in-app screen instead of reloading
// the app at Home; a direct visit falls back to Home.

import { useRouter } from "next/navigation";

export default function PrivacyBack() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        let sameOriginReferrer = false;
        if (typeof document !== "undefined" && document.referrer) {
          try {
            sameOriginReferrer =
              new URL(document.referrer).origin === window.location.origin;
          } catch {
            sameOriginReferrer = false;
          }
        }
        // Client-side navigation leaves history.state populated (Next's
        // router writes it); a direct paste usually starts with null state.
        const cameFromApp = sameOriginReferrer || window.history.state != null;
        if (cameFromApp && window.history.length > 1) {
          window.history.back();
        } else {
          router.push("/");
        }
      }}
      className="underline hover:text-ink"
    >
      Back to RUCHI
    </button>
  );
}
