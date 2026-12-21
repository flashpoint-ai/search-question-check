// Canned answers shaped like Flashpoint's agent replies, used when
// FLASHPOINT_MODE=mock. No wallet, no network, no spend. Every number is made up.
// It reads the questions and sources out of the prompt, so any questions you pick work.

type MockResult = { text: string; data?: Record<string, unknown>; conversationId?: string; surveyId?: string };

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fakeId = (prefix: string) => `${prefix}_demo_${Math.random().toString(36).slice(2, 10)}`;

type Topic = {
  match: RegExp;
  answers: [string, string, string];
  /** Shares for answers A, B, C. */
  shares: [number, number, number];
  /** Shares for: you, competitor 1, competitor 2, health/government site, AI assistant. */
  trust: [number, number, number, number, number];
  why: string;
  quote: string;
  segmentNote: string;
};

const TOPICS: Topic[] = [
  {
    match: /how often|how long|replace|change|past its/,
    answers: [
      "Every 6 months for most under-sink cartridges, every 2 months (about 40 gallons) for pitcher filters. Replace sooner if flow slows or taste comes back.",
      "Check the gallon rating on your cartridge. Divide it by what your household drinks per day. Set a phone reminder for that date, and swap early if water slows down or tastes off.",
      "Follow the rated capacity on the filter's NSF/ANSI certification listing. A filter used past that capacity is no longer tested to remove what it claims.",
    ],
    shares: [52, 31, 17],
    trust: [24, 11, 7, 21, 37],
    why: "People want a number they can put in a calendar. The 6 month and 2 month figures did that in one line.",
    quote: "Just tell me when. I'm not doing math about gallons.",
    segmentNote: "Renters with pitchers picked B more often (41%): they liked the reminder tip.",
  },
  {
    match: /pfas|forever chemical/,
    answers: [
      "Reverse osmosis removes about 94% of PFAS in lab tests. Some carbon block filters also work, but only ones certified for PFOA/PFOS reduction.",
      "Look up your water utility's latest PFAS results. If they're above the EPA limit, choose a filter certified to NSF/ANSI 53 or 58 for PFOA/PFOS, and replace cartridges on schedule.",
      "Pick a filter certified under NSF/ANSI 53 or 58 for PFOA and PFOS reduction. The EPA's 2024 drinking water limit is 4 parts per trillion for each.",
    ],
    shares: [27, 22, 51],
    trust: [4, 19, 6, 48, 23],
    why: "On a health worry, people trusted the answer that named the standard and the EPA limit over the one with a big percentage.",
    quote: "If you say 94% I want to know who tested it.",
    segmentNote: "Parents of young children picked C even more (63%) and trusted health or government sites most (57%).",
  },
  {
    match: /reverse osmosis|\bro\b|minerals/,
    answers: [
      "No. RO water is safe to drink. It removes most minerals, but you get over 90% of your calcium and magnesium from food, not water.",
      "If taste is flat, add a remineralizing stage or a pinch of mineral drops. Keep the membrane changed every 2 to 3 years and the pre-filters every 6 to 12 months.",
      "The WHO notes that low-mineral water is safe when diet is adequate. Systems certified to NSF/ANSI 58 are tested for safety and performance.",
    ],
    shares: [44, 18, 38],
    trust: [12, 10, 8, 42, 28],
    why: "A clear 'no' plus the food fact settled the worry fastest. C was close behind among people who'd read scary posts.",
    quote: "I saw a video saying RO water leaches minerals out of you. The food part makes sense.",
    segmentNote: "People who already own RO picked A (58%); people considering one split between A and C.",
  },
  {
    match: /pitcher|under sink|worth it/,
    answers: [
      "For one or two people, a pitcher costs about $60 a year and is fine for taste. An under-sink system costs more up front but about half as much per gallon and removes more.",
      "Count how much filtered water you use daily. Under 2 gallons: a pitcher. More, or you cook with it: under-sink. Renters can get one that installs without drilling.",
      "Compare the certifications, not the format: check which contaminants each model is certified to reduce under NSF/ANSI 42, 53 and 401.",
    ],
    shares: [36, 47, 17],
    trust: [31, 22, 14, 8, 25],
    why: "The step-by-step answer let people place themselves. The renter line was mentioned in a lot of open ends.",
    quote: "The no-drilling part is what I actually needed to know.",
    segmentNote: "Homeowners leaned to A (45%) because of the cost per gallon.",
  },
  {
    match: /chlorine|taste/,
    answers: [
      "Your utility adds chlorine to kill germs. A basic activated carbon filter removes over 95% of the taste and smell.",
      "Fill a jug and leave it in the fridge overnight, or use a carbon filter. If the taste is new or strong, call your water utility.",
      "Carbon filters certified to NSF/ANSI 42 are tested for chlorine taste and odor reduction. Chlorine at normal levels is safe to drink.",
    ],
    shares: [41, 39, 20],
    trust: [28, 13, 9, 19, 31],
    why: "Close race: people liked A's explanation and B's free fix. The fridge trick was the most quoted line.",
    quote: "Wait, I can just leave it in the fridge? Nice.",
    segmentNote: "Under 35s picked B (48%); over 55s picked A (50%).",
  },
  {
    match: /lead/,
    answers: [
      "Yes. Filters certified for lead reduction remove 99% in testing. Most cheap pitchers aren't certified for lead, so check the label.",
      "Get your water tested first, many utilities do it free. If lead shows up, use a certified filter for drinking and cooking, and run the tap 30 seconds after it sits.",
      "Look for NSF/ANSI 53 certification for lead. The CDC says no safe blood lead level in children has been found.",
    ],
    shares: [25, 40, 35],
    trust: [7, 12, 5, 61, 15],
    why: "People wanted a plan, and the free test made B feel honest rather than salesy.",
    quote: "Test first, then buy. That's what I'd want my friend to tell me.",
    segmentNote: "People in homes built before 1986 trusted health or government sites even more (70%).",
  },
];

