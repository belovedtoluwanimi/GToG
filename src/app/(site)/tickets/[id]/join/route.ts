import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getAuthSessionId, getCurrentUser } from "@/lib/auth/session";
import { joinEvent, type JoinResult } from "@/lib/services/access";
import { rateLimit } from "@/lib/rate-limit";
import { deviceLabel } from "@/lib/device";
import { ensureDeviceKey } from "@/lib/auth/device";
import { isSameOrigin } from "@/lib/http";
import { flash } from "@/lib/flash";

export const dynamic = "force-dynamic";

const MESSAGES: Record<Exclude<JoinResult, { ok: true }>["reason"], string> = {
  not_found: "This ticket isn't on your account.",
  not_online: "This is an in-person event. Show your QR code at the door.",
  unpaid: "This ticket's order isn't paid, so it can't be used to join.",
  void: "This ticket was cancelled, so it can't be used to join.",
  ended: "This event has ended.",
  not_open: "Event access hasn't opened yet. Come back closer to the start.",
  no_link: "The organizer hasn't shared the joining link yet. We'll email you when they do.",
  signed_out: "Your session has ended. Sign in again to join.",
  active_elsewhere: "This ticket is already in use on another device. Each ticket works on one device only.",
};

function back(req: NextRequest, path: string) {
  const res = NextResponse.redirect(new URL(path, req.url), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

/** Links to /join from old pages and emails land on the ticket's lobby. GET never grants access. */
export async function GET(req: NextRequest, ctx: RouteContext<"/tickets/[id]/join">) {
  const { id } = await ctx.params;
  return back(req, `/tickets/${encodeURIComponent(id)}`);
}

/**
 * "Join event" in the lobby. Everything is checked server-side in joinEvent: the signed-in owner, a
 * valid paid ticket, the access window, and the one-device lock. Only then is the
 * joining link released, as a redirect that is never cached and sends no referrer.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/tickets/[id]/join">) {
  const { id } = await ctx.params;
  const lobby = `/tickets/${encodeURIComponent(id)}`;
  if (!isSameOrigin(req)) return new NextResponse("Forbidden", { status: 403 });

  const user = await getCurrentUser();
  if (!user) return back(req, `/login?next=${encodeURIComponent(lobby)}`);
  if (!(await rateLimit(`join:${user.id}`, 30, 600))) {
    await flash("Too many attempts to join. Wait a few minutes and try again.", "error");
    return back(req, lobby);
  }

  const result = await joinEvent(getDb(), {
    userId: user.id,
    authSessionId: await getAuthSessionId(),
    deviceKey: await ensureDeviceKey(),
    ticketId: id,
    device: deviceLabel(req.headers.get("user-agent")),
  });
  if (result.ok && result.venue === "room") return back(req, `${lobby}/room`);
  if (result.ok && result.url) {
    const res = NextResponse.redirect(result.url, 303);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  }
  if (result.ok) return back(req, lobby);
  if (result.reason === "signed_out") return back(req, `/login?next=${encodeURIComponent(lobby)}&reason=expired`);
  await flash(MESSAGES[result.reason], "error");
  return back(req, lobby);
}
