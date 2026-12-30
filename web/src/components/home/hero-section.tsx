import Image from "next/image";
import Link from "next/link";
import { HOME } from "@/lib/home";

export function HeroSection() {
  const { title, text, image, video, buttons } = HOME.hero;
  return (
    <section className="h-hero">
      <div className="h-hero-img">
        <Image src={image} alt="" fill priority sizes="(max-width: 860px) 100vw, 75vw" />
        {video && <video src={video} poster={image} autoPlay muted loop playsInline aria-hidden="true" />}
      </div>
      <div className="container">
        <div className="h-hero-text">
          <p className="h-label">« Porte ta croix et suis-moi »</p>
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
