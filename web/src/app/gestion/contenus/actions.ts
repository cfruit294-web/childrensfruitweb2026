"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { staff } from "@/lib/action";
import { audit } from "@/lib/audit";
import { limit } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { addVideo, adopt, approveContent, createArticle, deleteDraft, returnContent, saveContent, submitContent, withdrawContent } from "@/lib/contents";
import { tx } from "@/lib/db";
import { readUpload, saveFile } from "@/lib/files";
import { reader } from "@/lib/form";
import { flushMail } from "@/lib/notify";
import { getSetting, saveSetting } from "@/lib/settings";

/** Tout le site : un article paraît aussi sur l'accueil, dans le pied de page et le plan du site. */
const refresh = () => revalidatePath("/", "layout");
const list = (kind: string) => `/gestion/contenus${kind === "video" ? "?type=videos" : ""}`;

export async function newArticle(kind: "article" | "post", fd: FormData) {
  return staff("content.write", async (user) => ({ ok: "Brouillon créé.", go: `/gestion/contenus/${await tx((run) => createArticle(run, user, kind === "post" ? "post" : "article", reader(fd)))}#apercu` }));
}
export async function newVideo(fd: FormData) {
  return staff("content.write", async (user) => ({ ok: "Vidéo ajoutée.", go: `/gestion/contenus/${await tx((run) => addVideo(run, user, reader(fd).text("link", "Lien YouTube", { max: 300, required: true }), async (id) => (await getCatalog()).channel.videos.some((v) => v.id === id)))}` }));
}
export async function openContent(kind: "article" | "video", key: string) {
  return staff("content.write", async (user) => ({ ok: "Ouvert.", go: `/gestion/contenus/${await tx((run) => adopt(run, user, kind === "video" ? "video" : "article", String(key)))}` }));
}
export async function editContent(id: number, rev: number, fd: FormData) {
  return staff("content.write", async (user) => { await tx((run) => saveContent(run, user, id, rev, reader(fd))); return { ok: "Brouillon enregistré.", go: `/gestion/contenus/${id}?ok=1#apercu` }; });
}
export async function askPublish(id: number, rev: number) {
  return staff("content.write", async (user) => {
    const online = await tx((run) => submitContent(run, user, id, rev));
    if (online) refresh();
    after(flushMail);
    return online ? "Publié sur le site." : "Demande envoyée. Un autre compte de l'équipe doit donner son accord.";
  });
}
export async function approve(id: number, rev: number) {
  return staff("content.write", async (user) => { await tx((run) => approveContent(run, user, id, rev)); refresh(); after(flushMail); return "Publié sur le site."; });
}
export async function sendBack(id: number, rev: number, fd: FormData) {
  return staff("content.write", async (user) => { await tx((run) => returnContent(run, user, id, rev, reader(fd).text("reason", "Ce qu'il faut corriger", { max: 500, required: true }))); after(flushMail); return "Renvoyé à l'auteur."; });
}
export async function withdraw(id: number) {
  return staff("content.write", async (user) => { await tx((run) => withdrawContent(run, user, id)); refresh(); return "Retiré du site."; });
}
export async function removeDraft(id: number, kind: string) {
  return staff("content.write", async (user) => { await tx((run) => deleteDraft(run, user, id)); return { ok: "Brouillon supprimé.", go: list(kind) }; });
}
/** La photo est déjà réduite par le navigateur, ce qui enlève aussi le lieu de la prise de vue. */
export async function sendPhoto(fd: FormData) {
  return staff(["content.write", "courses.manage"], async (user) => {
    await limit("photo", String(user.id), 60, 60);
    const file = await readUpload(fd.get("file"), { required: "Choisissez une photo.", images: true });
    return { ok: "Photo ajoutée.", link: `/media/${await tx((run) => saveFile(run, "media", file!))}` };
  });
}
export async function setPublishing(fd: FormData) {
  return staff("settings.manage", (user) => tx(async (run) => {
    const before = await getSetting("publishing", run), accounts = reader(fd).pick("accounts", "Règle", ["1", "2"] as const) === "1" ? 1 : 2;
    await saveSetting(run, "publishing", { accounts });
    await audit(run, user, "Règle de publication modifiée", "setting", "publishing", before, { accounts });
    return "Règle enregistrée.";
  }));
}
