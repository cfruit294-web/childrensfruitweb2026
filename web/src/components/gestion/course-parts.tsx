import { ActionForm } from "@/components/dons/action-form";
import { remove, shift } from "@/app/gestion/formations/actions";
import { clock, pagesText, RESOURCE_KINDS, sizeText, type Resource } from "@/lib/course-types";
import type { Part } from "@/lib/courses";

/** Monter, descendre : de vrais boutons, utilisables au clavier et sur téléphone. */
export function Order({ part, id, title, first, last }: { part: Part; id: number; title: string; first: boolean; last: boolean }) {
  return (
    <span className="k-order">
      {!first && <ActionForm action={shift.bind(null, part, id, true)} submit="Monter" className="" button="k-move" label={`Monter « ${title} »`} />}
      {!last && <ActionForm action={shift.bind(null, part, id, false)} submit="Descendre" className="" button="k-move" label={`Descendre « ${title} »`} />}
    </span>
  );
}
export const Remove = ({ part, id, submit, question, go }: { part: Part; id: number; submit: string; question: string; go?: string }) => (
  <ActionForm action={remove.bind(null, part, id, go)} submit={submit} className="" button="btn btn-outline btn-sm" confirm={question} />
);
export const kindLine = (r: Resource) => `${RESOURCE_KINDS[r.kind]}${r.seconds ? `, ${clock(r.seconds)}` : ""}${r.pages ? `, ${r.pages} page${r.pages > 1 ? "s" : ""}` : ""}${r.size ? `, ${sizeText(r.size)}` : ""}${r.required ? "" : ", facultatif"}${r.required_pages ? `. Pages à lire : ${pagesText(r.required_pages)}` : ""}`;
