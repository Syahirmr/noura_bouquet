import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { profileSettings, type ProfileSetting } from "@/db/schema";
import {
  DEFAULT_LABOR_RATE_PER_HOUR,
  DEFAULT_OVERHEAD_PERCENT,
} from "./pricing-utils";

const DEFAULT_PROFILE = {
  displayName: "Bebezaa.",
  subtitle: "Noura Bouquet · Studio",
  noteText: "Semangat ngerangkai hari ini",
  quoteText: "Pelan-pelan, setiap tangkai jadi cerita.",
  avatarData: null,
  defaultLaborRatePerHour: DEFAULT_LABOR_RATE_PER_HOUR,
  defaultOverheadPercent: DEFAULT_OVERHEAD_PERCENT,
};

function withPricingDefaults(row: ProfileSetting): ProfileSetting {
  return {
    ...row,
    defaultLaborRatePerHour:
      row.defaultLaborRatePerHour ?? DEFAULT_LABOR_RATE_PER_HOUR,
    defaultOverheadPercent:
      row.defaultOverheadPercent ?? DEFAULT_OVERHEAD_PERCENT,
  };
}

export async function getOrCreateProfile(): Promise<ProfileSetting> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(profileSettings)
    .orderBy(asc(profileSettings.id))
    .limit(1);

  if (existing) {
    return withPricingDefaults(existing);
  }

  const [created] = await db
    .insert(profileSettings)
    .values(DEFAULT_PROFILE)
    .returning();

  return withPricingDefaults(created);
}
