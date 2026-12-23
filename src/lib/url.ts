import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class ScanError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** "example.com/shop" -> "https://example.com/shop". Throws ScanError for anything that is not a public web address. */
export function normalizeUrl(input: string): URL {
  const raw = input.trim();
  if (!raw) throw new ScanError("Enter a website address.");
  if (raw.length > 2000) throw new ScanError("That address is too long.");
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new ScanError("That doesn't look like a website address.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new ScanError("Only http and https addresses can be checked.");
  if (url.username || url.password) throw new ScanError("Addresses with a username or password can't be checked.");
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") {
    throw new ScanError("Enter a public website address, like example.com.");
  }
  if (isIP(host.replace(/^\[|\]$/g, "")) && isPrivateIp(host.replace(/^\[|\]$/g, ""))) {
    throw new ScanError("Private network addresses can't be checked.");
  }
  url.hash = "";
  return url;
}

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb");
}

/** Refuse hosts that resolve to a private or loopback address (so the scanner can't be pointed at internal services). */
async function assertPublicHost(host: string) {
  const bare = host.replace(/^\[|\]$/g, "");
  if (isIP(bare)) {
    if (isPrivateIp(bare)) throw new ScanError("Private network addresses can't be checked.");
    return;
  }
  let addrs: { address: string }[];
  try {
    addrs = await lookup(bare, { all: true });
  } catch {
    throw new ScanError(`Couldn't find ${bare}. Check the address and try again.`, 422);
  }
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new ScanError("That address points to a private network.", 422);
}

export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 SiteScope/1.0";

export interface FetchedPage {
  url: string;
  status: number;
  headers: Headers;
  body: string;
  redirects: number;
  ms: number;
}

/**
 * GET a public URL: follows up to 5 redirects (checking every hop), times out, and reads at most `maxBytes`.
 */
export async function safeFetch(start: string, { timeoutMs = 12000, maxBytes = 3_000_000, accept = "text/html,*/*;q=0.8" } = {}): Promise<FetchedPage> {
  const t0 = Date.now();
  let current = new URL(start);
  for (let hop = 0; hop <= 5; hop++) {
    await assertPublicHost(current.hostname);
    const res = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": USER_AGENT, accept, "accept-language": "en" },
      cache: "no-store",
    });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      await res.body?.cancel();
      current = new URL(loc, current);
      if (current.protocol !== "http:" && current.protocol !== "https:") throw new ScanError("The site redirected to an unsupported address.", 422);
      continue;
    }
    const body = await readCapped(res, maxBytes);
    return { url: current.toString(), status: res.status, headers: res.headers, body, redirects: hop, ms: Date.now() - t0 };
  }
  throw new ScanError("The site redirected too many times.", 422);
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  const all = new Uint8Array(Math.min(size, maxBytes));
  let o = 0;
  for (const c of chunks) {
    const take = Math.min(c.byteLength, all.length - o);
    all.set(c.subarray(0, take), o);
    o += take;
    if (o >= all.length) break;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(all);
}
