import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, makeOrganizer, makePublishedEvent, makeUser, setupCleanDatabase } from "./helpers";
import { createOrder, confirmPaystackPayment, releaseExpiredOrders, cancelOrder } from "@/lib/services/orders";
import { orders, ticketTypes, tickets } from "@/lib/db/schema";
import { UserError } from "@/lib/errors";
import type { VerifiedTransaction } from "@/lib/paystack";

setupCleanDatabase();

beforeAll(() => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_dummy";
});
afterAll(() => {
  delete process.env.PAYSTACK_SECRET_KEY;
});

const success = (amount: number, currency = "NGN") => async (reference: string): Promise<VerifiedTransaction> => ({
  status: "success",
  reference,
  amount,
  currency,
});

async function allocated(typeId: string) {
  const [t] = await db.select().from(ticketTypes).where(eq(ticketTypes.id, typeId));
  return t.allocated;
}
async function ticketCount(orderId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(tickets).where(eq(tickets.orderId, orderId));
  return r.n;
}

describe("free orders", () => {
  it("issues one ticket per seat immediately with unique codes", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "General", price: 0, quantity: 50 }]);
    const buyer = await makeUser();
    const { order, newlyPaid } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 3 }]);
    expect(order.status).toBe("paid");
    expect(newlyPaid).toBe(true);
    const issued = await db.select().from(tickets).where(eq(tickets.orderId, order.id));
    expect(issued).toHaveLength(3);
    expect(new Set(issued.map((t) => t.code)).size).toBe(3);
    expect(issued.every((t) => t.ownerId === buyer.id)).toBe(true);
    expect(await allocated(types[0].id)).toBe(3);
  });

  it("never trusts client prices: total is computed from the database", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "VIP", price: 5000, quantity: 5 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [
      { ticketTypeId: types[0].id, quantity: 2, price: 0 } as never,
    ]);
    expect(order.total).toBe(500_000 * 2);
    expect(order.status).toBe("pending");
  });

  it("rejects sold-out and over-limit requests without partial reservations", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [
      { name: "A", price: 0, quantity: 5 },
      { name: "B", price: 0, quantity: 1 },
    ]);
    const buyer = await makeUser();
    await expect(
      createOrder(db, buyer.id, event.id, [
        { ticketTypeId: types[0].id, quantity: 2 },
        { ticketTypeId: types[1].id, quantity: 2 },
      ]),
    ).rejects.toThrow(/limited|left|sold out/i);
    expect(await allocated(types[0].id)).toBe(0);
    expect(await allocated(types[1].id)).toBe(0);
  });

  it("enforces the per-person limit across orders", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "RSVP", price: 0, quantity: 100, maxPerOrder: 2 }]);
    const buyer = await makeUser();
    await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 2 }]);
    await expect(createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }])).rejects.toThrow(
      /per person/,
    );
  });

  it("refuses orders for draft events and hidden ticket types", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "A", price: 0, quantity: 5 }]);
    await db.execute(sql`update events set status = 'draft' where id = ${event.id}`);
    const buyer = await makeUser();
    await expect(createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }])).rejects.toThrow(
      /isn't on sale/,
    );
  });
});

describe("concurrency", () => {
  it("sells the last ticket to exactly one of many concurrent buyers", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Last seat", price: 0, quantity: 1 }]);
    const buyers = await Promise.all(Array.from({ length: 12 }, (_, i) => makeUser(`Buyer ${i}`)));
    const results = await Promise.allSettled(
      buyers.map((b) => createOrder(db, b.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }])),
    );
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed.every((f) => f.reason instanceof UserError && /sold out/.test(f.reason.message))).toBe(true);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(tickets).where(eq(tickets.eventId, event.id));
    expect(n).toBe(1);
    expect(await allocated(types[0].id)).toBe(1);
  });
});

