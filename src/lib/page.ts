import "server-only";
import type { Check, Platform } from "./types";
import { safeFetch, type FetchedPage } from "./url";

export interface PageScan {
  page: FetchedPage | null;
  platform: Platform;
  /** false when the platform is unknown or only guessed from a generator tag or server cookies */
  platformSure: boolean;
  checks: Check[];
  title: string | null;
}

/** Fetch the page ourselves (plus robots.txt / sitemap) to detect the platform and run store-specific checks. */
export async function scanPage(url: string): Promise<PageScan> {
  const page = await safeFetch(url).catch(() => null);
  const origin = new URL(page?.url ?? url).origin;
  const robots = await safeFetch(`${origin}/robots.txt`, { maxBytes: 200_000, accept: "text/plain,*/*", timeoutMs: 8000 }).catch(() => null);
  const robotsOk = !!robots && robots.status === 200 && !/<html/i.test(robots.body.slice(0, 500));
  const sitemapUrl = (robotsOk && robots?.body.match(/^\s*sitemap:\s*(\S+)/im)?.[1]) || `${origin}/sitemap.xml`;
  const sitemap = await safeFetch(sitemapUrl, { maxBytes: 100_000, accept: "application/xml,text/xml,*/*", timeoutMs: 8000 }).catch(() => null);
  const sitemapOk = !!sitemap && sitemap.status === 200 && /<(urlset|sitemapindex)/i.test(sitemap.body);

  const html = page && page.status < 400 ? page.body : "";
  const { platform, sure: platformSure } = detectPlatform(html, page?.headers ?? new Headers());
  const checks = runChecks({ page, html, robotsOk, robotsBody: robotsOk ? (robots?.body ?? "") : "", sitemapOk, sitemapUrl });
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "") || null;
  return { page, platform, platformSure, checks, title };
}

/* ---------------- platform & stack detection ---------------- */

