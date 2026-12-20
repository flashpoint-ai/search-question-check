// Two outputs, built from the JSON in code so they cost nothing extra:
//   buildBrief      the answer brief: what to put at the top of each page, in Markdown
//   buildTrackerExport  the questions as prompts for an AI visibility tracker, with the
//                   human trust baseline next to each, as JSON

import type { AnswerSet, QuestionPack, Study } from "./types";
import type { Standing, TrustVerdict } from "./verdict";

export const STANDING_WORD: Record<Standing, string> = {
  lead: "Most trusted brand",
  close: "Close to the top brand",
  behind: "Another brand is trusted more",
};

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export function buildBrief(pack: QuestionPack, study: Study, answers?: AnswerSet[], v?: TrustVerdict): string {
  const groupOf = (id: string) => pack.groups.find((g) => g.id === id);
  const lines: string[] = [
    `# Answer brief: ${study.brand}`,
    ``,
    `Built ${new Date().toISOString().slice(0, 10)} from ${pack.source === "demo" ? "made-up demo data" : pack.source === "csv" ? "a Search Console export" : `Search Console (${pack.site}, ${pack.start} to ${pack.end})`}${v ? ` and a survey of ${v.n} ${v.source} respondents (${study.audience})` : ""}.`,
    ``,
    `${pack.questionQueries} of the searches that showed your site were questions or conversational, ${pack.questionImpressions.toLocaleString()} impressions in all.`,
  ];

  for (const q of study.questions) {
    const g = groupOf(q.id);
    const set = answers?.find((a) => a.id === q.id);
    const r = v?.questions.find((x) => x.id === q.id);
    lines.push(``, `## ${q.question}`, ``);
    if (g) {
      lines.push(
        `- **Search:** ${g.impressions.toLocaleString()} impressions, ${g.clicks.toLocaleString()} clicks, CTR ${pct(g.ctr)} at position ${g.position} (usual: ${pct(g.expectedCtr)}). About ${g.missedClicks.toLocaleString()} clicks missed.`,
      );
      if (g.variants.length > 1) lines.push(`- **Also asked as:** ${g.variants.slice(1, 5).map((x) => `"${x}"`).join(", ")}`);
      if (g.page) lines.push(`- **Your page:** ${g.page}${g.ai ? ` (AI Overviews and AI Mode: ${g.ai.impressions.toLocaleString()} impressions, ${g.ai.clicks} clicks)` : ""}`);
    }
    if (r) {
      const win = r.answers.find((a) => a.key === r.winner);
      lines.push(
        `- **Most trusted answer:** ${r.winner === "tie" ? "a tie between the top two" : `${r.winner} (${win?.style}), ${win?.share}%`}. ${r.why}`,
        `- **Most trusted source:** ${r.trust[0].name} (${r.trust[0].share}%). ${study.brand}: ${r.yourShare}%. Top brand: ${r.leader} (${r.leaderShare}%). ${STANDING_WORD[r.standing]}.`,
      );
      if (r.quote) lines.push(`- **In their words:** "${r.quote}"`);
      if (r.segmentNote) lines.push(`- **By group:** ${r.segmentNote}`);
    }
    if (set) {
      const lead = r && r.winner !== "tie" ? set.answers.find((a) => a.key === r.winner) : set.answers[0];
      lines.push(``, `**Put this at the top of the page${r ? "" : " (not tested yet)"}:**`, ``, `> ${lead?.text ?? ""}`);
      if (!r) for (const a of set.answers.slice(1)) lines.push(``, `Option ${a.key} (${a.style}): ${a.text}`);
    }
  }

  if (v) {
    if (v.surprises.length) lines.push(``, `## Surprises`, ...v.surprises.map((s) => `- ${s}`));
    if (v.nextMoves.length) lines.push(``, `## Next moves`, ...v.nextMoves.map((s) => `- ${s}`));
    if (v.caveats.length) lines.push(``, `## Caveats`, ...v.caveats.map((s) => `- ${s}`));
  }
  lines.push(``, `---`, `Made with Search Question Check (Google Search Console + the Flashpoint MCP).`);
  return lines.join("\n");
}

/**
 * The picked questions as prompts for an AI visibility tracker (the kind that asks ChatGPT,
 * Claude and Perplexity the same questions every week and records who gets recommended).
 * `prompts` uses the common { id, text, topic, set } shape, so it can be merged into a
 * prompts.json. `humanBaseline` is what real or synthetic people said, to compare with
 * what the AI engines say.
 */
export function buildTrackerExport(pack: QuestionPack, study: Study, v?: TrustVerdict) {
  return {
    source: `Search Question Check, ${pack.source === "search-console" ? pack.site : pack.source}, ${new Date().toISOString().slice(0, 10)}`,
    brand: study.brand,
    competitors: study.competitors,
    prompts: study.questions.map((q, i) => ({
      id: `sq${String(i + 1).padStart(2, "0")}`,
      text: q.question,
      topic: "search-question",
      set: "search-console",
    })),
    humanBaseline: v
      ? v.questions.map((r, i) => ({
          promptId: `sq${String(i + 1).padStart(2, "0")}`,
          question: r.question,
          respondents: { n: v.n, source: v.source, audience: v.audience },
          mostTrustedSource: r.trust[0].name,
          trustShares: Object.fromEntries(r.trust.map((t) => [t.name, t.share])),
          brandShare: r.yourShare,
          standing: r.standing,
          winningAnswerStyle: r.answers.find((a) => a.key === r.winner)?.style ?? "tie",
        }))
      : [],
    search: study.questions.map((q, i) => {
      const g = pack.groups.find((x) => x.id === q.id);
      return {
        promptId: `sq${String(i + 1).padStart(2, "0")}`,
        impressions: g?.impressions ?? 0,
        clicks: g?.clicks ?? 0,
        position: g?.position ?? null,
        page: g?.page ?? null,
        aiImpressions: g?.ai?.impressions ?? null,
      };
    }),
  };
}
