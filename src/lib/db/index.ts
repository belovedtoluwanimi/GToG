import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbOrTx = Database | Transaction;

export class ServiceUnavailableError extends Error {
  constructor(message = "The database is not configured.") {
    super(message);
    this.name = "ServiceUnavailableError";
  }
}

const globalForDb = globalThis as unknown as { __groveDb?: Database; __groveSql?: postgres.Sql };

export function createDatabase(url: string) {
  const client = postgres(url, {
    // Transaction-mode poolers (Supabase, Neon) do not support prepared statements.
    prepare: false,
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
  });
  return { db: drizzle(client, { schema }), client };
}

export function getDb(): Database {
  if (globalForDb.__groveDb) return globalForDb.__groveDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new ServiceUnavailableError();
  const { db, client } = createDatabase(url);
  globalForDb.__groveDb = db;
  globalForDb.__groveSql = client;
  return db;
}

/** Test hook: point the app at a specific database instance. */
export function setDb(db: Database) {
  globalForDb.__groveDb = db;
}

export { schema };
