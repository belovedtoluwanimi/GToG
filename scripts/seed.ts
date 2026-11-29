/**
 * Development seed: demo organizer, attendee and a handful of events.
 * Refuses to run against production unless SEED_FORCE=1.
 *   npm run db:seed
 * Accounts (password: grove-demo-1):
 *   organizer@grove.test — organizer "Lagos Live"
 *   guest@grove.test     — attendee
 */
import { eq } from "drizzle-orm";
import { createDatabase } from "../src/lib/db";
import { events, ticketTypes, users } from "../src/lib/db/schema";
import { hashPassword } from "../src/lib/auth/password";
import { uniqueSlug } from "../src/lib/slug";

if (process.env.NODE_ENV === "production" && process.env.SEED_FORCE !== "1") {
  console.error("Refusing to seed in production.");
  process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const day = 86_400_000;
const at = (days: number, hourUtc: number) => {
  const d = new Date(Date.now() + days * day);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d;
};

async function main() {
  const { db, client } = createDatabase(url!);
  const passwordHash = await hashPassword("grove-demo-1");
  async function upsertUser(email: string, name: string, organizerName: string | null) {
    const [existing] = await db.select().from(users).where(eq(users.email, email));
    if (existing) return existing;
    const [u] = await db.insert(users).values({ email, name, passwordHash, organizerName, emailVerifiedAt: new Date() }).returning();
    return u;
  }
  const org = await upsertUser("organizer@grove.test", "Tolu Adeyemi", "Lagos Live");
  await upsertUser("guest@grove.test", "Chidi Okafor", null);

  const existing = await db.select({ id: events.id }).from(events).where(eq(events.organizerId, org.id));
  if (existing.length) {
    console.log("Seed data already present.");
    await client.end();
    return;
  }

  const specs = [
    {
      title: "Rooftop Sessions: Vol. 3",
      summary: "Live afrobeats and highlife under the Lagos skyline, with a sunset DJ set to open.",
      description:
        "Three live acts, one sunset DJ set, and the best view of the lagoon in the city.\n\nDoors open at 5 PM. The first act starts at 6:30 PM. 18+ only, ID required at the door.",
      category: "Music",
      format: "in_person" as const,
      venueName: "The Deck at Landmark",
      address: "Water Corporation Drive, Oniru",
      city: "Lagos",
      country: "Nigeria",
      startsAt: at(9, 16),
      endsAt: at(9, 22),
      tickets: [
        { name: "Early bird", price: 1_000_000, quantity: 5, allocated: 0 },
        { name: "Regular", price: 1_500_000, quantity: 300, allocated: 0 },
        { name: "VIP table (per seat)", price: 5_000_000, quantity: 24, allocated: 0, maxPerOrder: 6 },
      ],
    },
    {
      title: "Design Systems in Practice",
      summary: "A hands-on workshop on building and maintaining a product design system.",
      description: "Bring a laptop. We'll audit a real product, define tokens, and ship a component library together.",
      category: "Workshop",
      format: "in_person" as const,
      venueName: "Co-Creation Hub",
      address: "294 Herbert Macaulay Way, Yaba",
      city: "Lagos",
      country: "Nigeria",
      startsAt: at(4, 9),
      endsAt: at(4, 15),
      tickets: [{ name: "Workshop seat", price: 0, quantity: 40, allocated: 0, maxPerOrder: 1 }],
    },
    {
      title: "Founders After Dark",
      summary: "An informal evening for early-stage founders and operators.",
      description: "No pitches, no panels. Good food, honest conversations, and people building in Africa.",
      category: "Business",
      format: "in_person" as const,
      venueName: "The Library, Ikoyi",
      address: "12 Bourdillon Road",
      city: "Lagos",
      country: "Nigeria",
      startsAt: at(15, 17),
      endsAt: at(15, 21),
      tickets: [{ name: "RSVP", price: 0, quantity: 120, allocated: 0, maxPerOrder: 2 }],
    },
    {
      title: "Product Analytics Masterclass",
      summary: "Live online session on metrics that actually guide product decisions.",
      description: "A 2-hour live class with Q&A. Join from your ticket when doors open, an hour before the start.",
      category: "Tech",
      format: "online" as const,
      onlineUrl: "https://meet.example.com/grove-analytics",
      startsAt: at(6, 15),
      endsAt: at(6, 17),
      tickets: [{ name: "Live access", price: 0, quantity: 500, allocated: 0, maxPerOrder: 1 }],
    },
  ];

  for (const s of specs) {
    const { tickets, ...e } = s;
    const [event] = await db
      .insert(events)
      .values({ ...e, organizerId: org.id, slug: uniqueSlug(e.title), status: "published", publishedAt: new Date(), timezone: "Africa/Lagos", currency: "NGN" })
      .returning();
    await db.insert(ticketTypes).values(
      tickets.map((t, i) => ({ eventId: event.id, name: t.name, price: t.price, quantity: t.quantity, allocated: t.allocated, maxPerOrder: t.maxPerOrder ?? 10, sortOrder: i })),
    );
  }
  console.log("Seeded demo users and events.");
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
