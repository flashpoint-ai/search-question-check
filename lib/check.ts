// The Search Question Check flow. Free step first, paid steps after.
//
//   questions  -> Google Search Console: the questions and conversational (AI-style)
//                 searches that show your site, grouped, with the clicks you're missing
//                 and how each page does in AI Overviews and AI Mode. Free.
//   design     -> Flashpoint tool_survey drafts three answers per question and one survey:
//                 which answer would you trust, and which source would you trust (draft only)
//   synthetic  -> Flashpoint panel runs AI personas matching the audience. Minutes.
//   results    -> Flashpoint tool_survey scores each question as JSON
//   real       -> Flashpoint tool_survey QUOTE to ask real people. Quote only.
//
// Flashpoint live cost (public wallet prices): 0.50 + up to 0.60 + 0.50 = about 1.60 USDC,
// plus 0.50 for the real-people quote, before any real-panel spend.

import { getClient, getMode, type ToolResult } from "./flashpoint";
import { handoffPrompt } from "./handoff";
import { buildQuestionPack, getSearchMode } from "./gsc";
import { extractAnswers, extractVerdict, sourcesFor, VERDICT_SCHEMA, type TrustVerdict } from "./verdict";
import { stripJson } from "./reply";
import type { AnswerSet, QuestionPack, Study } from "./types";

export type Step = "questions" | "design" | "synthetic" | "results" | "real";
export const STEPS: Step[] = ["questions", "design", "synthetic", "results", "real"];

export const MAX_QUESTIONS = 5;

export type CheckInput = {
  /** Search Console property, like sc-domain:example.com. */
  site?: string;
  /** Or a pasted Search Console export (Queries CSV). */
  csv?: string;
  days?: number;
  pack?: QuestionPack;
  study?: Study;
  answers?: AnswerSet[];
  syntheticSize?: number;
  realSize?: number;
  conversationId?: string;
  surveyId?: string;
};

export type StepResult = Omit<ToolResult, "data"> & {
  step: Step;
  tool: string;
  brief: string;
  mode: "mock" | "live";
  pack?: QuestionPack;
  answers?: AnswerSet[];
  verdict?: TrustVerdict;
  /** Set instead of made-up answers when the research is real and Flashpoint isn't connected. */
  handoff?: string;
};

export const TOOL_FOR: Record<Step, string> = {
  questions: "search-console",
  design: "tool_survey",
  synthetic: "panel",
  results: "tool_survey",
  real: "tool_survey",
};

export function buildPrompt(step: Exclude<Step, "questions">, input: CheckInput): string {
  const s = input.study!;
  const sources = sourcesFor(s);
  const list = s.questions.map((q) => `- ${q.id}: "${q.question}"${q.currentAnswer?.trim() ? `\n  Our current answer: "${q.currentAnswer.trim()}"` : ""}`).join("\n");
  switch (step) {
    case "design":
      return [
        `We are testing which answers people trust for the questions they search before landing on ${s.brand}'s site.`,
        `Audience: ${s.audience}`,
        `Questions (real searches from Google Search Console):`,
        list,
        ``,
        `For each question, write three short answers (70 words or fewer), labeled A, B and C:`,
        `- A: a direct answer that leads with one specific number or fact. If we gave our current answer, use it as A word for word.`,
        `- B: a practical, step-by-step answer.`,
        `- C: a careful answer that names the standard, test or official source it relies on.`,
        `Answers must be accurate and must not name any brand.`,
        ``,
        `Then design one survey of at most 14 questions. Keep it a DRAFT. Do not publish, recruit or send anything.`,
        `- Screen for the audience above.`,
        `- For each search question: show answers A, B and C in random order with no brand names, and ask which one they would trust most.`,
        `- For each search question: ask who they would trust most to answer it. Options, in random order: ${sources.join("; ")}.`,
        `- One open-ended question: what makes an answer to a question like these trustworthy?`,
        `- End with 2 or 3 profile questions we can split results by.`,
        `Run surveycheck and publish readiness. Reply with the question list and the survey_id.`,
        "End with one ```json code block listing the answers in exactly this shape:",
        `{ "questions": [{ "id": "q1", "answers": [{ "key": "A", "style": "direct", "text": "..." }, { "key": "B", "style": "step by step", "text": "..." }, { "key": "C", "style": "cites a source", "text": "..." }] }] }`,
      ].join("\n");
    case "synthetic":
      return [
        `Create a synthetic panel of ${Math.min(200, input.syntheticSize ?? 150)} personas matching: ${s.audience}.`,
        `Run them through survey ${input.surveyId ?? "(the draft from this conversation)"}. Tag responses as synthetic. Do not recruit real people.`,
      ].join("\n");
    case "results":
      return [
        `Analyze the answer-trust survey responses so far (synthetic, plus real if any were fielded, reported separately).`,
        `Questions:`,
        list,
        `For each question give answerShares: the % of respondents who picked A, B and C as the answer they'd trust most (adds to 100).`,
        `Give trustShares: the % who would trust each source most, using these exact names: ${sources.join("; ")}.`,
        `Add one line on why the winning answer won, one short quote, and where it changes by group.`,
        `List anything surprising, 2 to 4 next moves for ${s.brand}'s pages, and anything synthetic results or small groups can't tell us.`,
        "End with one ```json code block in exactly this shape. Use plain numbers (no % signs) and no links or receipts inside the JSON:",
        VERDICT_SCHEMA,
      ].join("\n");
    case "real":
      return [
        `Before we rewrite these pages, we want to confirm the answer-trust results with real people.`,
        `Audience: ${input.realSize ?? 300} real respondents matching: ${s.audience}.`,
        `Get a price QUOTE ONLY to recruit them (Prolific or Dynata, whichever fits) for this same survey, with feasibility and field time.`,
        `Do NOT confirm, check out or charge anything.`,
      ].join("\n");
  }
}

