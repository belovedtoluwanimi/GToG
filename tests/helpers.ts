import { afterAll, beforeEach } from "vitest";
import { sql } from "drizzle-orm";
import { createDatabase } from "@/lib/db";
import { registerUser, activateOrganizer } from "@/lib/services/users";
import { payoutAccounts } from "@/lib/db/schema";
import { addTicketType, createEvent, publishEvent } from "@/lib/services/events";

const url = process.env.TEST_DATABASE_URL ?? "postgres://grove:grove@localhost:5432/grove_test";
export const { db, client } = createDatabase(url);

export function setupCleanDatabase() {
  beforeEach(async () => {
    await db.execute(
      sql`truncate table tickets, order_items, orders, ticket_types, events, images, payout_accounts, oauth_accounts, auth_tokens, sessions, rate_limit_hits, users restart identity cascade`,
    );
  });
  afterAll(async () => {
    await client.end();
  });
}

let n = 0;
export async function makeUser(name = "Ada Buyer") {
  n++;
  return registerUser(db, { name, email: `user${n}-${Date.now()}@example.com`, password: "password123" });
}

export async function makeOrganizer(name = "Org One") {
  const user = await makeUser(name);
  await activateOrganizer(db, user.id, `${name} Presents`);
  await db.insert(payoutAccounts).values({
    userId: user.id,
    bankName: "Test Bank",
    bankCode: "058",
    accountNumber: "0123456789",
    accountName: `${name} Holder`,
    subaccountCode: `ACCT_${user.id.slice(0, 8)}`,
    verifiedAt: new Date(),
  });
  return user;
}

function local(offsetDays: number, hour = 18) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return `${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}

export const baseEventInput = () => ({
  title: "Rooftop Sessions",
  summary: "An evening of live music",
  description: "Details",
  category: "Music",
  format: "in_person",
  venueName: "The Roof",
  address: "1 Marina",
  city: "Lagos",
  country: "Nigeria",
  startsAt: local(10, 18),
  endsAt: local(10, 23),
  timezone: "Africa/Lagos",
  currency: "NGN",
});

export async function makePublishedEvent(
  organizerId: string,
  tickets: { name: string; price: number; quantity: number; maxPerOrder?: number }[],
) {
  const event = await createEvent(db, organizerId, baseEventInput());
  const types = [];
  for (const t of tickets) {
    types.push(await addTicketType(db, organizerId, event.id, { description: "", maxPerOrder: 10, hidden: false, ...t }));
  }
  await publishEvent(db, organizerId, event.id);
  return { event, types };
}

