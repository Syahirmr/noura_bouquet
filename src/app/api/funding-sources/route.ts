import { desc, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { fundingSources } from "@/db/schema";
import { getOrSeedFundingSources } from "@/lib/funding-sources";

const createFundingSourceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama sumber dana wajib diisi.")
    .max(40, "Nama sumber dana maksimal 40 karakter."),
  defaultPaymentMethod: z.enum(["Transfer", "Cash"]).default("Transfer"),
});

export async function GET() {
  try {
    const items = await getOrSeedFundingSources();
    return NextResponse.json({ fundingSources: items });
  } catch (err) {
    console.error("GET /api/funding-sources failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar sumber dana." },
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

  const parsed = createFundingSourceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data sumber dana tidak valid.",
      },
      { status: 400 },
    );
  }

  const trimmedName = parsed.data.name;
  const normalizedName = trimmedName.toLowerCase();

  try {
    await getOrSeedFundingSources();
    const db = getDb();

    const [duplicate] = await db
      .select({ id: fundingSources.id })
      .from(fundingSources)
      .where(sql`lower(btrim(${fundingSources.name})) = ${normalizedName}`)
      .limit(1);

    if (duplicate) {
      return NextResponse.json(
        { error: `Sumber dana "${trimmedName}" sudah ada.` },
        { status: 409 },
      );
    }

    const [lastRow] = await db
      .select({ sortOrder: fundingSources.sortOrder })
      .from(fundingSources)
      .orderBy(desc(fundingSources.sortOrder), desc(fundingSources.id))
      .limit(1);

    const nextSortOrder = (lastRow?.sortOrder ?? 0) + 1;

    const [created] = await db
      .insert(fundingSources)
      .values({
        name: trimmedName,
        defaultPaymentMethod: parsed.data.defaultPaymentMethod,
        sortOrder: nextSortOrder,
      })
      .returning();

    revalidatePath("/");
    revalidatePath("/expenses");

    return NextResponse.json(
      {
        fundingSource: {
          id: created.id,
          name: created.name,
          defaultPaymentMethod: created.defaultPaymentMethod,
          sortOrder: created.sortOrder,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("POST /api/funding-sources failed:", err);
    return NextResponse.json(
      { error: "Gagal menambah sumber dana." },
      { status: 500 },
    );
  }
}
