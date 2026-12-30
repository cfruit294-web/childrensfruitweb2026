import type { Metadata } from "next";
import { CopyButton } from "@/components/copy-button";
import { PAYMENTS, WHATSAPP_DONATION } from "@/lib/site";

export const metadata: Metadata = { title: "Faire un don", description: "Soutenez Children's Fruit par Wave, Orange Money, MTN ou Moov Money.", alternates: { canonical: "/don" } };

const IMPACT = [
  ["1 000 FCFA", "Du matériel scolaire pour un enfant"],
  ["2 000 FCFA", "Une semaine de repas pour un enfant"],
  ["5 000 FCFA", "La production d'une vidéo inspirante"],
  ["10 000 FCFA", "Un mois de soutien à une famille dans le besoin"],
];
const PROOF = `https://wa.me/${WHATSAPP_DONATION}?text=${encodeURIComponent("Don Children's Fruit - J'ai effectué un don")}`;

export default function Page() {
  return (
    <>
      <section className="page-head orange">
        <div className="container"><h1>Faire un don</h1><p>Chaque franc compte pour offrir un avenir meilleur aux enfants.</p></div>
      </section>
      <div className="container section">
        <h2>Ce que votre don permet</h2>
        <dl className="impact">{IMPACT.map(([amount, text]) => <div key={amount} className="panel"><dt>{amount}</dt><dd>{text}</dd></div>)}</dl>
        <h2>Où envoyer votre don</h2>
        <ul className="payments">
          {PAYMENTS.map((p) => (
            <li key={p.name} className="panel payment">
              <span className="pay-logo" style={{ background: p.color, color: p.text }} aria-hidden="true">{p.short}</span>
              <div>
                <h3>{p.name} <small>{p.note}</small></h3>
                <p className="number">{p.number}</p>
                <p className="meta">{p.how}</p>
              </div>
              <CopyButton value={p.number.replaceAll(" ", "")} label={p.name} />
            </li>
          ))}
        </ul>
        <div className="panel">
          <h2>Une fois le don envoyé</h2>
          <p>Indiquez « Don Children&apos;s Fruit » en objet, puis envoyez-nous une capture d&apos;écran.</p>
          <a className="btn btn-green" href={PROOF} target="_blank" rel="noopener noreferrer">Envoyer la preuve par WhatsApp</a>
        </div>
      </div>
    </>
  );
}
