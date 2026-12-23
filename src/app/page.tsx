import { Compare } from "@/components/Compare";
import { ScanForm } from "@/components/ScanForm";

const FEATURES = [
  {
    title: "Fixes for your platform",
    text: "Detects Magento, Shopify, WooCommerce and more, and tells you which setting or file to change, not just what's wrong.",
  },
  {
    title: "Store checks Google skips",
    text: "Product structured data, sitemap, robots.txt, canonical URLs, social previews and compression, in one checklist.",
  },
  {
    title: "Plain language, ranked",
    text: "Every issue is ranked by how much it costs you, with the time or kilobytes you'd save by fixing it.",
  },
];

export default function Home() {
  return (
    <div className="flex flex-col gap-20 pb-10 pt-10 sm:pt-20">
      <section className="mx-auto flex w-full max-w-3xl flex-col items-center text-center">
        <p className="eyebrow">Website health check for online stores</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-6xl">How healthy is your store?</h1>
        <p className="mt-5 max-w-xl text-lg text-muted text-pretty">
          Paste a link to get a report card for speed, SEO and accessibility, and the top fixes for the platform the site runs on.
        </p>
        <div className="mt-10 w-full text-left">
          <ScanForm />
        </div>
      </section>

      <section aria-label="What you get" className="grid gap-4 sm:grid-cols-3">
        {FEATURES.map((f, i) => (
          <div key={f.title} className="panel p-6">
            <span className="font-mono text-sm text-accent">0{i + 1}</span>
            <h2 className="mt-3 font-semibold">{f.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
          </div>
        ))}
      </section>

      <Compare />
    </div>
  );
}
