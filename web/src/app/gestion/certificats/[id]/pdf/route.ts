import { getUser } from "@/lib/auth";
import { previewCertificate } from "@/lib/certificate-pdf";
import { getCertificate } from "@/lib/certificates";
import { fileResponse, loadFile } from "@/lib/files";
import { can } from "@/lib/permissions";

/** Le certificat délivré, ou un aperçu barré, sans signature ni code. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, user = await getUser(), c = user && can(user, "certificates.view") && /^\d{1,15}$/.test(id) ? await getCertificate(Number(id)) : undefined;
  if (!c) return new Response("Introuvable", { status: 404 });
  const file = c.number ? c.file_id && (await loadFile(c.file_id)) : { name: "Aperçu du certificat.pdf", mime: "application/pdf", data: await previewCertificate(c) };
  return file ? fileResponse(file, true) : new Response("Introuvable", { status: 404 });
}
