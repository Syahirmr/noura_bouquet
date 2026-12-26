import { asc, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  budgets,
  receiptItems,
  receipts,
  type ReceiptItem,
} from "@/db/schema";
import { syncPurchasedMaterialsToInventory } from "@/lib/inventory";
import { scheduleSheetsSync } from "@/lib/sheets-sync";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const receiptItemInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama item wajib diisi.")
    .max(100, "Nama item maksimal 100 karakter."),
  category: z.enum(["material", "fee"]),
  totalPrice: z
    .number()
    .int("Harga item harus bilangan bulat.")
    .min(0, "Harga item tidak boleh negatif.")
    .max(500_000_000, "Harga item terlalu besar."),
  qty: z
    .number()
    .int("Jumlah qty harus bilangan bulat.")
    .min(1, "Jumlah qty minimal 1.")
    .max(1_000_000, "Jumlah qty terlalu besar.")
    .nullable(),
  inventoryItemId: z.number().int().positive().nullable().optional(),
});

const createReceiptSchema = z.object({
  purchaseDate: z
    .string()
    .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD."),
  storeName: z
    .string()
    .trim()
    .min(1, "Nama toko wajib diisi.")
    .max(80, "Nama toko maksimal 80 karakter."),
  paymentMethod: z.enum(["Transfer", "Cash"]),
  fundingSource: z
    .string()
    .trim()
    .min(1, "Sumber dana wajib diisi.")
    .max(60, "Sumber dana maksimal 60 karakter."),
  discountAmount: z
    .number()
    .int("Diskon harus bilangan bulat.")
    .min(0, "Diskon tidak boleh negatif.")
    .max(500_000_000, "Diskon terlalu besar.")
    .default(0),
  notes: z
    .string()
    .trim()
    .max(200, "Catatan maksimal 200 karakter.")
    .nullable()
    .optional(),
  items: z
    .array(receiptItemInputSchema)
    .min(1, "Minimal 1 item belanja diperlukan.")
    .max(50, "Maksimal 50 item per struk."),
});

export async function GET() {
  try {
    const db = getDb();
    const [allReceipts, allItems] = await Promise.all([
      db
        .select()
        .from(receipts)
        .orderBy(desc(receipts.purchaseDate), desc(receipts.id)),
      db.select().from(receiptItems).orderBy(asc(receiptItems.id)),
    ]);

    const itemsByReceipt = new Map<number, ReceiptItem[]>();
    for (const item of allItems) {
      const list = itemsByReceipt.get(item.receiptId);
      if (list) {
        list.push(item);
      } else {
        itemsByReceipt.set(item.receiptId, [item]);
      }
    }

    const data = allReceipts.map((r) => ({
      ...r,
      items: itemsByReceipt.get(r.id) ?? [],
    }));

    return NextResponse.json({ receipts: data });
  } catch (err) {
    console.error("GET /api/receipts failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar belanja." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = createReceiptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data struk belanja tidak valid.",
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const itemsSubtotal = input.items.reduce(
    (sum, item) => sum + item.totalPrice,
    0,
  );
  const totalAmount = Math.max(0, itemsSubtotal - input.discountAmount);
  const normalizedNotes =
    input.notes && input.notes.length > 0 ? input.notes : null;

  const db = getDb();

  let activeBudgetId: number | null = null;
  try {
    const [active] = await db
      .select({ id: budgets.id })
      .from(budgets)
      .where(eq(budgets.isActive, true))
      .orderBy(desc(budgets.id))
      .limit(1);

    if (active) {
      activeBudgetId = active.id;
    } else {
      const [latest] = await db
        .select({ id: budgets.id })
        .from(budgets)
        .orderBy(desc(budgets.id))
        .limit(1);
      activeBudgetId = latest?.id ?? null;
    }
  } catch (err) {
    console.error("POST /api/receipts budget lookup failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat budget aktif." },
      { status: 500 },
    );
  }

  if (activeBudgetId === null) {
    return NextResponse.json(
      { error: "Belum ada budget aktif untuk mencatat belanja." },
      { status: 404 },
    );
  }

  // Stateless neon-http sequential writes with rollback cleanup on item insert error
  let insertedReceiptId: number | null = null;
  try {
    const [createdReceipt] = await db
      .insert(receipts)
      .values({
        budgetId: activeBudgetId,
        purchaseDate: input.purchaseDate,
        storeName: input.storeName,
        paymentMethod: input.paymentMethod,
        fundingSource: input.fundingSource,
        discountAmount: input.discountAmount,
        totalAmount,
        notes: normalizedNotes,
      })
      .returning();

    insertedReceiptId = createdReceipt.id;

    const insertedItems = await db
      .insert(receiptItems)
      .values(
        input.items.map((item) => ({
          receiptId: createdReceipt.id,
          name: item.name,
          category: item.category,
          totalPrice: item.totalPrice,
          qty: item.qty,
          unitPrice:
            item.qty && item.qty > 0
              ? Math.round(item.totalPrice / item.qty)
              : null,
        })),
      )
      .returning();

    // Sync purchased materials into inventory_items + inventory_batches (best-effort sequential sync)
    try {
      await syncPurchasedMaterialsToInventory(input.items, {
        receiptId: createdReceipt.id,
        purchaseDate: input.purchaseDate,
      });
    } catch (syncErr) {
      console.error("POST /api/receipts inventory sync warning:", syncErr);
    }

    revalidatePath("/");
    revalidatePath("/expenses");
    revalidatePath("/materials");
    revalidatePath("/orders");

    scheduleSheetsSync("receipt_created");

    return NextResponse.json(
      {
        receipt: {
          ...createdReceipt,
          items: insertedItems,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("POST /api/receipts failed:", err);
    if (insertedReceiptId !== null) {
      try {
        await db.delete(receipts).where(eq(receipts.id, insertedReceiptId));
      } catch (cleanupErr) {
        console.error("POST /api/receipts cleanup failed:", cleanupErr);
      }
    }
    return NextResponse.json(
      { error: "Gagal menyimpan struk belanja." },
      { status: 500 },
    );
  }
}
