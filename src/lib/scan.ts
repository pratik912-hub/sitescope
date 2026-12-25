import "server-only";
import { buildFixes } from "./fixes";
import { scanPage } from "./page";
import { runPageSpeed } from "./psi";
import { findRecent, newId, saveReport } from "./store";
import type { Report, Scores, Strategy } from "./types";
import { normalizeUrl } from "./url";

/** Lighthouse stack packs that are JavaScript app frameworks rather than shops or CMSs. */
const FRAMEWORK_PACKS = ["Next.js", "Gatsby", "Nuxt", "React", "Angular", "Vue"];
/** Lighthouse stack packs for add-ons, not the platform itself. */
const ADDON_PACKS = ["WP Rocket", "Ezoic", "AMP"];

/** Speed counts most; the other three Lighthouse categories make up the rest. */
const WEIGHTS: Record<keyof Scores, number> = { performance: 0.4, seo: 0.25, accessibility: 0.2, bestPractices: 0.15 };

export function overallScore(s: Scores): number {
  let sum = 0;
  let w = 0;
  for (const k of Object.keys(WEIGHTS) as (keyof Scores)[]) {
    if (s[k] === null) continue;
    sum += s[k] * WEIGHTS[k];
    w += WEIGHTS[k];
  }
  return w ? Math.round(sum / w) : 0;
}

export function gradeOf(score: number): string {
  const letter = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 55 ? "D" : "F";
  if (letter === "F") return "F";
  const band = letter === "A" ? score - 90 : letter === "D" ? (score - 55) * (10 / 15) : score - (letter === "B" ? 80 : 70);
  return band >= 7 ? `${letter}+` : band < 3 && letter !== "A" ? `${letter}-` : letter;
}

/** Run a full check and save it. Returns the saved (or a very recent identical) report. */
export async function scan(input: string, strategy: Strategy): Promise<{ report: Report; cached: boolean }> {
  const url = normalizeUrl(input).toString();
  const recent = await findRecent(url, strategy);
  if (recent) return { report: recent, cached: true };

  const [psi, page] = await Promise.all([runPageSpeed(url, strategy), scanPage(url)]);

  const platform = page.platform;
  // Lighthouse loads the page in a real browser, so it can name a platform our own fetch missed
  // (blocked, or only a generator tag or server cookie to go on).
  const packs = psi.stackPacks.filter((p) => !ADDON_PACKS.includes(p));
  if (!page.platformSure && packs.length) {
    // A JavaScript app framework is the platform even when Lighthouse also spots a shop or CMS behind it.
    const lh = packs.find((p) => FRAMEWORK_PACKS.includes(p)) ?? packs[0];
    if (platform.name && platform.name !== lh) platform.stack.unshift(platform.name);
    platform.name = lh;
    platform.variant = undefined;
    platform.signals = ["detected by Lighthouse"];
  }

  const finalUrl = psi.finalUrl || page.page?.url || url;
  const report: Report = {
    id: newId(),
    url,
    finalUrl,
    host: new URL(finalUrl).hostname.replace(/^www\./, ""),
    strategy,
    createdAt: new Date().toISOString(),
    overall: overallScore(psi.scores),
    grade: gradeOf(overallScore(psi.scores)),
    scores: psi.scores,
    lab: psi.lab,
    field: psi.field,
    platform,
    fixes: buildFixes(psi.issues, page.checks, platform.name, platform.variant),
    checks: page.checks,
    page: { title: page.title, weightKb: psi.weightKb, requests: psi.requests },
    lighthouseVersion: psi.lighthouseVersion,
    warnings: psi.warnings,
  };
  await saveReport(report);
  return { report, cached: false };
}
