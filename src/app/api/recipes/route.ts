import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRecipesWithLiveCogs, upsertBouquetRecipe } from "@/lib/recipes";

const recipeItemSchema = z.object({
  inventoryItemId: z
    .number()
    .int("ID bahan tidak valid.")
    .min(1, "ID bahan tidak valid."),
  qtyUsed: z
    .number()
    .finite("Jumlah pakai tidak valid.")
    .gt(0, "Jumlah pakai harus lebih dari 0.")
    .max(100_000, "Jumlah pakai terlalu besar."),
});

const miscCostItemSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Nama biaya pendukung wajib diisi.")
    .max(60, "Nama biaya maksimal 60 karakter."),
  amount: z
    .number()
    .int("Nominal biaya harus bilangan bulat.")
    .min(0, "Nominal biaya tidak boleh negatif.")
    .max(100_000_000, "Nominal biaya terlalu besar."),
});

const createRecipeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama resep buket wajib diisi.")
    .max(80, "Nama resep maksimal 80 karakter."),
  defaultSellingPrice: z
    .number()
    .int("Harga jual default harus bilangan bulat.")
    .min(0, "Harga jual tidak boleh negatif.")
    .max(500_000_000)
    .default(0),
  miscCost: z
    .number()
    .int("Biaya pendukung harus bilangan bulat.")
    .min(0, "Biaya pendukung tidak boleh negatif.")
    .max(500_000_000)
    .default(0),
  miscCostItems: z
    .array(miscCostItemSchema)
    .max(20, "Maksimal 20 item biaya pendukung.")
    .optional(),
  laborMinutes: z
    .number()
    .int("Durasi merangkai harus bilangan bulat (menit).")
    .min(0, "Durasi merangkai minimal 0 menit.")
    .max(600, "Durasi merangkai maksimal 600 menit.")
    .optional(),
  overheadPercent: z
    .number()
    .int("Persentase overhead harus bilangan bulat.")
    .min(0, "Overhead minimal 0%.")
    .max(100, "Overhead maksimal 100%.")
    .optional(),
  targetMarginPercent: z
    .number()
    .int("Target margin harus bilangan bulat.")
    .min(5, "Target margin minimal 5%.")
    .max(85, "Target margin maksimal 85%.")
    .optional(),
  notes: z
    .string()
    .trim()
    .max(200, "Catatan maksimal 200 karakter.")
    .nullable()
    .optional(),
  items: z
    .array(recipeItemSchema)
    .min(1, "Resep minimal memiliki 1 bahan.")
    .max(50, "Maksimal 50 bahan per resep."),
});

export async function GET() {
  try {
    const recipes = await getRecipesWithLiveCogs();
    return NextResponse.json({ recipes });
  } catch (err) {
    console.error("GET /api/recipes failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar resep buket." },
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

  const parsed = createRecipeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data resep buket tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const recipe = await upsertBouquetRecipe({
      name: parsed.data.name,
      defaultSellingPrice: parsed.data.defaultSellingPrice,
      miscCost: parsed.data.miscCost,
      miscCostItems: parsed.data.miscCostItems,
      laborMinutes: parsed.data.laborMinutes,
      overheadPercent: parsed.data.overheadPercent,
      targetMarginPercent: parsed.data.targetMarginPercent,
      notes: parsed.data.notes ?? null,
      items: parsed.data.items,
    });

    revalidatePath("/orders");
    return NextResponse.json({ recipe }, { status: 201 });
  } catch (err) {
    console.error("POST /api/recipes failed:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan resep buket." },
      { status: 500 },
    );
  }
}
