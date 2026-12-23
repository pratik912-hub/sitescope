"use client";

import { formatWhen, useMounted } from "./LocalTime";

/** A date and time in the visitor's own time zone (UTC until the page has loaded). */
export function LocalWhen({ iso }: { iso: string }) {
  const local = useMounted();
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {formatWhen(iso, local)}
    </time>
  );
}
