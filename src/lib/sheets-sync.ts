import { asc, desc } from "drizzle-orm";
import { after } from "next/server";
import { getDb } from "@/db";
import {
  budgets,
  inventoryBatches,
  inventoryCategories,
  inventoryItems,
  materialWasteLogs,
  orderMaterialUsages,
  orders,
  receiptItems,
  receipts,
  type InventoryBatch,
  type OrderMaterialUsage,
  type ReceiptItem,
} from "@/db/schema";
import {
  formatShortIndoDate,
  getOldestActiveBatch,
  getTodayWibDate,
  type InventoryBatchDTO,
} from "@/lib/fifo";
import { formatIDR } from "@/lib/format";
import {
  ensureInventoryBatchesBackfilled,
  formatCategoryFallbackLabel,
  formatQty,
  INVENTORY_UNIT_SHORT,
  roundQty,
  toBatchDTO,
  type InventoryUnit,
} from "@/lib/inventory";
import {
  getRemainingBalance,
  resolvePaymentStatus,
  type OrderPaymentStatus,
} from "@/lib/po-utils";
import {
  getRecipesWithLiveCogs,
  normalizeMiscCostForRead,
} from "@/lib/recipes";

const INDO_MONTH_LABELS = [
  "01 - Januari",
  "02 - Februari",
  "03 - Maret",
  "04 - April",
  "05 - Mei",
  "06 - Juni",
  "07 - Juli",
  "08 - Agustus",
  "09 - September",
  "10 - Oktober",
  "11 - November",
  "12 - Desember",
] as const;

const INDO_SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const BATCH_SOURCE_LABELS: Record<InventoryBatch["source"], string> = {
  receipt: "Struk",
  manual: "Manual",
  backfill: "Stok Awal",
};

const PAYMENT_STATUS_LABELS: Record<OrderPaymentStatus, string> = {
  paid: "Lunas",
  dp: "DP",
  unpaid: "Belum Bayar",
};

