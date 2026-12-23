// Google Search Console, read only. Free: Google doesn't charge for the API.
//
// Live mode needs one of:
//   GSC_SERVICE_ACCOUNT_JSON  a Google Cloud service account key (JSON, or the same JSON base64 encoded).
//                             Add the service account's email as a user on your Search Console property.
//   GSC_ACCESS_TOKEN          an OAuth access token with the webmasters.readonly scope (good for a quick test;
//                             it expires after an hour).
//
// Docs: https://developers.google.com/webmaster-tools/v1/searchanalytics/query

import { createSign } from "node:crypto";
import { groupQuestions, parseSearchConsoleCsv, QUESTION_REGEX } from "./questions";
import { DEMO_AI_PAGES, DEMO_ROWS, DEMO_SITE } from "./mock-gsc";
import type { QueryRow, QuestionPack } from "./types";

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const API = "https://www.googleapis.com/webmasters/v3";
const env = (k: string, fallback = "") => process.env[k]?.trim() || fallback;

/**
 * SEARCH_MODE wins if you set it. If you don't, a pasted Google key turns your own data on when
 * the app runs on your computer. A Vercel URL is public, so there you opt in with SEARCH_MODE=live.
 */
export function getSearchMode(): "mock" | "live" {
  const mode = env("SEARCH_MODE");
  if (mode) return mode === "live" ? "live" : "mock";
  return (env("GSC_SERVICE_ACCOUNT_JSON") || env("GSC_ACCESS_TOKEN")) && !process.env.VERCEL ? "live" : "mock";
}

// ---------- auth ----------

let cachedToken: { token: string; expires: number } | null = null;

async function accessToken(): Promise<string> {
  const direct = env("GSC_ACCESS_TOKEN");
  if (direct) return direct;
  if (cachedToken && Date.now() < cachedToken.expires - 60_000) return cachedToken.token;

  const raw = env("GSC_SERVICE_ACCOUNT_JSON");
  if (!raw) throw new Error("SEARCH_MODE=live needs GSC_SERVICE_ACCOUNT_JSON (a service account key) or GSC_ACCESS_TOKEN. See the README.");
  let key: { client_email?: string; private_key?: string; token_uri?: string };
  try {
    key = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
  } catch {
    throw new Error("GSC_SERVICE_ACCOUNT_JSON isn't valid JSON (or base64 of JSON).");
  }
  if (!key.client_email || !key.private_key) throw new Error("GSC_SERVICE_ACCOUNT_JSON needs client_email and private_key.");

  // Service account sign-in: a signed JWT exchanged for a one-hour access token.
  const tokenUri = key.token_uri ?? "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: key.client_email, scope: SCOPE, aud: tokenUri, iat: now, exp: now + 3600 })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key.replace(/\\n/g, "\n"), "base64url");
  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  if (!res.ok) throw new Error(`Google sign-in failed: HTTP ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { access_token: string; expires_in?: number };
  cachedToken = { token: body.access_token, expires: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return body.access_token;
}

async function query(site: string, body: Record<string, unknown>): Promise<{ keys: string[]; clicks: number; impressions: number; ctr: number; position?: number }[]> {
  const token = await accessToken();
  const res = await fetch(`${API}/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 403) throw new Error(`Search Console said no access to ${site}. Add the service account's email as a user on that property, and use the exact property name (like sc-domain:example.com or https://www.example.com/). ${text.slice(0, 200)}`);
    throw new Error(`Search Console: HTTP ${res.status} ${text.slice(0, 300)}`);
  }
  const j = (await res.json()) as { rows?: { keys: string[]; clicks: number; impressions: number; ctr: number; position?: number }[] };
  return j.rows ?? [];
}

// ---------- the free step ----------

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The last N days, ending 3 days ago (Search Console data lags by about 2 days). */
export function dateRange(days = 90): { start: string; end: string } {
  const end = new Date(Date.now() - 3 * 86_400_000);
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  return { start: iso(start), end: iso(end) };
}

export type PackInput = { site?: string; csv?: string; days?: number };