const GENERIC: Topic = {
  match: /./,
  answers: [
    "The short answer, with the one number most people are looking for, in the first sentence.",
    "A short checklist: what to check first, what to do next, and when to get help.",
    "The answer, with the standard or official source it comes from named in the text.",
  ],
  shares: [40, 35, 25],
  trust: [22, 15, 10, 25, 28],
  why: "People picked the answer that resolved the question in the first line.",
  quote: "Give me the answer first, then the details.",
  segmentNote: "No big differences by group.",
};

const topicFor = (q: string) => TOPICS.find((t) => t.match.test(q.toLowerCase())) ?? GENERIC;

/** Pulls `- q1: "question"` lines and the source list out of a prompt. */
export function readPrompt(brief: string) {
  const questions = [...brief.matchAll(/^- (q\d+): "([^"]+)"/gm)].map((m) => ({ id: m[1], question: m[2] }));
  const src = brief.match(/(?:Options, in random order|using these exact names): ([^\n]+?)\.?$/m);
  const sources = src ? src[1].split(";").map((s) => s.trim().replace(/\.$/, "")).filter(Boolean) : [];
  return { questions, sources };
}

// Current panel actions (flashpoint.ai/llms.txt, Dec 2026). The old names
// create, run and create_and_run were renamed, so demo mode rejects them too.
export const PANEL_ACTIONS = ["synth_create", "synth_run", "synth_create_and_run", "recruit"];

export function checkPanelArgs(args: Record<string, unknown>) {
  const action = String(args.action ?? "");
  if (!PANEL_ACTIONS.includes(action)) {
    throw new Error(`panel: unknown action "${action}". Use one of ${PANEL_ACTIONS.join(", ")}.`);
  }
  if (action.startsWith("synth_create")) {
    for (const key of ["name", "num_respondents", "research_objective"]) {
      if (args[key] === undefined || args[key] === "") throw new Error(`panel ${action}: missing ${key}`);
    }
  }
}