function toWibIsoDate(dt: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

const FORMULA_TRIGGER_REGEX = /^[\s]*[=+\-@\t\r]/;

export type SheetCellValue = string | number;

export function sanitizeSheetCell(
  val: string | number | null | undefined,
): SheetCellValue {
  if (val === null || val === undefined) {
    return "";
  }
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : 0;
  }
  if (val.length === 0) {
    return "";
  }
  if (FORMULA_TRIGGER_REGEX.test(val) || /^[\t\r]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

export function formatSyncedAtWib(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const monthIdx =
    Number(parts.find((p) => p.type === "month")?.value ?? "1") - 1;
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const shortMonth = INDO_SHORT_MONTHS[monthIdx] ?? "Jan";

  return `${day} ${shortMonth} ${year}, ${hour}:${minute} WIB`;
}

function parseIsoYearMonth(isoDate: string): {
  year: number;
  monthNum: number;
  monthLabel: string;
} {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(isoDate.trim());
  if (match) {
    const year = Number(match[1]);
    const monthNum = Number(match[2]);
    const monthLabel = INDO_MONTH_LABELS[monthNum - 1];
    if (Number.isFinite(year) && monthLabel) {
      return { year, monthNum, monthLabel };
    }
  }

  const fallback = getTodayWibDate();
  const fbMatch = /^(\d{4})-(\d{2})-\d{2}$/.exec(fallback);
  const year = fbMatch ? Number(fbMatch[1]) : 2026;
  const monthNum = fbMatch ? Number(fbMatch[2]) : 1;
  return {
    year,
    monthNum,
    monthLabel: INDO_MONTH_LABELS[monthNum - 1] ?? "01 - Januari",
  };
}

export type SheetsSummaryKpi = {
  label: string;
  value: number;
  format: "currency" | "percent" | "integer";
  note: string;
};

export type SheetsTabPayload = {
  name: string;
  headers: string[];
  rows: SheetCellValue[][];
  formats: Record<string, string>;
};

export type SheetsSyncPayload = {
  secret: string;
  syncedAtMs: number;
  reason: string;
  summary: {
    syncedAtWib: string;
    kpis: SheetsSummaryKpi[];
    monthlyRows: SheetCellValue[][];
  };
  sheets: SheetsTabPayload[];
};

export function isSheetsSyncConfigured(): boolean {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
  const secret = process.env.GOOGLE_SHEETS_SYNC_SECRET?.trim();
  return Boolean(webhookUrl && secret);
}

export function getGoogleSheetsViewUrl(): string | null {
  const raw = process.env.GOOGLE_SHEETS_VIEW_URL?.trim();
  if (!raw) return null;
  if (raw.startsWith("https://docs.google.com/spreadsheets/")) {
    return raw;
  }
  return null;
}

export async function buildSheetsSyncPayload(
  reason: string,
): Promise<SheetsSyncPayload> {
  await ensureInventoryBatchesBackfilled();

  const db = getDb();
  const now = new Date();
  const syncedAtWib = formatSyncedAtWib(now);

  const [
    allOrders,
    allUsages,
    allReceipts,
    allReceiptItems,
    allInventory,
    allBatches,
    allCategories,
    allBudgets,
    liveRecipes,
    allWasteLogs,
  ] = await Promise.all([
    db
      .select()
      .from(orders)
      .orderBy(desc(orders.orderDate), desc(orders.id)),
    db
      .select()
      .from(orderMaterialUsages)
      .orderBy(asc(orderMaterialUsages.id)),
    db
      .select()
      .from(receipts)
      .orderBy(desc(receipts.purchaseDate), desc(receipts.id)),
    db.select().from(receiptItems).orderBy(asc(receiptItems.id)),
    db.select().from(inventoryItems),
    db
      .select()
      .from(inventoryBatches)
      .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id)),
    db
      .select()
      .from(inventoryCategories)
      .orderBy(asc(inventoryCategories.sortOrder), asc(inventoryCategories.id)),
    db
      .select()
      .from(budgets)
      .orderBy(desc(budgets.isActive), desc(budgets.id)),
    getRecipesWithLiveCogs(),
    db
      .select()
      .from(materialWasteLogs)
      .orderBy(desc(materialWasteLogs.createdAt), desc(materialWasteLogs.id))
      .catch(() => []),
  ]);

  // Index lookups
  const usagesByOrder = new Map<number, OrderMaterialUsage[]>();
  for (const usage of allUsages) {
    const list = usagesByOrder.get(usage.orderId);
    if (list) list.push(usage);
    else usagesByOrder.set(usage.orderId, [usage]);
  }

  const itemsByReceipt = new Map<number, ReceiptItem[]>();
  for (const item of allReceiptItems) {
    const list = itemsByReceipt.get(item.receiptId);
    if (list) list.push(item);
    else itemsByReceipt.set(item.receiptId, [item]);
  }

  const categoryLabelBySlug = new Map<string, string>();
  for (const cat of allCategories) {
    categoryLabelBySlug.set(cat.slug, cat.label);
  }

  const inventoryNameById = new Map<number, string>();
  for (const inv of allInventory) {
    inventoryNameById.set(inv.id, inv.name);
  }

  const batchesByItem = new Map<number, InventoryBatchDTO[]>();
  for (const batch of allBatches) {
    const dto = toBatchDTO(batch);
    const list = batchesByItem.get(batch.inventoryItemId);
    if (list) list.push(dto);
    else batchesByItem.set(batch.inventoryItemId, [dto]);
  }

  // Order aggregates & completed-only filter
  const completedOrders = allOrders.filter((o) => o.status === "done");
  const pendingOrderCount = allOrders.filter(
    (o) => o.status === "pending",
  ).length;
  const cancelledOrderCount = allOrders.filter(
    (o) => o.status === "cancelled",
  ).length;

  let totalOmzet = 0;
  let totalHpp = 0;
  for (const order of completedOrders) {
    totalOmzet += order.sellingPrice;
    totalHpp += order.estimatedCogs;
  }

  const totalWasteCost = allWasteLogs.reduce(
    (sum, w) =>
      sum + (Number.isFinite(w.fifoCost) ? Math.max(0, Math.round(w.fifoCost)) : 0),
    0,
  );
  const totalLabaBersih = totalOmzet - totalHpp - totalWasteCost;
  const avgMargin =
    totalOmzet > 0 ? Number((totalLabaBersih / totalOmzet).toFixed(4)) : 0;

  // Active PO remaining receivables across non-cancelled orders
  const totalActivePoRemaining = allOrders
    .filter((o) => o.status !== "cancelled")
    .reduce(
      (sum, o) =>
        sum +
        getRemainingBalance({
          status: o.status,
          paymentStatus: o.paymentStatus,
          dpAmount: o.dpAmount,
          totalAmount: o.sellingPrice,
        }),
      0,
    );

  // Budget & receipt aggregates
  const activeBudget = allBudgets[0] ?? null;
  const totalBelanjaAll = allReceipts.reduce((sum, r) => sum + r.totalAmount, 0);
  const budgetInitial = activeBudget?.initialAmount ?? 0;
  const budgetSpent = activeBudget
    ? allReceipts
        .filter((r) => r.budgetId === activeBudget.id)
        .reduce((sum, r) => sum + r.totalAmount, 0)
    : totalBelanjaAll;
  const sisaModal = budgetInitial - budgetSpent;

  // Monthly aggregation across completed orders, receipts, and waste logs (strictly 8 output columns A-H)
  type MonthlyBucket = {
    year: number;
    monthNum: number;
    monthLabel: string;
    completedCount: number;
    omzet: number;
    hpp: number;
    wasteCost: number;
    belanja: number;
  };
  const monthlyMap = new Map<string, MonthlyBucket>();
  const getOrCreateMonth = (isoDate: string): MonthlyBucket => {
    const { year, monthNum, monthLabel } = parseIsoYearMonth(isoDate);
    const key = `${year}-${String(monthNum).padStart(2, "0")}`;
    const existing = monthlyMap.get(key);
    if (existing) return existing;
    const created: MonthlyBucket = {
      year,
      monthNum,
      monthLabel,
      completedCount: 0,
      omzet: 0,
      hpp: 0,
      wasteCost: 0,
      belanja: 0,
    };
    monthlyMap.set(key, created);
    return created;
  };

  for (const order of completedOrders) {
    const bucket = getOrCreateMonth(order.orderDate);
    bucket.completedCount += 1;
    bucket.omzet += order.sellingPrice;
    bucket.hpp += order.estimatedCogs;
  }

  for (const receipt of allReceipts) {
    const bucket = getOrCreateMonth(receipt.purchaseDate);
    bucket.belanja += receipt.totalAmount;
  }

  for (const waste of allWasteLogs) {
    const wasteIso = toWibIsoDate(waste.createdAt);
    const bucket = getOrCreateMonth(wasteIso);
    bucket.wasteCost += Number.isFinite(waste.fifoCost)
      ? Math.max(0, Math.round(waste.fifoCost))
      : 0;
  }

  const monthlyRows: SheetCellValue[][] = Array.from(monthlyMap.values())
    .sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      return b.monthNum - a.monthNum;
    })
    .map((m) => {
      const laba = m.omzet - m.hpp - m.wasteCost;
      const margin = m.omzet > 0 ? Number((laba / m.omzet).toFixed(4)) : 0;
      return [
        m.year,
        sanitizeSheetCell(m.monthLabel),
        m.completedCount,
        m.omzet,
        m.hpp,
        laba,
        margin,
        m.belanja,
      ];
    });

  // Tab 1 (Summary KPIs)
  const kpis: SheetsSummaryKpi[] = [
    {
      label: "Total Omzet (Order Selesai)",
      value: totalOmzet,
      format: "currency",
      note: `${completedOrders.length} order selesai`,
    },
    {
      label: "Total HPP (Order Selesai)",
      value: totalHpp,
      format: "currency",
      note: "Akumulasi FIFO bahan & biaya pendukung",
    },
    {
      label: "Total Bahan Rusak",
      value: totalWasteCost,
      format: "currency",
      note: "Kerugian FIFO bahan sobek/gagal (memotong Laba Bersih)",
    },
    {
      label: "Laba Bersih",
      value: totalLabaBersih,
      format: "currency",
      note:
        totalWasteCost > 0
          ? "Omzet - HPP - Bahan Rusak"
          : "Omzet dikurangi Total HPP",
    },
    {
      label: "Margin Rata-rata",
      value: avgMargin,
      format: "percent",
      note: "Rasio laba bersih terhadap omzet",
    },
    {
      label: "Sisa Tagihan PO Aktif",
      value: totalActivePoRemaining,
      format: "currency",
      note: "Total piutang / sisa pelunasan PO yang belum lunas",
    },
    {
      label: "Total Belanja Bahan",
      value: totalBelanjaAll,
      format: "currency",
      note: `${allReceipts.length} struk tercatat`,
    },
    {
      label: "Batas Modal",
      value: budgetInitial,
      format: "currency",
      note: activeBudget?.name ?? "Modal Aktif",
    },
    {
      label: "Sisa Modal",
      value: sisaModal,
      format: "currency",
      note:
        budgetInitial > 0
          ? `${Math.round((budgetSpent / budgetInitial) * 100)}% terpakai`
          : "Belum ada modal awal",
    },
    {
      label: "Jumlah Order Selesai",
      value: completedOrders.length,
      format: "integer",
      note: "Masuk ke laporan keuangan",
    },
    {
      label: "Jumlah Order Pending",
      value: pendingOrderCount,
      format: "integer",
      note: "Belum masuk omzet final",
    },
    {
      label: "Jumlah Order Batal",
      value: cancelledOrderCount,
      format: "integer",
      note: "Stok otomatis dikembalikan",
    },
    {
      label: "Total Jenis Bahan Stok",
      value: allInventory.length,
      format: "integer",
      note: `${allBatches.filter((b) => b.remainingQty > 0).length} kloter FIFO aktif`,
    },
  ];

  // Sheet 1: Daftar Order (ONLY status === "done" -> displayed as "Selesai")
  const daftarOrderRows: SheetCellValue[][] = completedOrders.map((order) => {
    const { year, monthLabel } = parseIsoYearMonth(order.orderDate);
    const usages = usagesByOrder.get(order.id) ?? [];
    const materialsCogs = usages.reduce(
      (sum, u) => sum + Math.round(u.qtyUsed * u.unitPriceSnapshot),
      0,
    );
    const miscItems = normalizeMiscCostForRead(
      order.miscCostItems,
      order.miscCost,
    );
    const breakdownParts: string[] = [];
    for (const u of usages) {
      const unitShort =
        INVENTORY_UNIT_SHORT[u.unit as InventoryUnit] ?? u.unit;
      const dateTag = u.batchDateSnapshot
        ? ` (${formatShortIndoDate(u.batchDateSnapshot)})`
        : " (est.)";
      breakdownParts.push(
        `${u.materialName} ${formatQty(u.qtyUsed)} ${unitShort} @${formatIDR(u.unitPriceSnapshot)}${dateTag}`,
      );
    }
    for (const mItem of miscItems) {
      breakdownParts.push(`${mItem.label}: ${formatIDR(mItem.amount)}`);
    }

    const totalOrderHpp = order.estimatedCogs;
    const netProfit = order.sellingPrice - totalOrderHpp;

    const pickupDisplay = order.pickupDate
      ? order.pickupTime
        ? `${order.pickupDate} ${order.pickupTime}`
        : order.pickupDate
      : "-";
    const eventDisplay = order.eventTag?.trim() ? order.eventTag.trim() : "-";
    const dpAmount = order.dpAmount ?? 0;
    const resolvedPayment = resolvePaymentStatus({
      status: order.status,
      paymentStatus: order.paymentStatus,
      dpAmount,
      totalAmount: order.sellingPrice,
    });
    const remainingBalance = getRemainingBalance({
      status: order.status,
      paymentStatus: order.paymentStatus,
      dpAmount,
      totalAmount: order.sellingPrice,
    });

    return [
      order.id,
      sanitizeSheetCell(order.orderDate),
      year,
      sanitizeSheetCell(monthLabel),
      sanitizeSheetCell(order.customerName),
      sanitizeSheetCell(order.bouquetName),
      sanitizeSheetCell("Selesai"),
      order.sellingPrice,
      materialsCogs,
      order.miscCost,
      totalOrderHpp,
      netProfit,
      sanitizeSheetCell(breakdownParts.join("; ")),
      sanitizeSheetCell(order.notes ?? ""),
      sanitizeSheetCell(pickupDisplay),
      sanitizeSheetCell(eventDisplay),
      dpAmount,
      sanitizeSheetCell(PAYMENT_STATUS_LABELS[resolvedPayment]),
      remainingBalance,
    ];
  });

  // Sheet 2: Belanja & Struk
  const belanjaRows: SheetCellValue[][] = allReceipts.map((receipt) => {
    const { year, monthLabel } = parseIsoYearMonth(receipt.purchaseDate);
    const rItems = itemsByReceipt.get(receipt.id) ?? [];
    const itemSummary = rItems
      .map((it) => {
        const qtyPart = it.qty && it.qty > 0 ? ` (${it.qty}x)` : "";
        const tag = it.category === "fee" ? " [Biaya]" : "";
        return `${it.name}${qtyPart}: ${formatIDR(it.totalPrice)}${tag}`;
      })
      .join("; ");

    return [
      receipt.id,
      sanitizeSheetCell(receipt.purchaseDate),
      year,
      sanitizeSheetCell(monthLabel),
      sanitizeSheetCell(receipt.storeName),
      sanitizeSheetCell(receipt.fundingSource),
      sanitizeSheetCell(receipt.paymentMethod),
      receipt.discountAmount,
      receipt.totalAmount,
      sanitizeSheetCell(itemSummary),
      sanitizeSheetCell(receipt.notes ?? ""),
    ];
  });

  // Sheet 3: Stok Bahan (sorted by oldest active batch ASC, empty at bottom, then name ASC)
  const enrichedInventory = allInventory.map((inv) => {
    const batches = batchesByItem.get(inv.id) ?? [];
    const oldestActive = getOldestActiveBatch(batches);
    const activeBatchCount = batches.filter((b) => b.remainingQty > 0).length;
    return {
      inv,
      oldestDate: oldestActive?.purchasedDate ?? null,
      activeBatchCount,
    };
  });

  enrichedInventory.sort((a, b) => {
    const aHas = a.inv.stockQty > 0 ? 0 : 1;
    const bHas = b.inv.stockQty > 0 ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    const aDate = a.oldestDate ?? "9999-99-99";
    const bDate = b.oldestDate ?? "9999-99-99";
    const dateCmp = aDate.localeCompare(bDate);
    if (dateCmp !== 0) return dateCmp;
    return a.inv.name.localeCompare(b.inv.name, "id");
  });

  const stokRows: SheetCellValue[][] = enrichedInventory.map(
    ({ inv, oldestDate, activeBatchCount }) => {
      const statusLabel =
        inv.stockQty <= 0
          ? "Habis"
          : inv.stockQty <= inv.minStock
            ? "Menipis"
            : "Aman";
      const categoryLabel =
        categoryLabelBySlug.get(inv.category) ??
        formatCategoryFallbackLabel(inv.category);

      return [
        sanitizeSheetCell(inv.name),
        sanitizeSheetCell(categoryLabel),
        roundQty(inv.stockQty),
        sanitizeSheetCell(inv.unit),
        sanitizeSheetCell(statusLabel),
        inv.unitPrice,
        sanitizeSheetCell(oldestDate ?? "-"),
        activeBatchCount,
      ];
    },
  );

  // Sheet 4: Kloter FIFO
  const kloterRows: SheetCellValue[][] = allBatches.map((batch) => {
    const { year, monthLabel } = parseIsoYearMonth(batch.purchasedDate);
    const materialName =
      inventoryNameById.get(batch.inventoryItemId) ??
      `Bahan #${batch.inventoryItemId}`;
    return [
      sanitizeSheetCell(materialName),
      sanitizeSheetCell(batch.purchasedDate),
      year,
      sanitizeSheetCell(monthLabel),
      sanitizeSheetCell(BATCH_SOURCE_LABELS[batch.source] ?? batch.source),
      roundQty(batch.initialQty),
      roundQty(batch.remainingQty),
      batch.unitPrice,
      batch.totalCost,
      batch.receiptId ?? "",
    ];
  });

  // Sheet 5: Resep Buket
  const resepRows: SheetCellValue[][] = liveRecipes.map((recipe) => {
    const composition = recipe.items
      .map(
        (it) =>
          `${it.name} (${formatQty(it.qtyUsed)} ${INVENTORY_UNIT_SHORT[it.unit]})`,
      )
      .join("; ");
    const miscSummary = recipe.miscCostItems
      .map((mItem) => `${mItem.label}: ${formatIDR(mItem.amount)}`)
      .join("; ");

    return [
      sanitizeSheetCell(recipe.name),
      recipe.estimatedCogs,
      sanitizeSheetCell(composition),
      sanitizeSheetCell(miscSummary),
    ];
  });

  // Sheet 6 (7th managed tab): Bahan Rusak
  const bahanRusakRows: SheetCellValue[][] = allWasteLogs.map((waste) => {
    const wasteDateIso = toWibIsoDate(waste.createdAt);
    const { year, monthLabel } = parseIsoYearMonth(wasteDateIso);
    const fifoLoss = Number.isFinite(waste.fifoCost)
      ? Math.max(0, Math.round(waste.fifoCost))
      : 0;

    return [
      waste.id,
      sanitizeSheetCell(wasteDateIso),
      year,
      sanitizeSheetCell(monthLabel),
      sanitizeSheetCell(waste.itemName),
      roundQty(waste.qty),
      sanitizeSheetCell(waste.unit),
      fifoLoss,
      sanitizeSheetCell(waste.notes ?? ""),
    ];
  });

  return {
    secret: process.env.GOOGLE_SHEETS_SYNC_SECRET?.trim() ?? "",
    syncedAtMs: now.getTime(),
    reason,
    summary: {
      syncedAtWib,
      kpis,
      monthlyRows,
    },
    sheets: [
      {
        name: "Daftar Order",
        headers: [
          "ID",
          "Tanggal",
          "Tahun",
          "Bulan",
          "Pemesan",
          "Produk",
          "Status",
          "Harga Jual",
          "HPP Bahan (FIFO)",
          "Biaya Pendukung",
          "Total HPP",
          "Laba Bersih",
          "Rincian Bahan & Biaya",
          "Catatan",
          "Tanggal Ambil",
          "Event",
          "DP",
          "Status Bayar",
          "Sisa Tagihan",
        ],
        rows: daftarOrderRows,
        formats: {
          "1": "integer",
          "3": "year",
          "7": "center",
          "8": "currency",
          "9": "currency",
          "10": "currency",
          "11": "currency",
          "12": "currency",
          "13": "wrap",
          "14": "wrap",
          "15": "center",
          "16": "center",
          "17": "currency",
          "18": "center",
          "19": "currency",
        },
      },
      {
        name: "Belanja & Struk",
        headers: [
          "ID Struk",
          "Tanggal Beli",
          "Tahun",
          "Bulan",
          "Toko",
          "Sumber Dana",
          "Metode Bayar",
          "Diskon",
          "Total Struk",
          "Daftar Item",
          "Catatan",
        ],
        rows: belanjaRows,
        formats: {
          "1": "integer",
          "3": "year",
          "7": "center",
          "8": "currency",
          "9": "currency",
          "10": "wrap",
          "11": "wrap",
        },
      },
      {
        name: "Stok Bahan",
        headers: [
          "Nama Bahan",
          "Kategori",
          "Sisa Stok",
          "Satuan",
          "Status",
          "Harga/Satuan (FIFO)",
          "Kloter Tertua",
          "Jumlah Kloter",
        ],
        rows: stokRows,
        formats: {
          "3": "number",
          "4": "center",
          "5": "center",
          "6": "currency",
          "7": "center",
          "8": "integer",
        },
      },
      {
        name: "Kloter FIFO",
        headers: [
          "Nama Bahan",
          "Tanggal Beli",
          "Tahun",
          "Bulan",
          "Sumber",
          "Qty Awal",
          "Sisa Qty",
          "Harga Satuan",
          "Total Biaya",
          "ID Struk",
        ],
        rows: kloterRows,
        formats: {
          "3": "year",
          "5": "center",
          "6": "number",
          "7": "number",
          "8": "currency",
          "9": "currency",
          "10": "integer",
        },
      },
      {
        name: "Resep Buket",
        headers: [
          "Produk / Resep",
          "Estimasi HPP Live",
          "Komposisi Bahan",
          "Biaya Pendukung Default",
        ],
        rows: resepRows,
        formats: {
          "2": "currency",
          "3": "wrap",
          "4": "wrap",
        },
      },
      {
        name: "Bahan Rusak",
        headers: [
          "ID",
          "Tanggal",
          "Tahun",
          "Bulan",
          "Nama Bahan",
          "Qty Rusak",
          "Satuan",
          "Kerugian FIFO",
          "Catatan",
        ],
        rows: bahanRusakRows,
        formats: {
          "1": "integer",
          "3": "year",
          "6": "number",
          "7": "center",
          "8": "currency",
          "9": "wrap",
        },
      },
    ],
  };
}

