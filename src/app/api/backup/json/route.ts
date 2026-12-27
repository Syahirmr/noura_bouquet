import { asc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  bouquetRecipeItems,
  bouquetRecipes,
  budgets,
  fundingSources,
  inventoryBatches,
  inventoryCategories,
  inventoryItems,
  materialWasteLogs,
  orderMaterialUsages,
  orders,
  profileSettings,
  receiptItems,
  receipts,
  studioThemes,
} from "@/db/schema";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { getTodayWibDate } from "@/lib/fifo";
import { formatSyncedAtWib } from "@/lib/sheets-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!(await verifySessionToken(token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const now = new Date();

    const [
      budgetsRows,
      receiptsRows,
      receiptItemsRows,
      fundingSourcesRows,
      inventoryCategoriesRows,
      inventoryItemsRows,
      inventoryBatchesRows,
      materialWasteLogsRows,
      bouquetRecipesRows,
      bouquetRecipeItemsRows,
      ordersRows,
      orderMaterialUsagesRows,
      profileSettingsRows,
      studioThemesRows,
    ] = await Promise.all([
      db.select().from(budgets).orderBy(asc(budgets.id)),
      db.select().from(receipts).orderBy(asc(receipts.id)),
      db.select().from(receiptItems).orderBy(asc(receiptItems.id)),
      db.select().from(fundingSources).orderBy(asc(fundingSources.id)),
      db
        .select()
        .from(inventoryCategories)
        .orderBy(asc(inventoryCategories.id)),
      db.select().from(inventoryItems).orderBy(asc(inventoryItems.id)),
      db.select().from(inventoryBatches).orderBy(asc(inventoryBatches.id)),
      db
        .select()
        .from(materialWasteLogs)
        .orderBy(asc(materialWasteLogs.id))
        .catch(() => []),
      db.select().from(bouquetRecipes).orderBy(asc(bouquetRecipes.id)),
      db.select().from(bouquetRecipeItems).orderBy(asc(bouquetRecipeItems.id)),
      db.select().from(orders).orderBy(asc(orders.id)),
      db
        .select()
        .from(orderMaterialUsages)
        .orderBy(asc(orderMaterialUsages.id)),
      db.select().from(profileSettings).orderBy(asc(profileSettings.id)),
      db
        .select({
          id: studioThemes.id,
          presetKey: studioThemes.presetKey,
          primaryColor: studioThemes.primaryColor,
          secondaryColor: studioThemes.secondaryColor,
          gradientDirection: studioThemes.gradientDirection,
          heroOverlayOpacity: studioThemes.heroOverlayOpacity,
          heroBlurPx: studioThemes.heroBlurPx,
          bodyAmbiance: studioThemes.bodyAmbiance,
          wallpaperMime: studioThemes.wallpaperMime,
          wallpaperVersion: studioThemes.wallpaperVersion,
          updatedAt: studioThemes.updatedAt,
        })
        .from(studioThemes)
        .orderBy(asc(studioThemes.id))
        .catch(() => []),
    ]);

    const payload = {
      app: "Noura Bouquet Studio",
      exportedAtWib: formatSyncedAtWib(now),
      exportedAtIso: now.toISOString(),
      notes:
        "studioThemes hanya berisi metadata tema; data biner wallpaperData sengaja tidak disertakan agar file backup tetap ringkas dan mudah dibaca.",
      tables: {
        budgets: budgetsRows,
        receipts: receiptsRows,
        receiptItems: receiptItemsRows,
        fundingSources: fundingSourcesRows,
        inventoryCategories: inventoryCategoriesRows,
        inventoryItems: inventoryItemsRows,
        inventoryBatches: inventoryBatchesRows,
        materialWasteLogs: materialWasteLogsRows,
        bouquetRecipes: bouquetRecipesRows,
        bouquetRecipeItems: bouquetRecipeItemsRows,
        orders: ordersRows,
        orderMaterialUsages: orderMaterialUsagesRows,
        profileSettings: profileSettingsRows,
        studioThemes: studioThemesRows,
      },
    };

    const todayWib = getTodayWibDate(now);
    const filename = `Noura-Bouquet-Backup-Raw-${todayWib}.json`;

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/backup/json failed:", err);
    return NextResponse.json(
      { error: "Gagal membuat file backup data." },
      { status: 500 },
    );
  }
}
