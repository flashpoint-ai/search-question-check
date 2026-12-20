import { NextResponse } from "next/server";
import { getMode } from "@/lib/flashpoint";
import { getSearchMode } from "@/lib/gsc";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    searchMode: getSearchMode(),
    mode: getMode(),
    site: process.env.GSC_SITE_URL?.trim() || "",
    maxPerSession: Number(process.env.MAX_USDC_PER_SESSION ?? 5),
  });
}
