"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Runs a fresh check of the same page and opens the new report, adding a point to the score history. */
export function RecheckButton({ url, strategy, currentId }: { url: string; strategy: "mobile" | "desktop"; currentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [secs, setSecs] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!busy) return;
    const t0 = Date.now();
    const id = setInterval(() => setSecs(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(id);
  }, [busy]);

  async function run() {
    setBusy(true);
    setSecs(0);
    setNote(null);
    try {
      const res = await fetch("/api/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, strategy }) });
      const data = (await res.json().catch(() => ({}))) as { id?: string; cached?: boolean; error?: string };
      if (!res.ok || !data.id) throw new Error(data.error || "The check failed. Try again in a minute.");
      if (data.id === currentId) {
        setNote("This page was checked less than 10 minutes ago, so this report is still current. Try again a bit later.");
        setBusy(false);
        return;
      }
      router.push(`/r/${data.id}`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "The check failed.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition hover:brightness-110 disabled:opacity-70"
      >
        {busy ? `Checking… ${secs}s` : "Check again"}
      </button>
      <p aria-live="polite" className="max-w-64 text-right text-xs text-muted">
        {note}
      </p>
    </div>
  );
}
