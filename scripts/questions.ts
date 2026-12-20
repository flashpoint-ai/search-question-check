// The free step from the terminal, for your own agent, a Claude skill or a cron job.
//
//   npm run questions                                   # demo data (SEARCH_MODE=mock)
//   npm run questions -- sc-domain:example.com          # your site (SEARCH_MODE=live + a Google key)
//   npm run questions -- --csv Queries.csv              # a Search Console export, no keys
//   npm run questions -- sc-domain:example.com --days 28 --top 10
//
// Prints the grouped questions as JSON and a short table on stderr. No Flashpoint calls, no spend.
// Modes come from your environment (.env.local is not read here; use
// `node --env-file=.env.local node_modules/.bin/tsx scripts/questions.ts ...` or export them).

import { readFileSync } from "node:fs";
import { buildQuestionPack } from "../lib/gsc";

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const site = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const csvPath = opt("csv");
const top = Number(opt("top") ?? 20);

const pack = await buildQuestionPack({ site, days: Number(opt("days") ?? 90), csv: csvPath ? readFileSync(csvPath, "utf8") : undefined });
const groups = pack.groups.slice(0, top);

process.stderr.write(`\n${pack.site} (${pack.source}${pack.start ? `, ${pack.start} to ${pack.end}` : ""})\n`);
process.stderr.write(`${pack.questionQueries} question searches, ${pack.questionImpressions.toLocaleString()} impressions. Top ${groups.length} by clicks missed:\n\n`);
for (const g of groups) {
  const ai = g.ai ? `  AI ${g.ai.impressions}` : "";
  process.stderr.write(`  ${String(g.missedClicks).padStart(6)} missed  ${String(g.impressions).padStart(7)} impr  pos ${String(g.position).padStart(4)}${ai}  ${g.question}${g.variants.length > 1 ? ` (+${g.variants.length - 1})` : ""}\n`);
}
for (const n of pack.notes) process.stderr.write(`\nNote: ${n}`);
process.stderr.write("\n\n");
console.log(JSON.stringify({ ...pack, groups }, null, 2));
