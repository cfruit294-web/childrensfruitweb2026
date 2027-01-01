import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { getHome } from "@/lib/home";

export async function HeroSection() {
  const lang = await getLang(), say = speak(lang);
  const { title, text, image, video, buttons } = getHome(lang).hero;
  return (
    <section className="h-hero">
      <div className="h-hero-img">
        <Image src={image} alt="" fill priority sizes="(max-width: 860px) 100vw, 75vw" />
        {video && <video src={video} poster={image} autoPlay muted loop playsInline aria-hidden="true" />}
      </div>
      <div className="container">
        <div className="h-hero-text">
          <p className="h-label">{say("« Porte ta croix et suis-moi »", "“Take up your cross and follow me”")}</p>
          <h1>{title}</h1>
          <p>{text}</p>
          <p className="actions">
            {buttons.map((b, i) => <Link key={b.href} href={b.href} className={i ? "btn btn-ghost" : "btn btn-green"}>{b.label}</Link>)}
          </p>
        </div>
      </div>
    </section>
  );
}
