import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-24 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Report not found</h1>
      <p className="mt-3 text-muted">The link may be mistyped, or the report was made on a test server that has since restarted.</p>
      <Link href="/" className="mt-8 rounded-xl bg-accent px-5 py-3 font-medium text-accent-ink">
        Check a site
      </Link>
    </div>
  );
}
