import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "SiteScope: website health check for online stores", template: "%s · SiteScope" },
  description:
    "Paste a store URL and get a plain-language report card: speed, SEO, accessibility, the platform it runs on, and the top fixes for that platform.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <Logo />
            SiteScope
          </Link>
          <a href="https://github.com/pratik912-hub/sitescope" className="text-sm text-muted hover:text-ink" target="_blank" rel="noreferrer">
            Source ↗
          </a>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-5">{children}</main>
        <footer className="mx-auto w-full max-w-5xl px-5 py-10 text-sm text-muted">
          Built by{" "}
          <a href="https://pratiksondagar.vercel.app" className="text-ink underline decoration-line underline-offset-4 hover:decoration-accent">
            Pratik Sondagar
          </a>
          . Scores come from Google Lighthouse via the PageSpeed Insights API.
        </footer>
      </body>
    </html>
  );
}

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="13" fill="none" stroke="var(--line)" strokeWidth="4" />
      <circle cx="16" cy="16" r="13" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray="60 100" transform="rotate(-90 16 16)" />
      <circle cx="16" cy="16" r="3.5" fill="var(--ink)" />
    </svg>
  );
}
