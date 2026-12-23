// Runs the whole flow in demo mode and checks every step. No network, no spend.
//   npm test
process.env.SEARCH_MODE = "mock";
process.env.FLASHPOINT_MODE = "mock";
process.env.MOCK_DELAY_MS = "0";

import { runStep, buildPrompt, validateStudy, type CheckInput } from "../lib/check";
import { getSearchMode } from "../lib/gsc";
import { extractVerdict, decideStanding, sourcesFor, type TrustVerdict } from "../lib/verdict";
import { groupQuestions, kindsOf, parseSearchConsoleCsv, QUESTION_REGEX, expectedCtr, tidy } from "../lib/questions";
import { buildBrief, buildTrackerExport } from "../lib/brief";
import { readPrompt } from "../lib/mock";
import { SAMPLE } from "../data/sample";
import type { Study } from "../lib/types";
import { checkPanelArgs } from "../lib/mock";

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) failures++;
};

// ---- questions (free) ----
const input: CheckInput = { site: SAMPLE.site, syntheticSize: 150 };
const q = await runStep("questions", input);
const pack = q.pack!;
check(q.mode === "mock" && q.costUsdc === 0, "questions: demo, no spend");
check(pack.groups.length >= 8, `grouped into ${pack.groups.length} questions`);
check(!pack.groups.some((g) => g.variants.some((v) => v.startsWith("tidewell") || v === "under sink water filter")), "brand and product searches are left out");
const life = pack.groups.find((g) => g.variants.includes("how often should i change my water filter"));
check(!!life && life.variants.includes("how often to replace water filter") && life.variants.includes("how often should you change a refrigerator water filter") && !life.variants.includes("can a water filter remove lead"), "ways of asking the same thing are grouped");
check(pack.groups.every((g, i) => i === 0 || pack.groups[i - 1].missedClicks >= g.missedClicks), "questions are sorted by missed clicks");
check(pack.groups.some((g) => g.kinds.includes("conversational")), "long AI-style searches are flagged as conversational");
check(pack.groups.find((g) => g.page?.endsWith("/guides/lead"))?.ai?.impressions === 0, "AI feature numbers are joined to each page");
check(pack.questionImpressions > 0 && pack.questionImpressions < pack.totalImpressions, "share of impressions that are questions");

// ---- question helpers ----
check(kindsOf("how do i fix it").includes("question") && !kindsOf("water filter pitcher").length, "question detection");
check(kindsOf("best water filter for a family of four that rents an apartment").includes("conversational"), "8+ words counts as conversational");
const re2ish = new RegExp(QUESTION_REGEX, "i");
check(re2ish.test("what is pfas") && re2ish.test("filter life?") && !re2ish.test("tidewell filter"), "the regex sent to Search Console matches questions only");
check(expectedCtr(1) > expectedCtr(5) && expectedCtr(15) < expectedCtr(9), "expected CTR falls with position");
check(tidy("how often replace filter") === "How often replace filter?", "questions are tidied for display");
const csv = `Top queries,Clicks,Impressions,CTR,Position\n"how do i descale a kettle",12,900,1.33%,6.2\nkettle,40,5000,0.8%,9.1\nwhy does my kettle smell,5,300,1.67%,8\n`;
const rows = parseSearchConsoleCsv(csv);
check(rows.length === 3 && rows[0].ctr > 0.013 && rows[0].ctr < 0.014 && rows[0].position === 6.2, "reads a Search Console CSV export");
check(groupQuestions(rows, { minImpressions: 1 }).length === 2, "CSV rows go through the same question filter");
const fromCsv = await runStep("questions", { csv });
check(fromCsv.pack?.source === "csv" && fromCsv.pack.aiData === "skipped", "pasted export works with no keys");

// ---- the study ----
const picked = pack.groups.slice(0, 4);
const study: Study = {
  brand: SAMPLE.brand,
  competitors: SAMPLE.competitors,
  audience: SAMPLE.audience,
  questions: picked.map((g, i) => ({ id: g.id, question: g.question, currentAnswer: i === 0 ? "Our own current answer, used as option A." : undefined })),
};
check(validateStudy(study) === undefined && !!validateStudy({ ...study, questions: [] }), "study validation");
input.pack = pack;
input.study = study;

const design = await runStep("design", input);
check(design.mode === "mock" && design.costUsdc === 0, "design: demo, no spend (tool_survey)");
input.answers = design.answers;
input.conversationId = design.conversationId;
input.surveyId = design.surveyId;
check(design.answers?.length === 4 && design.answers.every((a) => a.answers.length === 3), "three answers per question");
check(design.answers?.[0].answers[0].text === "Our own current answer, used as option A.", "the site's current answer is kept word for word as A");

