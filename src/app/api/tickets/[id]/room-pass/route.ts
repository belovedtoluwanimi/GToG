import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getAuthSessionId, getCurrentUser } from "@/lib/auth/session";
import { getDeviceKey } from "@/lib/auth/device";
import { issueAttendeePass } from "@/lib/services/rooms";
import { rateLimit } from "@/lib/rate-limit";
import { isSameOrigin } from "@/lib/http";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * A short-lived pass into the event's Grove room, for the ticket owner on the device the ticket is locked
 * to (they press "Join event" in the lobby first). Called each time the room page connects.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/tickets/[id]/room-pass">) {
  const { id } = await ctx.params;
  if (!isSameOrigin(req)) return json({ error: "forbidden" }, 403);
  const user = await getCurrentUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  if (!(await rateLimit(`room-pass:${user.id}`, 30, 600))) return json({ error: "rate_limited" }, 429);
  const result = await issueAttendeePass(getDb(), { userId: user.id, authSessionId: await getAuthSessionId(), deviceKey: await getDeviceKey(), ticketId: id });
  if (result.ok) return json({ pass: result.pass });
  // Someone else's (or a nonexistent) ticket: one answer for both.
  if (result.reason === "not_found") return json({ error: "forbidden" }, 403);
  return json({ error: result.reason }, 409);
}
