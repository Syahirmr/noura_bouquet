import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { orders } from "@/db/schema";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const patchOrderSchema = z
  .object({
    orderDate: z
      .string()
      .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD.")
      .optional(),
    customerName: z
      .string()
      .trim()
      .min(1, "Nama pelanggan wajib diisi.")
      .max(80, "Nama pelanggan maksimal 80 karakter.")
      .optional(),
    bouquetName: z
      .string()
      .trim()
      .min(1, "Nama buket wajib diisi.")
      .max(100, "Nama buket maksimal 100 karakter.")
      .optional(),
    sellingPrice: z
      .number()
      .int("Harga jual harus bilangan bulat.")
      .min(0, "Harga jual tidak boleh negatif.")
      .max(500_000_000, "Harga jual terlalu besar.")
      .optional(),
    estimatedCogs: z
      .number()
      .int("Estimasi HPP harus bilangan bulat.")
      .min(0, "Estimasi HPP tidak boleh negatif.")
      .max(500_000_000, "Estimasi HPP terlalu besar.")
      .optional(),
    status: z.enum(["pending", "done", "cancelled"]).optional(),
    notes: z
      .string()
      .trim()
      .max(200, "Catatan maksimal 200 karakter.")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.orderDate !== undefined ||
      data.customerName !== undefined ||
      data.bouquetName !== undefined ||
      data.sellingPrice !== undefined ||
      data.estimatedCogs !== undefined ||
      data.status !== undefined ||
      data.notes !== undefined,
    { message: "Tidak ada perubahan yang dikirim." },
  );

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseOrderId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const orderId = parseOrderId(rawId);
  if (orderId === null) {
    return NextResponse.json(
      { error: "ID order tidak valid." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = patchOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data perubahan tidak valid.",
      },
      { status: 400 },
    );
  }

  const updates: Partial<typeof orders.$inferInsert> = {};
  if (parsed.data.orderDate !== undefined) {
    updates.orderDate = parsed.data.orderDate;
  }
  if (parsed.data.customerName !== undefined) {
    updates.customerName = parsed.data.customerName;
  }
  if (parsed.data.bouquetName !== undefined) {
    updates.bouquetName = parsed.data.bouquetName;
  }
  if (parsed.data.sellingPrice !== undefined) {
    updates.sellingPrice = parsed.data.sellingPrice;
  }
  if (parsed.data.estimatedCogs !== undefined) {
    updates.estimatedCogs = parsed.data.estimatedCogs;
  }
  if (parsed.data.status !== undefined) {
    updates.status = parsed.data.status;
  }
  if (parsed.data.notes !== undefined) {
    updates.notes =
      parsed.data.notes && parsed.data.notes.length > 0
        ? parsed.data.notes
        : null;
  }

  try {
    const db = getDb();
    const [updated] = await db
      .update(orders)
      .set(updates)
      .where(eq(orders.id, orderId))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Order tidak ditemukan." },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/orders");

    return NextResponse.json({ order: updated });
  } catch (err) {
    console.error("PATCH /api/orders/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui order." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const orderId = parseOrderId(rawId);
  if (orderId === null) {
    return NextResponse.json(
      { error: "ID order tidak valid." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(orders)
      .where(eq(orders.id, orderId))
      .returning({ id: orders.id });

    if (!deleted) {
      return NextResponse.json(
        { error: "Order tidak ditemukan." },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/orders");

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/orders/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus order." },
      { status: 500 },
    );
  }
}