for (const step of ["synthetic", "results", "real"] as const) {
  const r = await runStep(step, input);
  check(r.mode === "mock" && r.costUsdc === 0, `${step}: demo, no spend (${r.tool})`);
  if (r.verdict) (input as { verdict?: TrustVerdict }).verdict = r.verdict;
}
const v = (input as { verdict?: TrustVerdict }).verdict;
check(!!v && v.questions.length === 4, "results scored every question");
check(!!v && v.questions.every((r) => r.trust.length === sourcesFor(study).length), "every source has a trust share");
check(!!v && v.questions.every((r) => ["lead", "close", "behind"].includes(r.standing)), `standing: ${v?.questions.map((r) => r.standing).join(", ")}`);
check(!!v && v.questions.some((r) => r.trust[0].name === "A health or government site"), "neutral sources can beat every brand");

// ---- prompts stay safe ----
const dp = buildPrompt("design", input);
check(/DRAFT/.test(dp) && /must not name any brand/.test(dp) && /no brand names/.test(dp), "survey is a draft and answers are shown without brands");
check(/QUOTE ONLY/.test(buildPrompt("real", input)) && /Do NOT confirm/.test(buildPrompt("real", input)), "real-people step is quote only");
const parsed = readPrompt(dp);
check(parsed.questions.length === 4 && parsed.sources.length === 5, "questions and sources can be read back from the prompt");

// ---- labels come from the numbers ----
check(decideStanding(30, 30) === "lead" && decideStanding(25, 30) === "close" && decideStanding(19, 30) === "behind", "standing thresholds");
const sneaky = "```json\n" + JSON.stringify({ questions: [{ id: picked[0].id, answerShares: { A: 10, B: 80, C: 10 }, trustShares: { Tidewell: 5, Brookvale: 60 }, standing: "lead" }] }) + "\n```";
const sv = extractVerdict(sneaky, { study, answers: design.answers! });
check(sv?.questions[0].standing === "behind" && sv.questions[0].winner === "B", "agent can't override the standing or the winner");
const tie = extractVerdict("```json\n" + JSON.stringify({ questions: [{ id: picked[0].id, answerShares: { A: 41, B: 39, C: 20 }, trustShares: {} }] }) + "\n```", { study, answers: design.answers! });
check(tie?.questions[0].winner === "tie", "answers within 5 points are a tie");

// ---- outputs ----
const brief = buildBrief(pack, study, input.answers, v);
check(/# Answer brief: Tidewell/.test(brief) && /Put this at the top of the page/.test(brief) && /Most trusted source/.test(brief), "answer brief has the answer to use and the trust result");
check(/not tested yet/.test(buildBrief(pack, study, input.answers)), "brief works before the survey");
const exp = buildTrackerExport(pack, study, v);
check(exp.prompts.length === 4 && exp.prompts.every((p) => p.id && p.text && p.topic && p.set), "tracker export uses the { id, text, topic, set } prompt shape");
check(exp.humanBaseline.length === 4 && typeof exp.humanBaseline[0].brandShare === "number", "tracker export carries the human baseline");


// Panel actions were renamed (create_and_run -> synth_create_and_run, Dec 2026).
let oldNameRejected = false;
try { checkPanelArgs({ action: "create_and_run", name: "x", num_respondents: 10, research_objective: "x" }); } catch { oldNameRejected = true; }
check(oldNameRejected, "panel rejects the old create_and_run action name");
let newNameOk = true;
try { checkPanelArgs({ action: "synth_create_and_run", name: "x", num_respondents: 10, research_objective: "x", survey_id: "s" }); } catch { newNameOk = false; }
check(newNameOk, "panel accepts synth_create_and_run");

// A pasted key turns the live step on locally, but not on a public Vercel URL.
const saved = { ...process.env };
const mode = (e: Record<string, string>) => {
  for (const k of ["SEARCH_MODE", "GSC_SERVICE_ACCOUNT_JSON", "VERCEL"]) delete process.env[k];
  Object.assign(process.env, e);
  return getSearchMode();
};
check(mode({}) === "mock", "no key: demo");
check(mode({ GSC_SERVICE_ACCOUNT_JSON: "k" }) === "live", "a pasted key is enough on your computer");
check(mode({ GSC_SERVICE_ACCOUNT_JSON: "k", VERCEL: "1" }) === "mock", "on Vercel a key alone stays in demo");
check(mode({ GSC_SERVICE_ACCOUNT_JSON: "k", VERCEL: "1", SEARCH_MODE: "live" }) === "live", "on Vercel SEARCH_MODE=live opts in");
check(mode({ GSC_SERVICE_ACCOUNT_JSON: "k", SEARCH_MODE: "mock" }) === "mock", "SEARCH_MODE=mock keeps the demo");
for (const k of ["SEARCH_MODE", "GSC_SERVICE_ACCOUNT_JSON", "VERCEL"]) delete process.env[k];
Object.assign(process.env, saved);

// Real research and no Flashpoint wallet: hand back the survey prompt, never made-up answers.
for (const step of ["design", "synthetic", "results", "real"] as const) {
  const h = await runStep(step, { ...input, pack: { ...pack, source: "csv" } });
  check(!!h.handoff && !h.verdict && h.costUsdc === 0, `${step}: survey prompt instead of made-up answers`);
}

console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed. Demo mode, no network, no spend.");
process.exit(failures ? 1 : 0);
