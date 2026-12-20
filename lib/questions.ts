// Turns raw Search Console rows into the questions worth testing. Pure functions,
// no network, so they run the same in demo mode, live mode and the CLI.

import type { QueryKind, QueryRow, QuestionGroup } from "./types";

const QUESTION_WORDS = "who|what|whats|when|where|why|how|which|is|are|can|could|does|do|did|should|will|would|was|were";

/**
 * The regex sent to Search Console (RE2 syntax, matched against the query).
 * Questions: start with a question word, contain "?", or compare two things ("x vs y"). Conversational: 8 or more words.
 * Google counts AI Mode searches in the normal web report, and those tend to be long and chatty.
 */
export const QUESTION_REGEX = `^(${QUESTION_WORDS})\\b|\\?|\\b(vs|versus)\\b|^(\\S+\\s+){7,}\\S+$`;

const questionRe = new RegExp(`^(${QUESTION_WORDS})\\b|\\?|\\b(vs|versus)\\b`, "i");
export const wordCount = (q: string) => q.trim().split(/\s+/).filter(Boolean).length;

export function kindsOf(query: string): QueryKind[] {
  const k: QueryKind[] = [];
  if (questionRe.test(query.trim())) k.push("question");
  if (wordCount(query) >= 8) k.push("conversational");
  return k;
}

/** Usual click-through rate by position in Google results. A rough curve; swap in your own. */
export function expectedCtr(position: number): number {
  const curve = [0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.02];
  if (!Number.isFinite(position) || position < 1) return curve[0];
  if (position > 20) return 0.005;
  if (position > 10) return 0.01;
  return curve[Math.round(position) - 1];
}

const STOP = new Set(
  `a an the of for to in on at by with and or my your our i me you it its is are be can do does did should will would was were what whats when where why how which who that this these those there than vs versus best good get from about need really any`.split(" "),
);

/** The words that carry the meaning, lightly stemmed, so "filters" and "filter" match. */
export function keywords(q: string): Set<string> {
  return new Set(
    q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w && !STOP.has(w))
      .map((w) => w.replace(/(ing|es|s)$/, "") || w),
  );
}

function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / Math.min(a.size, b.size);
}

/**
 * Group the question and conversational rows. Rows that share most of their key words
 * (by default 75% of the shorter one's), or half of them and land on the same page,
 * are the same question asked differently.
 */
