"use server";

import { redirect } from "next/navigation";
import { getDb } from "../db";
import { getCurrentUser } from "../auth/session";
import { cancelOrder, createOrder, startPaystackCheckout, type OrderLine } from "../services/orders";
import { notifyOrderPaid } from "../services/notifications";
import { rateLimit } from "../rate-limit";
import { flash } from "../flash";
import { toFormState } from "./handle";
import type { FormState } from "./state";

export async function checkoutAction(eventId: string, slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/events/${slug}`)}`);

  const lines: OrderLine[] = [];
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("qty:")) {
      const quantity = Number(value);
      if (Number.isInteger(quantity) && quantity > 0) lines.push({ ticketTypeId: key.slice(4), quantity });
    }
  }

  let destination: string;
  try {
    if (!(await rateLimit(`checkout:${user.id}`, 20, 600))) {
      return { error: "Too many checkout attempts. Please wait a few minutes." };
    }
    const db = getDb();
    const { order, newlyPaid } = await createOrder(db, user.id, eventId, lines);
    if (order.status === "paid") {
      if (newlyPaid) await notifyOrderPaid(order.id);
      destination = `/orders/${order.id}`;
    } else {
      destination = await startPaystackCheckout(db, order);
    }
  } catch (err) {
    return toFormState(err);
  }
  redirect(destination);
}

export async function cancelOrderAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const orderId = String(formData.get("orderId") ?? "");
  try {
    const order = await cancelOrder(getDb(), user.id, orderId);
    if (order.status === "paid") {
      await flash("Good news: your payment had already gone through, so your tickets are ready.");
    } else {
      await flash("Order cancelled. You have not been charged.");
    }
  } catch (err) {
    const state = toFormState(err);
    await flash(state.error ?? "Couldn't cancel the order.", "error");
  }
  redirect(`/orders/${orderId}`);
}
