"use client";

import type { AnswerSet, QuestionGroup, QuestionPack } from "@/lib/types";
import { NEUTRAL_SOURCES, type QuestionResult, type TrustVerdict } from "@/lib/verdict";
import { STANDING_WORD } from "@/lib/brief";

const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const k = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}K` : n.toLocaleString());
const path = (url?: string) => {
  if (!url) return "";
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
};

export function PackTop({ p }: { p: QuestionPack }) {
  const share = p.totalImpressions ? p.questionImpressions / p.totalImpressions : 0;
  const missed = p.groups.reduce((s, g) => s + g.missedClicks, 0);
  return (
    <div className="pack-top">
      <div className="big-num">
        <b>{p.questionQueries}</b>
        <span>question searches</span>
      </div>
      <div className="big-num">
        <b>{p.source === "csv" ? k(p.questionImpressions) : pct(share, 0)}</b>
        <span>{p.source === "csv" ? "impressions" : "of your impressions"}</span>
      </div>
      <div className="big-num">
        <b className="c-people">{k(missed)}</b>
        <span>clicks missed vs the usual rate</span>
      </div>
    </div>
  );
}

export function QuestionTable({
  groups,
  picked,
  onToggle,
  max,
  showAi,
}: {
  groups: QuestionGroup[];
  picked: string[];
  onToggle: (id: string) => void;
  max: number;
  showAi: boolean;
}) {
  const top = Math.max(...groups.map((g) => g.expectedCtr), 0.01);
  return (
    <div className="qtable" role="table" aria-label="Questions people searched">
      <div className="qrow qhead" role="row">
        <span role="columnheader">Pick</span>
        <span role="columnheader">What people searched</span>
        <span role="columnheader">Seen</span>
        <span role="columnheader">Picked you vs usual</span>
        <span role="columnheader">Missed</span>
        {showAi && <span role="columnheader">In AI answers</span>}
      </div>
      {groups.map((g) => {
        const on = picked.includes(g.id);
        const full = !on && picked.length >= max;
        return (
          <label key={g.id} className={`qrow${on ? " on" : ""}${full ? " full" : ""}`} role="row">
            <span role="cell">
              <input type="checkbox" checked={on} disabled={full} onChange={() => onToggle(g.id)} aria-label={`Pick: ${g.question}`} />
            </span>
            <span role="cell" className="qtext">
              <strong>{g.question}</strong>
              <span className="chips">
                {g.kinds.includes("question") && <i className="chip">Question</i>}
                {g.kinds.includes("conversational") && <i className="chip ai">AI-style</i>}
                {g.variants.length > 1 && (
                  <i className="chip plain" title={g.variants.slice(1).join("\n")}>
                    +{g.variants.length - 1} {g.variants.length === 2 ? "way" : "ways"} of asking
                  </i>
                )}
                {g.page && <i className="chip plain">{path(g.page)}</i>}
              </span>
            </span>
            <span role="cell" className="num">
              {k(g.impressions)}
              <small>pos {g.position}</small>
            </span>
            <span role="cell" className="ctr">
              <span className="ctr-track" aria-hidden>
                <i className="ctr-usual" style={{ width: `${(g.expectedCtr / top) * 100}%` }} />
                <i className="ctr-you" style={{ width: `${(Math.min(g.ctr, top) / top) * 100}%` }} />
              </span>
              <small>
                {pct(g.ctr)} vs {pct(g.expectedCtr, 0)}
              </small>
            </span>
            <span role="cell" className="num miss">
              {k(g.missedClicks)}
            </span>
            {showAi && (
              <span role="cell" className="num">
                {g.ai ? (g.ai.impressions ? k(g.ai.impressions) : <em className="none">none</em>) : "-"}
              </span>
            )}
          </label>
        );
      })}
    </div>
  );
}

export function PickCard({
  id,
  question,
  sources,
  guess,
  onGuess,
  answer,
  onAnswer,
}: {
  id: string;
  question: string;
  sources: string[];
  guess?: string;
  onGuess: (s: string) => void;
  answer: string;
  onAnswer: (s: string) => void;
}) {
  return (
    <article className="pick">
      <h4>{question}</h4>
      <p className="ask">Who will people trust most to answer it?</p>
      <div className="guess-list">
        {sources.map((s) => (
          <button key={s} type="button" className={guess === s ? "on" : ""} aria-pressed={guess === s} onClick={() => onGuess(s)}>
            {s}
          </button>
        ))}
      </div>
      <details className="current">
        <summary>{answer.trim() ? "Your current answer (used as option A)" : "Add your current answer (optional)"}</summary>
        <textarea
          id={`ans-${id}`}
          rows={3}
          value={answer}
          maxLength={600}
          placeholder="Paste the answer your page gives today. It's tested blind, with no brand name."
          onChange={(e) => onAnswer(e.target.value)}
        />
      </details>
    </article>
  );
}

export function Scoreboard({ v, guesses }: { v: TrustVerdict; guesses: Record<string, string> }) {
  const lead = v.questions.filter((q) => q.standing === "lead").length;
  const guessed = v.questions.filter((q) => guesses[q.id]);
  const right = guessed.filter((q) => guesses[q.id] === q.trust[0].name).length;
  const neutral = v.questions.filter((q) => NEUTRAL_SOURCES.includes(q.trust[0].name)).length;
  return (
    <div className="score">
      <div className="score-main">
        <p className="score-line">
          <b>
            {lead} of {v.questions.length}
          </b>
          questions where people trust {v.brand} over other brands
        </p>
        <p className="score-sub">
          {v.n} {v.source} respondents: {v.audience}.
        </p>
      </div>
      <div className="versus">
        <div>
          <b>{guessed.length ? `${right}/${guessed.length}` : "-"}</b>
          <span>your calls that were right</span>
        </div>
        <div>
          <b>{neutral}</b>
          <span>questions where a neutral source beat every brand</span>
        </div>
      </div>
    </div>
  );
}

export function ResultCard({ r, guess, set }: { r: QuestionResult; guess?: string; set?: AnswerSet }) {
  const max = Math.max(...r.answers.map((a) => a.share), 1);
  return (
    <article className={`result s-${r.standing}`}>
      <div className="standing-band">{STANDING_WORD[r.standing]}</div>
      <div className="result-body">
        <h4>{r.question}</h4>
        <div className="result-cols">
          <div>
            <h5>Which answer they trust</h5>
            <ol className="answers">
              {r.answers.map((a) => (
                <li key={a.key} className={r.winner === a.key ? "win" : ""}>
                  <div className="ans-head">
                    <span className="ans-key">{a.key}</span>
                    <span className="ans-style">{a.style || "answer"}</span>
                    <b>{a.share}%</b>
                  </div>
                  <span className="share" aria-hidden>
                    <i style={{ width: `${(a.share / max) * 100}%` }} />
                  </span>
                  {(a.text || set?.answers.find((x) => x.key === a.key)?.text) && <p>{a.text || set?.answers.find((x) => x.key === a.key)?.text}</p>}
                </li>
              ))}
            </ol>
            {r.winner === "tie" && <p className="fine">The top two are within 5 points: too close to call.</p>}
          </div>
          <div>
            <h5>Who they trust to answer</h5>
            <ul className="trust">
              {r.trust.map((t) => (
                <li key={t.name} className={t.you ? "you" : ""}>
                  <span className="trust-name">
                    {t.name}
                    {guess === t.name && <em> your call</em>}
                  </span>
                  <span className="share" aria-hidden>
                    <i style={{ width: `${t.share}%` }} />
                  </span>
                  <b>{t.share}%</b>
                </li>
              ))}
            </ul>
            {guess && <p className={`mine ${guess === r.trust[0].name ? "right" : "wrong"}`}>{guess === r.trust[0].name ? "You called it." : `You guessed ${guess}.`}</p>}
          </div>
        </div>
        {r.why && <p className="why-line">{r.why}</p>}
        {r.quote && <blockquote>{r.quote}</blockquote>}
        {r.segmentNote && <p className="fine">{r.segmentNote}</p>}
      </div>
    </article>
  );
}
