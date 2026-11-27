import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isValidWebhookSignature } from "@/lib/paystack";
import { confirmPaystackPayment } from "@/lib/services/orders";
import { notifyOrderPaid } from "@/lib/services/notifications";

/**
 * Paystack webhook. The signature proves origin; we still re-verify the transaction via the API
 * before fulfilling, and fulfilment is idempotent so retries/duplicates are harmless.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!isValidWebhookSignature(raw, req.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  let payload: { event?: string; data?: { reference?: string } };
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const reference = payload.data?.reference;
  if (reference && (payload.event === "charge.success" || payload.event === "charge.failed")) {
    try {
      const result = await confirmPaystackPayment(getDb(), reference);
      if (result?.newlyPaid) await notifyOrderPaid(result.order.id);
    } catch (err) {
      console.error("[webhook] processing failed", { reference, err });
      // Non-2xx makes Paystack retry later.
      return NextResponse.json({ error: "Processing failed" }, { status: 500 });
    }
  }
  return NextResponse.json({ received: true });
}
