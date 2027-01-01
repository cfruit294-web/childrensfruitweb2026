import { readTracking } from "@/lib/auth";
import { getDonation } from "@/lib/donations";
import { fileResponse, loadFile } from "@/lib/files";

export async function GET(_: Request, { params }: RouteContext<"/[lang]/don/suivi/[token]/decharge">) {
  const ref = readTracking((await params).token);
  const d = ref && (await getDonation("ref", ref));
  const file = d && d.receipt_file && !d.receipt_revoked && (await loadFile(d.receipt_file));
  return file ? fileResponse(file) : new Response("Introuvable", { status: 404 });
}
