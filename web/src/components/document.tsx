import { Lora, Poppins } from "next/font/google";
import { LangProvider } from "@/components/lang";
import { Toaster } from "@/components/toaster";
import { speak, type Lang } from "@/lib/lang";
import "@/app/globals.css";
import "@/app/video.css";
import "@/app/blog.css";
import "@/app/home.css";
import "@/app/don.css";
import "@/app/formations.css";

const poppins = Poppins({ subsets: ["latin", "latin-ext"], weight: ["400", "600", "800"] });
const lora = Lora({ subsets: ["latin", "latin-ext"], weight: "variable", variable: "--serif" });

/** Le cadre commun du site public et de la gestion. */
export function Document({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={lang}>
      <body id="haut" className={`${poppins.className} ${lora.variable}`}>
        <LangProvider value={lang}>
          <a className="skip" href="#contenu">{speak(lang)("Aller au contenu", "Skip to content")}</a>
          {children}
          <Toaster />
        </LangProvider>
      </body>
    </html>
  );
}