export type SheetsSyncResult = {
  ok: boolean;
  syncedAtWib?: string;
  error?: string;
};

export async function syncToGoogleSheetsNow(
  reason: string,
): Promise<SheetsSyncResult> {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
  const secret = process.env.GOOGLE_SHEETS_SYNC_SECRET?.trim();

  if (!webhookUrl || !secret) {
    return {
      ok: false,
      error: "Integrasi Google Sheets belum dikonfigurasi di server.",
    };
  }

  try {
    const payload = await buildSheetsSyncPayload(reason);
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      console.warn("[sheets-sync] webhook HTTP error", {
        reason,
        httpStatus: res.status,
      });
      return {
        ok: false,
        error: `Google Sheets menolak permintaan (HTTP ${res.status}).`,
      };
    }

    const parsed = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;

    if (parsed && parsed.ok === false) {
      console.warn("[sheets-sync] webhook returned ok=false", {
        reason,
        hasMessage: Boolean(parsed.error),
      });
      return {
        ok: false,
        error: "Google Sheets gagal memproses data sinkronisasi.",
      };
    }

    return {
      ok: true,
      syncedAtWib: payload.summary.syncedAtWib,
    };
  } catch (err) {
    const errName = err instanceof Error ? err.name : "UnknownError";
    console.warn("[sheets-sync] sync failed", { reason, errName });
    return {
      ok: false,
      error:
        errName === "TimeoutError" || errName === "AbortError"
          ? "Koneksi ke Google Sheets melebihi batas waktu. Coba lagi."
          : "Gagal terhubung ke Google Sheets saat ini.",
    };
  }
}

export function scheduleSheetsSync(reason: string): void {
  if (!isSheetsSyncConfigured()) {
    return;
  }

  try {
    after(async () => {
      try {
        await syncToGoogleSheetsNow(reason);
      } catch (err) {
        console.warn("[sheets-sync] background sync exception", {
          reason,
          errName: err instanceof Error ? err.name : "UnknownError",
        });
      }
    });
  } catch {
    // Ignore cleanly if called outside a Next.js request context
  }
}
