import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { joinOnlineEvent, type JoinResult } from "@/lib/services/tickets";
import { flash } from "@/lib/flash";

export const dynamic = "force-dynamic";

const MESSAGES: Record<Exclude<JoinResult, { ok: true }>["reason"], string> = {
  not_found: "That ticket couldn't be found.",
  not_online: "This is an in-person event. Show your QR code at the door.",
  void: "This ticket was cancelled, so it can't be used to join.",
  ended: "This event has ended.",
  no_link: "The organizer hasn't shared the joining link yet. We'll email you when they do.",
};

/**
 * The "Join event" button on an online ticket. Only the signed-in ticket holder
 * gets through; joining records their attendance, then forwards to the real link.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/tickets/[id]/join">) {
  const { id } = await ctx.params;
  const user = await requireUser();
  const result = await joinOnlineEvent(getDb(), user.id, id);
  if (result.ok) {
    const res = NextResponse.redirect(result.url, 303);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  }
  await flash(MESSAGES[result.reason], "error");
  const back = result.reason === "not_found" ? "/tickets" : `/tickets/${id}`;
  return NextResponse.redirect(new URL(back, req.url), 303);
}
