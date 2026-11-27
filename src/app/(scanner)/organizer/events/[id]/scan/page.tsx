import type { Metadata } from "next";
import { getDb } from "@/lib/db";
import { requireOrganizer } from "@/lib/auth/session";
import { getOwnedEvent } from "@/lib/services/events";
import { checkInCounts } from "@/lib/services/tickets";
import { orNotFound } from "@/lib/organizer-page";
import { Scanner } from "@/components/organizer/Scanner";

export const metadata: Metadata = { title: "Scan tickets", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ScanPage({ params }: PageProps<"/organizer/events/[id]/scan">) {
  const { id } = await params;
  const user = await requireOrganizer();
  const db = getDb();
  const event = await orNotFound(getOwnedEvent(db, user.id, id));
  const counts = await checkInCounts(db, event.id);
  return <Scanner eventId={event.id} eventTitle={event.title} initialCheckedIn={counts.checkedIn} total={counts.total} />;
}
