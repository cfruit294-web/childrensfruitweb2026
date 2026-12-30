import { clientIp, limit } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { checkReceipt } from "@/lib/receipt-check";

export async function GET(_: Request, { params }: RouteContext<"/api/decharges/[numero]">) {
  try {
    await limit("decharge", await clientIp(), 30, 10);
    const r = await checkReceipt("number", (await params).numero.replace(/\0/g, "").toUpperCase().slice(0, 60));
    return Response.json(r ? { authentique: !r.revoked, annulee: r.revoked, numero: r.number, emise_le: r.issued_at } : { authentique: false }, { status: r ? 200 : 404, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ erreur: e.message }, { status: 429 });
    throw e;
  }
}
