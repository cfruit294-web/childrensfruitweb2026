"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="panel"><h1>Cette page n&apos;a pas pu s&apos;afficher</h1><p>Rien n&apos;a été modifié. Vérifiez votre connexion, puis réessayez.</p><button type="button" className="btn btn-green btn-sm" onClick={reset}>Réessayer</button></section>;
}
