/**
 * Applies pending SQL migrations from ./drizzle.
 * Skips (with a warning) when DATABASE_URL is not set so preview builds without a DB still succeed.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.warn("[migrate] DATABASE_URL is not set; skipping migrations.");
    return;
  }
  // Prefer a direct (non-pooled) connection for DDL when provided.
  const client = postgres(process.env.DATABASE_URL_UNPOOLED || url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log("[migrate] database is up to date.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("[migrate] failed:", err);
  process.exit(1);
});
