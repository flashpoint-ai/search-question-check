// The shapes that move through Search Question Check. Every step returns JSON, so the
// UI, the CLI and your own agent can use the result without parsing prose.

/** One row from Search Console: a search people typed, and how your site did on it. */
export type QueryRow = {
  query: string;
  /** The page of yours Google showed most for this query, when known. */
  page?: string;
  clicks: number;
  impressions: number;
  /** 0 to 1. */
  ctr: number;
  /** Average position in Google results (1 = top). */
  position: number;
};

/** question = starts with who/what/how... or ends in "?". conversational = 8+ words, the way people talk to AI Mode or a chatbot. */
export type QueryKind = "question" | "conversational";

/** Several ways of asking the same thing, grouped. */
export type QuestionGroup = {
  id: string;
  /** The way most people asked it (the variant with the most impressions). */
  question: string;
  kinds: QueryKind[];
  variants: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  /** The click-through rate a result at this position usually gets, 0 to 1. */
  expectedCtr: number;
  /** Seen but not picked: impressions you'd have turned into clicks at the usual rate. */
  missedClicks: number;
  page?: string;
  /** How that page does in Google's AI features (AI Overviews, AI Mode), when Search Console reports it. */
  ai?: { impressions: number; clicks: number };
};

export type QuestionPack = {
  site: string;
  source: "search-console" | "csv" | "demo";
  start: string;
  end: string;
  built_at: string;
  /** Every query Search Console returned, before filtering. */
  totalQueries: number;
  totalImpressions: number;
  /** Queries that were questions or conversational. */
  questionQueries: number;
  questionImpressions: number;
  groups: QuestionGroup[];
  /** Whether Search Console's generative AI data was read for this site. */
  aiData: "read" | "not-available" | "skipped";
  notes: string[];
};

/** What the person asks the panel about: the questions they picked and the brands to compare. */
export type Study = {
  brand: string;
  competitors: string[];
  audience: string;
  questions: { id: string; question: string; currentAnswer?: string }[];
};

/** Three answers to one question, in different styles. The survey asks which one people would trust. */
export type AnswerSet = {
  id: string;
  answers: { key: "A" | "B" | "C"; style: string; text: string }[];
};
