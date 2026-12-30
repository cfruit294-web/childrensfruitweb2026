import type { Metadata } from "next";
import Link from "next/link";
import { ArticleForm } from "@/components/gestion/content-form";
import { text, type Search } from "@/components/gestion/ui";
import { today } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { newArticle } from "../actions";

export const metadata: Metadata = { title: "Nouveau contenu" };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("content.write"), post = text(await searchParams, "type") === "post";
  return (
    <><p><Link href="/gestion/contenus">← Articles et posts</Link></p><h1>{post ? "Nouveau post" : "Nouvel article"}</h1>
      <p>{post ? "Un post est une nouvelle courte, avec ou sans photo." : "Un article raconte ou enseigne en détail."} Rien n&apos;est public tant que la publication n&apos;est pas accordée.</p>
      <section className="panel"><ArticleForm key={post ? "post" : "article"} action={newArticle.bind(null, post ? "post" : "article")} post={post} author={user.name} date={today()} /></section></>
  );
}
