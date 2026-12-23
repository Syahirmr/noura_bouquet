import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { profileSettings, type ProfileSetting } from "@/db/schema";

const DEFAULT_PROFILE = {
  displayName: "Bebezaa.",
  subtitle: "Noura Bouquet · Studio",
  noteText: "Semangat ngerangkai hari ini",
  quoteText: "Pelan-pelan, setiap tangkai jadi cerita.",
  avatarData: null,
};

export async function getOrCreateProfile(): Promise<ProfileSetting> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(profileSettings)
    .orderBy(asc(profileSettings.id))
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(profileSettings)
    .values(DEFAULT_PROFILE)
    .returning();

  return created;
}
