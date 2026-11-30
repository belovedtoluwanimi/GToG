import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireOrganizer } from "@/lib/auth/session";
import { getOwnedEvent } from "@/lib/services/events";
import { orNotFound } from "@/lib/organizer-page";
import { RoomLoader } from "@/components/rooms/RoomLoader";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Host room", robots: { index: false } };

/** The organizer's view of their event's Grove room, with host controls. */
export default async function HostRoomPage({ params }: PageProps<"/organizer/events/[id]/room">) {
  const { id } = await params;
  const user = await requireOrganizer();
  const event = await orNotFound(getOwnedEvent(getDb(), user.id, id));
  const back = `/organizer/events/${event.id}`;
  if (event.format !== "online" || event.onlineVenue !== "room") redirect(back);
  return <RoomLoader passUrl={`/api/organizer/events/${event.id}/room-pass`} eventId={event.id} title={event.title} backHref={back} backLabel="Event" />;
}
