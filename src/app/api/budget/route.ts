import { desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { budgets } from "@/db/schema";

const MAX_BUDGET_AMOUNT = 500_000_000;

const budgetPatchSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("topup"),
    amount: z
      .number()
      .int("Nominal harus bilangan bulat.")
      .min(1, "Nominal tambahan minimal Rp1.")
      .max(100_000_000, "Nominal tambahan maksimal Rp100.000.000."),
  }),
  z.object({
    mode: z.literal("set"),
    name: z
      .string()
      .trim()
      .min(1, "Nama modal wajib diisi.")
      .max(50, "Nama modal maksimal 50 karakter."),
    initialAmount: z
      .number()
      .int("Total modal harus bilangan bulat.")
      .min(0, "Total modal tidak boleh negatif.")
      .max(MAX_BUDGET_AMOUNT, "Total modal maksimal Rp500.000.000."),
  }),
]);

export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = budgetPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data modal tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [active] = await db
      .select()
      .from(budgets)
      .where(eq(budgets.isActive, true))
      .orderBy(desc(budgets.id))
      .limit(1);

    const target =
      active ??
      (
        await db
          .select()
          .from(budgets)
          .orderBy(desc(budgets.id))
          .limit(1)
      )[0] ??
      null;

    if (!target) {
      return NextResponse.json(
        { error: "Budget aktif tidak ditemukan." },
        { status: 404 },
      );
    }

    if (parsed.data.mode === "topup") {
      if (target.initialAmount + parsed.data.amount > MAX_BUDGET_AMOUNT) {
        return NextResponse.json(
          { error: "Total modal melebihi batas maksimal Rp500.000.000." },
          { status: 400 },
        );
      }

      const [updated] = await db
        .update(budgets)
        .set({
          initialAmount: sql`${budgets.initialAmount} + ${parsed.data.amount}`,
        })
        .where(eq(budgets.id, target.id))
        .returning();

      revalidatePath("/");
      return NextResponse.json({ budget: updated });
    }

    const [updated] = await db
      .update(budgets)
      .set({
        name: parsed.data.name,
        initialAmount: parsed.data.initialAmount,
      })
      .where(eq(budgets.id, target.id))
      .returning();

    revalidatePath("/");
    return NextResponse.json({ budget: updated });
  } catch (err) {
    console.error("PATCH /api/budget failed:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui modal." },
      { status: 500 },
    );
  }
}