describe("paid orders and Paystack verification", () => {
  it("issues tickets only after server-side verification succeeds", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 2 }]);
    expect(order.status).toBe("pending");
    expect(await ticketCount(order.id)).toBe(0);

    const res = await confirmPaystackPayment(db, order.reference, { verify: success(order.total) });
    expect(res?.order.status).toBe("paid");
    expect(res?.newlyPaid).toBe(true);
    expect(await ticketCount(order.id)).toBe(2);
  });

  it("is idempotent across duplicate and concurrent webhooks/callbacks", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 3 }]);
    const verify = success(order.total);
    const results = await Promise.all(
      Array.from({ length: 6 }, () => confirmPaystackPayment(db, order.reference, { verify })),
    );
    expect(results.filter((r) => r?.newlyPaid)).toHaveLength(1);
    expect(await ticketCount(order.id)).toBe(3);
    await confirmPaystackPayment(db, order.reference, { verify });
    expect(await ticketCount(order.id)).toBe(3);
    expect(await allocated(types[0].id)).toBe(3);
  });

  it("issues nothing for failed payments and releases inventory", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 2 }]);
    expect(await allocated(types[0].id)).toBe(2);
    const res = await confirmPaystackPayment(db, order.reference, {
      verify: async (reference) => ({ status: "failed", reference, amount: order.total, currency: "NGN", gateway_response: "Declined" }),
    });
    expect(res?.order.status).toBe("failed");
    expect(await ticketCount(order.id)).toBe(0);
    expect(await allocated(types[0].id)).toBe(0);
  });

  it("rejects a successful transaction whose amount does not match", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 2 }]);
    const res = await confirmPaystackPayment(db, order.reference, { verify: success(100) });
    expect(res?.order.status).toBe("refund_required");
    expect(await ticketCount(order.id)).toBe(0);
    expect(await allocated(types[0].id)).toBe(0);
  });

  it("leaves abandoned checkouts pending until the hold expires", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    const res = await confirmPaystackPayment(db, order.reference, {
      verify: async (reference) => ({ status: "abandoned", reference, amount: order.total, currency: "NGN" }),
    });
    expect(res?.order.status).toBe("pending");
    await db.update(orders).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(orders.id, order.id));
    await releaseExpiredOrders(db);
    const [after] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(after.status).toBe("expired");
    expect(await allocated(types[0].id)).toBe(0);
  });

  it("fulfils a late payment when stock remains, and refunds when it does not", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Only one", price: 2500, quantity: 1 }]);
    const late = await makeUser("Late");
    const { order } = await createOrder(db, late.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    await db.update(orders).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(orders.id, order.id));
    await releaseExpiredOrders(db);

    // Someone else buys the only seat in the meantime.
    const other = await makeUser("Other");
    const { order: o2 } = await createOrder(db, other.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    await confirmPaystackPayment(db, o2.reference, { verify: success(o2.total) });

    const refunds: string[] = [];
    const res = await confirmPaystackPayment(db, order.reference, {
      verify: success(order.total),
      refund: async (ref) => void refunds.push(ref),
    });
    expect(res?.order.status).toBe("refunded");
    expect(refunds).toEqual([order.reference]);
    expect(await ticketCount(order.id)).toBe(0);
    expect(await allocated(types[0].id)).toBe(1);
  });

  it("cancelling checks the provider first so a completed payment is kept", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    const result = await cancelOrder(db, buyer.id, order.id, { verify: success(order.total) });
    expect(result.status).toBe("paid");
    expect(await ticketCount(order.id)).toBe(1);
  });

  it("refuses paid purchases when payments are not configured", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    delete process.env.PAYSTACK_SECRET_KEY;
    try {
      await expect(createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }])).rejects.toThrow(
        /payments aren't available/,
      );
      expect(await allocated(types[0].id)).toBe(0);
    } finally {
      process.env.PAYSTACK_SECRET_KEY = "sk_test_dummy";
    }
  });
});

describe("deleting an event with unpaid orders", () => {
  it("is allowed while orders are only pending, and blocked once someone has paid", async () => {
    const { deleteEvent } = await import("@/lib/services/events");
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    const { order: paid } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    await confirmPaystackPayment(db, paid.reference, { verify: success(paid.total) });
    await expect(deleteEvent(db, org.id, event.id)).rejects.toThrow(/paid for tickets/);

    const other = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const { order: abandoned } = await createOrder(db, buyer.id, other.event.id, [{ ticketTypeId: other.types[0].id, quantity: 2 }]);
    await deleteEvent(db, org.id, other.event.id);
    expect(await db.select().from(orders).where(eq(orders.id, abandoned.id))).toHaveLength(0);
  });

  it("refunds a checkout that completes after its event was deleted", async () => {
    const { deleteEvent } = await import("@/lib/services/events");
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 2500, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    await deleteEvent(db, org.id, event.id);

    const refunds: string[] = [];
    const res = await confirmPaystackPayment(db, order.reference, { verify: success(order.total), refund: async (ref) => void refunds.push(ref) });
    expect(res).toBeNull();
    expect(refunds).toEqual([order.reference]);

    // Not ours, or not actually paid: nothing is refunded.
    await confirmPaystackPayment(db, "SOMEONE-ELSES-REF", { verify: success(100), refund: async (ref) => void refunds.push(ref) });
    await confirmPaystackPayment(db, "GT-ABC123-DEADBEEF01", {
      verify: async (reference) => ({ status: "abandoned", reference, amount: 100, currency: "NGN" }),
      refund: async (ref) => void refunds.push(ref),
    });
    expect(refunds).toEqual([order.reference]);
  });
});
