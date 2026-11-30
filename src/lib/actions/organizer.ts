"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getDb } from "../db";
import { getCurrentUser, type SessionUser } from "../auth/session";
import { UserError } from "../errors";
import { flash } from "../flash";
import {
  addTicketType,
  createEvent,
  deleteEvent,
  deleteTicketType,
  publishEvent,
  unpublishEvent,
  updateEvent,
  updateTicketType,
  type JoinLinkChange,
} from "../services/events";
import { notifyJoinLinkChanged } from "../services/notifications";
import { activateOrganizer } from "../services/users";
import { previewAccountName, setupPayoutAccount } from "../services/payouts";
import { checkInTicket, undoCheckIn, type CheckInResult } from "../services/tickets";
import { endAccessSession, setTicketAccess } from "../services/access";
import { closeRoom, kickTicket, removeFromRoom, reopenRoom, setSpeaker } from "../services/rooms";
import { rateLimit } from "../rate-limit";
import { rethrowIfNavigation, toFormState } from "./handle";
import type { FormState } from "./state";

async function organizer(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/organizer&reason=expired");
  if (!user.organizerName) redirect("/organizer/onboarding");
  return user;
}

function eventFields(fd: FormData) {
  const s = (k: string) => String(fd.get(k) ?? "");
  return {
    title: s("title"),
    summary: s("summary"),
    description: s("description"),
    category: s("category"),
    format: s("format"),
    venueName: s("venueName"),
    address: s("address"),
    city: s("city"),
    country: s("country"),
    onlineVenue: s("onlineVenue") || undefined,
    roomStyle: s("roomStyle") || undefined,
    onlineUrl: s("onlineUrl"),
    startsAt: s("startsAt"),
    endsAt: s("endsAt"),
    timezone: s("timezone"),
    currency: s("currency"),
    coverImageId: s("coverImageId") || null,
  };
}

function ticketFields(fd: FormData) {
  return {
    name: String(fd.get("name") ?? ""),
    description: String(fd.get("description") ?? ""),
    price: String(fd.get("price") ?? "").replace(/,/g, "") || "0",
    quantity: String(fd.get("quantity") ?? ""),
    maxPerOrder: String(fd.get("maxPerOrder") ?? "10"),
    salesEndAt: String(fd.get("salesEndAt") ?? ""),
    hidden: fd.get("hidden") === "on",
  };
}

function refresh(eventId?: string) {
  revalidatePath("/organizer", "layout");
  if (eventId) revalidatePath(`/organizer/events/${eventId}`, "layout");
  revalidatePath("/events", "layout");
  revalidatePath("/");
}

export async function activateOrganizerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/organizer/onboarding");
  try {
    await activateOrganizer(getDb(), user.id, String(fd.get("organizerName") ?? ""));
    await flash("Organizer tools are on. Create your first event.");
  } catch (err) {
    return toFormState(err);
  }
  redirect("/organizer");
}

export async function createEventAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await organizer();
  const values = Object.fromEntries(Object.entries(eventFields(fd)).map(([k, v]) => [k, String(v ?? "")]));
  let id: string;
  try {
    const event = await createEvent(getDb(), user.id, eventFields(fd));
    id = event.id;
    await flash("Draft saved. Now add your tickets.");
  } catch (err) {
    return toFormState(err, values);
  }
  refresh();
  redirect(`/organizer/events/${id}/edit#tickets`);
}

export async function updateEventAction(eventId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await organizer();
  const values = Object.fromEntries(Object.entries(eventFields(fd)).map(([k, v]) => [k, String(v ?? "")]));
  let joinLinkChange: JoinLinkChange = null;
  try {
    ({ joinLinkChange } = await updateEvent(getDb(), user.id, eventId, eventFields(fd)));
  } catch (err) {
    return toFormState(err, values);
  }
  refresh(eventId);
  if (joinLinkChange) {
    const kind = joinLinkChange;
    after(() => notifyJoinLinkChanged(eventId, kind)); // emails go out after the response, so saving stays fast
  }
  return { success: joinLinkChange ? "Event details saved. Anyone who already has a ticket will be emailed the joining link." : "Event details saved." };
}

