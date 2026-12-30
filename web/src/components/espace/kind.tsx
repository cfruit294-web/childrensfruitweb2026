export const Kind = ({ partner }: { partner: boolean }) => (
  <fieldset className="e-kind"><legend>Je veux</legend>
    <label><input type="radio" name="kind" value="volunteer" defaultChecked={!partner} /><span><strong>Être bénévole</strong>Donner de mon temps pour des missions.</span></label>
    <label><input type="radio" name="kind" value="partner" defaultChecked={partner} /><span><strong>Être partenaire</strong>Soutenir l&apos;œuvre et suivre mes dons.</span></label>
  </fieldset>
);
