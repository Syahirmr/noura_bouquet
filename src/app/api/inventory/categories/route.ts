import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { inventoryCategories } from "@/db/schema";
import { getOrSeedCategories, slugifyCategory } from "@/lib/inventory";

const createCategorySchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Nama kategori wajib diisi.")
    .max(32, "Nama kategori maksimal 32 karakter."),
});

export async function GET() {
  try {
    const categories = await getOrSeedCategories();
    return NextResponse.json({ categories });
  } catch (err) {
    console.error("GET /api/inventory/categories failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar kategori." },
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

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Nama kategori tidak valid.",
      },
      { status: 400 },
    );
  }

  const label = parsed.data.label;
  const slug = slugifyCategory(label);
  if (!slug) {
    return NextResponse.json(
      { error: "Nama kategori harus mengandung huruf atau angka." },
      { status: 400 },
    );
  }

  try {
    const existingList = await getOrSeedCategories();
    const db = getDb();
    const [duplicate] = await db
      .select({ id: inventoryCategories.id })
      .from(inventoryCategories)
      .where(eq(inventoryCategories.slug, slug))
      .limit(1);

    if (duplicate) {
      return NextResponse.json(
        { error: "Kategori dengan nama serupa sudah ada." },
        { status: 409 },
      );
    }

    // Place new custom categories just before "Lainnya" (sortOrder 99)
    const nonLainnyaMax = existingList
      .filter((c) => c.slug !== "lainnya")
      .reduce((max, c) => Math.max(max, c.sortOrder), 0);

    const [created] = await db
      .insert(inventoryCategories)
      .values({
        slug,
        label,
        sortOrder: Math.min(98, nonLainnyaMax + 1),
      })
      .returning();

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    return NextResponse.json({ category: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/inventory/categories failed:", err);
    return NextResponse.json(
      { error: "Gagal menambah kategori baru." },
      { status: 500 },
    );
  }
}
