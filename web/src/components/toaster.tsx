"use client";

import { useSyncExternalStore } from "react";

let message = "";
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const set = (m: string) => {
  message = m;
  listeners.forEach((l) => l());
};

export function toast(m: string) {
  clearTimeout(timer);
  set(m);
  timer = setTimeout(() => set(""), 3500);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function Toaster() {
  const text = useSyncExternalStore(subscribe, () => message, () => "");
  return <div className="toast" role="status" data-show={text ? "" : undefined}>{text}</div>;
}
