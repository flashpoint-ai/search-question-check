// Demo Search Console data for Tidewell, a made-up home water filter brand.
// Every query, page and number here is invented. Used when SEARCH_MODE=mock.

import type { QueryRow } from "./types";

export const DEMO_SITE = "sc-domain:tidewell.example";
const P = "https://tidewell.example";

// [query, page, clicks, impressions, position]
const raw: [string, string, number, number, number][] = [
  ["how often should i change my water filter", "/guides/filter-life", 410, 18200, 4.1],
  ["how often to replace water filter", "/guides/filter-life", 220, 9400, 4.6],
  ["how long does a water filter last", "/guides/filter-life", 95, 5100, 6.2],
  ["how often should you change a refrigerator water filter", "/guides/filter-life", 40, 3900, 8.8],

  ["do water filters remove pfas", "/guides/pfas", 160, 14800, 3.2],
  ["what water filter removes forever chemicals", "/guides/pfas", 75, 7300, 5.4],
  ["does reverse osmosis remove pfas", "/guides/pfas", 60, 4100, 4.9],
  ["which water filter is best for removing pfas from tap water at home", "/guides/pfas", 22, 2600, 6.7],

  ["is reverse osmosis water bad for you", "/guides/reverse-osmosis", 190, 8800, 3.6],
  ["is ro water healthy to drink every day", "/guides/reverse-osmosis", 48, 3100, 5.1],
  ["does reverse osmosis remove minerals your body needs", "/guides/reverse-osmosis", 30, 2200, 6.3],

  ["pitcher vs under sink water filter", "/compare/pitcher-vs-under-sink", 140, 6400, 4.4],
  ["is an under sink water filter worth it", "/compare/pitcher-vs-under-sink", 120, 5200, 3.9],
  ["should i get a pitcher filter or an under sink system for a small apartment", "/compare/pitcher-vs-under-sink", 18, 1500, 7.2],

  ["why does my water taste like chlorine", "/guides/chlorine-taste", 260, 7700, 2.4],
  ["how to get rid of chlorine taste in tap water", "/guides/chlorine-taste", 140, 4300, 3.1],

  ["can a water filter remove lead", "/guides/lead", 110, 6900, 5.8],
  ["what filter removes lead from drinking water", "/guides/lead", 45, 3300, 7.4],

  ["is my tap water safe to drink", "/guides/tap-water-safety", 70, 9800, 9.3],
  ["how do i find out what is in my tap water", "/guides/tap-water-safety", 55, 4200, 7.9],

  ["how to install an under sink water filter", "/support/install-under-sink", 300, 5600, 2.1],
  ["what does nsf 53 mean on a water filter", "/guides/certifications", 85, 2800, 3.3],
  ["are water filter pitchers worth it", "/compare/pitcher-vs-under-sink", 66, 3600, 5.5],
  ["can i use a water filter past its replacement date", "/guides/filter-life", 34, 1900, 4.2],
  ["what size water softener do i need for a family of four", "/guides/softeners", 12, 1300, 11.4],

  // Not questions: kept out by the question filter.
  ["tidewell", "/", 2100, 6100, 1.1],
  ["tidewell under sink filter", "/products/under-sink", 640, 4200, 1.3],
  ["tidewell replacement cartridge", "/products/cartridges", 480, 3500, 1.2],
  ["water filter pitcher", "/products/pitcher", 120, 22000, 18.6],
  ["under sink water filter", "/products/under-sink", 310, 26400, 9.8],
];

export const DEMO_ROWS: QueryRow[] = raw.map(([query, page, clicks, impressions, position]) => ({
  query,
  page: P + page,
  clicks,
  impressions,
  ctr: clicks / impressions,
  position,
}));

/** How each page did in Google's AI features (AI Overviews, AI Mode), last 90 days. */
export const DEMO_AI_PAGES: Record<string, { impressions: number; clicks: number }> = {
  [`${P}/guides/filter-life`]: { impressions: 9100, clicks: 140 },
  [`${P}/guides/chlorine-taste`]: { impressions: 3800, clicks: 61 },
  [`${P}/guides/reverse-osmosis`]: { impressions: 1200, clicks: 9 },
  [`${P}/compare/pitcher-vs-under-sink`]: { impressions: 2600, clicks: 30 },
  [`${P}/support/install-under-sink`]: { impressions: 1700, clicks: 44 },
  // The PFAS and lead guides get almost nothing from AI answers: other sources get cited.
  [`${P}/guides/pfas`]: { impressions: 300, clicks: 2 },
  [`${P}/guides/lead`]: { impressions: 0, clicks: 0 },
};
