# Online event access

How Grove Ticket lets ticket holders into online events, why forwarding a link doesn't work, and the
limits of what the app can enforce.

An online event has a **venue** (`events.online_venue`):

- **Grove room** (`room`): video inside Grove Ticket, on LiveKit (`src/lib/services/rooms.ts`). Recommended:
  there is no link at all, so nothing can be forwarded, and the room enforces one device per ticket itself.
- **External link** (`link`): an organizer-supplied Zoom / Meet / YouTube URL, released at join time. The
  app controls who gets the link, but not what happens after (see the end of this document).

Both venues share the same lobby, access window and one-device lock below.

Code: `src/lib/services/access.ts` (all rules), `src/app/(site)/tickets/[id]/join/route.ts` (join),
`src/app/api/tickets/[id]/access/route.ts` (lobby heartbeat), `src/app/(site)/tickets/[id]/page.tsx` (lobby).
Tests: `tests/access.test.ts`, and the online flow in `e2e/flows.spec.ts`.

## The flow

```text
Ticket (permanent entitlement, owned by an account)
  ↓  holder signs in (email + password, or Google) — the existing Grove Ticket session
Lobby  /tickets/<id>         server decides what to show; nothing secret on the page
  ↓  "Join event" = POST /tickets/<id>/join
Authorization (server, in one transaction, ticket row locked)
  - signed-in session is valid and belongs to this user
  - the ticket belongs to this user          (anyone else: "not on your account")
  - the ticket is valid, its order is paid   (void/refunded: refused)
  - now is inside the access window          (server clock)
  - the event has a joining link
  ↓
Access session  (event_access_sessions) bound to this sign-in session = this device
  ↓
303 redirect to the joining link  (Cache-Control: no-store, Referrer-Policy: no-referrer)
```

There is no separate OTP or magic link: tickets are already tied to accounts, and the account sign-in
(hashed, HttpOnly, `Secure` in production, `SameSite=Lax` session cookie) is the identity check. A holder
who is already signed in just presses Join.

### Access window

| When                                   | Lobby shows                                        | Join     |
| -------------------------------------- | -------------------------------------------------- | -------- |
| Before `startsAt − 60 min`             | "Your ticket is valid", start time, countdown      | refused  |
| From `startsAt − 60 min` to `startsAt` | "You're verified", doors open                      | allowed  |
| From `startsAt` to `endsAt`            | "You're verified", Live now                        | allowed  |
| From `endsAt`                          | "Event ended"                                      | refused  |

The window comes from the event's existing `startsAt`/`endsAt` (`ACCESS_OPENS_BEFORE_MS`). The countdown
runs against the server's clock (measured skew), and every decision is made on the server.
Joining always counts as attendance (first join time is kept).

### One device per ticket

The first device to join holds the ticket **for the whole event**. Each ticket has at most one open access
session (partial unique index on `ticket_id where ended_at is null`), locked to that device by a
long-lived, random, HttpOnly device cookie (`grove_device`, `src/lib/auth/device.ts`; only its SHA-256 is
stored, as `device_key`). The device cookie is set by the join route and proves nothing alone: joining
still needs the ticket owner's valid sign-in.

- **Same device**: refresh, reconnect, laptop sleep, network or IP change, browser restart, even signing
  out and back in — all reuse the session. No prompt.
- **Any other device**, even signed in to the same account: refused ("Ticket in use on another device",
  with a coarse label like "Chrome on macOS"). There is no takeover button, and the lock doesn't expire
  when the first device goes quiet or signs out. Attempts are logged as `multiple_session_detected:blocked`.
- **Lost or broken device**: the holder contacts the organizer, who presses **Reset device** on the
  attendees page. The next device the holder joins from becomes the locked one.
- The lock ends at the event's end, on Reset device, or when the ticket is revoked. Clearing cookies on
  the locked device also locks the holder out of that device (it now looks new) until the organizer resets.

IP addresses are not used for any decision and are not stored.

## Grove rooms

```text
Lobby → "Join event" (POST /tickets/<id>/join: every check above, locks the ticket to this device)
  ↓  303 to /tickets/<id>/room   (page: only renders for the locked device, else back to the lobby)
Room page → POST /api/tickets/<id>/room-pass   (same checks again, every time it connects)
  ↓  LiveKit token, 10-minute TTL, identity "ticket:<ticket id>", name = ticket holder's name
Browser connects to LiveKit with the token
```

- **No link exists.** The room page URL is useless to anyone else: it needs the owner's sign-in *and* the
  locked device's cookie. The pass is fetched by script, never placed in the page or URL, and expires in
  10 minutes (LiveKit refreshes it for the connected session).
- **One connection per ticket, enforced by LiveKit too.** The participant identity is the ticket, and
  LiveKit allows one connection per identity, so even a stolen pass can't add a viewer: it replaces the
  current one ("This ticket was opened in another window").
- **Names can't be faked.** The display name comes from the ticket and attendees have no permission to
  change their name or metadata. Hosts are shown as "<organizer name> (host)".
- **Webinar style:** attendees watch, chat and raise a hand (a data message to the host). The host can
  **Invite to speak** (grants camera/mic/screen until they leave) and **Stop speaking**.
  **Meeting style:** everyone can use camera, mic and screen share.
