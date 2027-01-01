import { FounderProfile, founderMetadata } from "@/components/founder-profile";
import { getLang } from "@/lib/lang-server";

export const generateMetadata = async () => founderMetadata(await getLang());

export default async function Page() {
  return <FounderProfile lang={await getLang()} />;
}
