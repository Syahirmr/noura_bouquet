import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { profileSettings } from "@/db/schema";
import { getOrCreateProfile } from "@/lib/profile";

const AVATAR_DATA_URI_REGEX =
  /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

const patchProfileSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, "Nama tidak boleh kosong.")
      .max(30, "Nama maksimal 30 karakter.")
      .optional(),
    subtitle: z
      .string()
      .trim()
      .max(45, "Subjudul maksimal 45 karakter.")
      .optional(),
    noteText: z
      .string()
      .trim()
      .max(60, "Catatan maksimal 60 karakter.")
      .nullable()
      .optional(),
    quoteText: z
      .string()
      .trim()
      .max(120, "Kutipan maksimal 120 karakter.")
      .nullable()
      .optional(),
    avatarData: z
      .string()
      .max(120000, "Ukuran foto terkompresi melebihi batas.")
      .regex(AVATAR_DATA_URI_REGEX, "Format foto harus WebP, JPEG, atau PNG.")
      .nullable()
      .optional(),
    defaultLaborRatePerHour: z
      .number()
      .int("Tarif jasa rangkai harus bilangan bulat.")
      .min(0, "Tarif jasa rangkai minimal Rp0.")
      .max(500_000, "Tarif jasa rangkai maksimal Rp500.000/jam.")
      .optional(),
    defaultOverheadPercent: z
      .number()
      .int("Persentase overhead default harus bilangan bulat.")
      .min(0, "Overhead minimal 0%.")
      .max(100, "Overhead maksimal 100%.")
      .optional(),
  })
  .refine(
    (data) =>
      data.displayName !== undefined ||
      data.subtitle !== undefined ||
      data.noteText !== undefined ||
      data.quoteText !== undefined ||
      data.avatarData !== undefined ||
      data.defaultLaborRatePerHour !== undefined ||
      data.defaultOverheadPercent !== undefined,
    { message: "Tidak ada perubahan yang dikirim." },
  );

export async function GET() {
  try {
    const profile = await getOrCreateProfile();
    return NextResponse.json({ profile });
  } catch (err) {
    console.error("GET /api/profile failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat profil." },
      { status: 500 },
    );
  }
}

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

  const parsed = patchProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data profil tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const current = await getOrCreateProfile();
    const db = getDb();
    const updates: Partial<typeof profileSettings.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.displayName !== undefined) {
      updates.displayName = parsed.data.displayName;
    }
    if (parsed.data.subtitle !== undefined) {
      updates.subtitle = parsed.data.subtitle;
    }
    if (parsed.data.noteText !== undefined) {
      updates.noteText =
        parsed.data.noteText && parsed.data.noteText.length > 0
          ? parsed.data.noteText
          : null;
    }
    if (parsed.data.quoteText !== undefined) {
      updates.quoteText =
        parsed.data.quoteText && parsed.data.quoteText.length > 0
          ? parsed.data.quoteText
          : null;
    }
    if (parsed.data.avatarData !== undefined) {
      updates.avatarData = parsed.data.avatarData;
    }
    if (parsed.data.defaultLaborRatePerHour !== undefined) {
      updates.defaultLaborRatePerHour = parsed.data.defaultLaborRatePerHour;
    }
    if (parsed.data.defaultOverheadPercent !== undefined) {
      updates.defaultOverheadPercent = parsed.data.defaultOverheadPercent;
    }

    const [updated] = await db
      .update(profileSettings)
      .set(updates)
      .where(eq(profileSettings.id, current.id))
      .returning();

    revalidatePath("/");
    revalidatePath("/orders");
    return NextResponse.json({ profile: updated });
  } catch (err) {
    console.error("PATCH /api/profile failed:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan profil." },
      { status: 500 },
    );
  }
}
