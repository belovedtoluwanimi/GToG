import "server-only";
import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import type { Database, DbOrTx, Transaction } from "../db";
import { events, orderItems, orders, payoutAccounts, ticketTypes, tickets, users, type Order } from "../db/schema";
import { generateOrderReference, generateTicketCode } from "../auth/tokens";
import { appUrl, MAX_TICKETS_PER_ORDER, ORDER_HOLD_MINUTES, paymentsEnabled, paystackFeeBearer, platformFeeFor } from "../config";
import { NotFoundError, UserError } from "../errors";
import {
  initializeTransaction,
  refundTransaction,
  verifyTransaction,
  type VerifiedTransaction,
} from "../paystack";

export type OrderLine = { ticketTypeId: string; quantity: number };

class SoldOutDuringFulfillment extends Error {}

/** Returns an order's reserved inventory to the pool and moves it to a terminal status. Caller must hold the row lock. */
async function releaseLocked(tx: DbOrTx, order: Order, status: "failed" | "expired", reason?: string) {
  if (order.holdsInventory) {
    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    for (const item of items) {
      await tx
        .update(ticketTypes)
        .set({ allocated: sql`greatest(${ticketTypes.allocated} - ${item.quantity}, 0)` })
        .where(eq(ticketTypes.id, item.ticketTypeId));
    }
  }
  await tx
    .update(orders)
    .set({ status, holdsInventory: false, failureReason: reason ?? null, updatedAt: new Date() })
    .where(eq(orders.id, order.id));
}

/** Expires pending orders whose hold window has lapsed, releasing inventory. */
export async function releaseExpiredOrders(db: DbOrTx, eventId?: string) {
  await db.transaction(async (tx) => {
    const expired = await tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.status, "pending"),
          lt(orders.expiresAt, new Date()),
          eventId ? eq(orders.eventId, eventId) : undefined,
        ),
      )
      .orderBy(asc(orders.expiresAt))
      .limit(200)
      .for("update", { skipLocked: true });
    for (const order of expired) await releaseLocked(tx, order, "expired", "Reservation expired before payment");
  });
}

async function lockOrder(tx: Transaction, where: { id?: string; reference?: string }) {
  const [order] = await tx
    .select()
    .from(orders)
    .where(where.id ? eq(orders.id, where.id) : eq(orders.reference, where.reference!))
    .for("update")
    .limit(1);
  return order ?? null;
}

/**
 * Marks a locked order paid and issues tickets. Idempotent: a paid order is left untouched.
 * If the order's reservation already lapsed, inventory is re-acquired; when that is no longer
 * possible the order moves to `refund_required` and no tickets are issued.
 */
async function fulfillLocked(tx: Transaction, order: Order): Promise<{ status: Order["status"]; newlyPaid: boolean }> {
  if (order.status === "paid" || order.status === "refund_required" || order.status === "refunded") {
    return { status: order.status, newlyPaid: false };
  }
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.ticketTypeId));

  if (!order.holdsInventory) {
    try {
      await tx.transaction(async (sp) => {
        for (const item of items) {
          const ok = await sp
            .update(ticketTypes)
            .set({ allocated: sql`${ticketTypes.allocated} + ${item.quantity}` })
            .where(and(eq(ticketTypes.id, item.ticketTypeId), sql`${ticketTypes.allocated} + ${item.quantity} <= ${ticketTypes.quantity}`))
            .returning({ id: ticketTypes.id });
          if (ok.length === 0) throw new SoldOutDuringFulfillment();
        }
      });
    } catch (err) {
      if (!(err instanceof SoldOutDuringFulfillment)) throw err;
      await tx
        .update(orders)
        .set({
          status: "refund_required",
          failureReason: "Payment arrived after the reservation expired and the tickets had sold out.",
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));
      return { status: "refund_required", newlyPaid: false };
    }
  }

  await tx
    .update(orders)
    .set({ status: "paid", paidAt: new Date(), holdsInventory: true, failureReason: null, checkoutUrl: null, updatedAt: new Date() })
    .where(eq(orders.id, order.id));

  const rows = items.flatMap((item) =>
    Array.from({ length: item.quantity }, () => ({
      orderId: order.id,
      eventId: order.eventId,
      ticketTypeId: item.ticketTypeId,
      ownerId: order.userId,
      code: generateTicketCode(),
      holderName: order.buyerName,
    })),
  );
  if (rows.length) await tx.insert(tickets).values(rows);
  return { status: "paid", newlyPaid: true };
}

