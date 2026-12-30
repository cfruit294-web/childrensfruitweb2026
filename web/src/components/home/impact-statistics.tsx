import { Counter } from "@/components/home/counter";
import { getStatistics } from "@/lib/home";

/** Sans chiffre vérifié, la section disparaît. */
export async function ImpactStatistics() {
  const stats = await getStatistics();
  if (!stats.length) return null;
  return (
    <section className="h-stats navy">
      <div className="container">
        <h2>Ensemble, nous pouvons changer les choses</h2>
        <dl>{stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd><span className="sr">{s.text}</span><Counter value={s.value} /></dd></div>)}</dl>
      </div>
    </section>
  );
}
