import { NextResponse } from "next/server";
import { refreshPrices } from "@/features/prices/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily price refresh. Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`. With no CRON_SECRET set the
 * route refuses every request, so it cannot be triggered by anyone else.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await refreshPrices();
  return NextResponse.json(result);
}