export async function buildQuestionPack(input: PackInput): Promise<QuestionPack> {
  const { start, end } = dateRange(input.days ?? 90);
  const built_at = new Date().toISOString();

  // A pasted Search Console export works in every mode, with no keys.
  if (input.csv?.trim()) {
    const rows = parseSearchConsoleCsv(input.csv);
    if (!rows.length) throw new Error("No rows found in that export. Paste the Queries CSV from Search Console (Performance > Export).");
    return finish({ site: input.site?.trim() || "your site", source: "csv", start: "", end: "", built_at, rows, aiData: "skipped" });
  }

  if (getSearchMode() === "mock") {
    return finish({ site: DEMO_SITE, source: "demo", start, end, built_at, rows: DEMO_ROWS, aiPages: DEMO_AI_PAGES, aiData: "read" });
  }

  const site = input.site?.trim();
  if (!site) throw new Error("Enter your Search Console property, like sc-domain:example.com.");

  // 1. Every query with a page, matching the question regex.
  const rows: QueryRow[] = (
    await query(site, {
      startDate: start,
      endDate: end,
      type: "web",
      dimensions: ["query", "page"],
      dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: "includingRegex", expression: QUESTION_REGEX }] }],
      rowLimit: 5000,
      dataState: "final",
    })
  ).map((r) => ({ query: r.keys[0], page: r.keys[1], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position ?? 0 }));

  // 2. All queries, for the share of searches that are questions.
  const totals = await query(site, { startDate: start, endDate: end, type: "web", dimensions: ["query"], rowLimit: 5000, dataState: "final" }).catch(() => []);

  // 3. How each page does in Google's AI features (AI Overviews, AI Mode). Page level only:
  //    Google doesn't report AI queries. Data starts May 18, 2026. Some properties don't have it yet.
  let aiPages: Record<string, { impressions: number; clicks: number }> | undefined;
  let aiData: QuestionPack["aiData"] = "not-available";
  try {
    const ai = await query(site, { startDate: start, endDate: end, type: "web", scope: "generativeAi", dimensions: ["page"], rowLimit: 1000 });
    aiPages = Object.fromEntries(ai.map((r) => [r.keys[0], { impressions: r.impressions, clicks: r.clicks }]));
    aiData = "read";
  } catch {
    /* leave it out */
  }

  return finish({ site, source: "search-console", start, end, built_at, rows, totals, aiPages, aiData });
}

function finish(p: {
  site: string;
  source: QuestionPack["source"];
  start: string;
  end: string;
  built_at: string;
  rows: QueryRow[];
  totals?: { impressions: number }[];
  aiPages?: Record<string, { impressions: number; clicks: number }>;
  aiData: QuestionPack["aiData"];
}): QuestionPack {
  const groups = groupQuestions(p.rows).map((g) => (g.page && p.aiPages ? { ...g, ai: p.aiPages[g.page] ?? { impressions: 0, clicks: 0 } } : g));
  const qRows = p.rows.filter((r) => groups.some((g) => g.variants.includes(r.query.trim().toLowerCase())));
  const all = p.totals?.length ? p.totals : p.source === "demo" ? null : p.rows;
  const questionImpressions = qRows.reduce((s, r) => s + r.impressions, 0);
  const notes: string[] = [];
  if (p.source === "csv") notes.push("Read from a pasted export, so pages and AI feature data aren't included. Connect Search Console for both.");
  if (p.aiData === "not-available") notes.push("Search Console's generative AI data wasn't available for this property, so AI Overview and AI Mode numbers are left out.");
  notes.push("Google counts AI Mode searches inside the normal web numbers and doesn't say which queries came from AI. Long, conversational queries are the closest sign.");
  return {
    site: p.site,
    source: p.source,
    start: p.start,
    end: p.end,
    built_at: p.built_at,
    totalQueries: p.source === "demo" ? 1840 : (all?.length ?? qRows.length),
    totalImpressions: p.source === "demo" ? 412_000 : (all?.reduce((s, r) => s + r.impressions, 0) ?? questionImpressions),
    questionQueries: new Set(qRows.map((r) => r.query.toLowerCase())).size,
    questionImpressions,
    groups,
    aiData: p.aiData,
    notes,
  };
}
