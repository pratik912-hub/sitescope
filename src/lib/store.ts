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
export async function findRecent(url: string, strategy: Strategy, minutes = Number(process.env.SITESCOPE_REUSE_MINUTES ?? 10)): Promise<Report | null> {
  if (!(minutes > 0)) return null;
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

export interface HistoryPoint {
  id: string;
  createdAt: string;
  overall: number;
  grade: string;
  scores: Report["scores"];
}

/** Every check of this page on this device type, oldest first (at most the last 100). */
export async function listHistory(url: string, strategy: Strategy): Promise<HistoryPoint[]> {
  if (!sql) {
    return [...memory.values()]
      .filter((r) => r.url === url && r.strategy === strategy)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-100)
      .map((r) => ({ id: r.id, createdAt: r.createdAt, overall: r.overall, grade: r.grade, scores: r.scores }));
  }
  await ensureTable();
  const rows = await sql`SELECT id, created_at, overall, data->>'grade' AS grade, data->'scores' AS scores
                         FROM reports WHERE url = ${url} AND strategy = ${strategy}
                         ORDER BY created_at DESC LIMIT 100`;
  return rows
    .map((row) => ({
      id: row.id as string,
      createdAt: new Date(row.created_at as string).toISOString(),
      overall: row.overall as number,
      grade: row.grade as string,
      scores: row.scores as Report["scores"],
    }))
    .reverse();
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export function newId(len = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
