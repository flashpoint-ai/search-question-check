---
name: search-question-check
description: Find the questions and AI-style searches that bring people to a site, free from Google Search Console, and (optionally, paid) ask people through the Flashpoint MCP which answer and which brand they'd trust. Use when someone asks what questions people search before finding their site, which pages lose clicks on questions, which pages show in AI Overviews or AI Mode, or what answer to put at the top of a page.
---

# Search Question Check

Run from this repo's root.

## Steps

1. **Questions (free).** `npm run questions -- <property> [--days 90] [--top 20]`
   Prints JSON (and a table on stderr): grouped questions with impressions, CTR vs the usual rate, `missedClicks`, the page, and `ai` (AI Overviews and AI Mode impressions for that page). Needs `SEARCH_MODE=live`, plus `GSC_SERVICE_ACCOUNT_JSON` or `GSC_ACCESS_TOKEN`. The property is `sc-domain:example.com` or `https://www.example.com/`.
   No keys? Ask the user for a Search Console export and run `npm run questions -- --csv Queries.csv`.
2. **Trust check (paid).** Start the app (`npm run dev`), pick up to 5 questions, and click **Ask people**. About 1.60 USDC on Flashpoint. Needs `FLASHPOINT_MODE=live` and `WALLET_PRIVATE_KEY`. **Ask the user before running this step**, and say what it costs.

Load env vars with `node --env-file=.env.local node_modules/.bin/tsx scripts/questions.ts <property>` if they are in `.env.local`.

## Reading the result

- Lead with the 3 questions with the most `missedClicks`, and any with lots of impressions where `ai.impressions` is 0 (an AI answer is citing someone else).
- `kinds` includes `conversational` for long, chatty searches. Google doesn't say which searches came from AI Mode; call these "AI-style", not confirmed AI.
- In trust results, `standing` compares the brand with competitor brands only, decided by the app from the shares. Say whether answers came from synthetic or real people.

## Never

- Never confirm a Flashpoint quote or recruit real people.
- Never present demo output (Tidewell, Brookvale, Aquanest) as real brands.
