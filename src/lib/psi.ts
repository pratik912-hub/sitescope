import "server-only";
import { readFile } from "node:fs/promises";
import type { FieldData, Metric, Rating, Scores, Strategy } from "./types";
import { ScanError } from "./url";

/* Minimal shapes of the PageSpeed Insights v5 response (Lighthouse result + Chrome UX Report field data). */
interface LhAudit {
  id: string;
  title: string;
  description?: string;
  score: number | null;
  scoreDisplayMode?: string;
  displayValue?: string;
  numericValue?: number;
  metricSavings?: Partial<Record<"LCP" | "FCP" | "TBT" | "CLS" | "INP", number>>;
  details?: { type?: string; overallSavingsMs?: number; overallSavingsBytes?: number; items?: unknown[] };
}
interface LhCategory {
  score: number | null;
  auditRefs: { id: string; weight: number; group?: string }[];
}
interface LhStackPack {
  id: string;
  title: string;
  descriptions: Record<string, string>;
}
interface Lhr {
  finalDisplayedUrl?: string;
  finalUrl?: string;
  lighthouseVersion?: string;
  runWarnings?: string[];
  runtimeError?: { code: string; message: string };
  categories: Partial<Record<"performance" | "seo" | "accessibility" | "best-practices", LhCategory>>;
  audits: Record<string, LhAudit>;
  stackPacks?: LhStackPack[];
}
interface CruxMetric {
  percentile: number;
  category: "FAST" | "AVERAGE" | "SLOW";
}
interface Crux {
  metrics?: Record<string, CruxMetric>;
  overall_category?: "FAST" | "AVERAGE" | "SLOW";
  origin_fallback?: boolean;
}
interface PsiResponse {
  lighthouseResult: Lhr;
  loadingExperience?: Crux;
  originLoadingExperience?: Crux;
  error?: { code: number; message: string };
}

export type Area = "speed" | "seo" | "accessibility" | "best-practices";

export interface Issue {
  id: string;
  title: string;
  description: string;
  area: Area;
  displayValue?: string;
  savingsMs: number;
  savingsBytes: number;
  clsSaving: number;
  /** how much this issue costs, used to rank fixes */
  weight: number;
  /** Lighthouse's own platform advice for this audit (Magento, WordPress, ...) */
  stackTip?: { platform: string; text: string };
}

export interface PsiResult {
  finalUrl: string;
  lighthouseVersion: string | null;
  warnings: string[];
  scores: Scores;
  lab: Partial<Record<"lcp" | "cls" | "tbt" | "fcp" | "si", Metric>>;
  field: FieldData | null;
  issues: Issue[];
  stackPacks: string[];
  weightKb: number | null;
  requests: number | null;
}

const API = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";

export async function runPageSpeed(url: string, strategy: Strategy): Promise<PsiResult> {
  // Local development without a Google key: PSI_FIXTURE can point at a saved PSI/Lighthouse JSON file.
  const fixture = process.env.NODE_ENV !== "production" ? process.env.PSI_FIXTURE : undefined;
  if (fixture) {
    const json = JSON.parse(await readFile(fixture, "utf8"));
    return parse("lighthouseResult" in json ? json : { lighthouseResult: json });
  }

  const params = new URLSearchParams({ url, strategy, locale: "en" });
  for (const c of ["performance", "seo", "accessibility", "best-practices"]) params.append("category", c);
  if (process.env.PAGESPEED_API_KEY) params.set("key", process.env.PAGESPEED_API_KEY);

  let res: Response;
  try {
    res = await fetch(`${API}?${params}`, { signal: AbortSignal.timeout(110_000), cache: "no-store" });
  } catch {
    throw new ScanError("Google's speed test took too long. Try again in a minute.", 504);
  }
  const json = (await res.json().catch(() => null)) as PsiResponse | null;
  if (!res.ok || !json?.lighthouseResult) {
    const msg = json?.error?.message ?? "";
    if (res.status === 429) {
      if (!process.env.PAGESPEED_API_KEY) console.error("PAGESPEED_API_KEY is not set, so Google's shared quota was used");
      throw new ScanError("Google's free daily limit for speed tests is used up. Try again later.", 429);
    }
    if (/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|NO_FCP|DNS_FAILURE/i.test(msg)) {
      throw new ScanError("Google couldn't load that page. Check that the site is up and doesn't block automated visits.", 422);
    }
    throw new ScanError("Google's speed test failed for this page. Try again in a minute.", 502);
  }
  return parse(json);
}

