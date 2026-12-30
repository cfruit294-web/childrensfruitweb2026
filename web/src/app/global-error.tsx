"use client";

/** Dernier recours : quand même la mise en page n'a pas pu se charger, par exemple si la base ne répond pas. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="fr"><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", color: "#14294b", textAlign: "center" }}>
      <title>Page indisponible — Children&apos;s Fruit</title>
      <main style={{ padding: "1.5rem", maxWidth: 460 }}><h1 style={{ fontSize: "1.5rem" }}>La page n&apos;a pas pu s&apos;ouvrir</h1><p>Le service ne répond pas en ce moment. Rien n&apos;est perdu. Attendez un instant, puis réessayez.</p>
        <button type="button" onClick={() => { reset(); window.location.reload(); }} style={{ padding: ".7rem 1.4rem", border: 0, borderRadius: 8, background: "#006837", color: "#fff", font: "inherit", fontWeight: 600, cursor: "pointer" }}>Réessayer</button></main>
    </body></html>
  );
}
