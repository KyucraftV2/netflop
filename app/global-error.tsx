"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          background: "#10211c",
          color: "#edf3ee",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <main
          style={{
            minHeight: "100dvh",
            display: "grid",
            alignContent: "center",
            padding: 24,
          }}
        >
          <div>
            <p style={{ color: "#f4d35e", fontWeight: 900, fontSize: 40, margin: 0 }}>netflop</p>
            <h1>Le service est momentanément indisponible</h1>
            <button
              type="button"
              onClick={reset}
              style={{
                minHeight: 44,
                padding: "0 20px",
                background: "#f4d35e",
                color: "#10211c",
                border: 0,
                borderRadius: 4,
                fontWeight: 700,
              }}
            >
              Réessayer
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
