import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getAuthSessionId, getCurrentUser } from "@/lib/auth/session";
import { getDeviceKey } from "@/lib/auth/device";
import { lobbyKey, touchAccess } from "@/lib/services/access";
import { rateLimit } from "@/lib/rate-limit";
import { isSameOrigin } from "@/lib/http";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Lobby heartbeat: keeps this device's event session alive and reports the lobby state, so a device
 * that was reset, revoked or has reached its start time re-renders. Never returns the joining link.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/tickets/[id]/access">) {
  const { id } = await ctx.params;
  if (!isSameOrigin(req)) return json({ error: "forbidden" }, 403);
  const user = await getCurrentUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  if (!(await rateLimit(`access:${user.id}`, 60, 600))) return json({ error: "rate_limited" }, 429);
  const state = await touchAccess(getDb(), { userId: user.id, authSessionId: await getAuthSessionId(), deviceKey: await getDeviceKey(), ticketId: id });
  // Someone else's (or a nonexistent) ticket: one answer for both.
  if (state.kind === "denied" && state.reason === "not_found") return json({ error: "forbidden" }, 403);
  return json({ state: lobbyKey(state) });
}
