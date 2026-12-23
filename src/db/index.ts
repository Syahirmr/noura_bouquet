import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export function createDb(url: string | undefined = process.env.DATABASE_URL) {
  if (!url) {
    throw new Error("DATABASE_URL is not set in the environment.");
  }
  const sql = neon(url);
  return drizzle(sql, { schema });
}

export type DbClient = ReturnType<typeof createDb>;

let cachedDb: DbClient | null = null;

export function getDb(): DbClient {
  if (!cachedDb) {
    cachedDb = createDb();
  }
  return cachedDb;
}
