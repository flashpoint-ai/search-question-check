// The free step as a plain GET, for your own agent or a cron job:
//   GET /api/questions?site=sc-domain:example.com&days=90
// Returns the grouped questions as JSON. No Flashpoint calls.
import { NextResponse } from "next/server";
import { buildQuestionPack } from "@/lib/gsc";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  try {
    const pack = await buildQuestionPack({
      site: url.searchParams.get("site") ?? process.env.GSC_SITE_URL ?? undefined,
      days: Number(url.searchParams.get("days")) || 90,
    });
    return NextResponse.json(pack);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