const ms = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`);
const rate = (v: number, good: number, poor: number): Rating => (v <= good ? "good" : v <= poor ? "ok" : "poor");
const pct = (s: number | null | undefined) => (typeof s === "number" ? Math.round(s * 100) : null);

/** Lighthouse lab metric thresholds (mobile) */
const LAB = {
  lcp: { audit: "largest-contentful-paint", good: 2500, poor: 4000, fmt: ms },
  fcp: { audit: "first-contentful-paint", good: 1800, poor: 3000, fmt: ms },
  tbt: { audit: "total-blocking-time", good: 200, poor: 600, fmt: ms },
  si: { audit: "speed-index", good: 3400, poor: 5800, fmt: ms },
  cls: { audit: "cumulative-layout-shift", good: 0.1, poor: 0.25, fmt: (v: number) => v.toFixed(2) },
} as const;

function parse(psi: PsiResponse): PsiResult {
  const lhr = psi.lighthouseResult;
  if (lhr.runtimeError?.code && lhr.runtimeError.code !== "NO_ERROR") {
    throw new ScanError("Google couldn't load that page. Check that the site is up and doesn't block automated visits.", 422);
  }
  const a = lhr.audits;
  // Bot protection (Cloudflare, Akamai, ...) often answers Google with 403/429: the scores would describe the block page.
  if (a["http-status-code"]?.score === 0 || lhr.categories.performance?.score == null) {
    const code = (lhr.runWarnings ?? []).join(" ").match(/status code:?\s*(\d{3})/i)?.[1];
    throw new ScanError(
      `This site blocked Google's test${code ? ` (HTTP ${code})` : ""}, probably with bot protection, so there's nothing reliable to score. Try another page of the site, or ask its owner to allow Google's Lighthouse.`,
      422,
    );
  }

  const lab: PsiResult["lab"] = {};
  for (const [key, def] of Object.entries(LAB) as [keyof typeof LAB, (typeof LAB)[keyof typeof LAB]][]) {
    const v = a[def.audit]?.numericValue;
    if (typeof v === "number") lab[key] = { value: v, display: def.fmt(v), rating: rate(v, def.good, def.poor) };
  }

  const pack = lhr.stackPacks?.[0];
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const areas: [keyof Lhr["categories"], Area][] = [
    ["performance", "speed"],
    ["seo", "seo"],
    ["accessibility", "accessibility"],
    ["best-practices", "best-practices"],
  ];
  for (const [cat, area] of areas) {
    for (const ref of lhr.categories[cat]?.auditRefs ?? []) {
      if (ref.group === "metrics" || ref.group === "hidden" || seen.has(ref.id)) continue;
      const au = a[ref.id];
      if (!au) continue;
      const mode = au.scoreDisplayMode;
      if (mode === "notApplicable" || mode === "manual" || mode === "error") continue;
      const sv = au.metricSavings ?? {};
      const savingsMs = Math.max(sv.LCP ?? 0, 0) + Math.max(sv.FCP ?? 0, 0) * 0.5 + Math.max(sv.TBT ?? 0, 0) + Math.max(au.details?.overallSavingsMs ?? 0, 0) * (sv.LCP ? 0 : 1);
      const savingsBytes = Math.max(au.details?.overallSavingsBytes ?? 0, 0);
      const clsSaving = Math.max(sv.CLS ?? 0, 0);
      const failing = au.score !== null && au.score < 0.9;
      const costly = savingsMs > 50 || savingsBytes > 20_000 || clsSaving > 0.01;
      if (area === "speed" ? !(failing && (costly || mode !== "informative")) && !costly : !(au.score !== null && au.score < 0.5 && ref.weight > 0)) continue;
      seen.add(ref.id);
      const weight =
        area === "speed" ? savingsMs + savingsBytes / 2000 + clsSaving * 8000 + (1 - (au.score ?? 1)) * 150 : ref.weight * (area === "seo" ? 120 : area === "accessibility" ? 60 : 40);
      issues.push({
        id: ref.id,
        title: au.title,
        description: au.description ?? "",
        area,
        displayValue: au.displayValue,
        savingsMs,
        savingsBytes,
        clsSaving,
        weight,
        stackTip: pack?.descriptions[ref.id] ? { platform: pack.title, text: pack.descriptions[ref.id] } : undefined,
      });
    }
  }
  issues.sort((x, y) => y.weight - x.weight);

  const requests = (a["network-requests"]?.details?.items?.length ?? (a["diagnostics"]?.details?.items?.[0] as { numRequests?: number } | undefined)?.numRequests) || null;
  const bytes = a["total-byte-weight"]?.numericValue;

  return {
    finalUrl: lhr.finalDisplayedUrl ?? lhr.finalUrl ?? "",
    lighthouseVersion: lhr.lighthouseVersion ?? null,
    warnings: (lhr.runWarnings ?? []).slice(0, 3),
    scores: {
      performance: pct(lhr.categories.performance?.score),
      seo: pct(lhr.categories.seo?.score),
      accessibility: pct(lhr.categories.accessibility?.score),
      bestPractices: pct(lhr.categories["best-practices"]?.score),
    },
    lab,
    field: parseField(psi),
    issues,
    stackPacks: (lhr.stackPacks ?? []).map((p) => p.title),
    weightKb: typeof bytes === "number" ? Math.round(bytes / 1024) : null,
    requests,
  };
}

const CAT: Record<string, Rating> = { FAST: "good", AVERAGE: "ok", SLOW: "poor" };

function parseField(psi: PsiResponse): FieldData | null {
  const page = psi.loadingExperience;
  const usePage = page?.metrics && !page.origin_fallback;
  const src = usePage ? page : psi.originLoadingExperience;
  if (!src?.metrics) return null;
  const m = src.metrics;
  const one = (key: string, fmt: (v: number) => string): Metric | undefined => {
    const x = m[key];
    return x ? { value: x.percentile, display: fmt(x.percentile), rating: CAT[x.category] ?? "ok" } : undefined;
  };
  return {
    source: usePage ? "url" : "origin",
    overall: src.overall_category ? (CAT[src.overall_category] ?? null) : null,
    lcp: one("LARGEST_CONTENTFUL_PAINT_MS", ms),
    inp: one("INTERACTION_TO_NEXT_PAINT", ms),
    cls: one("CUMULATIVE_LAYOUT_SHIFT_SCORE", (v) => (v / 100).toFixed(2)),
    fcp: one("FIRST_CONTENTFUL_PAINT_MS", ms),
    ttfb: one("EXPERIMENTAL_TIME_TO_FIRST_BYTE", ms),
  };
}
