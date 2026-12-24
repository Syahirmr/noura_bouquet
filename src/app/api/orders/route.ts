import { desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { orders } from "@/db/schema";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const createOrderSchema = z.object({
  orderDate: z
    .string()
    .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD."),
  customerName: z
    .string()
    .trim()
    .min(1, "Nama pelanggan wajib diisi.")
    .max(80, "Nama pelanggan maksimal 80 karakter."),
  bouquetName: z
    .string()
    .trim()
    .min(1, "Nama buket wajib diisi.")
    .max(100, "Nama buket maksimal 100 karakter."),
  sellingPrice: z
    .number()
    .int("Harga jual harus bilangan bulat.")
    .min(0, "Harga jual tidak boleh negatif.")
    .max(500_000_000, "Harga jual terlalu besar."),
  estimatedCogs: z
    .number()
    .int("Estimasi HPP harus bilangan bulat.")
    .min(0, "Estimasi HPP tidak boleh negatif.")
    .max(500_000_000, "Estimasi HPP terlalu besar."),
  status: z.enum(["pending", "done", "cancelled"]).default("pending"),
  notes: z
    .string()
    .trim()
    .max(200, "Catatan maksimal 200 karakter.")
    .nullable()
    .optional(),
});

export async function GET() {
  try {
    const db = getDb();
    const list = await db
      .select()
      .from(orders)
      .orderBy(desc(orders.orderDate), desc(orders.id));

    return NextResponse.json({ orders: list });
  } catch (err) {
    console.error("GET /api/orders failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar order." },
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

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data order tidak valid.",
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const normalizedNotes =
    input.notes && input.notes.length > 0 ? input.notes : null;

  try {
    const db = getDb();
    const [created] = await db
      .insert(orders)
      .values({
        orderDate: input.orderDate,
        customerName: input.customerName,
        bouquetName: input.bouquetName,
        sellingPrice: input.sellingPrice,
        estimatedCogs: input.estimatedCogs,
        status: input.status,
        notes: normalizedNotes,
      })
      .returning();

    revalidatePath("/");
    revalidatePath("/orders");

    return NextResponse.json({ order: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/orders failed:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan order." },
      { status: 500 },
    );
  }
}