export function groupQuestions(rows: QueryRow[], opts: { minImpressions?: number; similarity?: number; limit?: number } = {}): QuestionGroup[] {
  const minImpressions = opts.minImpressions ?? 10;
  const similarity = opts.similarity ?? 0.75;

  // One row per query. With a page dimension a query can appear on several pages; keep the totals and the best page.
  const byQuery = new Map<string, QueryRow & { pageImpr: number }>();
  for (const r of rows) {
    const q = r.query.trim().toLowerCase();
    if (!q || !kindsOf(q).length) continue;
    const cur = byQuery.get(q);
    if (!cur) {
      byQuery.set(q, { ...r, query: q, pageImpr: r.impressions });
      continue;
    }
    const impressions = cur.impressions + r.impressions;
    cur.position = (cur.position * cur.impressions + r.position * r.impressions) / Math.max(1, impressions);
    cur.clicks += r.clicks;
    cur.impressions = impressions;
    cur.ctr = cur.clicks / Math.max(1, impressions);
    if (r.impressions > cur.pageImpr) (cur.page = r.page), (cur.pageImpr = r.impressions);
  }

  const sorted = [...byQuery.values()].sort((a, b) => b.impressions - a.impressions);
  // Words in almost every query on a site ("water", "filter") say nothing about which question it is.
  const df = new Map<string, number>();
  for (const r of sorted) for (const w of keywords(r.query)) df.set(w, (df.get(w) ?? 0) + 1);
  const common = new Set(sorted.length >= 8 ? [...df].filter(([, n]) => n / sorted.length >= 0.3).map(([w]) => w) : []);
  const meaning = (q: string) => {
    const all = keywords(q);
    const kept = new Set([...all].filter((w) => !common.has(w)));
    return kept.size ? kept : all;
  };
  const groups: { head: Set<string>; page?: string; rows: (QueryRow & { pageImpr: number })[] }[] = [];
  for (const r of sorted) {
    const kw = meaning(r.query);
    // Same question: most key words shared, or half of them shared and Google sends both to the same page.
    const g = groups.find((x) => {
      const o = overlap(x.head, kw);
      return o >= similarity || (!!r.page && r.page === x.page && o >= 0.5);
    });
    if (g) g.rows.push(r);
    else groups.push({ head: kw, page: r.page, rows: [r] });
  }

  return groups
    .map((g, i): QuestionGroup => {
      const clicks = g.rows.reduce((s, r) => s + r.clicks, 0);
      const impressions = g.rows.reduce((s, r) => s + r.impressions, 0);
      const position = g.rows.reduce((s, r) => s + r.position * r.impressions, 0) / Math.max(1, impressions);
      const exp = expectedCtr(position);
      const pages = new Map<string, number>();
      for (const r of g.rows) if (r.page) pages.set(r.page, (pages.get(r.page) ?? 0) + r.pageImpr);
      const page = [...pages.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      // Prefer a real question as the headline when one exists.
      const head = g.rows.find((r) => kindsOf(r.query).includes("question")) ?? g.rows[0];
      return {
        id: `q${i + 1}`,
        question: tidy(head.query),
        kinds: [...new Set(g.rows.flatMap((r) => kindsOf(r.query)))],
        variants: g.rows.map((r) => r.query),
        clicks,
        impressions,
        ctr: clicks / Math.max(1, impressions),
        position: Number(position.toFixed(1)),
        expectedCtr: exp,
        missedClicks: Math.max(0, Math.round(impressions * exp - clicks)),
        page,
      };
    })
    .filter((g) => g.impressions >= minImpressions)
    .sort((a, b) => b.missedClicks - a.missedClicks || b.impressions - a.impressions)
    .slice(0, opts.limit ?? 40)
    .map((g, i) => ({ ...g, id: `q${i + 1}` }));
}

/** "how often replace water filter" -> "How often replace water filter?" */
export function tidy(q: string): string {
  const t = q.trim().replace(/\s+/g, " ").replace(/\bi\b/g, "I");
  const cap = t.charAt(0).toUpperCase() + t.slice(1);
  return new RegExp(`^(${QUESTION_WORDS})\\b`, "i").test(t) && !/[?.!]$/.test(t) ? `${cap}?` : cap;
}

/**
 * Read the Queries.csv from a Search Console export (Performance > Export > CSV, or the
 * Queries tab copied from Google Sheets). Columns: query, clicks, impressions, CTR, position.
 */
export function parseSearchConsoleCsv(text: string): QueryRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const split = (l: string) => {
    const out: string[] = [];
    let cur = "";
    let q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === sep && !q) (out.push(cur), (cur = ""));
      else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const col = (re: RegExp, fallback: number) => {
    const i = head.findIndex((h) => re.test(h));
    return i >= 0 ? i : fallback;
  };
  const hasHeader = head.some((h) => /quer|click|impress/.test(h));
  const iq = col(/quer/, 0);
  const ic = col(/click/, 1);
  const ii = col(/impress/, 2);
  const ictr = col(/ctr/, 3);
  const ip = col(/position/, 4);
  const num = (s: string | undefined) => Number(String(s ?? "").replace(/[%,\s]/g, "")) || 0;
  return lines.slice(hasHeader ? 1 : 0).flatMap((l): QueryRow[] => {
    const c = split(l);
    const query = c[iq];
    if (!query) return [];
    const clicks = num(c[ic]);
    const impressions = num(c[ii]);
    const ctrRaw = String(c[ictr] ?? "");
    const ctr = ctrRaw.includes("%") ? num(ctrRaw) / 100 : num(ctrRaw) || clicks / Math.max(1, impressions);
    return [{ query, clicks, impressions, ctr, position: num(c[ip]) || 10 }];
  });
}
