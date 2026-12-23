import type { Check, Fix, Impact } from "./types";
import type { Issue } from "./psi";

/** Platforms we have hand-written advice for. WooCommerce falls back to WordPress. */
type P = "Magento" | "Shopify" | "WordPress" | "Next.js";

interface Topic {
  audits: string[];
  title: string;
  why: string;
  how: string;
  tips: Partial<Record<P, string>>;
}

/**
 * Lighthouse audit ids (classic audits and the newer "insight" audits) grouped into one plain-language fix each,
 * so the same problem reported twice becomes one item.
 */
const TOPICS: Record<string, Topic> = {
  redirects: {
    audits: ["redirects"],
    title: "Remove the redirect before your page loads",
    why: "Every redirect is another round trip to the server before the visitor sees anything.",
    how: "Link straight to the final address (https, with or without www, trailing slash) and update ads, emails and internal links.",
    tips: {
      Magento: "Check Stores › Configuration › General › Web: the Base URLs should already be the final https address, and 'Auto-redirect to Base URL' should not bounce visitors between www and non-www.",
      Shopify: "Set your primary domain under Settings › Domains and use it in every link, so visitors aren't redirected from the myshopify.com or non-www address.",
      WordPress: "Make 'WordPress Address' and 'Site Address' (Settings › General) the exact final URL, and remove redirect plugins' chains.",
    },
  },
  server: {
    audits: ["server-response-time", "document-latency-insight"],
    title: "Make the server answer faster",
    why: "The browser waits for the first byte of HTML before it can start anything else, so a slow server delays the whole page.",
    how: "Serve pages from a cache (full-page cache or CDN), check slow database queries, and host close to your visitors.",
    tips: {
      Magento: "Use Varnish for the full-page cache (Stores › Configuration › Advanced › System › Full Page Cache › Caching Application), run the store in production mode, and make sure the cache isn't being flushed by cron or extensions.",
      Shopify: "Server time is handled by Shopify, so focus on theme code: heavy Liquid loops over all products or collections on the home page slow rendering down.",
      WordPress: "Add page caching (e.g. WP Super Cache, W3 Total Cache or your host's cache) and an object cache like Redis; WooCommerce cart fragments can bypass caching on every page.",
      "Next.js": "Prerender or cache pages instead of rendering every request; check for slow data fetching in server components.",
    },
  },
  "render-blocking": {
    audits: ["render-blocking-resources", "render-blocking-insight"],
    title: "Stop CSS and scripts from blocking the first paint",
    why: "Files in the <head> must download before the page can show anything.",
    how: "Defer non-critical scripts, inline the small amount of CSS needed for the top of the page, and load the rest later.",
    tips: {
      Magento: "Under Stores › Configuration › Advanced › Developer (visible in developer mode) enable 'Move JS code to the bottom of the page', CSS minification and critical CSS ('Use CSS critical path'), then redeploy static content.",
      Shopify: "In theme.liquid, add defer to theme scripts and move app scripts out of the <head>; check which apps inject blocking scripts.",
      WordPress: "Use a performance plugin (e.g. Autoptimize, WP Rocket, LiteSpeed Cache) to defer JS and generate critical CSS.",
      "Next.js": "Use next/script with strategy=\"lazyOnload\" or \"afterInteractive\" for third-party code, and next/font instead of external font CSS.",
    },
  },
  "unused-js": {
    audits: ["unused-javascript", "legacy-javascript", "legacy-javascript-insight", "duplicated-javascript", "duplicated-javascript-insight", "unminified-javascript"],
    title: "Ship less JavaScript",
    why: "Code that downloads but isn't used still costs bandwidth and parsing time, especially on phones.",
    how: "Remove unused libraries and plugins, split code by page, and stop shipping old-browser polyfills to modern browsers.",
    tips: {
      Magento: "Luma loads hundreds of RequireJS modules on every page. Use advanced JS bundling (e.g. Magepack) or move to a Hyvä theme; also disable unused modules with bin/magento module:disable.",
      Shopify: "Uninstall apps you don't use (their scripts often stay in the theme), and remove leftover app snippets from theme.liquid.",
      WordPress: "Disable plugins you don't need and use an asset manager (e.g. Perfmatters, Asset CleanUp) to stop scripts loading on pages that don't use them.",
      "Next.js": "Load heavy components with next/dynamic, check bundle size with @next/bundle-analyzer, and keep 'use client' boundaries small.",
    },
  },
  "main-thread": {
    audits: ["bootup-time", "mainthread-work-breakdown", "long-tasks", "forced-reflow-insight"],
    title: "Cut the script work that freezes the page",
    why: "While JavaScript runs, taps and scrolls have to wait. That's what makes a page feel stuck.",
    how: "Find the heaviest scripts (often chat widgets, trackers and sliders), delay them until the page is idle, or remove them.",
    tips: {
      Magento: "Knockout.js customer-data sections and many third-party extensions run on every page load; profile with the browser's Performance panel and remove or delay the heavy ones.",
      Shopify: "Review apps and tracking pixels; load chat and review widgets only after the first interaction.",
      WordPress: "Delay JavaScript execution until user interaction (WP Rocket, Perfmatters and LiteSpeed Cache can do this).",
      "Next.js": "Move work to server components, and split up long client-side tasks.",
    },
  },
  "third-party": {
    audits: ["third-party-summary", "third-parties-insight", "third-party-facades"],
    title: "Trim third-party scripts",
    why: "Trackers, chat widgets and embeds come from other servers and often cost more time than your own code.",
    how: "Remove tags you no longer use, load the rest after the page is interactive, and use lightweight facades for chat and video.",
    tips: {
      Magento: "Audit Google Tag Manager containers and extension-injected pixels; load them with a delay.",
      Shopify: "Use Shopify's Customer Events (web pixels) for tracking instead of script tags in theme.liquid.",
    },
  },
  images: {
    audits: ["uses-optimized-images", "modern-image-formats", "uses-responsive-images", "offscreen-images", "image-delivery-insight", "efficient-animated-content"],
    title: "Serve smaller images",
    why: "Images are usually the heaviest part of a store page.",
    how: "Use WebP or AVIF, resize images to the size they're shown at, and lazy-load images below the fold.",
    tips: {
      Magento: "Resize product images to the sizes in your theme's view.xml, serve WebP (an image-optimisation extension, or Fastly Image Optimization on Adobe Commerce Cloud), and keep lazy loading on below-the-fold images.",
      Shopify: "Use the image_url filter with a width (e.g. | image_url: width: 800) and image_tag with widths/sizes so Shopify serves resized WebP automatically.",
      WordPress: "Use an image optimisation plugin (e.g. ShortPixel, Imagify, EWWW) to convert to WebP and resize on upload.",
      "Next.js": "Use next/image with correct sizes so the image is resized and served as WebP/AVIF.",
    },
  },
  lcp: {
    audits: ["largest-contentful-paint-element", "lcp-lazy-loaded", "prioritize-lcp-image", "lcp-discovery-insight", "lcp-phases-insight", "lcp-breakdown-insight"],
    title: "Make the main image or heading appear sooner",
    why: "Largest Contentful Paint is when the biggest thing on screen appears. Google uses it to judge how fast your page feels.",
    how: "Don't lazy-load the hero/product image, add fetchpriority=\"high\" to it, and preload it if it's set in CSS.",
    tips: {
      Magento: "On product pages the gallery (Fotorama) loads the main image with JavaScript; render the first image as a plain <img> with fetchpriority=\"high\" so it doesn't wait for the gallery script.",
      Shopify: "In the hero/product media section, set loading: 'eager' and fetchpriority: 'high' on the first image only.",
      WordPress: "Exclude the first image from lazy loading (most optimisation plugins have a setting) and preload it.",
      "Next.js": "Add preload (or priority on older versions) to the hero next/image.",
    },
  },
  css: {
    audits: ["unused-css-rules", "unminified-css"],
    title: "Remove unused CSS",
    why: "Large stylesheets delay rendering even when most of the rules aren't used on this page.",
    how: "Split CSS by page, remove old theme styles, and minify.",
    tips: {
      Magento: "Enable CSS minification (Stores › Configuration › Advanced › Developer › CSS Settings) in production; Hyvä themes use Tailwind and ship far less CSS than Luma.",
      Shopify: "Load section CSS only in the sections that use it, instead of one big theme stylesheet.",
    },
  },
  cache: {
    audits: ["uses-long-cache-ttl", "cache-insight"],
    title: "Let browsers cache files longer",
    why: "Returning visitors download the same files again if they're cached for only a short time.",
    how: "Give static files (CSS, JS, images, fonts) a long Cache-Control max-age, e.g. one year, with versioned file names.",
    tips: {
      Magento: "Turn on 'Sign Static Files' (Advanced › Developer › Static Files Settings) so /static/ URLs are versioned, then set long expires headers for /static/ and /media/ in nginx.",
      WordPress: "Your caching plugin or host can set browser-cache headers for static files.",
    },
  },
  compression: {
    audits: ["uses-text-compression"],
    title: "Compress text files",
    why: "HTML, CSS and JavaScript shrink by about 70% with gzip or Brotli.",
    how: "Enable Brotli or gzip on the web server or CDN.",
    tips: { Magento: "Enable gzip/brotli in nginx (or let Fastly/Cloudflare compress)." },
  },
  weight: {
    audits: ["total-byte-weight"],
    title: "Make the page lighter",
    why: "Big pages are slow on mobile data and cost visitors money.",
    how: "Start with the biggest files: images, video, fonts and large scripts.",
    tips: {},
  },
  dom: {
    audits: ["dom-size", "dom-size-insight"],
    title: "Simplify the page's HTML",
    why: "A very large page structure makes every style change and script slower.",
    how: "Paginate long lists, remove hidden duplicate menus (desktop and mobile copies), and render off-screen content later.",
    tips: {
      Magento: "Huge mega-menus and layered navigation with every option rendered are common causes; limit menu depth and filter options.",
    },
  },
  cls: {
    audits: ["unsized-images", "layout-shifts", "layout-shift-elements", "cls-culprits-insight", "non-composited-animations"],
    title: "Stop the page from jumping while it loads",
    why: "Content that moves while people read or tap causes mis-clicks. Google measures this as CLS.",
    how: "Give images and embeds a width and height, reserve space for banners, and don't insert content above what's already shown.",
    tips: {
      Magento: "Reserve space for the product gallery and for blocks filled in by customer-data (mini cart, messages) so they don't push content down.",
      Shopify: "Make sure images use image_tag (it adds width and height) and that announcement bars or app banners have fixed heights.",
    },
  },
  fonts: {
    audits: ["font-display", "font-display-insight"],
    title: "Show text while fonts load",
    why: "Without font-display, text can stay invisible until the web font arrives.",
    how: "Add font-display: swap to @font-face rules and self-host the fonts you use.",
    tips: { "Next.js": "Use next/font, which self-hosts fonts and sets font-display for you." },
  },
  http2: {
    audits: ["uses-http2", "modern-http-insight"],
    title: "Serve the site over HTTP/2 or HTTP/3",
    why: "Old HTTP/1.1 downloads only a few files at a time, so pages with many files wait in line.",
    how: "Turn on HTTP/2 (or HTTP/3) on the web server, or put a CDN such as Cloudflare in front of the site, which does it for you.",
    tips: {
      Magento: "In nginx, add http2 to the 'listen 443 ssl' line of the store's server block (or enable HTTP/2 in Apache with mod_http2); Adobe Commerce Cloud's Fastly already serves HTTP/2.",
      WordPress: "Most managed WordPress hosts support HTTP/2; ask your host or enable it in the control panel, or use Cloudflare.",
    },
  },
  chains: {
    audits: ["network-dependency-tree-insight", "critical-request-chains", "uses-rel-preconnect"],
    title: "Shorten chains of requests",
    why: "When one file has to load before the next one can start, the waits add up.",
    how: "Preconnect to important third-party domains and preload key files the browser finds late (fonts, hero image).",
    tips: {},
  },
};

