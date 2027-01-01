import type { NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { sampleCertificate } from "@/lib/certificate-pdf";
import { fileResponse } from "@/lib/files";
import { can } from "@/lib/permissions";

export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user || !can(user, "settings.manage")) return new Response("Introuvable", { status: 404 });
  return fileResponse({ name: "Exemple de certificat.pdf", mime: "application/pdf", data: await sampleCertificate(request.nextUrl.searchParams.get("langue") === "en" ? "en" : "fr") }, true);
}