const PLATFORMS: { name: string; html?: RegExp; header?: (h: Headers) => boolean }[] = [
  {
    name: "Magento",
    html: /Magento_[A-Z]\w+|\/static\/(version\d+\/)?frontend\/|mage\/cookies|"Magento_Ui\/js\/core\/app"|x-magento-init|text\/x-magento-template/,
    header: (h) => !!(h.get("x-magento-cache-debug") || h.get("x-magento-tags") || h.get("x-magento-vary")),
  },
  {
    name: "Shopify",
    html: /cdn\.shopify\.com|Shopify\.theme|shopify-section|\/\/[\w-]+\.myshopify\.com/,
    header: (h) => !!(h.get("x-shopid") || h.get("x-shopify-stage") || /shopify/i.test(h.get("powered-by") ?? "")),
  },
  { name: "BigCommerce", html: /cdn\d*\.bigcommerce\.com|stencil-utils/, header: (h) => !!h.get("x-bc-storefront-request-id") },
  { name: "WooCommerce", html: /\/wp-content\/plugins\/woocommerce\/|class="[^"]*\bwoocommerce\b|wc-block-|content="WooCommerce/ },
  { name: "PrestaShop", html: /var prestashop\s*=|\/modules\/ps_\w+\/|content="PrestaShop/, header: (h) => /prestashop/i.test(h.get("powered-by") ?? "") },
  { name: "Shopware", html: /\/bundles\/storefront\/|window\.shopware|content="Shopware/i, header: (h) => !!h.get("sw-version-id") || !!h.get("sw-context-token") },
  { name: "OpenCart", html: /catalog\/view\/theme\/|route=product\/product|route=common\/home/ },
  { name: "Salesforce Commerce Cloud", html: /demandware\.(static|store)|\/on\/demandware\./ },
  { name: "SAP Commerce Cloud", html: /\/_ui\/responsive\/|ACC\.config/ },
  { name: "Ecwid", html: /app\.ecwid\.com\/script\.js|ecwid-productBrowser/ },
  { name: "Volusion", html: /\/v\/vspfiles\// },
  { name: "Odoo", html: /\/web\/assets\/|odoo\.define|content="Odoo/ },
  { name: "Wix", html: /static\.wixstatic\.com|wix-bolt/, header: (h) => !!h.get("x-wix-request-id") },
  { name: "Squarespace", html: /static1\.squarespace\.com|Static\.SQUARESPACE_CONTEXT/ },
  { name: "Webflow", html: /data-wf-site|assets\.website-files\.com|webflow\.js/ },
  { name: "Framer", html: /framerusercontent\.com|data-framer-/ },
  { name: "Duda", html: /dmCacheVersion|irp\.cdn-website\.com/ },
  { name: "Weebly", html: /editmysite\.com|_W\.configDomain/ },
  { name: "GoDaddy Website Builder", html: /img1\.wsimg\.com\/(isteam|blobby)/ },
  { name: "Tilda", html: /static\.tildacdn\.com|tilda-blocks/ },
  { name: "HubSpot CMS", html: /hs_cos_wrapper|\/hs-fs\/hubfs\//, header: (h) => !!h.get("x-hs-hub-id") },
  { name: "Ghost", html: /content="Ghost \d|ghost-(portal|search)/ },
  { name: "Blogger", html: /content="blogger"|www\.blogger\.com\/static/ },
  { name: "Joomla", html: /content="Joomla|\/media\/jui\/|\/media\/system\/js\/|\/components\/com_\w+\//, header: (h) => /joomla/i.test(h.get("x-content-encoded-by") ?? "") },
  { name: "Drupal", html: /content="Drupal|drupal-settings-json|Drupal\.settings|\/sites\/(default|all)\/(files|themes|modules)\//, header: (h) => !!h.get("x-drupal-cache") || !!h.get("x-drupal-dynamic-cache") || /drupal/i.test(h.get("x-generator") ?? "") },
  { name: "TYPO3", html: /content="TYPO3|\/typo3conf\/|\/typo3temp\// },
  { name: "Craft CMS", html: /\/cpresources\//, header: (h) => /craft cms/i.test(h.get("x-powered-by") ?? "") },
  { name: "Adobe Experience Manager", html: /\/etc\.clientlibs\/|\/content\/dam\// },
  { name: "Sitecore", html: /\/-\/media\/|\/sitecore\//i },
  { name: "Umbraco", html: /\/umbraco\//i },
  { name: "WordPress", html: /\/wp-content\/|\/wp-includes\/|<meta name="generator" content="WordPress/i, header: (h) => /wp-json/.test(h.get("link") ?? "") },
];

/**
 * JavaScript app frameworks. When the page is one of these apps, the framework is the platform:
 * shop or CMS words in its markup ("magento", "/wp-content/" image links, "woocommerce" in product
 * data) come from the content it loads, e.g. a React store reading products from a headless backend.
 */
const FRAMEWORKS: { name: string; html: RegExp; header?: (h: Headers) => boolean }[] = [
  { name: "Next.js", html: /\/_next\/static\/|__NEXT_DATA__|self\.__next_f/, header: (h) => /next\.js/i.test(h.get("x-powered-by") ?? "") || !!h.get("x-nextjs-cache") },
  { name: "Gatsby", html: /id="___gatsby"/ },
  { name: "Remix", html: /__remixContext|__reactRouterContext/ },
  { name: "Nuxt", html: /__NUXT__|\/_nuxt\//, header: (h) => /nuxt/i.test(h.get("x-powered-by") ?? "") },
  { name: "SvelteKit", html: /__sveltekit|data-sveltekit/ },
  { name: "Astro", html: /<astro-island|data-astro-cid|content="Astro/ },
  { name: "Angular", html: /ng-version="|<app-root/ },
  { name: "Vue", html: /data-v-[\da-f]{8}|data-server-rendered="true"|<div id="app">\s*<\/div>/ },
  { name: "Ember", html: /ember-application|id="ember\d+"/ },
  { name: "React", html: /data-reactroot|<div id="root">\s*<\/div>|\/static\/js\/main\.[\da-f]{8}\.(chunk\.)?js/ },
];

/** Server-side frameworks: shown only when no shop, CMS or app framework was found. */
const BACKENDS: { name: string; html?: RegExp; header?: (h: Headers) => boolean }[] = [
  { name: "Laravel", header: (h) => /laravel_session/i.test(h.get("set-cookie") ?? "") },
  { name: "Django", html: /name="csrfmiddlewaretoken"/, header: (h) => /csrftoken=/.test(h.get("set-cookie") ?? "") },
  { name: "Ruby on Rails", html: /name="csrf-param" content="authenticity_token"/,  },
  { name: "ASP.NET", html: /__VIEWSTATE|__RequestVerificationToken/, header: (h) => !!h.get("x-aspnet-version") || /asp\.net/i.test(h.get("x-powered-by") ?? "") },
  { name: "Express (Node.js)", header: (h) => /express/i.test(h.get("x-powered-by") ?? "") },
];

/** Generator tags that name a theme or plugin, not the platform itself. */
const NOT_A_PLATFORM = /elementor|wpbakery|visual composer|divi|slider revolution|powered by|site kit|yoast|all in one seo|rank math|wp rocket/i;

function detectPlatform(html: string, h: Headers): { platform: Platform; sure: boolean } {
  const signals: string[] = [];
  let name: string | null = null;
  // Response headers are sent by the server itself, so they win over anything in the markup.
  const byHeader = PLATFORMS.find((p) => p.header?.(h));
  const framework = FRAMEWORKS.find((f) => f.html.test(html) || f.header?.(h));
  const byHtml = PLATFORMS.find((p) => p.html?.test(html));
  const generator = [...html.matchAll(/<meta[^>]+name=["']generator["'][^>]*>/gi)]
    .map((m) => decode(m[0].match(/content=["']([^"']*)["']/i)?.[1] ?? "").replace(/\s+[-–|(].*$/, "").replace(/\s+v?\d[\w.\s-]*$/, "").trim())
    .find((g) => g && g.length <= 40 && !NOT_A_PLATFORM.test(g));
  const backend = BACKENDS.find((b) => b.html?.test(html) || b.header?.(h));
  if (byHeader) {
    name = byHeader.name;
    signals.push(`${name} response headers`);
  } else if (framework) {
    name = framework.name;
    signals.push(framework.html.test(html) ? `${name} app markup in the page` : `${name} response headers`);
  } else if (byHtml) {
    name = byHtml.name;
    signals.push(`${name} markup in the page`);
  } else if (generator) {
    name = generator;
    signals.push("the page's generator tag");
  } else if (backend) {
    name = backend.name;
    signals.push(`${name} cookies or markup`);
  }

  let variant: string | undefined;
  if (name === "Magento") {
    if (/Hyva_|hyva-|x-data="initMiniCart|alpinejs/i.test(html)) variant = "Hyvä theme";
    else if (/Magento_Theme\/|requirejs\/require/.test(html)) variant = "Luma-based theme";
    if (/Magento_PageBuilder|data-content-type=/.test(html)) signals.push("Page Builder content");
  }
  if (name === "WooCommerce") signals.push("runs on WordPress");

  const stack = new Set<string>();
  const server = h.get("server") ?? "";
  const via = h.get("via") ?? "";
  if (h.get("cf-ray") || /cloudflare/i.test(server)) stack.add("Cloudflare");
  if (h.get("x-varnish") || /varnish/i.test(via)) stack.add("Varnish");
  if (/fastly/i.test(h.get("x-served-by") ?? "") || h.get("x-fastly-request-id") || /fastly/i.test(server)) stack.add("Fastly");
  if (h.get("x-amz-cf-id")) stack.add("CloudFront");
  if (h.get("x-akamai-transformed") || /akamai/i.test(server)) stack.add("Akamai");
  if (h.get("x-vercel-id")) stack.add("Vercel");
  if (h.get("x-nf-request-id")) stack.add("Netlify");
  if (/nginx/i.test(server)) stack.add("nginx");
  if (/apache/i.test(server)) stack.add("Apache");
  if (/litespeed/i.test(server)) stack.add("LiteSpeed");
  const php = (h.get("x-powered-by") ?? "").match(/PHP\/[\d.]+/)?.[0];
  if (php) stack.add(php.replace("/", " "));
  if (/googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]+/.test(html)) stack.add("Google Tag Manager");
  if (/gtag\/js\?id=G-|google-analytics\.com/.test(html)) stack.add("Google Analytics");
  if (/connect\.facebook\.net\/[^"']*fbevents/.test(html)) stack.add("Meta Pixel");
  if (/static\.klaviyo\.com/.test(html)) stack.add("Klaviyo");
  if (/js\.hs-scripts\.com|hs-analytics/.test(html)) stack.add("HubSpot");
  if (/widget\.intercom\.io|intercomSettings/.test(html)) stack.add("Intercom");
  if (/embed\.tawk\.to/.test(html)) stack.add("Tawk.to");
  if (/js\.stripe\.com/.test(html)) stack.add("Stripe");
  if (/www\.paypal\.com\/sdk/.test(html)) stack.add("PayPal");
  if (/cdn\.jsdelivr\.net\/npm\/alpinejs|x-data=/.test(html) && variant !== "Hyvä theme") stack.add("Alpine.js");
  if (/jquery[.-]\d|jquery\.min\.js/i.test(html)) stack.add("jQuery");
  if ((/react-dom|data-reactroot/.test(html) || (framework && framework.name !== "Nuxt")) && name !== "React" && name !== "Next.js") stack.add("React");

  return { platform: { name, variant, signals, stack: [...stack] }, sure: !!(byHeader || framework || byHtml) };
}

/* ---------------- store checklist ---------------- */

function meta(html: string, attr: "name" | "property", key: string): string | null {
  const re = new RegExp(`<meta[^>]+${attr}=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "").trim() : null;
}

const ENTITIES: Record<string, string> = {
  ndash: "–", mdash: "—", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", middot: "·", bull: "•", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£",
};

function decode(s: string) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(ndash|mdash|nbsp|rsquo|lsquo|rdquo|ldquo|hellip|middot|bull|copy|reg|trade|euro|pound);/g, (_, n: string) => ENTITIES[n])
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

function runChecks(o: { page: FetchedPage | null; html: string; robotsOk: boolean; robotsBody: string; sitemapOk: boolean; sitemapUrl: string }): Check[] {
  const { page, html } = o;
  const checks: Check[] = [];
  const add = (id: string, label: string, status: Check["status"], detail: string) => checks.push({ id, label, status, detail });

  if (!page || page.status >= 400 || !html) {
    add("fetch", "Page reachable", "warn", page ? `The page answered with HTTP ${page.status} to our checker, so the page checks below are limited.` : "Our checker couldn't load the page (it may block automated visits), so the page checks below are limited.");
  }

  if (page) {
    const https = page.url.startsWith("https:");
    add("https", "Secure connection (HTTPS)", https ? "pass" : "fail", https ? "The page is served over HTTPS." : "The page is served over plain HTTP. Browsers mark it 'Not secure' and Google ranks HTTPS higher.");
    const hsts = page.headers.get("strict-transport-security");
    if (https) add("hsts", "HSTS header", hsts ? "pass" : "info", hsts ? "Browsers are told to always use HTTPS." : "No Strict-Transport-Security header; adding it makes browsers skip the http→https redirect.");
    const enc = page.headers.get("content-encoding");
    add("compression", "Text compression", enc && /br|gzip|zstd|deflate/.test(enc) ? "pass" : "warn", enc ? `HTML is compressed with ${enc}.` : "The HTML isn't compressed. Enabling gzip or Brotli usually makes it ~70% smaller.");
    add("redirects", "Redirects", page.redirects === 0 ? "pass" : page.redirects === 1 ? "info" : "warn", page.redirects === 0 ? "No redirects before the page." : `${page.redirects} redirect${page.redirects > 1 ? "s" : ""} before the final page.`);
  }

  if (html) {
    const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();
    add(
      "title",
      "Page title",
      !title ? "fail" : title.length < 15 || title.length > 65 ? "warn" : "pass",
      !title ? "There's no <title>. It's the blue link text in Google results." : `${title.length} characters${title.length > 65 ? " (Google cuts titles around 60)" : title.length < 15 ? " (short; describe the page better)" : ""}: "${title.slice(0, 90)}"`,
    );
    const desc = meta(html, "name", "description");
    add(
      "description",
      "Meta description",
      !desc ? "fail" : desc.length < 50 || desc.length > 170 ? "warn" : "pass",
      !desc ? "No meta description, so Google picks random page text for the snippet." : `${desc.length} characters${desc.length > 170 ? " (gets cut off in results)" : desc.length < 50 ? " (too short to sell the click)" : ""}.`,
    );
    const h1s = html.match(/<h1[\s>]/gi)?.length ?? 0;
    add("h1", "One main heading (H1)", h1s === 1 ? "pass" : "warn", h1s === 0 ? "No <h1> heading found in the HTML." : h1s === 1 ? "Exactly one <h1>." : `${h1s} <h1> headings; one clear main heading is better.`);
    const canonical = html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i)?.[0]?.match(/href=["']([^"']+)["']/i)?.[1];
    add("canonical", "Canonical URL", canonical ? "pass" : "warn", canonical ? `Points to ${canonical.slice(0, 100)}` : "No canonical link. Filters and tracking parameters can create duplicate pages in Google.");
    const lang = html.match(/<html[^>]*\slang=["']([^"']+)["']/i)?.[1];
    add("lang", "Page language", lang ? "pass" : "warn", lang ? `Declared as "${lang}".` : "No lang attribute on <html>; screen readers and Google can't be sure of the language.");
    add("viewport", "Mobile viewport", /<meta[^>]+name=["']viewport["']/i.test(html) ? "pass" : "fail", /<meta[^>]+name=["']viewport["']/i.test(html) ? "The page is set up for phones." : "No viewport meta tag, so phones show a zoomed-out desktop page.");
    const ogImage = meta(html, "property", "og:image");
    const ogTitle = meta(html, "property", "og:title");
    add("og", "Social share preview", ogImage && ogTitle ? "pass" : "warn", ogImage && ogTitle ? "Has og:title and og:image, so shared links show a preview card." : `Missing ${[!ogTitle && "og:title", !ogImage && "og:image"].filter(Boolean).join(" and ")}; links shared on WhatsApp, Facebook or LinkedIn won't show a proper preview.`);
    const noindex = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html) || /noindex/i.test(page?.headers.get("x-robots-tag") ?? "");
    if (noindex) add("noindex", "Indexing allowed", "fail", "The page tells search engines not to index it (noindex).");

    const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
    const noAlt = imgs.filter((t) => !/\salt=/i.test(t)).length;
    const unsized = imgs.filter((t) => !/\swidth=/i.test(t) || !/\sheight=/i.test(t)).length;
    if (imgs.length) {
      add("alt", "Image alt text", noAlt === 0 ? "pass" : "warn", noAlt === 0 ? `All ${imgs.length} images in the HTML have alt text.` : `${noAlt} of ${imgs.length} images have no alt text (needed for screen readers and image search).`);
      add("img-size", "Image dimensions", unsized <= imgs.length * 0.2 ? "pass" : "warn", unsized === 0 ? "All images have width and height." : `${unsized} of ${imgs.length} images have no width/height, which can make the page jump while loading.`);
    }

    const ld = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join(" ");
    const types = [...new Set([...ld.matchAll(/"@type"\s*:\s*"([A-Za-z]+)"/g)].map((m) => m[1]))];
    const microProduct = /itemtype=["']https?:\/\/schema\.org\/Product["']/i.test(html);
    // decide from the page type only (body class, og:type, Product JSON-LD): listings on a home page also carry product markup
    const bodyClass = html.match(/<body[^>]*\sclass=["']([^"']*)["']/i)?.[1] ?? "";
    const looksLikeProduct =
      /^product/i.test(meta(html, "property", "og:type") ?? "") ||
      types.includes("Product") ||
      types.includes("ProductGroup") ||
      /\b(catalog-product-view|template-product|single-product|product-template|page-product)\b/i.test(bodyClass);
    if (looksLikeProduct) {
      const hasProduct = types.includes("Product") || types.includes("ProductGroup");
      const hasOffer = /"@type"\s*:\s*"(Offer|AggregateOffer)"|"offers"\s*:/.test(ld);
      add(
        "product-schema",
        "Product structured data",
        hasProduct && hasOffer ? "pass" : "fail",
        hasProduct && hasOffer
          ? "Product JSON-LD with price/offer found, so Google can show price and stock in results."
          : hasProduct
            ? "Product JSON-LD found, but without offers (price, currency, availability)."
            : microProduct
              ? "Only microdata for the product. JSON-LD with offers is more reliable for Google rich results."
              : "This looks like a product page but has no Product structured data.",
      );
    } else {
      add("schema", "Structured data", types.length ? "pass" : "info", types.length ? `JSON-LD found: ${types.slice(0, 6).join(", ")}.` : "No JSON-LD structured data (Organization, WebSite or BreadcrumbList help Google understand the site).");
    }
  }

  add("robots", "robots.txt", o.robotsOk ? (/^\s*disallow:\s*\/\s*$/im.test(o.robotsBody) && /user-agent:\s*\*/i.test(o.robotsBody) ? "warn" : "pass") : "warn", o.robotsOk ? (/^\s*disallow:\s*\/\s*$/im.test(o.robotsBody) ? "robots.txt found, but a 'Disallow: /' rule may block crawlers from the whole site; check it." : "robots.txt found.") : "No robots.txt found.");
  add("sitemap", "XML sitemap", o.sitemapOk ? "pass" : "warn", o.sitemapOk ? `Sitemap found at ${o.sitemapUrl}.` : "No XML sitemap found (checked robots.txt and /sitemap.xml).");

  return checks;
}
