import type { Metadata } from "next";
import { Profile } from "@/components/espace/profile";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Mon profil et ma sécurité" };
export default async function Page() { return <Profile user={await requireUser()} />; }
