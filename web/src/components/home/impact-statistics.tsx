import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import { Counter } from "@/components/home/counter";
import { getStatistics } from "@/lib/home";

/** Sans chiffre vérifié, la section disparaît. */
export async function ImpactStatistics() {
  const lang = await getLang(), say = speak(lang);
  const stats = await getStatistics(lang);
  if (!stats.length) return null;
  return (
    <section className="h-stats navy">
      <div className="container">
        <h2>{say("Ensemble, nous pouvons changer les choses", "Together, we can make a difference")}</h2>
        <dl>{stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd><span className="sr">{s.text}</span><Counter value={s.value} /></dd></div>)}</dl>
      </div>
    </section>
  );
}