export async function addTicketTypeAction(eventId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await organizer();
  try {
    await addTicketType(getDb(), user.id, eventId, ticketFields(fd));
  } catch (err) {
    return toFormState(err);
  }
  refresh(eventId);
  return { success: "Ticket type added." };
}

export async function updateTicketTypeAction(eventId: string, ticketTypeId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await organizer();
  try {
    await updateTicketType(getDb(), user.id, eventId, ticketTypeId, ticketFields(fd));
  } catch (err) {
    return toFormState(err);
  }
  refresh(eventId);
  return { success: "Ticket type saved." };
}

async function eventCommand(fd: FormData, run: (userId: string, eventId: string) => Promise<string>, fallbackPath?: string) {
  const user = await organizer();
  const eventId = String(fd.get("eventId") ?? "");
  let target = fallbackPath ?? `/organizer/events/${eventId}`;
  try {
    const message = await run(user.id, eventId);
    await flash(message);
  } catch (err) {
    rethrowIfNavigation(err);
    if (err instanceof UserError) await flash(err.message, "error");
    else {
      const s = toFormState(err);
      await flash(s.error ?? "Something went wrong.", "error");
      target = `/organizer/events/${eventId}`;
    }
  }
  refresh(eventId);
  redirect(target);
}

export async function deleteTicketTypeAction(fd: FormData) {
  await eventCommand(
    fd,
    async (userId, eventId) => {
      await deleteTicketType(getDb(), userId, eventId, String(fd.get("ticketTypeId") ?? ""));
      return "Ticket type removed.";
    },
    `/organizer/events/${String(fd.get("eventId") ?? "")}/edit#tickets`,
  );
}

export async function publishEventAction(fd: FormData) {
  await eventCommand(fd, async (userId, eventId) => {
    await publishEvent(getDb(), userId, eventId);
    return "Your event is live. Tickets are on sale.";
  });
}

export async function unpublishEventAction(fd: FormData) {
  await eventCommand(fd, async (userId, eventId) => {
    await unpublishEvent(getDb(), userId, eventId);
    return "Event unpublished. It's hidden and sales are paused; existing tickets stay valid.";
  });
}

// Online event access. The services check that the organizer owns the event and the ticket belongs to it.

const attendeesPath = (fd: FormData) => `/organizer/events/${String(fd.get("eventId") ?? "")}/attendees`;

export async function endAccessSessionAction(fd: FormData) {
  await eventCommand(
    fd,
    async (userId, eventId) => {
      const ticketId = String(fd.get("ticketId") ?? "");
      if (!(await endAccessSession(getDb(), userId, eventId, ticketId))) return "That ticket isn't locked to a device.";
      await kickTicket(eventId, ticketId);
      return "Device reset. They can now join from any one device.";
    },
    attendeesPath(fd),
  );
}

export async function revokeTicketAccessAction(fd: FormData) {
  await eventCommand(
    fd,
    async (userId, eventId) => {
      const ticketId = String(fd.get("ticketId") ?? "");
      await setTicketAccess(getDb(), userId, eventId, ticketId, true);
      await kickTicket(eventId, ticketId);
      return "Access revoked. The ticket is void and can't be used to join.";
    },
    attendeesPath(fd),
  );
}

export async function restoreTicketAccessAction(fd: FormData) {
  await eventCommand(
    fd,
    async (userId, eventId) => {
      await setTicketAccess(getDb(), userId, eventId, String(fd.get("ticketId") ?? ""), false);
      return "Access restored. The ticket is valid again.";
    },
    attendeesPath(fd),
  );
}

export async function deleteEventAction(fd: FormData) {
  const user = await organizer();
  const eventId = String(fd.get("eventId") ?? "");
  try {
    await deleteEvent(getDb(), user.id, eventId);
    await flash("Event deleted.");
  } catch (err) {
    const s = toFormState(err);
    await flash(s.error ?? "Couldn't delete the event.", "error");
    redirect(`/organizer/events/${eventId}`);
  }
  refresh();
  redirect("/organizer");
}

