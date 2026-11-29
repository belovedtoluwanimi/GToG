# Online event access

How Grove Ticket lets ticket holders into online events, why forwarding a link doesn't work, and the
limits of what the app can enforce.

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

### One device at a time

Each ticket has at most one open access session (partial unique index on `ticket_id where ended_at is null`).

- **Same device** (same sign-in session): refresh, reconnect, laptop sleep, network or IP change, browser
  restart (the sign-in cookie persists for 30 days) — all just reuse the session. No prompt.
- **Different device, other session still in use**: the lobby says "Already active on another device"
  (with a coarse label like "Chrome on macOS"). The holder can press **Continue on this device**, which
  ends the other session. The other lobby notices within a minute ("You continued on another device").
- **Different device, other session idle**: a session not seen for 15 minutes (`SESSION_IDLE_MS`; the open
  lobby pings every minute), signed out, or past the event's end doesn't block anyone. It is replaced
  without asking.
- Access sessions expire at the event's end, end when the holder signs out (FK to `sessions`, set null),
  when the organizer ends or revokes them, and when the ticket is voided.

IP addresses are not used for any decision and are not stored.

## What forwarding does

| Forwarded                          | Result for the recipient                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| The ticket page `/tickets/<id>`    | Signed out: sign-in page. Signed in as someone else: "This ticket isn't on your account". |
| The old `/tickets/<id>/join` link  | GET never grants access; it redirects to the lobby above.                        |
| The confirmation email             | Links to the ticket page: same as above. Emails never contain the joining link. |
| A crafted `POST /join`, any ticket id, `takeover=1` | Same checks; refused unless the request carries the owner's session. |

"Not on your account" is the same answer for someone else's ticket and for an id that doesn't exist, so
the page can't be used to probe ids or learn about owners. Ticket ids are random UUIDs; ticket codes are
60-bit random. Attempts by other accounts are logged against the ticket and shown to the organizer.

## Organizer controls

Attendees page (online events): active sessions, ended sessions, second-device and refused-access counts,
per-attendee session (device, last seen) or last join, and recent access activity. Actions:

- **End session** — signs that device out of the event; they can join again.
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
| Organizer actions (Server Actions) | → sign-in     | NotFound for events you don't own | Server Action origin check |

## What this can and cannot prevent

Grove Ticket **prevents** unauthorized access through forwarding: a ticket page, join URL or email does
nothing for anyone but the signed-in ticket owner, and the joining link is never on a page, in an email,
or in the app's HTML. It also limits a ticket to one device at a time and makes sharing visible to the
organizer.

It **cannot** prevent:

- **The joining link being copied after release.** Joining ends in a redirect to the meeting provider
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
- **Ending an already-open meeting connection.** Ending or revoking a session in Grove Ticket stops new
  joins from that device; it can't disconnect someone from a provider's meeting.
- **A holder sharing their account.** Someone with the holder's password is the holder as far as any
  login system is concerned. They are limited to one device at a time, and takeovers are logged as
  `multiple_session_detected` for the organizer.
- **Screen sharing or re-streaming** by a legitimate attendee.
