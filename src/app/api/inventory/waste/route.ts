import { desc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { materialWasteLogs } from "@/db/schema";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { getTodayWibDate } from "@/lib/fifo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toWibYearMonth(date: Date): string {
  return getTodayWibDate(date).slice(0, 7);
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!(await verifySessionToken(token))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const rawLimit = request.nextUrl.searchParams.get("limit");
  const parsedLimit = rawLimit ? Number(rawLimit) : 30;
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(100, Math.max(1, Math.floor(parsedLimit)))
      : 30;

  try {
    const db = getDb();
    const [logs, costRows] = await Promise.all([
      db
        .select()
        .from(materialWasteLogs)
        .orderBy(desc(materialWasteLogs.createdAt), desc(materialWasteLogs.id))
        .limit(limit),
      db
        .select({
          fifoCost: materialWasteLogs.fifoCost,
          createdAt: materialWasteLogs.createdAt,
        })
        .from(materialWasteLogs),
    ]);

    const currentWibMonth = getTodayWibDate().slice(0, 7);
    let totalWasteCost = 0;
    let monthWasteCost = 0;

    for (const row of costRows) {
      totalWasteCost += row.fifoCost;
      if (toWibYearMonth(row.createdAt) === currentWibMonth) {
        monthWasteCost += row.fifoCost;
      }
    }

    return NextResponse.json(
      { logs, totalWasteCost, monthWasteCost },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("GET /api/inventory/waste failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat riwayat bahan rusak." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
