import Link from "next/link";
import type { Check, Fix, Metric, Rating, Report } from "@/lib/types";
import type { HistoryPoint } from "@/lib/store";
import { CopyLink } from "./CopyLink";
import { LocalWhen } from "./LocalWhen";
import { RecheckButton } from "./RecheckButton";
import { ScoreHistory } from "./ScoreHistory";
import { ratingColor, ScoreRing } from "./ScoreRing";

const RATING_TEXT: Record<Rating, string> = { good: "Good", ok: "Needs work", poor: "Poor" };
const AREA_TEXT: Record<Fix["area"], string> = { speed: "Speed", seo: "SEO", accessibility: "Accessibility", "best-practices": "Best practices" };

export function ReportView({ report: r, history }: { report: Report; history: HistoryPoint[] }) {
  const top = r.fixes.slice(0, 3);
  const more = r.fixes.slice(3);
  return (
    <article className="flex flex-col gap-8 pb-10 pt-4">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow">Report · <LocalWhen iso={r.createdAt} /></p>
          <h1 className="mt-2 truncate text-3xl font-semibold tracking-tight sm:text-4xl">{r.host}</h1>
          <a href={r.finalUrl} target="_blank" rel="noreferrer nofollow" className="mt-1 block truncate text-sm text-muted hover:text-ink">
            {r.finalUrl}
          </a>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <Chip>{r.strategy === "mobile" ? "📱 Mobile" : "🖥️ Desktop"}</Chip>
            <Chip strong>{r.platform.name ? `${r.platform.name}${r.platform.variant ? ` · ${r.platform.variant}` : ""}` : "Platform not detected"}</Chip>
          </div>
        </div>
        <div className="flex shrink-0 items-start gap-2">
          <CopyLink />
          <Link href="/" className="rounded-xl border border-line px-4 py-2 text-sm transition hover:border-ink">
            New site
          </Link>
          <RecheckButton url={r.url} strategy={r.strategy} currentId={r.id} />
        </div>
      </header>

      <section aria-labelledby="scores" className="panel grid items-center gap-8 p-6 sm:p-8 md:grid-cols-[auto_1fr]">
        <h2 id="scores" className="sr-only">
          Scores
        </h2>
        <div className="flex items-center gap-6">
          <ScoreRing
            score={r.overall}
            size={150}
            stroke={12}
            center={
              <span className="flex flex-col items-center leading-none">
                <span className="text-5xl">{r.grade}</span>
                <span className="mt-2 text-sm font-normal text-muted">{r.overall}/100</span>
              </span>
            }
          />
          <div className="max-w-56">
            <p className="text-lg font-semibold">{verdict(r.overall)}</p>
            <p className="mt-1 text-sm text-muted">Overall score: speed counts 40%, SEO 25%, accessibility 20%, best practices 15%.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <ScoreRing score={r.scores.performance} label="Speed" />
          <ScoreRing score={r.scores.seo} label="SEO" />
          <ScoreRing score={r.scores.accessibility} label="Accessibility" />
          <ScoreRing score={r.scores.bestPractices} label="Best practices" />
        </div>
      </section>

      <ScoreHistory points={history} currentId={r.id} />

      <section aria-labelledby="fixes">
        <SectionTitle id="fixes" eyebrow="What to do first" title={top.length ? `Top ${top.length} fixes` : "No big fixes needed"} />
        {top.length ? (
          <ol className="grid gap-4 lg:grid-cols-3">
            {top.map((f, i) => (
              <li key={f.id} className="panel flex flex-col p-6">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-sm text-muted">0{i + 1}</span>
                  <ImpactBadge impact={f.impact} />
                </div>
                <h3 className="mt-3 text-lg font-semibold leading-snug">{f.title}</h3>
                {f.saving && <p className="mt-1 text-sm font-medium text-accent">{f.saving}</p>}
                <p className="mt-3 text-sm leading-relaxed text-muted">{f.why}</p>
                {f.how && <p className="mt-3 text-sm leading-relaxed">{f.how}</p>}
                {f.platformTip && <PlatformTip platform={r.platform.name} text={f.platformTip} />}
              </li>
            ))}
          </ol>
        ) : (
          <p className="panel p-6 text-muted">Lighthouse didn&apos;t find anything costly on this page. Nice work.</p>
        )}
        {more.length > 0 && (
          <div className="panel mt-4 divide-y divide-line">
            {more.map((f) => (
              <details key={f.id} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="text-muted transition group-open:rotate-90" aria-hidden>
                    ›
                  </span>
                  <span className="flex-1 font-medium">{f.title}</span>
                  <span className="hidden text-sm text-muted sm:inline">{AREA_TEXT[f.area]}</span>
                  {f.saving && <span className="hidden text-sm text-accent md:inline">{f.saving}</span>}
                  <ImpactBadge impact={f.impact} />
                </summary>
                <div className="mt-3 pl-6 text-sm leading-relaxed">
                  <p className="text-muted">{f.why}</p>
                  {f.how && <p className="mt-2">{f.how}</p>}
                  {f.platformTip && <PlatformTip platform={r.platform.name} text={f.platformTip} />}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="vitals" className="grid gap-4 md:grid-cols-2">
        <h2 id="vitals" className="sr-only">
          Speed metrics
        </h2>
        <div className="panel p-6">
          <p className="eyebrow">Real visitors · Chrome users, last 28 days</p>
          {r.field ? (
            <>
              <p className="mt-2 text-sm text-muted">
                {r.field.source === "url" ? "Data for this page." : "Not enough data for this page, so this is for the whole site."}{" "}
                {r.field.overall && (
                  <>
                    Core Web Vitals: <strong style={{ color: ratingColor(r.field.overall) }}>{r.field.overall === "good" ? "passed" : "failed"}</strong>
                  </>
                )}
              </p>
              <dl className="mt-4 divide-y divide-line">
                <MetricRow name="Largest Contentful Paint" hint="main content shows" m={r.field.lcp} />
                <MetricRow name="Interaction to Next Paint" hint="reacts to taps" m={r.field.inp} />
                <MetricRow name="Cumulative Layout Shift" hint="page jumping" m={r.field.cls} />
                <MetricRow name="First Contentful Paint" hint="first thing shows" m={r.field.fcp} />
                <MetricRow name="Time to First Byte" hint="server answers" m={r.field.ttfb} />
              </dl>
            </>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Google doesn&apos;t have enough real-visitor data for this site yet (it needs regular Chrome traffic). The lab test on the right still shows how the page loads.
            </p>
          )}
        </div>
        <div className="panel p-6">
          <p className="eyebrow">Lab test · {r.strategy === "mobile" ? "simulated mid-range phone, slow 4G" : "desktop, fast connection"}</p>
          <dl className="mt-4 divide-y divide-line">
            <MetricRow name="Largest Contentful Paint" hint="main content shows" m={r.lab.lcp} />
            <MetricRow name="Total Blocking Time" hint="page frozen by scripts" m={r.lab.tbt} />
            <MetricRow name="Cumulative Layout Shift" hint="page jumping" m={r.lab.cls} />
            <MetricRow name="First Contentful Paint" hint="first thing shows" m={r.lab.fcp} />
            <MetricRow name="Speed Index" hint="how fast it fills in" m={r.lab.si} />
          </dl>
          {(r.page.weightKb !== null || r.page.requests !== null) && (
            <p className="mt-4 text-sm text-muted">
              {r.page.weightKb !== null && <>Page weight {r.page.weightKb >= 1024 ? `${(r.page.weightKb / 1024).toFixed(1)} MB` : `${r.page.weightKb} KB`}</>}
              {r.page.weightKb !== null && r.page.requests !== null && " · "}
              {r.page.requests !== null && <>{r.page.requests} requests</>}
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="checks">
        <SectionTitle id="checks" eyebrow="Store checklist" title="SEO & setup checks" />
        <ul className="grid gap-3 sm:grid-cols-2">
          {r.checks.map((c) => (
            <CheckItem key={c.id} c={c} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="stack" className="panel p-6">
        <h2 id="stack" className="eyebrow">
          Platform &amp; stack
        </h2>
        <p className="mt-3 text-lg font-semibold">
          {r.platform.name ?? "Not detected"}
          {r.platform.variant && <span className="font-normal text-muted"> · {r.platform.variant}</span>}
        </p>
        {r.platform.signals.length > 0 && <p className="mt-1 text-sm text-muted">Spotted by: {r.platform.signals.join(", ")}.</p>}
        {r.platform.stack.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {r.platform.stack.map((s) => (
              <li key={s}>
                <Chip>{s}</Chip>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">Want every technical detail (filmstrip, treemap, the full audit list)? Google&apos;s own report has it.</p>
        <a
          href={`https://pagespeed.web.dev/report?url=${encodeURIComponent(r.finalUrl)}&form_factor=${r.strategy}`}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 rounded-xl border border-line px-4 py-2 text-sm transition hover:border-ink"
        >
          Full audit on PageSpeed Insights ↗
        </a>
      </div>

      {(r.warnings.length > 0 || r.lighthouseVersion) && (
        <p className="text-xs text-muted">
          {r.lighthouseVersion && <>Lighthouse {r.lighthouseVersion}. </>}
          {r.warnings.map((w) => w.replace(/\s+/g, " ")).join(" ")}
        </p>
      )}
    </article>
  );
}

function verdict(score: number) {
  if (score >= 90) return "In great shape";
  if (score >= 80) return "Good, with a few things to fix";
  if (score >= 70) return "Okay, but losing visitors";
  if (score >= 55) return "Needs work";
  return "Struggling: start with the fixes below";
}

function SectionTitle({ id, eyebrow, title }: { id: string; eyebrow: string; title: string }) {
  return (
    <div className="mb-4">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="mt-1 text-2xl font-semibold tracking-tight">
        {title}
      </h2>
    </div>
  );
}

function Chip({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return <span className={`inline-flex rounded-full border px-3 py-1 ${strong ? "border-accent/40 bg-accent/10 text-ink" : "border-line text-muted"}`}>{children}</span>;
}

function ImpactBadge({ impact }: { impact: Fix["impact"] }) {
  const cls = impact === "high" ? "bg-poor-bg text-poor" : impact === "medium" ? "bg-ok-bg text-ok" : "bg-line/60 text-muted";
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{impact === "high" ? "High impact" : impact === "medium" ? "Medium" : "Low"}</span>;
}

function PlatformTip({ platform, text }: { platform: string | null; text: string }) {
  return (
    <div className="mt-4 rounded-xl border border-accent/25 bg-accent/[0.07] p-3 text-sm leading-relaxed">
      <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-accent">{platform ? `On ${platform}` : "How to"}</p>
      {text}
    </div>
  );
}

function MetricRow({ name, hint, m }: { name: string; hint: string; m?: Metric }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="min-w-0">
        <span className="block text-sm font-medium">{name}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </dt>
      <dd className="flex items-center gap-2 text-right">
        {m ? (
          <>
            <span className="font-semibold tabular-nums" style={{ color: ratingColor(m.rating) }}>
              {m.display}
            </span>
            <span className="sr-only">{RATING_TEXT[m.rating]}</span>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: ratingColor(m.rating) }} aria-hidden />
          </>
        ) : (
          <span className="text-sm text-muted">–</span>
        )}
      </dd>
    </div>
  );
}

const CHECK_ICON: Record<Check["status"], { icon: string; color: string; label: string }> = {
  pass: { icon: "✓", color: "var(--good)", label: "Pass" },
  warn: { icon: "!", color: "var(--ok)", label: "Warning" },
  fail: { icon: "✕", color: "var(--poor)", label: "Fail" },
  info: { icon: "i", color: "var(--muted)", label: "Note" },
};

function CheckItem({ c }: { c: Check }) {
  const s = CHECK_ICON[c.status];
  return (
    <li className="panel flex gap-3 p-4">
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: s.color }} aria-hidden>
        {s.icon}
      </span>
      <div className="min-w-0">
        <p className="font-medium">
          <span className="sr-only">{s.label}: </span>
          {c.label}
        </p>
        <p className="mt-0.5 text-sm leading-relaxed break-words text-muted">{c.detail}</p>
      </div>
    </li>
  );
}

