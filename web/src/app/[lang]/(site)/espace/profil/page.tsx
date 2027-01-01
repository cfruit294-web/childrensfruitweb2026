import { Profile } from "@/components/espace/profile";
import { requireUser } from "@/lib/auth";

export default async function Page() { return <Profile user={await requireUser()} />; }
