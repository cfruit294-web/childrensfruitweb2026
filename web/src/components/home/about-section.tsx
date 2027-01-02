import { getSay } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";

export async function AboutSection() {
  const say = await getSay();
  return (
    <section className="section" id="mission">
      <div className="container split">
        <div className="h-duo">
          <Image src="/accueil/choeur.webp" alt={say("Le chœur de Children's Fruit sur scène, en chemises blanches et pagnes africains", "The Children's Fruit choir on stage, in white shirts and African wax print cloth")} width={1800} height={1197} sizes="(max-width: 1000px) 90vw, 520px" />
          <Image src="/blog/concert-2020/prep_02.webp" alt={say("Des jeunes de Children's Fruit en répétition dans l'église", "Young people from Children's Fruit rehearsing in the church")} width={1400} height={1050} sizes="(max-width: 1000px) 50vw, 300px" />
        </div>
        <div>
          <p className="h-label">{say("Qui sommes-nous ?", "Who we are")}</p>
          <h2>{say("La foi qui éduque. L'amour qui transforme.", "Faith that educates. Love that transforms.")}</h2>
          <p>{say("Children's Fruit est une organisation chrétienne à but non lucratif. Elle éduque, inspire et guide les enfants, les adolescents, les jeunes et les adultes par la Parole de Dieu.", "Children's Fruit is a non-profit Christian organisation. It educates, inspires and guides children, teenagers, young people and adults through the Word of God.")}</p>
          <p>{say("Par l'éducation chrétienne, le mentorat, les films et les actions de terrain, nous encourageons de bonnes valeurs et préparons chacun à devenir un modèle responsable et inspirant dans la société.", "Through Christian education, mentoring, films and work in the community, we encourage good values and prepare each person to become a responsible and inspiring role model in society.")}</p>
          <p className="actions"><Link href="/a-propos" className="btn btn-green">{say("Mieux nous connaître", "Get to know us")}</Link><Link href="/a-propos#histoire" className="btn btn-outline">{say("Notre histoire depuis 2004", "Our story since 2004")}</Link></p>
        </div>
      </div>
    </section>
  );
}