export async function savePayoutAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await organizer();
  const values = {
    bankCode: String(fd.get("bankCode") ?? ""),
    accountNumber: String(fd.get("accountNumber") ?? "").replace(/\s/g, ""),
  };
  try {
    if (!(await rateLimit(`payout:${user.id}`, 10, 3600))) return { error: "Too many attempts. Try again in an hour.", values };
    const saved = await setupPayoutAccount(getDb(), { id: user.id, email: user.email, organizerName: user.organizerName! }, values);
    revalidatePath("/organizer", "layout");
    return { success: `Payouts are set up. Sales will settle to ${saved.accountName} at ${saved.bankName}.` };
  } catch (err) {
    return toFormState(err, values);
  }
}

export async function resolveAccountNameAction(bankCode: string, accountNumber: string): Promise<{ name?: string; error?: string }> {
  const user = await organizer();
  try {
    if (!(await rateLimit(`resolve:${user.id}`, 30, 3600))) return { error: "Too many lookups. Try again later." };
    return { name: await previewAccountName(String(bankCode), String(accountNumber)) };
  } catch (err) {
    return { error: toFormState(err).error };
  }
}

export async function checkInAction(eventId: string, code: string): Promise<CheckInResult | { ok: false; reason: "error"; message: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, reason: "error", message: "Your session has ended. Sign in again to keep scanning." };
  try {
    if (!(await rateLimit(`scan:${user.id}`, 240, 60))) {
      return { ok: false, reason: "error", message: "Scanning too fast. Wait a moment and try again." };
    }
    return await checkInTicket(getDb(), user.id, eventId, String(code).slice(0, 64));
  } catch (err) {
    const s = toFormState(err);
    return { ok: false, reason: "error", message: s.error ?? "Couldn't check this ticket." };
  }
}

export async function undoCheckInAction(eventId: string, code: string): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;
  try {
    return await undoCheckIn(getDb(), user.id, eventId, code);
  } catch {
    return false;
  }
}

// Grove room host controls, called from the room itself. Each service re-checks event ownership.

export type RoomActionResult = { ok: true } | { ok: false; error: string };

/** Participant identities in a room are "ticket:<uuid>" for attendees. */
function ticketFromIdentity(identity: string) {
  const m = /^ticket:([0-9a-f-]{36})$/i.exec(String(identity));
  return m ? m[1] : null;
}

async function roomCommand(eventId: string, run: (userId: string) => Promise<void>): Promise<RoomActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has ended. Sign in again." };
  try {
    if (!(await rateLimit(`room:${user.id}`, 120, 60))) return { ok: false, error: "Too many actions. Wait a moment." };
    await run(user.id);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: toFormState(err).error ?? "That didn't work. Try again." };
  }
}

export async function roomSetSpeakerAction(eventId: string, identity: string, speaking: boolean): Promise<RoomActionResult> {
  const ticketId = ticketFromIdentity(identity);
  if (!ticketId) return { ok: false, error: "Only attendees can be invited to speak." };
  return roomCommand(eventId, (userId) => setSpeaker(getDb(), userId, String(eventId), ticketId, Boolean(speaking)));
}

export async function roomRemoveAction(eventId: string, identity: string, revoke: boolean): Promise<RoomActionResult> {
  const ticketId = ticketFromIdentity(identity);
  if (!ticketId) return { ok: false, error: "Only attendees can be removed." };
  return roomCommand(eventId, (userId) => removeFromRoom(getDb(), userId, String(eventId), ticketId, Boolean(revoke)));
}

export async function roomCloseAction(eventId: string): Promise<RoomActionResult> {
  const res = await roomCommand(eventId, (userId) => closeRoom(getDb(), userId, String(eventId)));
  if (res.ok) refresh(String(eventId));
  return res;
}

export async function reopenRoomAction(fd: FormData) {
  await eventCommand(fd, async (userId, eventId) => {
    await reopenRoom(getDb(), userId, eventId);
    return "Room reopened. Ticket holders can enter again.";
  });
}
