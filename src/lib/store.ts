import "server-only";
import { neon } from "@neondatabase/serverless";
import type { Report, Strategy } from "./types";

/**
 * Reports are saved in Postgres (Neon) when DATABASE_URL is set. Without it (local development) they live in memory
 * until the dev server restarts.
 */
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

let ready: Promise<unknown> | null = null;
function ensureTable() {
  if (!sql) return Promise.resolve();
  ready ??= sql`
    CREATE TABLE IF NOT EXISTS reports (
      id text PRIMARY KEY,
      url text NOT NULL,
      host text NOT NULL,
      strategy text NOT NULL,
      overall int NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      data jsonb NOT NULL
    )`.then(() => sql`CREATE INDEX IF NOT EXISTS reports_url_idx ON reports (url, strategy, created_at DESC)`);
  return ready;
}

const memory = ((globalThis as { __sitescope?: Map<string, Report> }).__sitescope ??= new Map<string, Report>());

export async function saveReport(r: Report): Promise<void> {
  if (!sql) {
    memory.set(r.id, r);
    return;
  }
  await ensureTable();
  await sql`INSERT INTO reports (id, url, host, strategy, overall, created_at, data)
            VALUES (${r.id}, ${r.url}, ${r.host}, ${r.strategy}, ${r.overall}, ${r.createdAt}, ${JSON.stringify(r)})`;
}

export async function getReport(id: string): Promise<Report | null> {
  if (!/^[A-Za-z0-9]{6,16}$/.test(id)) return null;
  if (!sql) return memory.get(id) ?? null;
  await ensureTable();
  const rows = await sql`SELECT data FROM reports WHERE id = ${id} LIMIT 1`;
  return (rows[0]?.data as Report | undefined) ?? null;
}

/** A report for the same page made in the last few minutes, so repeated clicks don't spend Google quota. */
export async function findRecent(url: string, strategy: Strategy, minutes = 10): Promise<Report | null> {
  const since = Date.now() - minutes * 60_000;
  if (!sql) {
    let best: Report | null = null;
    for (const r of memory.values()) {
      if (r.url === url && r.strategy === strategy && Date.parse(r.createdAt) > since && (!best || r.createdAt > best.createdAt)) best = r;
    }
    return best;
  }
  await ensureTable();
  const rows = await sql`SELECT data FROM reports WHERE url = ${url} AND strategy = ${strategy}
                         AND created_at > ${new Date(since).toISOString()} ORDER BY created_at DESC LIMIT 1`;
  return (rows[0]?.data as Report | undefined) ?? null;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export function newId(len = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
