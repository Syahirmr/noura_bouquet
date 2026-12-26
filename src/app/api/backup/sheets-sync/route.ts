import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  getGoogleSheetsViewUrl,
  isSheetsSyncConfigured,
  syncToGoogleSheetsNow,
} from "@/lib/sheets-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function GET(request: NextRequest) {
  if (!(await requireSession(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(
    {
      configured: isSheetsSyncConfigured(),
      sheetUrl: getGoogleSheetsViewUrl(),
    },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function POST(request: NextRequest) {
  if (!(await requireSession(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSheetsSyncConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error: "Google Sheets belum dihubungkan di pengaturan server.",
      },
      { status: 503 },
    );
  }

  const result = await syncToGoogleSheetsNow("manual");

  return NextResponse.json(
    {
      ok: result.ok,
      syncedAtWib: result.syncedAtWib ?? null,
      error: result.error ?? null,
    },
    {
      status: result.ok ? 200 : 502,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
