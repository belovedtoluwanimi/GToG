import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { listAttendees } from "@/lib/services/events";
import { NotFoundError } from "@/lib/errors";
import { formatTicketCode } from "@/lib/auth/tokens";

function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(_req: Request, ctx: RouteContext<"/organizer/events/[id]/attendees/export">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  try {
    const { event, attendees } = await listAttendees(getDb(), user.id, id);
    const rows = [
      ["Name", "Email", "Ticket type", "Code", "Order reference", "Purchased at (UTC)", "Status", "Checked in at (UTC)"],
      ...attendees.map((a) => [
        a.holderName,
        a.buyerEmail,
        a.ticketType,
        formatTicketCode(a.code),
        a.reference,
        a.purchasedAt?.toISOString() ?? "",
        a.status === "void" ? "void" : a.checkedInAt ? "checked_in" : "valid",
        a.checkedInAt?.toISOString() ?? "",
      ]),
    ];
    const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
    const filename = `${event.slug}-attendees.csv`;
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof NotFoundError) return new Response("Not found", { status: 404 });
    throw err;
  }
}