function normaliseLines(lines: OrderLine[]): OrderLine[] {
  const merged = new Map<string, number>();
  for (const l of lines) {
    if (!l || typeof l.ticketTypeId !== "string" || !Number.isInteger(l.quantity) || l.quantity <= 0) continue;
    merged.set(l.ticketTypeId, (merged.get(l.ticketTypeId) ?? 0) + l.quantity);
  }
  // Sorted to acquire row locks in a consistent order across concurrent orders.
  return [...merged.entries()].map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity })).sort((a, b) => a.ticketTypeId.localeCompare(b.ticketTypeId));
}

/**
 * Creates an order and atomically reserves inventory. Free orders are fulfilled immediately.
 * Prices are always read from the database; the client only supplies ticket type ids and quantities.
 */
export async function createOrder(db: Database, userId: string, eventId: string, rawLines: OrderLine[]) {
  const lines = normaliseLines(rawLines);
  if (lines.length === 0) throw new UserError("Choose at least one ticket.");
  const totalQty = lines.reduce((a, l) => a + l.quantity, 0);
  if (totalQty > MAX_TICKETS_PER_ORDER) throw new UserError(`You can buy up to ${MAX_TICKETS_PER_ORDER} tickets per order.`);
  if (lines.some((l) => !/^[0-9a-f-]{36}$/i.test(l.ticketTypeId))) throw new UserError("That ticket is no longer available.");

  await releaseExpiredOrders(db, eventId);

  const result = await db.transaction(async (tx) => {
    // Serialise order creation per buyer so per-person limits can't be raced.
    const [buyer] = await tx.select().from(users).where(eq(users.id, userId)).for("update").limit(1);
    if (!buyer) throw new UserError("Your session has ended. Sign in again.");

    const [event] = await tx.select().from(events).where(eq(events.id, eventId)).limit(1);
    if (!event || event.status !== "published") throw new UserError("This event isn't on sale.");
    if (event.endsAt <= new Date()) throw new UserError("This event has ended.");

    // A buyer holds at most one pending order per event: starting over releases the previous hold.
    const previous = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.userId, userId), eq(orders.eventId, eventId), eq(orders.status, "pending")))
      .for("update");
    for (const p of previous) await releaseLocked(tx, p, "failed", "Replaced by a newer order");

    const types = await tx
      .select()
      .from(ticketTypes)
      .where(and(eq(ticketTypes.eventId, eventId), inArray(ticketTypes.id, lines.map((l) => l.ticketTypeId))));
    const byId = new Map(types.map((t) => [t.id, t]));

    const held = await tx
      .select({ ticketTypeId: orderItems.ticketTypeId, qty: sql<number>`sum(${orderItems.quantity})::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(orders.userId, userId), eq(orders.eventId, eventId), eq(orders.status, "paid")))
      .groupBy(orderItems.ticketTypeId);
    const heldBy = new Map(held.map((h) => [h.ticketTypeId, h.qty]));

    let total = 0;
    for (const line of lines) {
      const t = byId.get(line.ticketTypeId);
      if (!t || t.hidden) throw new UserError("One of the selected tickets is no longer available.");
      if (t.salesEndAt && t.salesEndAt <= new Date()) throw new UserError(`Sales for ${t.name} have ended.`);
      const already = heldBy.get(t.id) ?? 0;
      if (line.quantity + already > t.maxPerOrder) {
        throw new UserError(
          already > 0
            ? `${t.name} is limited to ${t.maxPerOrder} per person and you already have ${already}.`
            : `${t.name} is limited to ${t.maxPerOrder} per person.`,
        );
      }
      total += t.price * line.quantity;
    }
    let subaccountCode: string | null = null;
    if (total > 0) {
      if (!paymentsEnabled()) {
        throw new UserError("Online payments aren't available right now, so paid tickets can't be purchased. You have not been charged.");
      }
      const [payout] = await tx
        .select({ code: payoutAccounts.subaccountCode })
        .from(payoutAccounts)
        .where(eq(payoutAccounts.userId, event.organizerId))
        .limit(1);
      if (!payout?.code) {
        throw new UserError("The organizer hasn't finished setting up payouts, so paid tickets can't be sold yet. You have not been charged.");
      }
      subaccountCode = payout.code;
    }

    for (const line of lines) {
      const t = byId.get(line.ticketTypeId)!;
      const ok = await tx
        .update(ticketTypes)
        .set({ allocated: sql`${ticketTypes.allocated} + ${line.quantity}` })
        .where(and(eq(ticketTypes.id, t.id), sql`${ticketTypes.allocated} + ${line.quantity} <= ${ticketTypes.quantity}`))
        .returning({ id: ticketTypes.id });
      if (ok.length === 0) {
        const [fresh] = await tx.select().from(ticketTypes).where(eq(ticketTypes.id, t.id));
        const left = Math.max(0, fresh.quantity - fresh.allocated);
        throw new UserError(left === 0 ? `${t.name} is sold out.` : `Only ${left} ${t.name} ticket${left === 1 ? "" : "s"} left.`);
      }
    }

    const [order] = await tx
      .insert(orders)
      .values({
        userId,
        eventId,
        status: "pending",
        total,
        platformFee: platformFeeFor(total),
        subaccountCode,
        currency: event.currency,
        reference: generateOrderReference(),
        provider: total > 0 ? "paystack" : "free",
        buyerName: buyer.name,
        buyerEmail: buyer.email,
        expiresAt: new Date(Date.now() + ORDER_HOLD_MINUTES * 60_000),
      })
      .returning();
    await tx.insert(orderItems).values(
      lines.map((l) => ({ orderId: order.id, ticketTypeId: l.ticketTypeId, quantity: l.quantity, unitPrice: byId.get(l.ticketTypeId)!.price })),
    );

    if (total === 0) {
      const res = await fulfillLocked(tx, order);
      return { order: { ...order, status: res.status }, newlyPaid: res.newlyPaid };
    }
    return { order, newlyPaid: false };
  });
  return result;
}

/** Initialises a hosted Paystack checkout for a pending order. On failure the reservation is released. */
export async function startPaystackCheckout(db: Database, order: Order, initialize = initializeTransaction) {
  try {
    const res = await initialize({
      email: order.buyerEmail,
      amount: order.total,
      currency: order.currency,
      reference: order.reference,
      callbackUrl: `${appUrl()}/api/payments/paystack/callback`,
      metadata: { order_id: order.id, event_id: order.eventId },
      subaccount: order.subaccountCode ?? undefined,
      transactionCharge: order.platformFee,
      bearer: paystackFeeBearer(),
    });
    await db.update(orders).set({ checkoutUrl: res.authorization_url, updatedAt: new Date() }).where(eq(orders.id, order.id));
    return res.authorization_url;
  } catch (err) {
    console.error("[payments] initialize failed", { reference: order.reference, error: (err as Error).message });
    await db.transaction(async (tx) => {
      const locked = await lockOrder(tx, { id: order.id });
      if (locked?.status === "pending") await releaseLocked(tx, locked, "failed", "Payment could not be started");
    });
    throw new UserError("We couldn't start the payment, and you have not been charged. Please try again in a moment.");
  }
}

/**
 * A successful Grove Ticket payment whose order no longer exists: its event was deleted while the buyer was
 * still at checkout. There is nothing to fulfil, so the money goes back. Other references on the same
 * Paystack account (not "GT-…") are left alone.
 */
async function refundOrphanedPayment(reference: string, verify: (ref: string) => Promise<VerifiedTransaction>, refund: (ref: string) => Promise<void>) {
  if (!/^GT-[A-Z0-9]+-[A-F0-9]+$/.test(reference)) return;
  try {
    const txn = await verify(reference);
    if (txn.status !== "success" || txn.reference !== reference) return;
    await refund(reference);
    console.warn("[payments] refunded a payment for a deleted order", { reference });
  } catch (err) {
    console.error("[payments] payment for a deleted order could not be refunded (it may already have been); check it in Paystack", { reference, error: (err as Error).message });
  }
}

export type ConfirmResult = { order: Order; newlyPaid: boolean } | null;

/**
 * Verifies a transaction with Paystack (never trusting the client or webhook payload alone)
 * and fulfils the order exactly once. Safe to call repeatedly and concurrently.
 */
export async function confirmPaystackPayment(
  db: Database,
  reference: string,
  deps: { verify?: (ref: string) => Promise<VerifiedTransaction>; refund?: (ref: string) => Promise<void> } = {},
): Promise<ConfirmResult> {
  const verify = deps.verify ?? verifyTransaction;
  const refund = deps.refund ?? refundTransaction;
  const [existing] = await db.select().from(orders).where(eq(orders.reference, reference)).limit(1);
  if (!existing) {
    await refundOrphanedPayment(reference, verify, refund);
    return null;
  }
  if (existing.provider !== "paystack") return null;
  if (existing.status === "paid" || existing.status === "refunded" || existing.status === "refund_required") {
    return { order: existing, newlyPaid: false };
  }

  let txn: VerifiedTransaction;
  try {
    txn = await verify(reference);
  } catch (err) {
    console.error("[payments] verify failed", { reference, error: (err as Error).message });
    return { order: existing, newlyPaid: false };
  }

  if (txn.status === "success") {
    if (txn.reference !== reference || txn.amount !== existing.total || txn.currency.toUpperCase() !== existing.currency) {
      console.error("[payments] amount/currency mismatch", { reference, expected: existing.total, got: txn.amount, currency: txn.currency });
      const order = await db.transaction(async (tx) => {
        const locked = await lockOrder(tx, { reference });
        if (locked && (locked.status === "pending" || locked.status === "expired" || locked.status === "failed")) {
          await releaseLocked(tx, locked, "failed", "Payment amount did not match the order");
          await tx.update(orders).set({ status: "refund_required" }).where(eq(orders.id, locked.id));
        }
        return (await tx.select().from(orders).where(eq(orders.reference, reference)))[0];
      });
      return { order, newlyPaid: false };
    }
    const outcome = await db.transaction(async (tx) => {
      const locked = await lockOrder(tx, { reference });
      if (!locked) return null; // deleted (with its event) while we were verifying
      const res = await fulfillLocked(tx, locked);
      const [fresh] = await tx.select().from(orders).where(eq(orders.id, locked.id));
      return { order: fresh, newlyPaid: res.newlyPaid };
    });
    if (!outcome) {
      await refundOrphanedPayment(reference, async () => txn, refund);
      return null;
    }
    if (outcome.order.status === "refund_required") {
      try {
        await refund(reference);
        await db.update(orders).set({ status: "refunded", updatedAt: new Date() }).where(eq(orders.id, outcome.order.id));
        outcome.order = { ...outcome.order, status: "refunded" };
      } catch (err) {
        console.error("[payments] automatic refund failed; manual refund needed", { reference, error: (err as Error).message });
      }
    }
    return outcome;
  }

  if (txn.status === "failed" || txn.status === "reversed") {
    const order = await db.transaction(async (tx) => {
      const locked = await lockOrder(tx, { reference });
      if (locked?.status === "pending") await releaseLocked(tx, locked, "failed", txn.gateway_response || "Payment was declined");
      return (await tx.select().from(orders).where(eq(orders.reference, reference)))[0];
    });
    return { order, newlyPaid: false };
  }

  // abandoned / ongoing / pending: the buyer may still complete payment before the hold expires.
  return { order: existing, newlyPaid: false };
}

/** Cancels the buyer's own pending order. Checks the provider first so a completed payment is never discarded. */
export async function cancelOrder(db: Database, userId: string, orderId: string, deps: Parameters<typeof confirmPaystackPayment>[2] = {}) {
  const [order] = await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).limit(1);
  if (!order) throw new NotFoundError();
  if (order.status !== "pending") return order;
  if (order.provider === "paystack") {
    const res = await confirmPaystackPayment(db, order.reference, deps);
    if (res && res.order.status !== "pending") return res.order;
  }
  return db.transaction(async (tx) => {
    const locked = await lockOrder(tx, { id: orderId });
    if (locked?.status === "pending") await releaseLocked(tx, locked, "failed", "Cancelled by buyer");
    return (await tx.select().from(orders).where(eq(orders.id, orderId)))[0];
  });
}

export async function getOrderForUser(db: DbOrTx, userId: string, orderId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const [row] = await db
    .select({ order: orders, event: events })
    .from(orders)
    .innerJoin(events, eq(events.id, orders.eventId))
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1);
  if (!row) return null;
  const items = await db
    .select({ quantity: orderItems.quantity, unitPrice: orderItems.unitPrice, name: ticketTypes.name })
    .from(orderItems)
    .innerJoin(ticketTypes, eq(ticketTypes.id, orderItems.ticketTypeId))
    .where(eq(orderItems.orderId, orderId));
  const issued = await db
    .select({ id: tickets.id, code: tickets.code, typeName: ticketTypes.name })
    .from(tickets)
    .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
    .where(eq(tickets.orderId, orderId))
    .orderBy(asc(tickets.createdAt));
  return { ...row, items, tickets: issued };
}

export async function getOrderByReference(db: DbOrTx, reference: string) {
  const [order] = await db.select().from(orders).where(eq(orders.reference, reference)).limit(1);
  return order ?? null;
}
