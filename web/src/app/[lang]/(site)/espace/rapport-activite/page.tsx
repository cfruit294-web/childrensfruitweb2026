import { getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { ReportList } from "@/components/espace/report-list";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Rapport d'activité", "Activity report") };
}
export default function Page() { return <ReportList kind="activity" />; }
