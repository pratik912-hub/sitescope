"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** True after hydration: times can then be shown in the visitor's own time zone (the server renders UTC). */
export function useMounted() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

export function formatWhen(iso: string, local: boolean, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }) {
  const d = new Date(iso);
  if (local) return new Intl.DateTimeFormat(undefined, opts).format(d);
  return `${new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(d)} UTC`;
}
