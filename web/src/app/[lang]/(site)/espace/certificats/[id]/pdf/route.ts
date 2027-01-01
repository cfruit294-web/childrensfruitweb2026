import { getUser } from "@/lib/auth";
import { getCertificate } from "@/lib/certificates";
import { fileResponse, loadFile } from "@/lib/files";

/** Seulement à son titulaire, et seulement s'il est délivré et valable. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, user = await getUser(), c = user && /^\d{1,15}$/.test(id) ? await getCertificate(Number(id)) : undefined;
  const file = c && c.user_id === user!.id && c.status === "issued" && c.file_id ? await loadFile(c.file_id) : undefined;
  return file ? fileResponse(file) : new Response("Introuvable", { status: 404 });
}
