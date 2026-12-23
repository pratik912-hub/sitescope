type Mark = "yes" | "some" | "no";

/** Kept honest: SiteScope runs Google's own Lighthouse, so the scores are the same; the difference is what's built on top. */
const ROWS: { label: string; psi: [Mark, string]; ss: [Mark, string] }[] = [
  {
    label: "Speed, SEO, accessibility and best-practice scores",
    psi: ["yes", "Lighthouse scores"],
    ss: ["yes", "The same Lighthouse scores, plus one overall grade"],
  },
  {
    label: "Core Web Vitals from real visitors",
    psi: ["yes", "Chrome UX Report data"],
    ss: ["yes", "The same data, next to the lab test"],
  },
  {
    label: "Knows what the store runs on",
    psi: ["some", "Lighthouse recognises a few platforms"],
    ss: ["yes", "Magento (Hyvä or Luma), Shopify, WooCommerce, WordPress, BigCommerce and more, plus CDN and tools"],
  },
  {
    label: "Tells you exactly what to change",
    psi: ["some", "Technical audit names, e.g. “Reduce unused JavaScript”"],
    ss: ["yes", "Plain-language steps for your platform, e.g. the Magento admin setting or Shopify Liquid change"],
  },
  {
    label: "One fix per problem, ranked",
    psi: ["some", "The same problem can appear in several audits"],
    ss: ["yes", "Related audits merged into one fix, ranked by the time or data it costs"],
  },
  {
    label: "Store checklist",
    psi: ["some", "Title, meta description, robots.txt, canonical"],
    ss: ["yes", "Also product structured data, XML sitemap, social previews, HTTPS/HSTS, compression, image sizes"],
  },
  {
    label: "Explains sites that block testing",
    psi: ["no", "Scores whatever page it was shown, even a bot-protection page"],
    ss: ["yes", "Says the site blocked the test instead of grading the block page"],
  },
];

const MARK: Record<Mark, { icon: string; label: string; cls: string }> = {
  yes: { icon: "✓", label: "Yes", cls: "bg-good-bg text-good" },
  some: { icon: "~", label: "Partly", cls: "bg-ok-bg text-ok" },
  no: { icon: "✕", label: "No", cls: "bg-poor-bg text-poor" },
};

function Line({ v }: { v: [Mark, string] }) {
  const m = MARK[v[0]];
  return (
    <div className="flex gap-2.5">
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold ${m.cls}`} aria-hidden>
        {m.icon}
      </span>
      <span className="text-sm leading-relaxed">
        <span className="sr-only">{m.label}: </span>
        {v[1]}
      </span>
    </div>
  );
}

function Cell({ v }: { v: [Mark, string] }) {
  return (
    <td className="px-4 py-4 align-top">
      <Line v={v} />
    </td>
  );
}

export function Compare() {
  return (
    <section aria-labelledby="compare">
      <p className="eyebrow">How it&apos;s different</p>
      <h2 id="compare" className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
        SiteScope vs PageSpeed Insights
      </h2>
      <p className="mt-3 max-w-2xl text-muted">
        SiteScope runs Google&apos;s own Lighthouse test through the PageSpeed Insights API, so the scores are the same. The difference is
        what comes after the scores: knowing the platform, and saying what to change on it.
      </p>

      {/* phones: one card per feature */}
      <ul className="mt-6 flex flex-col gap-3 sm:hidden">
        {ROWS.map((r) => (
          <li key={r.label} className="panel p-4">
            <p className="font-medium">{r.label}</p>
            <dl className="mt-3 flex flex-col gap-3">
              <div>
                <dt className="eyebrow mb-1">PageSpeed Insights</dt>
                <dd>
                  <Line v={r.psi} />
                </dd>
              </div>
              <div>
                <dt className="eyebrow mb-1 !text-accent">SiteScope</dt>
                <dd>
                  <Line v={r.ss} />
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      <div className="panel mt-6 hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[42rem] border-collapse text-left">
          <caption className="sr-only">Feature comparison between Google PageSpeed Insights and SiteScope</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="w-[30%] px-4 py-3 text-sm font-medium text-muted">
                Feature
              </th>
              <th scope="col" className="w-[33%] px-4 py-3 text-sm font-medium text-muted">
                PageSpeed Insights / Lighthouse
              </th>
              <th scope="col" className="px-4 py-3 text-sm font-semibold text-accent">
                SiteScope
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="px-4 py-4 align-top text-sm font-medium">
                  {r.label}
                </th>
                <Cell v={r.psi} />
                <Cell v={r.ss} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-sm text-muted">
        Need every technical detail (filmstrip, treemap, the full audit list)? PageSpeed Insights is still the right tool for that, and each
        SiteScope report links to it. Use SiteScope to know what to fix first.
      </p>
    </section>
  );
}
