"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#F6F3EC", color: "#0E1311" }}>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>Grove Ticket hit an unexpected error</h1>
          <p style={{ color: "#57615c", maxWidth: 360 }}>Please try again. If it keeps happening, come back in a few minutes.</p>
          <button onClick={reset} style={{ marginTop: 16, background: "#0B7A53", color: "#fff", border: 0, borderRadius: 10, padding: "12px 18px", fontSize: 15, cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
