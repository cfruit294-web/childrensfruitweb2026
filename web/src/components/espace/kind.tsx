import { getSay } from "@/lib/lang-server";
export async function Kind({ partner }: { partner: boolean }) {
  const say = await getSay();
  return <fieldset className="e-kind"><legend>{say("Je veux", "I want to")}</legend>
    <label><input type="radio" name="kind" value="volunteer" defaultChecked={!partner} /><span><strong>{say("Être bénévole", "Volunteer")}</strong>{say("Donner de mon temps pour des missions.", "Give my time for missions.")}</span></label>
    <label><input type="radio" name="kind" value="partner" defaultChecked={partner} /><span><strong>{say("Être partenaire", "Be a partner")}</strong>{say("Soutenir l'œuvre et suivre mes dons.", "Support the work and follow my donations.")}</span></label>
  </fieldset>;
}
