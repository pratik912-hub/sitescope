"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const STEPS = [
  { at: 0, text: "Loading the page" },
  { at: 3, text: "Detecting the platform and stack" },
  { at: 6, text: "Running Lighthouse on Google's servers" },
  { at: 22, text: "Measuring speed on a mid-range phone" },
  { at: 38, text: "Ranking the fixes" },
];

export function ScanForm({ initialUrl = "", compact = false }: { initialUrl?: string; compact?: boolean }) {
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl);
  const [strategy, setStrategy] = useState<"mobile" | "desktop">("mobile");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!busy) return;
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(id);
  }, [busy]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!url.trim()) {
      setError("Enter a website address.");
      input.current?.focus();
      return;
    }
    setBusy(true);
    setElapsed(0);
    setError(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, strategy }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !data.id) throw new Error(data.error || "Something went wrong. Try again in a minute.");
      router.push(`/r/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  const step = [...STEPS].reverse().find((s) => elapsed >= s.at) ?? STEPS[0];

  return (
    <form onSubmit={submit} noValidate className={compact ? "" : "w-full"}>
      <div className="panel flex flex-col gap-2 p-2 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center">
        <label htmlFor="url" className="sr-only">
          Website address
        </label>
        <input
          ref={input}
          id="url"
          name="url"
          type="url"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          placeholder="yourstore.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={busy}
          aria-invalid={!!error}
          aria-describedby={error ? "scan-error" : undefined}
          className="min-w-0 flex-1 rounded-xl bg-transparent px-4 py-3 text-lg outline-none placeholder:text-muted/70 focus-visible:outline-none"
        />
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Device" className="flex rounded-xl border border-line p-1 text-sm">
            {(["mobile", "desktop"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={strategy === s}
                disabled={busy}
                onClick={() => setStrategy(s)}
                className={`rounded-lg px-3 py-1.5 capitalize transition ${strategy === s ? "bg-ink text-bg" : "text-muted hover:text-ink"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex-1 whitespace-nowrap rounded-xl bg-accent px-5 py-3 font-medium text-accent-ink transition hover:brightness-110 disabled:opacity-70 sm:flex-none"
          >
            {busy ? "Checking…" : "Check site"}
          </button>
        </div>
      </div>

      <div aria-live="polite" className="min-h-14 px-1 pt-3">
        {busy && (
          <div>
            <div className="flex items-center justify-between text-sm">
              <span>{step.text}…</span>
              <span className="tabular-nums text-muted">{elapsed}s</span>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
              <div className="scan-bar h-full w-2/5 rounded-full bg-accent" />
            </div>
            <p className="mt-2 text-xs text-muted">This usually takes 20–40 seconds.</p>
          </div>
        )}
        {error && !busy && (
          <p id="scan-error" role="alert" className="text-sm text-poor">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
