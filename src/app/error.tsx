"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * Route-level error boundary. Never renders error details or stack traces —
 * only a stable, human message and two safe recovery actions.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Message + digest only; never the stack, request data, or user content.
    console.error("[RUCHI] route error", error.message, error.digest ?? "");
  }, [error]);

  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "#fbf4e9",
        color: "#422719",
        fontFamily: 'var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif',
        textAlign: "center",
      }}
    >
      <div style={{ maxWidth: 380, width: "100%" }}>
        <div aria-hidden style={{ fontSize: 40, lineHeight: 1 }}>
          🍲
        </div>
        <h1
          style={{
            marginTop: 16,
            fontSize: 26,
            fontWeight: 600,
            letterSpacing: "-0.01em",
            fontFamily: 'var(--font-fraunces), Georgia, serif',
          }}
        >
          Something went wrong in the kitchen.
        </h1>
        <p style={{ marginTop: 10, fontSize: 15, lineHeight: 1.55, color: "#7c6656" }}>
          Your saved kitchen and meals are safe. Try this screen again, or head
          back to the kitchen.
        </p>
        <div style={{ marginTop: 22, display: "flex", gap: 10 }}>
          <button
            type="button"
            onClick={reset}
            style={{
              flex: 1,
              border: 0,
              borderRadius: 16,
              padding: "13px 18px",
              background: "#c9562b",
              color: "#ffffff",
              fontSize: 15,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
          <Link
            href="/"
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 16,
              padding: "13px 18px",
              border: "1px solid #e8d9c8",
              background: "#fff9f1",
              color: "#422719",
              fontSize: 15,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Back to kitchen
          </Link>
        </div>
      </div>
    </main>
  );
}
