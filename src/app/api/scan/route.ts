import { scan } from "@/lib/scan";
import { ScanError } from "@/lib/url";

// Google's test usually takes 15-40 s, but heavy pages can take close to two minutes.
export const maxDuration = 120;

/** Best-effort per-IP limit (per server instance): 8 new checks per 10 minutes. */
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 8) return true;
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { url?: unknown; strategy?: unknown } | null;
  const url = typeof body?.url === "string" ? body.url : "";
  const strategy = body?.strategy === "desktop" ? "desktop" : "mobile";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return Response.json({ error: "You've run a lot of checks. Wait a few minutes and try again." }, { status: 429 });

  try {
    const { report, cached } = await scan(url, strategy);
    return Response.json({ id: report.id, cached });
  } catch (e) {
    if (e instanceof ScanError) return Response.json({ error: e.message }, { status: e.status });
    console.error("scan failed", e);
    return Response.json({ error: "Something went wrong while checking that page. Try again in a minute." }, { status: 500 });
  }
}
