import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { confirmPaystackPayment, getOrderByReference } from "@/lib/services/orders";
import { notifyOrderPaid } from "@/lib/services/notifications";

/**
 * Paystack redirects the buyer here after checkout. The query string is untrusted:
 * we only use the reference to look up the order and verify the transaction server-side.
 */
export async function GET(req: NextRequest) {
  const reference = req.nextUrl.searchParams.get("reference") ?? req.nextUrl.searchParams.get("trxref");
  if (!reference || reference.length > 100) return NextResponse.redirect(new URL("/tickets", req.url));
  const db = getDb();
  const result = await confirmPaystackPayment(db, reference);
  if (result?.newlyPaid) await notifyOrderPaid(result.order.id);
  const order = result?.order ?? (await getOrderByReference(db, reference));
  return NextResponse.redirect(new URL(order ? `/orders/${order.id}` : "/tickets", req.url));
}