export async function mockCallTool(name: string, args: Record<string, unknown>): Promise<MockResult> {
  if (name === "panel") checkPanelArgs(args);
  await delay(Number(process.env.MOCK_DELAY_MS ?? 900));
  const brief = String(args.brief ?? args.research_objective ?? "");

  if (name === "panel") {
    const size = Number(args.num_respondents ?? 150);
    return {
      text: `Synthetic panel created (panel_id: syn_demo_01): ${size} personas matching the audience. Fit score vs target population: 0.83.\nRan ${size} personas through survey ${String(args.survey_id ?? "srv_demo")}. ${size} completes, tagged source=synthetic. No real people were contacted.`,
    };
  }
  if (name !== "tool_survey") return { text: `(mock) ${name} called.` };

  const conversationId = (args.conversation_id as string) || fakeId("conv");
  const surveyId = (args.survey_id as string) || fakeId("srv");
  const { questions, sources } = readPrompt(brief);

  if (brief.startsWith("We are testing which answers")) {
    // Keep the site's own answer as A when one was given.
    const current = new Map([...brief.matchAll(/^- (q\d+): "[^"]+"\n {2}Our current answer: "([^"]+)"/gm)].map((m) => [m[1], m[2]]));
    const json = {
      questions: questions.map((q) => {
        const t = topicFor(q.question);
        return {
          id: q.id,
          answers: [
            { key: "A", style: current.has(q.id) ? "your current answer" : "direct", text: current.get(q.id) ?? t.answers[0] },
            { key: "B", style: "step by step", text: t.answers[1] },
            { key: "C", style: "cites a source", text: t.answers[2] },
          ],
        };
      }),
    };
    const n = questions.length;
    const text = [
      `Draft ready: "Which answer would you trust?" (${n * 2 + 4} questions, about 5 minutes). Nothing has been sent. No brand names appear next to the answers.`,
      ``,
      `1. Screener: researched or bought a home water filter in the last 6 months`,
      ...questions.flatMap((q, i) => [
        `${i * 2 + 2}. ${q.id}a: "${q.question}" Which answer would you trust most? (A, B, C shown in random order)`,
        `${i * 2 + 3}. ${q.id}b: Who would you trust most to answer this? (${sources.join(", ")}, random order)`,
      ]),
      `${n * 2 + 2}. Open end: What makes an answer to a question like these trustworthy?`,
      `${n * 2 + 3}. Age band`,
      `${n * 2 + 4}. Home: own or rent`,
      ``,
      `surveycheck: passed. Publish readiness: ready (draft, not published).`,
      `survey_id: srv_demo_tidewell`,
      ``,
      "```json",
      JSON.stringify(json, null, 2),
      "```",
    ].join("\n");
    return { conversationId, surveyId, text };
  }

  if (brief.startsWith("Analyze the answer-trust")) {
    const json = {
      source: "synthetic",
      n: 150,
      questions: questions.map((q) => {
        const t = topicFor(q.question);
        const trust = Object.fromEntries(sources.map((s, i) => [s, t.trust[Math.min(i, t.trust.length - 1)] ?? 0]));
        return { id: q.id, answerShares: { A: t.shares[0], B: t.shares[1], C: t.shares[2] }, trustShares: trust, why: t.why, quote: t.quote, segmentNote: t.segmentNote };
      }),
      surprises: [
        "On health questions (PFAS, lead), most people would rather hear it from a health or government site than from any brand.",
        "An AI assistant's answer beat every brand on the everyday questions. People trust it to be neutral, so being the source it cites matters.",
      ],
      nextMoves: [
        "Lead each guide with the one-line answer people picked, then the detail.",
        "On health pages, name the certification and the official limit in the first paragraph, and link the source.",
        "Add these questions as prompts in your AI visibility tracker and check whether assistants cite your page or a competitor's.",
      ],
      caveats: [
        "Synthetic personas are an early read. Confirm with real people before rewriting key pages.",
        "Trust in a made-up brand name is lower than trust in a brand people know, so read brand shares as relative.",
      ],
    };
    const text = [
      `Answer-trust results (150 synthetic respondents who researched home water filters in the last 6 months).`,
      ``,
      `People want the answer in the first line, with one number. On health questions they want a named standard and an official source, and they'd rather hear it from a health or government site than a brand. An AI assistant's answer is trusted more than any brand on everyday questions.`,
      ``,
      "```json",
      JSON.stringify(json, null, 2),
      "```",
    ].join("\n");
    return { conversationId, surveyId, text };
  }

  if (brief.startsWith("Before we rewrite these pages")) {
    return {
      conversationId,
      surveyId,
      text: `Quote for 300 real respondents (people who researched or bought a home water filter in the last 6 months), same survey:

- Panel: Prolific with a Dynata fallback
- Feasibility: high. Estimated incidence 22%.
- Estimated field time: 1 to 2 days
- Estimated cost: $690 (incentives plus panel fee)

Nothing has been booked or charged. Confirm in Flashpoint to field it.`,
    };
  }
  return { conversationId, surveyId, text: "(mock) Done." };
}
