"use client";

import { useEffect, useRef, useState } from "react";
import { SAMPLE } from "@/data/sample";
import type { StepResult, Step } from "@/lib/check";
import type { AnswerSet, QuestionPack, Study } from "@/lib/types";
import { sourcesFor, type TrustVerdict } from "@/lib/verdict";
import { buildBrief, buildTrackerExport } from "@/lib/brief";
import { PackTop, QuestionTable, PickCard, Scoreboard, ResultCard } from "./parts";
import { Handoff } from "./handoff";
import { Credits, FlashpointMark } from "./credits";

type RunState = { answers?: AnswerSet[]; conversationId?: string; surveyId?: string };
type Config = { searchMode: "mock" | "live"; mode: "mock" | "live"; site: string; maxPerSession: number };

const MAX = 5;
const PACK_STATUS = ["Reading Search Console", "Keeping the questions and conversational searches", "Grouping ways of asking the same thing", "Checking each page in AI Overviews and AI Mode"];
const FIELD_STEPS: { id: Step; label: string }[] = [
  { id: "design", label: "Writing three answers per question and one survey" },
  { id: "synthetic", label: "People who match the audience answer" },
  { id: "results", label: "Scoring answers and sources" },
];

function download(name: string, text: string, type = "text/markdown") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [config, setConfig] = useState<Config | null>(null);
  const [site, setSite] = useState(SAMPLE.site);
  const [csv, setCsv] = useState("");
  const [showCsv, setShowCsv] = useState(false);
  const [brand, setBrand] = useState(SAMPLE.brand);
  const [competitors, setCompetitors] = useState(SAMPLE.competitors.join(", "));
  const [audience, setAudience] = useState(SAMPLE.audience);
  const [syntheticSize, setSyntheticSize] = useState(150);
  const [showSettings, setShowSettings] = useState(false);

  const [pack, setPack] = useState<QuestionPack>();
  const [picked, setPicked] = useState<string[]>([]);
  const [current, setCurrent] = useState<Record<string, string>>({});
  const [guesses, setGuesses] = useState<Record<string, string>>({});
  const [state, setState] = useState<RunState>({});
  const [results, setResults] = useState<Partial<Record<Step, StepResult>>>({});
  const [verdict, setVerdict] = useState<TrustVerdict>();
  const [busy, setBusy] = useState<Step | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);

  const heroRef = useRef<HTMLElement>(null);
  const packRef = useRef<HTMLElement>(null);
  const pickRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((c: Config) => {
        setConfig(c);
        if (c.searchMode === "live") setSite(c.site);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (busy !== "questions") return;
    const t = setInterval(() => setTick((n) => n + 1), 900);
    return () => clearInterval(t);
  }, [busy]);

  const study: Study | undefined = pack
    ? {
        brand: brand.trim(),
        competitors: competitors.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 4),
        audience: audience.trim(),
        questions: picked
          .map((id) => pack.groups.find((g) => g.id === id))
          .filter((g) => !!g)
          .map((g) => ({ id: g.id, question: g.question, currentAnswer: current[g.id]?.trim() || undefined })),
      }
    : undefined;

  const clearSurvey = () => {
    setState({});
    setVerdict(undefined);
    setResults((r) => (r.questions ? { questions: r.questions } : {}));
  };

  async function call(step: Step, body: Record<string, unknown>): Promise<StepResult | null> {
    setBusy(step);
    setError(null);
    try {
      const res = await fetch(`/api/check/${step}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
      const r = j as StepResult;
      setResults((prev) => ({ ...prev, [step]: r }));
      return r;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(null);
    }
  }

  const jump = (ref: React.RefObject<HTMLElement | null>) => {
    const el = ref.current;
    if (!el) return;
    const offset = (barRef.current?.offsetHeight ?? 0) + 16;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: "auto" });
  };
  const scrollTo = (ref: React.RefObject<HTMLElement | null>) => setTimeout(() => jump(ref), 80);

  async function findQuestions() {
    setPack(undefined);
    setPicked([]);
    setGuesses({});
    setResults({});
    clearSurvey();
    scrollTo(packRef);
    const r = await call("questions", { site, csv: showCsv ? csv : undefined });
    if (!r?.pack) return;
    setPack(r.pack);
    setPicked(r.pack.groups.slice(0, 4).map((g) => g.id));
    scrollTo(packRef);
  }

  async function askPeople() {
    if (!pack || !study) return;
    clearSurvey();
    scrollTo(fieldRef);
    let cur: RunState = {};
    for (const s of FIELD_STEPS) {
      const r = await call(s.id, { pack, study, syntheticSize, ...cur });
      if (!r || r.handoff) return;
      cur = { answers: r.answers ?? cur.answers, conversationId: r.conversationId ?? cur.conversationId, surveyId: r.surveyId ?? cur.surveyId };
      setState(cur);
      if (r.verdict) setVerdict(r.verdict);
    }
    scrollTo(fieldRef);
  }

  const toggle = (id: string) => {
    clearSurvey();
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX ? p : [...p, id]));
  };

  const live = config && (config.searchMode === "live" || config.mode === "live");
  const working = !!busy;
  const sources = study ? sourcesFor(study) : [];
  const fieldIdx = FIELD_STEPS.findIndex((s) => s.id === busy);
  const ready = !!study && study.questions.length > 0 && !!study.brand && !!study.audience;
  const brief = pack && study && study.questions.length ? buildBrief(pack, study, state.answers, verdict) : "";
  const callsMade = study ? study.questions.filter((q) => guesses[q.id]).length : 0;

  return (
    <main className="board">
      <nav className="topbar" ref={barRef}>
        <div className="brand">
          <FlashpointMark />
          Search Question Check
        </div>
        <ol className="progress-nav" aria-label="Jump to a section">
          <li>
            <button onClick={() => jump(heroRef)}>Site</button>
          </li>
          <li className={pack ? "done" : busy === "questions" ? "now" : ""}>
            <button onClick={() => jump(packRef)} disabled={!pack && busy !== "questions"}>Questions</button>
          </li>
          <li className={callsMade ? "done" : ""}>
            <button onClick={() => jump(pickRef)} disabled={!pack}>Your call</button>
          </li>
          <li className={verdict ? "done" : fieldIdx >= 0 ? "now" : ""}>
            <button onClick={() => jump(fieldRef)} disabled={!pack}>People</button>
          </li>
          <li className={brief ? "done" : ""}>
            <button onClick={() => jump(sheetRef)} disabled={!brief}>Brief</button>
          </li>
        </ol>
        <span className={`mode${live ? " live" : ""}`}>
          {live ? (
            "Live"
          ) : (
            <>
              Demo<span className="mode-long">: made-up brand</span>, no spend
            </>
          )}
        </span>
      </nav>

      <section className="hero panel" ref={heroRef}>
        <h1>What do people ask before they find you, and whose answer do they trust?</h1>
        <p className="lede">
          Search Question Check pulls the questions and AI-style searches that show your site in Google, free from Search Console. Then it asks real people which answer, and which brand, they&apos;d trust.
        </p>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (!working) findQuestions();
          }}
        >
          <input
            aria-label="Search Console property"
            value={showCsv ? "Using your pasted export" : site}
            disabled={showCsv}
            placeholder="sc-domain:example.com"
            spellCheck={false}
            onChange={(e) => setSite(e.target.value)}
          />
          <button type="submit" className="go" disabled={working || (showCsv ? !csv.trim() : !site.trim())}>
            {busy === "questions" ? "Reading..." : pack ? "Find again" : "Find questions"}
          </button>
        </form>
        <div className="hero-row">
          <button type="button" className="link" onClick={() => setShowCsv((s) => !s)} aria-expanded={showCsv}>
            {showCsv ? "Use Search Console instead" : "Paste a Search Console export instead"}
          </button>
          <button type="button" className="link" onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings}>
            {showSettings ? "Hide" : "Brand and audience"}
          </button>
        </div>
        {showCsv && (
          <div className="settings">
            <label className="wide">
              In Search Console, open Performance, click Export, and paste the Queries sheet (CSV or copied from Google Sheets). Nothing is stored.
              <textarea rows={6} value={csv} placeholder={"Top queries,Clicks,Impressions,CTR,Position\nhow do i ...,12,900,1.3%,6.2"} onChange={(e) => setCsv(e.target.value)} />
            </label>
          </div>
        )}
        {showSettings && (
          <div className="settings">
            <label>
              Your brand
              <input value={brand} onChange={(e) => (setBrand(e.target.value), clearSurvey())} />
            </label>
            <label>
              Synthetic people
              <input type="number" min={20} max={200} value={syntheticSize} onChange={(e) => setSyntheticSize(Math.max(20, Math.min(200, Number(e.target.value) || 150)))} />
            </label>
            <label className="wide">
              Competitors (comma separated, up to 4)
              <input value={competitors} onChange={(e) => (setCompetitors(e.target.value), clearSurvey())} />
            </label>
            <label className="wide">
              Who to ask
              <input value={audience} onChange={(e) => (setAudience(e.target.value), clearSurvey())} />
            </label>
          </div>
        )}
        {config?.searchMode !== "live" && !showCsv && (
          <p className="note">Demo mode shows Tidewell, a made-up water filter brand, with made-up competitors. Paste your own Search Console export above to see your real questions, for free.</p>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      {!pack && busy !== "questions" && (
        <section className="how" aria-label="How it works">
          <div>
            <strong>Free: the questions</strong>
            <p>Every search that showed your site and was a question or a long, conversational query, the kind people type into AI Mode. Grouped, with the clicks you&apos;re missing.</p>
          </div>
          <div>
            <strong>Free: AI answers</strong>
            <p>How each page does in Google&apos;s AI Overviews and AI Mode, from Search Console&apos;s generative AI data.</p>
          </div>
          <div>
            <strong>Flashpoint: the people</strong>
            <p>Make your call, then one survey shows three answers to each question, blind, and asks which brand people would trust to answer it.</p>
          </div>
        </section>
      )}

      {(pack || busy === "questions") && (
        <section className="phase panel" ref={packRef}>
          <div className="call-head">
            <h2>{pack ? "What people asked" : "Reading the searches"}</h2>
            {pack && (
              <p>
                {picked.length} of {MAX} picked
              </p>
            )}
          </div>
          {!pack ? (
            <div className="working">
              <span className="spinner" aria-hidden />
              {PACK_STATUS[tick % PACK_STATUS.length]}
            </div>
          ) : (
            <>
              <PackTop p={pack} />
              <p className="ask-line">Pick up to {MAX} questions to test. The ones at the top are seen most and picked least.</p>
              <QuestionTable groups={pack.groups} picked={picked} onToggle={toggle} max={MAX} showAi={pack.aiData === "read"} />
              <details className="fine-list">
                <summary>About this data</summary>
                <ul>
                  {pack.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                  <li>&quot;Missed&quot; compares your clicks with the usual click rate for your position. It&apos;s a rough guide, not a promise.</li>
                </ul>
              </details>
            </>
          )}
        </section>
      )}

      {pack && study && study.questions.length > 0 && (
        <section className="phase panel" ref={pickRef}>
          <div className="call-head">
            <h2>Make your call</h2>
            <p>
              {callsMade} of {study.questions.length} called
            </p>
          </div>
          <div className="picks">
            {study.questions.map((q) => (
              <PickCard
                key={q.id}
                id={q.id}
                question={q.question}
                sources={sources}
                guess={guesses[q.id]}
                onGuess={(s) => setGuesses((g) => ({ ...g, [q.id]: s }))}
                answer={current[q.id] ?? ""}
                onAnswer={(s) => (setCurrent((c) => ({ ...c, [q.id]: s })), clearSurvey())}
              />
            ))}
          </div>
        </section>
      )}

      {pack && study && study.questions.length > 0 && (
        <section className="phase panel field-people" ref={fieldRef}>
          <div className="call-head">
            <h2>{verdict ? "What people trust" : "Ask people"}</h2>
          </div>
          {verdict && <Scoreboard v={verdict} guesses={guesses} />}
          {verdict && (
            <div className="results">
              {verdict.questions.map((r) => (
                <ResultCard key={r.id} r={r} guess={guesses[r.id]} set={state.answers?.find((a) => a.id === r.id)} />
              ))}
            </div>
          )}
          {!verdict ? (
            fieldIdx >= 0 ? (
              <ol className="field-steps">
                {FIELD_STEPS.map((s, i) => (
                  <li key={s.id} className={results[s.id] ? "done" : i === fieldIdx ? "now" : ""}>
                    <span className="dot" aria-hidden>
                      {results[s.id] ? "✓" : ""}
                    </span>
                    {s.label}
                  </li>
                ))}
              </ol>
            ) : results.design?.handoff ? (
              <Handoff prompt={results.design.handoff} />
            ) : (
              <div className="cta-band">
                <p>
                  One survey of <b>{audience.trim() || "your audience"}</b> tests {study.questions.length} question{study.questions.length === 1 ? "" : "s"}
                  {config?.mode === "live" ? ", about 1.60 USDC on Flashpoint" : ". No spend"}.
                </p>
                <button className="go people" onClick={askPeople} disabled={working || !ready}>
                  Ask people
                </button>
              </div>
            )
          ) : (
            <div className="cta-band">
              {results.real ? (
                <pre>{results.real.text}</pre>
              ) : (
                <>
                  <p>Those were synthetic people. Get a quote to ask real ones. In live mode, the quote costs 0.50 USDC. Recruiting costs extra, and you approve it first.</p>
                  <button className="go people" disabled={working} onClick={() => call("real", { pack, study, ...state })}>
                    {busy === "real" ? "Getting quote..." : "Get a quote"}
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {pack && study && brief && (
        <section className="phase panel" ref={sheetRef}>
          <div className="call-head">
            <h2>The answer brief</h2>
            <div className="sheet-actions">
              <button className="ghost" onClick={() => download(`${study.brand || "site"}-answer-brief.md`, brief)}>
                Download
              </button>
              <button className="ghost" onClick={() => navigator.clipboard?.writeText(brief).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)))}>
                {copied ? "Copied" : "Copy Markdown"}
              </button>
              <button
                className="ghost"
                title="The questions as prompts for an AI visibility tracker, with what people said next to each"
                onClick={() => download(`${study.brand || "site"}-tracker-prompts.json`, JSON.stringify(buildTrackerExport(pack, study, verdict), null, 2), "application/json")}
              >
                Export for AI tracker
              </button>
            </div>
          </div>
          <pre className="sheet">{brief}</pre>
        </section>
      )}

      <section className="panel closing">
        {Object.keys(results).length > 0 && (
          <details className="dev">
            <summary>For developers: every prompt and raw reply</summary>
            {(Object.entries(results) as [Step, StepResult][]).map(([step, r]) => (
              <details key={step}>
                <summary>
                  <code>{step}</code> {r.tool}
                  {r.mode === "live" && r.costUsdc ? `, ${r.costUsdc.toFixed(2)} USDC` : ""}
                </summary>
                <pre>{r.text}</pre>
                <pre className="brief">{r.brief}</pre>
              </details>
            ))}
          </details>
        )}
        <footer>
          Searches from <a href="https://developers.google.com/webmaster-tools">Google Search Console</a>, people on the <a href="https://docs.flashpoint.ai">Flashpoint MCP</a>. Live mode never confirms a quote or recruits real people for you.
          <Credits repo="search-question-check" />
        </footer>
      </section>
    </main>
  );
}
