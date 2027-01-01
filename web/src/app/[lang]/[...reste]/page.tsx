import { notFound } from "next/navigation";

/** Toute adresse inconnue affiche la page « introuvable », dans la langue demandée. */
export default function Unknown() { notFound(); }