/** Hyvä (Magento) replaces Luma's RequireJS/Knockout front end, so Luma advice doesn't apply there. */
const HYVA_TIPS: Record<string, string> = {
  "render-blocking":
    "Hyvä already ships one small CSS file and almost no blocking JS; look for extensions that still load Luma/RequireJS assets (the Hyvä compatibility fallback) or add scripts in the <head>.",
  "unused-js":
    "Hyvä uses Alpine.js and very little JS, so extra JavaScript usually comes from third-party modules or tracking; check which modules add scripts with a fallback/compat module.",
  "main-thread": "Hyvä's own scripts are light; profile third-party widgets and extension scripts first.",
  css: "Hyvä builds CSS with Tailwind; make sure the theme's production Tailwind build (in web/tailwind) is deployed, so unused classes are purged.",
  "product-schema": "Add Product JSON-LD in your Hyvä theme's product view template, or with a Hyvä-compatible structured-data extension.",
};

const AUDIT_TO_TOPIC = new Map<string, string>();
for (const [key, t] of Object.entries(TOPICS)) for (const id of t.audits) AUDIT_TO_TOPIC.set(id, key);

/** Lighthouse descriptions are markdown with "Learn more" links: keep the plain first sentence or two. */
export function plain(md: string): string {
  return md
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s*Learn (more|how)[^.]*\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

const platformKey = (name: string | null): P | null => {
  if (!name) return null;
  if (name === "WooCommerce") return "WordPress";
  return (["Magento", "Shopify", "WordPress", "Next.js"] as const).find((p) => p === name) ?? null;
};

function savingText(i: Issue): string | undefined {
  if (i.savingsMs >= 100) return `≈ ${i.savingsMs >= 1000 ? `${(i.savingsMs / 1000).toFixed(1)} s` : `${Math.round(i.savingsMs / 10) * 10} ms`} faster`;
  if (i.savingsBytes >= 10_000) return `≈ ${Math.round(i.savingsBytes / 1024)} KB smaller`;
  if (i.clsSaving >= 0.01) return "less layout shift";
  return i.displayValue || undefined;
}

function impactOf(i: Issue): Impact {
  if (i.area === "speed") return i.weight >= 1200 ? "high" : i.weight >= 300 ? "medium" : "low";
  if (i.id === "is-crawlable" || i.id === "http-status-code") return "high";
  return i.area === "seo" ? "medium" : "low";
}

/** Turn Lighthouse issues + our own checks into a ranked list of plain-language fixes. */
export function buildFixes(issues: Issue[], checks: Check[], platform: string | null, variant?: string): Fix[] {
  const key = platformKey(platform);
  const hyva = key === "Magento" && variant === "Hyvä theme";
  const byTopic = new Map<string, Fix & { weight: number }>();
  const out: (Fix & { weight: number })[] = [];

  for (const i of issues) {
    const topicKey = AUDIT_TO_TOPIC.get(i.id);
    const t = topicKey ? TOPICS[topicKey] : null;
    const ownTip = t && key ? ((hyva && topicKey && HYVA_TIPS[topicKey]) || t.tips[key]) : undefined;
    const stackTip = i.stackTip && (!platform || i.stackTip.platform.toLowerCase().includes(platform.toLowerCase().split(".")[0]))
      ? plain(i.stackTip.text)
      : undefined;
    const fix: Fix & { weight: number } = {
      id: topicKey ?? i.id,
      title: t?.title ?? plain(i.title).replace(/\.$/, ""),
      why: t?.why ?? plain(i.description),
      how: t?.how ?? "",
      platformTip: ownTip ?? stackTip,
      impact: impactOf(i),
      saving: savingText(i),
      area: i.area,
      weight: i.weight,
    };
    if (topicKey) {
      const prev = byTopic.get(topicKey);
      if (prev) {
        // the same problem reported by another audit (issues arrive biggest first): count it a little extra
        prev.weight += i.weight * 0.25;
        prev.saving ??= fix.saving;
        if (!prev.platformTip) prev.platformTip = fix.platformTip;
        continue;
      }
      byTopic.set(topicKey, fix);
    }
    out.push(fix);
  }

  // our own page checks that Lighthouse doesn't cover
  const failed = (id: string) => checks.find((c) => c.id === id && (c.status === "fail" || c.status === "warn"));
  if (failed("sitemap")) {
    out.push({
      id: "sitemap",
      title: "Add an XML sitemap",
      why: "A sitemap tells Google about every product and category page, including ones that aren't linked well.",
      how: "Publish /sitemap.xml and list it in robots.txt with a 'Sitemap:' line, then submit it in Google Search Console.",
      platformTip:
        key === "Magento"
          ? "Generate it under Marketing › SEO & Search › Site Map, and enable 'Submission to Robots.txt' in Stores › Configuration › Catalog › XML Sitemap."
          : key === "WordPress"
            ? "WordPress has a built-in sitemap at /wp-sitemap.xml; SEO plugins like Yoast or Rank Math add a fuller one."
            : undefined,
      impact: "medium",
      area: "seo",
      weight: 260,
    });
  }
  if (failed("product-schema")) {
    out.push({
      id: "product-schema",
      title: "Add product structured data",
      why: "Product schema (price, stock, rating) lets Google show rich results and list products in Shopping for free.",
      how: "Add JSON-LD with @type Product, including offers (price, priceCurrency, availability) to product pages.",
      platformTip:
        hyva
          ? HYVA_TIPS["product-schema"]
          : key === "Magento"
          ? "Luma's microdata is incomplete; add JSON-LD with a structured-data extension or in your theme's product view template."
          : key === "Shopify"
            ? "Most current themes output Product JSON-LD in main-product; check the section still includes it if your theme was customised."
            : undefined,
      impact: "medium",
      area: "seo",
      weight: 240,
    });
  }
  if (failed("compression") && !byTopic.has("compression")) {
    out.push({ id: "compression", ...TOPICS.compression, platformTip: key ? TOPICS.compression.tips[key] : undefined, impact: "medium", area: "speed", weight: 400 });
  }

  return out
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 12)
    .map((f) => ({ id: f.id, title: f.title, why: f.why, how: f.how, platformTip: f.platformTip, impact: f.impact, saving: f.saving, area: f.area }));
}
