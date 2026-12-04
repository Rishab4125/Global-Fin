import { NextResponse } from "next/server";
import { refreshFunds } from "@/features/funds/refresh";
import { refreshPrices } from "@/features/prices/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily price refresh, then as much fund history as fits in the time left (it carries on the next day). Vercel Cron calls
 * this with `Authorization: Bearer $CRON_SECRET`. With no CRON_SECRET set the route refuses every request, so it cannot
 * be triggered by anyone else.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const started = Date.now();
  const result = await refreshPrices();
  let funds: Awaited<ReturnType<typeof refreshFunds>> | { error: string };
  try {
    funds = await refreshFunds(Math.max(5_000, 45_000 - (Date.now() - started)));
  } catch (e) {
    // The fund table may not exist yet; prices must not fail because of it.
    funds = { error: (e as Error).message };
  }
  return NextResponse.json({ ...result, funds });
}