export function validateStudy(study?: Study): string | undefined {
  if (!study?.brand?.trim()) return "Enter your brand name.";
  if (!study.questions?.length) return "Pick at least one question.";
  if (study.questions.length > MAX_QUESTIONS) return `Pick ${MAX_QUESTIONS} questions or fewer.`;
  if (!study.audience?.trim()) return "Say who to ask.";
  return undefined;
}

export async function runStep(step: Step, input: CheckInput): Promise<StepResult> {
  if (step === "questions") {
    const pack = await buildQuestionPack(input);
    return {
      text: `${pack.groups.length} questions from ${pack.questionQueries} searches (${pack.questionImpressions.toLocaleString()} impressions).`,
      costUsdc: 0,
      step,
      tool: TOOL_FOR.questions,
      brief: pack.source === "csv" ? "Pasted Search Console export" : "Search Console searchAnalytics.query: query+page with the question regex, all queries, and generativeAi scope by page",
      mode: pack.source === "search-console" ? "live" : "mock",
      pack,
    };
  }

  const bad = validateStudy(input.study);
  if (bad) throw new Error(bad);
  if (["synthetic", "results", "real"].includes(step) && !input.conversationId) throw new Error("Draft the survey first.");

  if (input.pack?.source !== undefined && input.pack.source !== "demo" && getMode() === "mock") {
    const prompt = buildPrompt("design", input);
    return { text: "Survey prompt ready. Nothing was sent.", costUsdc: 0, step, tool: TOOL_FOR[step], brief: prompt, mode: "mock", handoff: handoffPrompt(prompt) };
  }

  const client = await getClient();
  const tool = TOOL_FOR[step];
  const prompt = buildPrompt(step, input);
  const args: Record<string, unknown> =
    tool === "panel"
      ? { action: "synth_create_and_run", name: `${input.study!.brand} answer trust panel`, num_respondents: Math.min(200, input.syntheticSize ?? 150), research_objective: prompt, survey_id: input.surveyId }
      : {
          brief: prompt,
          ...(input.conversationId ? { conversation_id: input.conversationId } : {}),
          ...(input.surveyId ? { survey_id: input.surveyId } : {}),
        };

  const res = await client.callTool(tool, args);
  const surveyId = (tool === "tool_survey" && res.surveyId) || input.surveyId;
  const answers = step === "design" ? extractAnswers(res.text, input.study!) : undefined;
  const verdict = step === "results" ? extractVerdict(res.text, { study: input.study!, answers: input.answers ?? [], surveyId }) : undefined;

  return {
    text: answers || verdict ? stripJson(res.text) : res.text,
    costUsdc: res.costUsdc,
    conversationId: tool === "tool_survey" ? (res.conversationId ?? input.conversationId) : input.conversationId,
    surveyId,
    step,
    tool,
    brief: prompt,
    mode: client.mode,
    answers,
    verdict,
  };
}

export { getSearchMode };
