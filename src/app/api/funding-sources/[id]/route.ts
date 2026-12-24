import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { fundingSources, receipts } from "@/db/schema";

const patchFundingSourceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Nama sumber dana wajib diisi.")
      .max(40, "Nama sumber dana maksimal 40 karakter.")
      .optional(),
    defaultPaymentMethod: z.enum(["Transfer", "Cash"]).optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined || data.defaultPaymentMethod !== undefined,
    { message: "Tidak ada perubahan yang dikirim." },
  );

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseSourceId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const sourceId = parseSourceId(rawId);
  if (sourceId === null) {
    return NextResponse.json(
      { error: "ID sumber dana tidak valid." },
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

  const parsed = patchFundingSourceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data perubahan tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(fundingSources)
      .where(eq(fundingSources.id, sourceId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Sumber dana tidak ditemukan." },
        { status: 404 },
      );
    }

    const nextName = parsed.data.name ?? existing.name;
    const nextNormalized = nextName.trim().toLowerCase();
    const oldNormalized = existing.name.trim().toLowerCase();

    if (parsed.data.name !== undefined) {
      const [duplicate] = await db
        .select({ id: fundingSources.id })
        .from(fundingSources)
        .where(
          and(
            ne(fundingSources.id, sourceId),
            sql`lower(btrim(${fundingSources.name})) = ${nextNormalized}`,
          ),
        )
        .limit(1);

      if (duplicate) {
        return NextResponse.json(
          { error: `Sumber dana "${nextName}" sudah ada.` },
          { status: 409 },
        );
      }
    }

    const updates: Partial<typeof fundingSources.$inferInsert> = {};
    if (parsed.data.name !== undefined) updates.name = nextName;
    if (parsed.data.defaultPaymentMethod !== undefined) {
      updates.defaultPaymentMethod = parsed.data.defaultPaymentMethod;
    }

    const [updated] = await db
      .update(fundingSources)
      .set(updates)
      .where(eq(fundingSources.id, sourceId))
      .returning();

    // Cascade label rename cleanly to historical receipts so filters stay accurate
    if (parsed.data.name !== undefined && nextName !== existing.name) {
      await db
        .update(receipts)
        .set({ fundingSource: nextName })
        .where(sql`lower(btrim(${receipts.fundingSource})) = ${oldNormalized}`);
    }

    revalidatePath("/");
    revalidatePath("/expenses");

    return NextResponse.json({
      fundingSource: {
        id: updated.id,
        name: updated.name,
        defaultPaymentMethod: updated.defaultPaymentMethod,
        sortOrder: updated.sortOrder,
      },
    });
  } catch (err) {
    console.error("PATCH /api/funding-sources/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui sumber dana." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const sourceId = parseSourceId(rawId);
  if (sourceId === null) {
    return NextResponse.json(
      { error: "ID sumber dana tidak valid." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const allSources = await db
      .select({ id: fundingSources.id })
      .from(fundingSources);

    if (allSources.length <= 1) {
      return NextResponse.json(
        { error: "Minimal harus ada 1 sumber dana aktif." },
        { status: 400 },
      );
    }

    const [deleted] = await db
      .delete(fundingSources)
      .where(eq(fundingSources.id, sourceId))
      .returning({ id: fundingSources.id });

    if (!deleted) {
      return NextResponse.json(
        { error: "Sumber dana tidak ditemukan." },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/expenses");

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/funding-sources/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus sumber dana." },
      { status: 500 },
    );
  }
}
