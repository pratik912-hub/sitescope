"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { HistoryPoint } from "@/lib/store";
import { formatWhen, useMounted } from "./LocalTime";

type Key = "overall" | "performance" | "seo" | "accessibility" | "bestPractices";
const METRICS: { key: Key; label: string }[] = [
  { key: "overall", label: "Overall" },
  { key: "performance", label: "Speed" },
  { key: "seo", label: "SEO" },
  { key: "accessibility", label: "Accessibility" },
  { key: "bestPractices", label: "Best practices" },
];
const valueOf = (p: HistoryPoint, k: Key) => (k === "overall" ? p.overall : p.scores[k]);

const H = 220; // plot height
const M = { top: 16, right: 44, bottom: 30, left: 34 };
const TICKS = [0, 25, 50, 75, 100];

/**
 * Score over time for one page: one score at a time (picked above the chart), a crosshair tooltip that also works
 * with the arrow keys, and the full table of checks underneath (the chart's table view).
 */
export function ScoreHistory({ points, currentId }: { points: HistoryPoint[]; currentId: string }) {
  const local = useMounted();
  const [metric, setMetric] = useState<Key>("overall");
  const [active, setActive] = useState<number | null>(null);
  const [width, setWidth] = useState(720);
  const box = useRef<HTMLDivElement>(null);
  const hasChart = points.filter((p) => valueOf(p, metric) !== null).length >= 2;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasChart]);

  const series = useMemo(
    () => points.map((p) => ({ p, v: valueOf(p, metric) })).filter((d): d is { p: HistoryPoint; v: number } => d.v !== null),
    [points, metric],
  );
  const label = METRICS.find((m) => m.key === metric)!.label;

  const t0 = series.length ? Date.parse(series[0].p.createdAt) : 0;
  const t1 = series.length ? Date.parse(series[series.length - 1].p.createdAt) : 0;
  const plotW = width - M.left - M.right;
  const x = (iso: string) => (t1 === t0 ? M.left + plotW / 2 : M.left + ((Date.parse(iso) - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => M.top + (1 - v / 100) * H;
  const sameDay = t1 - t0 < 36 * 3600_000;
  const axisFmt: Intl.DateTimeFormatOptions = sameDay ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" };

  const path = series.map((d, i) => `${i ? "L" : "M"}${x(d.p.createdAt).toFixed(1)},${y(d.v).toFixed(1)}`).join(" ");
  const last = series[series.length - 1];
  const a = active !== null ? series[active] : null;

  const nearest = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !series.length) return null;
    const px = clientX - r.left;
    let best = 0;
    for (let i = 1; i < series.length; i++) if (Math.abs(x(series[i].p.createdAt) - px) < Math.abs(x(series[best].p.createdAt) - px)) best = i;
    return best;
  };

  const summary = series.length
    ? `${label} score over ${series.length} checks: ${series[0].v} on ${formatWhen(series[0].p.createdAt, local)}, ${last.v} on ${formatWhen(last.p.createdAt, local)}.`
    : "";

  return (
    <section aria-labelledby="history" className="panel p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Score history · {points.length} check{points.length === 1 ? "" : "s"} of this page</p>
          <h2 id="history" className="mt-1 text-2xl font-semibold tracking-tight">
            How the score changed
          </h2>
        </div>
        <div role="radiogroup" aria-label="Score to show" className="flex flex-wrap gap-1 rounded-xl border border-line p-1 text-sm">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              role="radio"
              aria-checked={metric === m.key}
              onClick={() => {
                setMetric(m.key);
                setActive(null);
              }}
              className={`rounded-lg px-3 py-1.5 transition ${metric === m.key ? "bg-ink text-bg" : "text-muted hover:text-ink"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {hasChart ? (
        <div
          ref={box}
          className="relative mt-6 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
          tabIndex={0}
          role="img"
          aria-label={`${summary} Use the left and right arrow keys to read each check.`}
          onPointerMove={(e) => setActive(nearest(e.clientX))}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((i) => i ?? series.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setActive((i) => Math.max(0, (i ?? series.length) - 1));
            else if (e.key === "ArrowRight") setActive((i) => Math.min(series.length - 1, (i ?? -1) + 1));
            else if (e.key === "Home") setActive(0);
            else if (e.key === "End") setActive(series.length - 1);
            else return;
            e.preventDefault();
          }}
        >
          <svg width={width} height={H + M.top + M.bottom} className="block overflow-visible" aria-hidden>
            {TICKS.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={M.left + plotW} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--line)"} strokeWidth={1} />
                <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">
                  {t}
                </text>
              </g>
            ))}
            {/* Lighthouse's "good" threshold */}
            <line x1={M.left} x2={M.left + plotW} y1={y(90)} y2={y(90)} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={M.left + 6} y={y(90) - 6} className="fill-muted text-[11px]">
              Good · 90
            </text>

            {a && <line x1={x(a.p.createdAt)} x2={x(a.p.createdAt)} y1={M.top} y2={M.top + H} stroke="var(--axis)" strokeWidth={1} />}
            <path d={path} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {series.map((d, i) => (
              <circle
                key={d.p.id}
                cx={x(d.p.createdAt)}
                cy={y(d.v)}
                r={active === i ? 6 : 4}
                fill="var(--series-1)"
                stroke="var(--panel)"
                strokeWidth={2}
              />
            ))}
            {/* label the latest value only */}
            <text x={x(last.p.createdAt) + 10} y={y(last.v)} dy="0.32em" className="fill-ink text-[12px] font-semibold tabular-nums">
              {last.v}
            </text>

            <text x={M.left} y={M.top + H + 20} className="fill-muted text-[11px]">
              {formatWhen(series[0].p.createdAt, local, axisFmt)}
            </text>
            <text x={M.left + plotW} y={M.top + H + 20} textAnchor="end" className="fill-muted text-[11px]">
              {formatWhen(last.p.createdAt, local, axisFmt)}
            </text>
          </svg>

          {a && (
            <div
              className="pointer-events-none absolute z-10 w-max min-w-36 rounded-lg border border-line bg-panel px-3 py-2 text-sm shadow-lg"
              style={{
                left: Math.min(Math.max(x(a.p.createdAt) - 72, 0), width - 160),
                top: Math.max(y(a.v) - 86, 0),
              }}
            >
              <p className="text-lg font-semibold leading-tight">
                {a.v}
                <span className="ml-1.5 text-sm font-normal text-muted">
                  {label}
                  {metric === "overall" && ` · ${a.p.grade}`}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted">{formatWhen(a.p.createdAt, local)}</p>
              {a.p.id === currentId && <p className="mt-0.5 text-xs text-accent">This report</p>}
            </div>
          )}
        </div>
      ) : (
        <p className="mt-4 text-sm leading-relaxed text-muted">
          This is the first check of this page. Use <strong className="text-ink">Check again</strong> another time (after fixing something, or next
          week) and the chart will show how the score moves.
        </p>
      )}

      <div className="mt-6 overflow-x-auto">
        <table className="w-full border-collapse sm:min-w-[40rem] text-left text-sm">
          <caption className="sr-only">Every check of this page, newest first</caption>
          <thead>
            <tr className="border-b border-line text-muted">
              <th scope="col" className="py-2 pr-4 font-medium">
                Date &amp; time
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Overall
              </th>
              <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">
                Speed
              </th>
              <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">
                SEO
              </th>
              <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">
                Accessibility
              </th>
              <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">
                Best practices
              </th>
              <th scope="col" className="py-2 font-medium">
                <span className="sr-only">Report</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {[...points].reverse().map((p, i, arr) => {
              const prev = arr[i + 1];
              const diff = prev ? p.overall - prev.overall : 0;
              return (
                <tr key={p.id} className={p.id === currentId ? "bg-accent/[0.06]" : undefined}>
                  <td className="py-2.5 pr-4 whitespace-nowrap">{formatWhen(p.createdAt, local)}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    <span className="font-semibold">{p.overall}</span> <span className="text-muted">{p.grade}</span>
                    {prev && diff !== 0 && (
                      <span className={`ml-2 text-xs ${diff > 0 ? "text-good" : "text-poor"}`}>
                        {diff > 0 ? "▲" : "▼"} {Math.abs(diff)}
                        <span className="sr-only"> {diff > 0 ? "up" : "down"} from the check before</span>
                      </span>
                    )}
                  </td>
                  <td className="hidden py-2.5 pr-4 sm:table-cell">{p.scores.performance ?? "–"}</td>
                  <td className="hidden py-2.5 pr-4 sm:table-cell">{p.scores.seo ?? "–"}</td>
                  <td className="hidden py-2.5 pr-4 sm:table-cell">{p.scores.accessibility ?? "–"}</td>
                  <td className="hidden py-2.5 pr-4 sm:table-cell">{p.scores.bestPractices ?? "–"}</td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    {p.id === currentId ? (
                      <span className="text-xs text-accent">This report</span>
                    ) : (
                      <Link href={`/r/${p.id}`} className="text-accent hover:underline">
                        View →
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
