import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { fundingSources } from "@/db/schema";

export type FundingSourceDTO = {
  id: number;
  name: string;
  defaultPaymentMethod: "Transfer" | "Cash";
  sortOrder: number;
};

export const DEFAULT_FUNDING_SOURCES: {
  name: string;
  defaultPaymentMethod: "Transfer" | "Cash";
  sortOrder: number;
}[] = [
  { name: "Jago Bebe", defaultPaymentMethod: "Transfer", sortOrder: 1 },
  { name: "Cash", defaultPaymentMethod: "Cash", sortOrder: 2 },
  { name: "Tabungan", defaultPaymentMethod: "Transfer", sortOrder: 3 },
  { name: "Dana Mpit", defaultPaymentMethod: "Transfer", sortOrder: 4 },
];

export async function getOrSeedFundingSources(): Promise<FundingSourceDTO[]> {
  const db = getDb();

  // Fast-path read: zero writes on normal page loads once seeded
  const existing = await db
    .select()
    .from(fundingSources)
    .orderBy(asc(fundingSources.sortOrder), asc(fundingSources.id));

  if (existing.length > 0) {
    return existing.map((row) => ({
      id: row.id,
      name: row.name,
      defaultPaymentMethod: row.defaultPaymentMethod,
      sortOrder: row.sortOrder,
    }));
  }

  // Atomic race-condition-proof seed guarded by funding_sources_lower_name_idx
  await db
    .insert(fundingSources)
    .values(DEFAULT_FUNDING_SOURCES)
    .onConflictDoNothing();

  const seeded = await db
    .select()
    .from(fundingSources)
    .orderBy(asc(fundingSources.sortOrder), asc(fundingSources.id));

  return seeded.map((row) => ({
    id: row.id,
    name: row.name,
    defaultPaymentMethod: row.defaultPaymentMethod,
    sortOrder: row.sortOrder,
  }));
}
