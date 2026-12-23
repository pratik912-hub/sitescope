"use client";

import { useState } from "react";

export function CopyLink() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* clipboard blocked: nothing to do */
        }
      }}
      className="rounded-xl border border-line px-4 py-2 text-sm transition hover:border-ink"
    >
      <span aria-live="polite">{copied ? "Link copied ✓" : "Copy share link"}</span>
    </button>
  );
}
