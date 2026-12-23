# SiteScope

A website health check for online stores. Paste a URL and get a plain-language report card: speed, SEO,
accessibility and best-practice scores, real-visitor Core Web Vitals, a store checklist, the platform the site runs on,
and the top fixes, with advice for that platform (Magento, Shopify, WordPress/WooCommerce, Next.js).

Built with Next.js, TypeScript and Tailwind CSS. Scores come from Google Lighthouse via the PageSpeed Insights API;
reports are saved in Postgres (Neon) so every report has a shareable link.

## What it adds on top of PageSpeed Insights

- **Platform detection**: Magento (including Hyvä vs Luma), Shopify, WooCommerce, WordPress, BigCommerce, Wix and more,
  plus CDN and tools (Cloudflare, Varnish, Fastly, GTM, Klaviyo…).
- **Platform-specific fixes**: Lighthouse findings are merged into one plain-language fix per problem, ranked by how much
  time or data they cost, with the setting or file to change on the detected platform.
- **Store checklist**: product structured data, XML sitemap, robots.txt, canonical, social previews, compression, HSTS,
  title and description length, image alt text and dimensions.
- **Shareable reports** at `/r/<id>`.

## Run it locally

```bash
npm install
cp .env.example .env.local   # add your PageSpeed API key
npm run dev
```

Open http://localhost:3000.

## Deploy (free)

1. Import the repo in Vercel (Hobby plan).
2. In the project, **Storage → Neon Postgres** (free). This adds `DATABASE_URL`; the table is created on first use.
3. Add `PAGESPEED_API_KEY` under **Settings → Environment Variables**, then redeploy.

## How it works

- `src/lib/psi.ts`: calls PageSpeed Insights and turns the Lighthouse result into scores, metrics and ranked issues.
- `src/lib/page.ts`: fetches the page itself (with SSRF protection in `src/lib/url.ts`) to detect the platform and run the store checklist.
- `src/lib/fixes.ts`: groups Lighthouse audits into plain-language fixes with platform advice.
- `src/lib/store.ts`: saves reports to Postgres, or memory when no database is configured.
