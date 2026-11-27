import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb } from "./db";
import { rateLimitHits } from "./db/schema";

/**
 * Database-backed fixed-window limiter. Works across serverless instances.
 * Returns true if the action is allowed (and records the hit).
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const db = getDb();
  const since = new Date(Date.now() - windowSeconds * 1000);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(rateLimitHits)
    .where(and(eq(rateLimitHits.key, key), gt(rateLimitHits.createdAt, since)));
  if (count >= limit) return false;
  await db.insert(rateLimitHits).values({ key });
  // Opportunistic cleanup of stale rows.
  if (Math.random() < 0.02) {
    await db.delete(rateLimitHits).where(lt(rateLimitHits.createdAt, new Date(Date.now() - 86_400_000)));
  }
  return true;
}
