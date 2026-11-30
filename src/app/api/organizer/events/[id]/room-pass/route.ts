import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { issueHostPass } from "@/lib/services/rooms";
import { rateLimit } from "@/lib/rate-limit";
import { isSameOrigin } from "@/lib/http";
import { NotFoundError } from "@/lib/errors";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** The organizer's host pass for their own event's Grove room. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/organizer/events/[id]/room-pass">) {
  const { id } = await ctx.params;
  if (!isSameOrigin(req)) return json({ error: "forbidden" }, 403);
  const user = await getCurrentUser();
  if (!user?.organizerName) return json({ error: "unauthorized" }, 401);
  if (!(await rateLimit(`room-pass:${user.id}`, 30, 600))) return json({ error: "rate_limited" }, 429);
  try {
    const result = await issueHostPass(getDb(), user.id, id);
    return result.ok ? json({ pass: result.pass }) : json({ error: result.reason }, 409);
  } catch (err) {
    if (err instanceof NotFoundError) return json({ error: "forbidden" }, 403);
    throw err;
  }
}