- **Host controls** (organizer only, `/organizer/events/<id>/room`, host pass with `roomAdmin`): see raised
  hands, invite to speak, **Remove** (they can rejoin), **Remove & block** (also voids the ticket), and
  **End for everyone**, which disconnects everyone and keeps attendees out (`events.room_closed_at`) until
  **Reopen room** on the event page. The host can enter any time before the event ends, to set up.
- Reset device and Revoke on the attendees page also disconnect that ticket from the room.
- The call ends at the event's end time (the page disconnects; no passes are issued after it).

Config: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (docs/SETUP.md step 7). Without them only
external links can be chosen. Tests: `tests/rooms.test.ts`, and the Grove room flow in `e2e/flows.spec.ts`.

## What forwarding does

| Forwarded                          | Result for the recipient                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| The ticket page `/tickets/<id>`    | Signed out: sign-in page. Signed in as someone else: "This ticket isn't on your account". |
| The old `/tickets/<id>/join` link  | GET never grants access; it redirects to the lobby above.                        |
| The confirmation email             | Links to the ticket page: same as above. Emails never contain the joining link. |
| A crafted `POST /join`, any ticket id | Same checks; refused unless the request carries the owner's session, and from the locked device once one holds the ticket. |

"Not on your account" is the same answer for someone else's ticket and for an id that doesn't exist, so
the page can't be used to probe ids or learn about owners. Ticket ids are random UUIDs; ticket codes are
60-bit random. Attempts by other accounts are logged against the ticket and shown to the organizer.

## Organizer controls

Attendees page (online events): active sessions, ended sessions, second-device and refused-access counts,
per-attendee session (device, last seen) or last join, and recent access activity. Actions:

- **Reset device** — releases the ticket from the device it's locked to, so the holder can join from one
  new device.
- **Revoke** — voids the ticket (no joining, no door entry) and ends its session. **Restore** undoes it.
  Neither refunds the order.

All actions check that the organizer owns the event and that the ticket belongs to it.

## Audit log

`access_logs`: `access_granted`, `access_denied` (with reason, e.g. `not_owner`, `not_open`, `void`),
`session_created`, `session_revoked`, `session_expired`, `multiple_session_detected`, `access_revoked`,
`access_restored`. Each join request writes exactly one granted or denied row, so a separate "requested"
row isn't stored. Logs never contain tokens, joining links, passwords, IPs or raw user agents.

## Security checks per endpoint

| Endpoint                         | Unauthenticated | Someone else's ticket | Other protections |
| -------------------------------- | --------------- | --------------------- | ----------------- |
| `GET /tickets/<id>`              | → sign-in       | "not on your account" | —                 |
| `GET /tickets/<id>/join`         | → sign-in       | → lobby (no side effects) | —             |
| `POST /tickets/<id>/join`        | → sign-in (303) | refused, logged       | same-origin check, SameSite cookie, 30/10 min per user |
| `POST /api/tickets/<id>/access`  | 401             | 403 (same for unknown ids) | same-origin check, 60/10 min per user; never returns the link |
| `GET /tickets/<id>/room`         | → sign-in       | → lobby               | only renders on the locked device |
| `POST /api/tickets/<id>/room-pass` | 401           | 403 (same for unknown ids); other device 409 | same-origin check, 30/10 min per user; 10-minute token |
| `POST /api/organizer/events/<id>/room-pass` | 401 (also non-organizers) | 403 for events you don't own | same-origin check, 30/10 min per user |
| Organizer actions (Server Actions) | → sign-in     | NotFound for events you don't own | Server Action origin check; room actions 120/min |

## What this can and cannot prevent

Grove Ticket **prevents** unauthorized access through forwarding: a ticket page, join URL or email does
nothing for anyone but the signed-in ticket owner, on their one locked device, and the joining link is never on a page, in an email,
or in the app's HTML. It also limits a ticket to one device at a time and makes sharing visible to the
organizer.

It **cannot** prevent:

- **External links: which account the holder uses inside the meeting.** Grove Ticket checks the Grove
  account, then hands over the provider's link. Google Meet (or Zoom) then asks "which account?" on its
  own, and the holder can pick any account they're signed in to there. Use a Grove room instead, or the
  provider's own restrictions (see below).

- **External links: the joining link being copied after release.** Joining ends in a redirect to the meeting provider
  (Zoom, Google Meet, YouTube, …). Once the holder's browser is there, the URL is in their address bar and
  they can copy it. Grove Ticket only stores one organizer-supplied URL per event; it has no integration
  with any provider and the URLs are arbitrary, so it can't issue signed, per-attendee or expiring
  provider links. Application-layer checks cannot control a permanent third-party URL once exposed.
  Mitigations today: the link is released only to verified holders, only inside the access window, never
  cached and without a referrer; and the organizer can rotate it (holders are emailed their ticket, not
  the new link). **For real protection, use the provider's own controls**: Zoom registration with
  per-registrant join links and "only authenticated users can join", a waiting room or meeting passcode
  admitted by a host, Google Meet with "only invited users", or a streaming provider with signed playback
  URLs. A provider integration that mints a unique link per access session would close this gap and fits
  into `joinEvent` where the URL is returned.
- **External links: ending an already-open meeting connection.** Reset device or Revoke stops new joins
  from that device; it can't disconnect someone from a provider's meeting. (In a Grove room it does.)
- **A holder sharing their account.** Someone with the holder's password is the holder as far as any
  login system is concerned. They are still limited to the one locked device, and attempts from other
  devices are logged as `multiple_session_detected` for the organizer.
- **Screen recording or re-streaming** by a legitimate attendee, in either venue.
