import type { MetadataRoute } from "next";

/** Permet d'ajouter le site à l'écran d'accueil d'un téléphone. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Children's Fruit, Web TV chrétienne",
    short_name: "Children's Fruit",
    description: "Films, séries, enseignements et programmes chrétiens pour les enfants et les jeunes, à Abidjan.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [192, 512].map((n) => ({ src: `/icone-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })),
  };
}
