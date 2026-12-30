import type { Metadata } from "next";
import { ReportList } from "@/components/espace/report-list";

export const metadata: Metadata = { title: "Rapport d'activité" };
export default function Page() { return <ReportList kind="activity" />; }
