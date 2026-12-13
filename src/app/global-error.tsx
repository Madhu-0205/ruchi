"use client";

import { useEffect } from "react";

/**
 * Last-resort boundary for failures in the root layout. It replaces the
 * layout, so it must be fully self-contained: inline styles, no app imports,
 * no font requests, no stack traces.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[RUCHI] global error", error.message, error.digest ?? "");
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          background: "#fbf4e9",
          color: "#422719",
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
          textAlign: "center",
        }}
      >
        <main style={{ maxWidth: 380, width: "100%" }}>
          <div aria-hidden style={{ fontSize: 40, lineHeight: 1 }}>
            🍲
          </div>
          <h1 style={{ marginTop: 16, fontSize: 26, fontWeight: 600 }}>
            RUCHI couldn&apos;t load.
          </h1>
          <p style={{ marginTop: 10, fontSize: 15, lineHeight: 1.55, color: "#7c6656" }}>
            Your saved kitchen and meals are safe. Try again, or reload the app.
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
            <button
              type="button"
              onClick={() => window.location.reload()}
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
              Reload RUCHI
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
