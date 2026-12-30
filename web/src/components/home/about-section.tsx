import Image from "next/image";
import Link from "next/link";

export function AboutSection() {
  return (
    <section className="section" id="mission">
      <div className="container split">
        <div className="h-duo">
          <Image src="/accueil/choeur.webp" alt="Le chœur de Children's Fruit sur scène, en chemises blanches et pagnes africains" width={1800} height={1197} sizes="(max-width: 1000px) 90vw, 520px" />
          <Image src="/blog/concert-2020/prep_02.webp" alt="Des jeunes de Children's Fruit en répétition dans l'église" width={1400} height={1050} sizes="(max-width: 1000px) 50vw, 300px" />
        </div>
        <div>
          <p className="h-label">Qui sommes-nous ?</p>
          <h2>La foi qui éduque. L&apos;amour qui transforme.</h2>
          <p>Children&apos;s Fruit est une organisation chrétienne à but non lucratif. Elle éduque, inspire et guide les enfants, les adolescents, les jeunes et les adultes par la Parole de Dieu.</p>
          <p>Par l&apos;éducation chrétienne, le mentorat, les films et les actions de terrain, nous encourageons de bonnes valeurs et préparons chacun à devenir un modèle responsable et inspirant dans la société.</p>
          <Link href="/a-propos" className="btn btn-green">Mieux nous connaître</Link>
        </div>
      </div>
    </section>
  );
}
