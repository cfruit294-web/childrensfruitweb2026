"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext } from "react";
import { bare, speak, type Lang } from "@/lib/lang";

const Context = createContext<Lang>("fr");
export const LangProvider = Context.Provider;
export const useLang = () => useContext(Context);
export const useSay = () => speak(useLang());
/** Adresse française de la page, identique sur le serveur et dans le navigateur. */
export const usePath = () => bare(usePathname());
