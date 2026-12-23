# Search Question Check

**See the questions people ask before they reach your site, and write the answer they'll trust.**

**[Try the live demo](https://search-question-check.vercel.app)** (made-up data, no keys, no spend)

## The problem

People see your page in Google and click someone else's. Or an AI assistant answers for you and cites a competitor. Search Console holds the numbers, but it's a list of thousands of queries. It doesn't tell you which questions matter, or what a good answer would look like.

## A better way

You have a short list of the questions costing you the most clicks. For each one, you know which answer people trusted, who they'd trust to give it, and what to put at the top of the page.

## How Search Question Check gets you there

1. **Find the questions.** The app reads your Search Console data, groups the different ways people ask the same thing, and ranks them by the clicks you're missing. It also shows how often each page appears in Google's AI answers. This part is free.
2. **Test three answers.** People see them with no brand names and pick the one they'd trust. Then they say who they'd trust to answer. AI personas go first, as a dry run. Then you get a quote to ask real people. You approve it before anything is spent on them.
3. **Get an answer brief.** One page per question, with the answer to put at the top.

## Example output

**This is the demo, with made-up data.** Tidewell, its competitors and every number below are fictional. No real people were asked.

| Question | Times seen | Clicks missed | Answer people trusted most |
| --- | --- | --- | --- |
| Do water filters remove PFAS? | 21,500 | 1,263 | The one that named its source (51%) |
| How often should I change my water filter? | 31,500 | 905 | The direct one with a number (52%) |

Two questions, two different winning answers. On the first, only 4% would trust Tidewell to answer, and 48% would trust a health or government site. So that page should lead with the standard it's certified to, not the brand.

![Demo: which answer people trust, and which source they trust to give it](docs/screenshot-trust.png)

## Next steps

### What works now, and what needs a key

| | What you get | What you need |
| --- | --- | --- |
| **Now** | A demo with a made-up brand, or your own questions from a pasted Search Console export | Nothing |
| **Paste one key** | Your questions straight from Search Console, how often each page shows in AI answers, and a survey ready to run | A free Google service account key, and your site's address. [Setup steps](#go-live-on-vercel) |
| **Ask people** | Which answer people trust, and who they trust to give it | A [Flashpoint](https://docs.flashpoint.ai) wallet with a little USDC, and `FLASHPOINT_MODE=live`. About 1.60 USDC a run. Real people cost extra, at a price you approve first |

Copy `.env.example` to `.env.local`, fill in `GSC_SITE_URL` and `GSC_SERVICE_ACCOUNT_JSON`, run `npm run dev` and click **Find questions**. A pasted key works on your own computer. On a public URL like Vercel you turn it on yourself, because anyone with the link could use it.

### Run it on your computer

You need Node.js 20 or newer.

```bash
git clone https://github.com/flashpoint-ai/search-question-check.git
cd search-question-check
npm install
npm run dev
```

Open http://localhost:3000 and click **Find questions**.

Check the whole flow from the command line (demo mode, no spend):

```bash
npm test
```

Or run the free step as a tool your own agent can call. It prints JSON and a short table:

```bash
npm run questions                                  # demo data
npm run questions -- sc-domain:example.com         # your site (reads your key from .env.local)
npm run questions -- --csv Queries.csv             # a Search Console export, no keys
npm run questions -- sc-domain:example.com --days 28 --top 10
```

`GET /api/questions?site=sc-domain:example.com&days=90` returns the same JSON from a deployed app.

#### Use it as a Claude skill

This repo ships a Claude Code skill at `skills/search-question-check/SKILL.md`. Copy it into `.claude/skills/` (`mkdir -p .claude/skills && cp -r skills/search-question-check .claude/skills/`), open the repo in Claude Code and ask "what questions bring people to my site?". Claude runs the free step and asks before it spends anything.

### Ask real people

The trust check costs about 1.60 USDC in Flashpoint calls. Real people cost extra, at a price you approve first.

<!-- tagline:start (edit docs/tagline.md in flashpoint-ai/mcp-examples) -->
**[Flashpoint MCP](https://docs.flashpoint.ai):** Survey real people from any AI agent, and pay per call in USDC.

```bash
claude mcp add --transport http flashpoint https://api.flashpoint.ai/mcp
```
<!-- tagline:end -->

### Deploy in one click

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fflashpoint-ai%2Fsearch-question-check&project-name=search-question-check&repository-name=search-question-check)

1. Click **Deploy with Vercel**.
2. Pick a name and click **Deploy**. You don't need to set any variables.
3. Open your new URL and click **Find questions**.

To see your own questions right away, click **Paste a Search Console export instead**. In Search Console, open **Performance**, click **Export**, and paste the Queries sheet.

---

## What it does

**1. The questions (Search Console, free).** The app asks Search Console for the last 90 days of searches that showed your site and keeps the ones that are:

- **questions**: they start with who, what, how, why, can, should and so on, contain a "?", or compare two things ("pitcher vs under sink")
- **conversational**: 8 or more words, the way people type into AI Mode or a chatbot

Google counts AI Mode searches inside the normal web numbers and doesn't say which ones came from AI, so long, conversational searches are the closest sign you can get. Ways of asking the same thing are grouped. Each group gets a **clicks missed** number: the clicks you'd get at the usual click rate for your position, minus the clicks you got. High impressions and few clicks means people see you but pick someone else.

**2. AI answers (Search Console, free).** Search Console's generative AI data (from May 18, 2026) reports, per page, impressions and clicks from AI Overviews and AI Mode. Google doesn't report it by query, so the app joins it to each question through the page Google sends that question to. A question with lots of searches and **none** in AI answers is one where an assistant is citing someone else.

**3. Make your call.** Pick up to 5 questions. For each one, guess who people will trust most to answer it: you, a competitor, a health or government site, or an AI assistant. Optionally paste the answer your page gives today.

**4. Ask people (Flashpoint).** Flashpoint writes three short answers to each question (direct with a number, step by step, and one that names its source; your current answer replaces the first), and drafts one survey. People see the three answers **blind, with no brand names**, and pick the one they'd trust. Then they say which source they'd trust to answer. It runs with synthetic people for a fast early read, then quotes the cost of asking real people.

The app picks each winner and decides where your brand stands from the numbers, so the agent can't round a weak result up: **most trusted brand**, **close to the top brand** (within 10 points) or **another brand is trusted more**. Health and government sites and AI assistants are shown next to the brands, because on some questions they beat every brand.

![Which answer people trust, and which source they trust to give it](docs/screenshot-trust.png)

**5. The answer brief.** One page per question: the search numbers, the other ways people ask it, the answer people trusted most, who they trust, and the answer to put at the top of the page. Download it or copy it as Markdown.

**6. Export for an AI tracker.** If you track how ChatGPT, Claude or Perplexity answer questions in your space, **Export for AI tracker** saves the questions as prompts (`{ id, text, topic, set }`) with what people said next to each. Real search questions make better tracker prompts than ones you make up, and the human result gives you something to compare the AI answers with: if people trust a health site most and the assistants cite your competitor, you know which page to fix.

## How each step works

| Step | What happens | Runs on | Live cost |
| --- | --- | --- | --- |
| 1. Questions | Searches that showed your site, filtered to questions and conversational queries, grouped, with clicks missed | Search Console API | Free |
| 2. AI answers | Impressions and clicks from AI Overviews and AI Mode, per page | Search Console API | Free |
| 3. Answers and survey | Three answers per question and one survey, answers shown without brands. Draft only. | Flashpoint `tool_survey` | 0.50 USDC |
| 4. Early read | AI personas matching your audience take the survey in minutes | Flashpoint `panel` | up to 0.60 USDC |
| 5. Scores | Answer shares, source shares, why the winner won, quotes, group differences | Flashpoint `tool_survey` | 0.50 USDC |
| 6. Ask real people | Quote to field the same survey with real people. Quote only. | Flashpoint `tool_survey` | 0.50 USDC |

About **1.60 USDC** in Flashpoint calls for a full trust check, plus 0.50 for the real-people quote, before any real-panel spend. Prices are the public per-call prices for wallet agents in [llms.txt](https://flashpoint.ai/llms.txt).

Every prompt the app sends is shown under **For developers** at the bottom of the page, so you can copy them into your own agent.

## Environment variables

None are needed for demo mode. See `.env.example` for the full list. The two parts go live separately.

| Variable | What it does |
| --- | --- |
| `SEARCH_MODE` | Leave it empty on your computer: a pasted key is enough. `live` turns Search Console on for a Vercel deployment. `mock` keeps the demo even with a key. |
| `GSC_SITE_URL` | Your property, exactly as Search Console names it: `sc-domain:example.com` or `https://www.example.com/` |
| `GSC_SERVICE_ACCOUNT_JSON` | A Google Cloud service account key (the JSON, or base64 of it). See below. |
| `GSC_ACCESS_TOKEN` | Instead of a service account, for a quick test: an OAuth token with the `webmasters.readonly` scope. Expires in an hour. |
| `FLASHPOINT_MODE` | `mock` (default) or `live` for real Flashpoint surveys |
| `WALLET_PRIVATE_KEY` | Flashpoint live mode only. A test wallet with a little USDC on Base. |
| `MAX_USDC_PER_CALL`, `MAX_USDC_PER_SESSION` | Spend caps for Flashpoint live mode. Defaults 1 and 5. |

## Go live on Vercel

1. **Search Console:** in [Google Cloud](https://console.cloud.google.com), create a project, turn on the **Google Search Console API**, create a service account and download a JSON key. In Search Console, open **Settings > Users and permissions** and add the service account's email as a user (Restricted is enough). In Vercel, under **Settings > Environment Variables**, add `SEARCH_MODE` = `live`, `GSC_SITE_URL`, and `GSC_SERVICE_ACCOUNT_JSON` (mark it sensitive). Redeploy. This part is free.
2. **People:** create a fresh wallet just for this app with a small amount of USDC on Base. Add `FLASHPOINT_MODE` = `live`, `WALLET_PRIVATE_KEY` (sensitive) and the two spend caps. Redeploy.

The app signs in to Flashpoint with the wallet and pays per call with [x402](https://docs.flashpoint.ai/authentication). It stops when a cap is reached. It never confirms a quote or recruits real people for you: that needs your go-ahead inside Flashpoint.

**Protect a live deployment.** Anyone who can open the URL can read your search data and spend from your wallet up to your caps. Turn on Vercel's Deployment Protection, or keep live mode on your own computer.

## Make it yours

- **What counts as a question:** edit `QUESTION_WORDS` and `QUESTION_REGEX` in `lib/questions.ts`, for example to add "best" or another language.
- **How questions are grouped:** change `similarity` in `groupQuestions`, or the stop words in `STOP`.
- **The usual click rate by position:** swap the curve in `expectedCtr` for your own numbers.
- **The answer styles:** edit the A, B and C lines in the design prompt in `lib/check.ts`.
- **Who people choose from:** `NEUTRAL_SOURCES` in `lib/verdict.ts`.
- **Your look:** CSS variables are at the top of `app/globals.css`.

## Project layout

```
app/
  page.tsx               site, questions, your call, people, answer brief
  parts.tsx              question table, pick cards, scoreboard, result cards
  api/check/[step]/      runs one step (questions, design, synthetic, results, real)
  api/questions/         the free step as JSON
lib/
  gsc.ts                 Search Console client (service account or token), the free step
  questions.ts           question filter and regex, grouping, clicks missed, CSV reader
  flashpoint.ts          MCP client: mock mode, or live with wallet sign-in + x402 and spend caps
  check.ts               the flow and the Flashpoint prompts
  verdict.ts             result shapes, the winner and standing rules
  brief.ts               the answer brief and the AI tracker export
  mock*.ts               demo searches and survey answers (made-up brand)
scripts/
  self-test.ts           runs the full flow in demo mode (npm test)
  questions.ts           the free step as a JSON command (npm run questions)
skills/search-question-check/SKILL.md   the Claude Code skill (copy into .claude/skills/)
```

## Known gaps

- Search Console hides very rare searches for privacy, so small sites see fewer questions. A pasted export shows at most 1,000 rows.
- Google doesn't say which searches came from AI Mode. "AI-style" means long and conversational, not confirmed AI.
- Generative AI data is per page, not per question, and some properties don't have it yet. The app leaves it out when it isn't there.
- Grouping uses shared words and pages, not meaning, so check the groups before you pick.
- Brand trust for a made-up or little-known brand is low by default. Read brand shares as relative, and compare over time.
- Synthetic people are an early read, not proof. Confirm what matters with real people (step 6).

Issues and pull requests are welcome.

## License

[MIT](LICENSE)
