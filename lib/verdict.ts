// What people said about each question. The survey agent returns the shares;
// the app picks the winning answer and decides where your brand stands, so the
// labels can never disagree with the numbers.

import { extractJson } from "./reply";
import type { AnswerSet, Study } from "./types";

export type Standing = "lead" | "close" | "behind";

export type QuestionResult = {
  id: string;
  question: string;
  /** % of people who picked each answer as the one they'd trust most. */
  answers: { key: string; style: string; text: string; share: number }[];
  /** The answer most people trusted, or "tie" if the top two are within 5 points. */
  winner: string;
  /** % who'd trust each source most to answer this question, highest first. */
  trust: { name: string; share: number; you: boolean }[];
  yourShare: number;
  /** The most trusted brand (you or a competitor). Neutral sources are left out. */
  leader: string;
  leaderShare: number;
  standing: Standing;
  why: string;
  quote?: string;
  segmentNote?: string;
};

export type TrustVerdict = {
  survey_id?: string;
  updated_at: string;
  brand: string;
  audience: string;
  source: "synthetic" | "real";
  n: number;
  questions: QuestionResult[];
  surprises: string[];
  nextMoves: string[];
  caveats: string[];
};

/** The extra sources every trust question offers next to the brands. */
export const NEUTRAL_SOURCES = ["A health or government site", "An AI assistant's answer"];

export function sourcesFor(study: Study): string[] {
  return [study.brand, ...study.competitors, ...NEUTRAL_SOURCES].filter(Boolean);
}

/** Against the best competitor brand: you lead if none beats you, close if you're within 10 points, behind otherwise. */
export function decideStanding(yours: number, leader: number): Standing {
  if (yours >= leader) return "lead";
  if (yours >= leader - 10) return "close";
  return "behind";
}

export const VERDICT_SCHEMA = `{
  "source": "synthetic | real",
  "n": 0,
  "questions": [{
    "id": "q1",
    "answerShares": { "A": 0, "B": 0, "C": 0 },
    "trustShares": { "<each source exactly as listed>": 0 },
    "why": "one line on why the winning answer won",
    "quote": "one short open-ended answer",
    "segmentNote": "where it changes by group"
  }],
  "surprises": ["string"],
  "nextMoves": ["string"],
  "caveats": ["string"]
}`;

const num = (v: unknown, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const strs = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function extractVerdict(text: string, ctx: { study: Study; answers: AnswerSet[]; surveyId?: string }): TrustVerdict | undefined {
  const j = extractJson(text) as Record<string, unknown> | undefined;
  if (!j || !Array.isArray(j.questions)) return undefined;
  const sources = sourcesFor(ctx.study);
  const byId = new Map(ctx.study.questions.map((q) => [q.id, q]));

  const questions = (j.questions as Record<string, unknown>[])
    .map((r, i): QuestionResult | undefined => {
      const planned = byId.get(String(r.id)) ?? ctx.study.questions[i];
      if (!planned) return undefined;
      const set = ctx.answers.find((a) => a.id === planned.id);
      const shares = (r.answerShares ?? {}) as Record<string, unknown>;
      const answers = (set?.answers ?? (["A", "B", "C"] as const).map((key) => ({ key, style: "", text: "" })))
        .map((a) => ({ key: a.key, style: a.style, text: a.text, share: clamp(num(shares[a.key])) }));
      if (!answers.some((a) => a.share > 0)) return undefined;
      const ranked = [...answers].sort((a, b) => b.share - a.share);
      const winner = ranked[1] && ranked[0].share - ranked[1].share < 5 ? "tie" : ranked[0].key;

      // Match the agent's source names back to ours, ignoring case and punctuation.
      const raw = (r.trustShares ?? {}) as Record<string, unknown>;
      const rawNorm = new Map(Object.entries(raw).map(([k, v]) => [norm(k), num(v)]));
      const trust = sources
        .map((name) => ({ name, share: clamp(rawNorm.get(norm(name)) ?? 0), you: name === ctx.study.brand }))
        .sort((a, b) => b.share - a.share);
      const yourShare = trust.find((t) => t.you)?.share ?? 0;
      // Standing is brand against brand: the neutral sources are shown, but you can't outrank "a government site".
      const brands = new Set(ctx.study.competitors);
      const rival = trust.find((t) => brands.has(t.name)) ?? { name: "", share: 0 };
      const leader = yourShare >= rival.share ? { name: ctx.study.brand, share: yourShare } : rival;
      return {
        id: planned.id,
        question: planned.question,
        answers,
        winner,
        trust,
        yourShare,
        leader: leader.name,
        leaderShare: leader.share,
        standing: decideStanding(yourShare, rival.share),
        why: String(r.why ?? ""),
        quote: r.quote ? String(r.quote) : undefined,
        segmentNote: r.segmentNote ? String(r.segmentNote) : undefined,
      };
    })
    .filter((q): q is QuestionResult => !!q);
  if (!questions.length) return undefined;

  return {
    survey_id: ctx.surveyId,
    updated_at: new Date().toISOString(),
    brand: ctx.study.brand,
    audience: ctx.study.audience,
    source: j.source === "real" ? "real" : "synthetic",
    n: num(j.n),
    questions,
    surprises: strs(j.surprises),
    nextMoves: strs(j.nextMoves ?? j.watch),
    caveats: strs(j.caveats),
  };
}

/** The three answers come back from the design step as a JSON block. */
export function extractAnswers(text: string, study: Study): AnswerSet[] | undefined {
  const j = extractJson(text) as { questions?: { id?: string; answers?: { key?: string; style?: string; text?: string }[] }[] } | undefined;
  if (!j || !Array.isArray(j.questions)) return undefined;
  const sets = j.questions
    .map((q, i): AnswerSet | undefined => {
      const id = study.questions.find((s) => s.id === q.id)?.id ?? study.questions[i]?.id;
      const answers = (q.answers ?? [])
        .slice(0, 3)
        .map((a, k) => ({ key: (["A", "B", "C"] as const)[k], style: String(a.style ?? ""), text: String(a.text ?? "") }))
        .filter((a) => a.text);
      return id && answers.length ? { id, answers } : undefined;
    })
    .filter((s): s is AnswerSet => !!s);
  return sets.length ? sets : undefined;
}
