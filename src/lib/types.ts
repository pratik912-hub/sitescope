export type Strategy = "mobile" | "desktop";
export type Rating = "good" | "ok" | "poor";
export type Impact = "high" | "medium" | "low";

export interface Metric {
  value: number;
  display: string;
  rating: Rating;
}

export interface FieldData {
  /** "url" = real-user data for this exact page, "origin" = for the whole site */
  source: "url" | "origin";
  overall: Rating | null;
  lcp?: Metric;
  inp?: Metric;
  cls?: Metric;
  fcp?: Metric;
  ttfb?: Metric;
}

export interface Check {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail" | "info";
  detail: string;
}

export interface Fix {
  id: string;
  title: string;
  why: string;
  how: string;
  /** advice for the detected platform, e.g. a Magento admin setting */
  platformTip?: string;
  impact: Impact;
  saving?: string;
  area: "speed" | "seo" | "accessibility" | "best-practices";
}

export interface Platform {
  name: string | null;
  /** e.g. "Hyvä theme" for Magento */
  variant?: string;
  signals: string[];
  stack: string[];
}

export interface Scores {
  performance: number | null;
  seo: number | null;
  accessibility: number | null;
  bestPractices: number | null;
}

export interface Report {
  id: string;
  url: string;
  finalUrl: string;
  host: string;
  strategy: Strategy;
  createdAt: string;
  overall: number;
  grade: string;
  scores: Scores;
  lab: Partial<Record<"lcp" | "cls" | "tbt" | "fcp" | "si", Metric>>;
  field: FieldData | null;
  platform: Platform;
  fixes: Fix[];
  checks: Check[];
  page: { title: string | null; weightKb: number | null; requests: number | null };
  lighthouseVersion: string | null;
  warnings: string[];
}
