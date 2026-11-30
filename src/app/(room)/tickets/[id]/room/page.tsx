import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { getAuthSessionId, requireUser } from "@/lib/auth/session";
import { getDeviceKey } from "@/lib/auth/device";
import { getUserTicket } from "@/lib/services/tickets";
import { getLobbyState } from "@/lib/services/access";
import { RoomLoader } from "@/components/rooms/RoomLoader";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Event room", robots: { index: false } };

/**
 * An attendee's view of the Grove room. Only reachable from the device the ticket is locked to, after
 * pressing "Join event"; anything else goes back to the ticket lobby, which explains why.
 */
export default async function AttendeeRoomPage({ params }: PageProps<"/tickets/[id]/room">) {
  const { id } = await params;
  const user = await requireUser();
  const lobby = `/tickets/${encodeURIComponent(id)}`;
  const ticket = await getUserTicket(getDb(), user.id, id).catch(() => null);
  if (!ticket || ticket.event.format !== "online" || ticket.event.onlineVenue !== "room") redirect(lobby);
  const state = await getLobbyState(getDb(), { userId: user.id, authSessionId: await getAuthSessionId(), deviceKey: await getDeviceKey(), ticketId: ticket.ticket.id });
  if (state.kind !== "active_here") redirect(lobby);
  return <RoomLoader passUrl={`/api/tickets/${ticket.ticket.id}/room-pass`} eventId={ticket.event.id} title={ticket.event.title} backHref={lobby} backLabel="Ticket" />;
}
