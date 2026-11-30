import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Globe, EyeOff, Trash2, ScanLine, Users, Video } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireOrganizer } from "@/lib/auth/session";
import { countSettledOrders, getEventReport } from "@/lib/services/events";
import { orNotFound } from "@/lib/organizer-page";
import { publishEventAction, unpublishEventAction, deleteEventAction, reopenRoomAction } from "@/lib/actions/organizer";
import { formatDateTime, relativeTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { EventHeader } from "@/components/organizer/EventHeader";
import { Stat } from "@/components/ui/Card";
import { ButtonLink } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { appUrl, paymentsEnabled, roomsEnabled } from "@/lib/config";
import QRCode from "qrcode";
import { ShareEvent } from "@/components/events/ShareEvent";
import { getPayoutAccount } from "@/lib/services/users";

export const metadata: Metadata = { title: "Manage event", robots: { index: false } };

export default async function EventOverviewPage({ params }: PageProps<"/organizer/events/[id]">) {
  const { id } = await params;
  const user = await requireOrganizer();
  const r = await orNotFound(getEventReport(getDb(), user.id, id));
  const payout = await getPayoutAccount(getDb(), user.id);
  const { event } = r;
  const ended = event.endsAt <= new Date();
  const hasPaid = r.types.some((t) => t.price > 0 && !t.hidden);
  const canDelete = (await countSettledOrders(getDb(), event.id)) === 0;
  const shareable = event.status === "published" && !ended;
  const publicUrl = `${appUrl()}/events/${event.slug}`;
  const qr = shareable ? await QRCode.toDataURL(publicUrl, { width: 1024, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0E1311", light: "#FFFFFF" } }) : null;

  return (
    <>
      <EventHeader event={event} />
      <div className="container-page py-8">
        {event.status === "draft" ? (
          <section className="mb-8 rounded-lg border border-ivory-300 bg-ivory-50 p-5 sm:p-6" aria-labelledby="publish-heading">
            <h2 id="publish-heading" className="font-semibold">
              Ready to go live?
            </h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              <Check ok={r.types.some((t) => !t.hidden)}>At least one visible ticket type</Check>
              <Check ok={!ended}>Event hasn&apos;t ended</Check>
              {event.format === "online" && event.onlineVenue === "link" ? <Check ok={Boolean(event.onlineUrl)}>Joining link added</Check> : null}
              {event.format === "online" && event.onlineVenue === "room" ? <Check ok={roomsEnabled()}>Grove rooms are available on this deployment</Check> : null}
              {hasPaid ? <Check ok={paymentsEnabled()}>Online payments are configured for this deployment</Check> : null}
              {hasPaid ? <Check ok={Boolean(payout?.subaccountCode)}>Payout account connected</Check> : null}
            </ul>
            <div className="mt-5 flex flex-wrap gap-2">
              <form action={publishEventAction}>
                <input type="hidden" name="eventId" value={event.id} />
                <SubmitButton icon={<Globe className="size-4" />} pendingLabel="Publishing…">
                  Publish event
                </SubmitButton>
              </form>
              <ButtonLink href={`/organizer/events/${event.id}/edit`} variant="secondary">
                Edit details & tickets
              </ButtonLink>
            </div>
          </section>
        ) : null}

        {event.format === "online" && event.onlineVenue === "room" && !ended ? (
          <section className="mb-8 flex flex-wrap items-center gap-4 rounded-lg border border-ivory-300 bg-ivory-50 p-5 sm:p-6" aria-labelledby="room-heading">
            <div className="min-w-0 flex-1">
              <h2 id="room-heading" className="font-semibold">
                Grove room · {event.roomStyle === "webinar" ? "Webinar" : "Meeting"}
              </h2>
              <p className="mt-1 text-sm text-ink-500">
                {event.roomClosedAt
                  ? "You ended the room. Attendees can't enter until you reopen it."
                  : "Open it any time to set up. Ticket holders can enter from an hour before the start."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {event.roomClosedAt ? (
                <form action={reopenRoomAction}>
                  <input type="hidden" name="eventId" value={event.id} />
                  <SubmitButton variant="secondary" pendingLabel="Reopening…">
                    Reopen room
                  </SubmitButton>
                </form>
              ) : null}
              <ButtonLink href={`/organizer/events/${event.id}/room`} icon={<Video className="size-4" />}>
                Open host room
              </ButtonLink>
            </div>
          </section>
        ) : null}

        {shareable ? (
          <section className="mb-8 rounded-lg border border-ivory-300 bg-ivory-50 p-5 sm:p-6" aria-labelledby="share-heading">
            <h2 id="share-heading" className="font-semibold">
              Share your event
            </h2>
            <p className="mt-1 text-sm text-ink-500">
              Send your event page to friends, groups and followers. <strong>Instagram</strong> makes a story image of your event (with a QR code)
              and copies the link for a Link sticker or your bio.
            </p>
            <div className="mt-4">
              <ShareEvent
                url={publicUrl}
                title={event.title}
                text={`${event.title}, ${formatDateTime(event.startsAt, event.timezone)}. Get your tickets on Grove Ticket:`}
                qrDataUrl={qr ?? undefined}
                slug={event.slug}
              />
            </div>
          </section>
        ) : null}

        {r.refundRequired > 0 ? (
          <div className="mb-8 flex gap-3 rounded-lg border border-warn-600/20 bg-warn-50 p-4 text-sm text-warn-600" role="status">
            <AlertTriangle className="size-5 shrink-0" aria-hidden />
            <p>
              {r.refundRequired} payment{r.refundRequired === 1 ? "" : "s"} arrived after tickets sold out. No tickets were issued, and an automatic refund was attempted.
              Check Paystack to confirm the refund went through.
            </p>
          </div>
        ) : null}

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Your payout"
            value={formatMoney(r.net, event.currency, { free: false })}
            hint={`${formatMoney(r.gross, event.currency, { free: false })} gross · ${formatMoney(r.fees, event.currency, { free: false })} commission · ${r.paidOrders} order${r.paidOrders === 1 ? "" : "s"}`}
          />
          <Stat label="Tickets issued" value={r.sold} hint={`of ${r.capacity} available`} />
          <Stat label={event.format === "online" ? "Joined" : "Checked in"} value={r.checkedIn} hint={r.sold ? `${Math.round((r.checkedIn / r.sold) * 100)}% of tickets` : "—"} />
          <Stat label="Starts" value={<span className="text-lg">{formatDateTime(event.startsAt, event.timezone)}</span>} hint={relativeTime(event.startsAt)} />
        </dl>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
          <section aria-labelledby="types-heading" className="min-w-0">
            <div className="flex items-center justify-between">
              <h2 id="types-heading" className="text-lg font-semibold">
                Sales by ticket type
              </h2>
              <Link href={`/organizer/events/${event.id}/edit#tickets`} className="text-sm font-medium text-grove-700 hover:text-grove-800">
                Manage tickets
              </Link>
            </div>
            {r.types.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-ivory-400 p-5 text-sm text-ink-500">
                No ticket types yet.{" "}
                <Link href={`/organizer/events/${event.id}/edit#tickets`} className="font-medium text-grove-700">
                  Add tickets
                </Link>
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-lg border border-ivory-300 bg-ivory-50">
                <table className="w-full min-w-[34rem] text-sm">
                  <thead className="border-b border-ivory-300 text-left text-xs text-ink-500">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">Ticket</th>
                      <th scope="col" className="px-4 py-3 font-medium">Price</th>
                      <th scope="col" className="px-4 py-3 font-medium">Sold</th>
                      <th scope="col" className="px-4 py-3 font-medium">Checked in</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory-300">
                    {r.types.map((t) => {
                      const pct = t.quantity ? Math.round((t.sold / t.quantity) * 100) : 0;
                      return (
                        <tr key={t.id}>
                          <td className="px-4 py-3">
                            <p className="font-medium">{t.name}</p>
                            {t.hidden ? <p className="text-xs text-ink-400">Hidden</p> : null}
                          </td>
                          <td className="px-4 py-3">{formatMoney(t.price, event.currency)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums">
                                {t.sold}/{t.quantity}
                              </span>
                              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-ivory-300" aria-hidden>
                                <span className="block h-full bg-grove-500" style={{ width: `${pct}%` }} />
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 tabular-nums">{t.checkedIn}</td>
                          <td className="px-4 py-3 text-right font-medium tabular-nums">{formatMoney(t.sold * t.price, event.currency, { free: false })}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-2 text-xs text-ink-500">Revenue by type uses current prices. Gross sales above is the exact amount paid.</p>
          </section>

          <div className="space-y-8">
            <section aria-labelledby="recent-heading">
              <div className="flex items-center justify-between">
                <h2 id="recent-heading" className="text-lg font-semibold">
                  Recent orders
                </h2>
                <Link href={`/organizer/events/${event.id}/attendees`} className="text-sm font-medium text-grove-700 hover:text-grove-800">
                  All attendees
                </Link>
              </div>
              {r.recentOrders.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-ivory-400 p-5 text-sm text-ink-500">No orders yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-ivory-300 rounded-lg border border-ivory-300 bg-ivory-50">
                  {r.recentOrders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{o.buyerName}</p>
                        <p className="truncate text-xs text-ink-500">
                          {o.quantity} ticket{o.quantity === 1 ? "" : "s"} · {o.paidAt ? relativeTime(o.paidAt) : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-display font-semibold">{formatMoney(o.total, o.currency)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="actions-heading" className="rounded-lg border border-ivory-300 bg-ivory-50 p-5">
              <h2 id="actions-heading" className="text-sm font-semibold">
                Actions
              </h2>
              <div className="mt-4 grid gap-2">
                <ButtonLink href={`/organizer/events/${event.id}/scan`} variant="secondary" icon={<ScanLine className="size-4" />}>
                  Open door scanner
                </ButtonLink>
                <ButtonLink href={`/organizer/events/${event.id}/attendees`} variant="secondary" icon={<Users className="size-4" />}>
                  Attendees
                </ButtonLink>
                {event.status === "published" ? (
                  <ConfirmDialog
                    title="Unpublish this event?"
                    description="The page will be hidden and sales will stop. Tickets already issued stay valid and can still be scanned."
                    confirmLabel="Unpublish"
                    variant="primary"
                    action={unpublishEventAction}
                    hiddenFields={{ eventId: event.id }}
                    trigger={{ label: "Unpublish", icon: <EyeOff className="size-4" /> }}
                  />
                ) : null}
                {canDelete ? (
                  <ConfirmDialog
                    title="Delete this event?"
                    description="This permanently removes the event and its ticket types. Unfinished checkouts are cancelled, and anyone who completes payment afterwards is refunded automatically. This can't be undone."
                    confirmLabel="Delete event"
                    action={deleteEventAction}
                    hiddenFields={{ eventId: event.id }}
                    trigger={{ label: "Delete event", variant: "ghost", className: "text-danger-600 hover:bg-danger-50 hover:text-danger-700", icon: <Trash2 className="size-4" /> }}
                  />
                ) : (
                  <p className="pt-1 text-xs text-ink-500">People have paid for this event, so it can&apos;t be deleted. Unpublish it to stop sales.</p>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={ok ? "flex items-center gap-2 text-grove-700" : "flex items-center gap-2 text-ink-500"}>
      <span className={ok ? "flex size-4 items-center justify-center rounded-full bg-grove-600 text-[0.6rem] text-white" : "size-4 rounded-full border border-ink-300"} aria-hidden>
        {ok ? "✓" : ""}
      </span>
      {children}
      <span className="sr-only">{ok ? "(done)" : "(to do)"}</span>
    </li>
  );
}
