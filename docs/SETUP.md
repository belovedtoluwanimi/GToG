# Grove Ticket — production setup

Everything here happens in third-party dashboards; no code changes are needed. Do the steps in order.
Each value goes into **Vercel → your project → Settings → Environment Variables** (Production, and Preview if you use it),
and into `.env.local` for local development. Redeploy after changing variables.

| Variable | Required? | From step |
| --- | --- | --- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Yes | 1 |
| `APP_URL` | Yes | 2 |
| `PAYSTACK_SECRET_KEY`, `PLATFORM_FEE_PERCENT`, `PAYSTACK_FEE_BEARER` | For paid tickets | 3 |
| `ADMIN_EMAILS` | For /admin | 4 |
| `SUPPORT_EMAIL` | Contact on /privacy and /terms | 4 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | For Google sign-in | 5 |
| `RESEND_API_KEY`, `EMAIL_FROM` — or `SMTP_USER`, `SMTP_PASS` | For emails | 6 |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | For Grove rooms (built-in video) | 7 |

---

## 1. Database

**Easiest: Neon through Vercel.** Vercel → your project → **Storage** → **Create Database** → **Neon (Postgres)** → connect it
to the project. Vercel adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for you.

**Or Supabase.** Project → **Connect** → copy:
- the **Transaction pooler** string (port `6543`) → `DATABASE_URL`
- the **Direct connection / Session pooler** string (port `5432`) → `DATABASE_URL_UNPOOLED`

Replace `[YOUR-PASSWORD]` in both. If the string has no `sslmode`, append `?sslmode=require`.

Tables are created automatically: the `vercel-build` script runs migrations before every build.
Until `DATABASE_URL` is set, the site shows "temporarily unavailable" instead of fake data.

## 2. App URL

`APP_URL` = the public address with no trailing slash, e.g. `https://g-to-g.vercel.app` (or your custom domain).
It is used for payment callbacks, email links and the Google redirect, so it must match the domain people actually use.

## 3. Paystack (payments, payouts, your commission)

1. Sign in at <https://dashboard.paystack.com>.
2. **Settings → API Keys & Webhooks**.
3. Copy the **Test Secret Key** (`sk_test_…`) → `PAYSTACK_SECRET_KEY`.
4. Set **Test Webhook URL** to `https://<your-domain>/api/webhooks/paystack` and save.
5. Set `PLATFORM_FEE_PERCENT` (your commission, default `5`) and `PAYSTACK_FEE_BEARER`:
   `subaccount` = organizers pay Paystack's processing fee (default), `account` = you absorb it.
6. Your commission settles to the bank account on your Paystack business profile
   (**Settings → Business Settings → Settlement**). Organizers' shares settle to the accounts they add on
   **Organizer → Payouts** (each becomes a Paystack subaccount, visible under **Subaccounts** in your dashboard).

**Test it:** as an organizer, add a payout account, publish an event with a paid ticket, buy it as another user and pay with
Paystack's test card (`4084 0840 8408 4081`, any future expiry, CVV `408`, PIN `0000`, OTP `123456`).
You should land on "You're in." and see the order in **Paystack → Transactions** with the split.

**Go live:** complete **Activate business** in Paystack (business documents and settlement account). Then replace the key with
the **Live Secret Key** (`sk_live_…`) and set the **Live Webhook URL** to the same address.
Organizers must re-add payout accounts after switching to live: test subaccounts don't exist in live mode.

## 4. Platform admin

`ADMIN_EMAILS` = comma-separated emails that may open `/admin` (commission and revenue reporting),
e.g. `you@yourcompany.com,finance@yourcompany.com`. Those people sign up normally with that email.

`SUPPORT_EMAIL` = the public contact address shown on `/privacy` and `/terms` (privacy requests, account deletion, support).
Until it is set, those pages tell people to reply to any Grove Ticket email instead.
Google's Branding page asks for links to both: use `$APP_URL/privacy` and `$APP_URL/terms`.

## 5. Google sign-in

1. Open <https://console.cloud.google.com>, create a project (e.g. "Grove Ticket").
2. **Google Auth Platform → Branding** (older consoles: *APIs & Services → OAuth consent screen*):
   - App name `Grove Ticket`, your support email, and a logo (export `public/brand/grove-ticket-avatar.svg` to a 120×120 PNG).
   - Add your domain under **Authorized domains**.
3. **Audience**: choose **External**. While the app is in *Testing*, only the users you list under *Test users* can sign in.
   Click **Publish app** for everyone. Grove Ticket asks only for `openid`, `email` and `profile`, which don't need
   Google's verification review.
4. **Clients → Create client → Web application**:
   - **Authorized JavaScript origins:** `https://<your-domain>` and `http://localhost:3000`
   - **Authorized redirect URIs:** `https://<your-domain>/api/auth/google/callback` and
     `http://localhost:3000/api/auth/google/callback`
5. Copy the **Client ID** → `GOOGLE_CLIENT_ID` and **Client secret** → `GOOGLE_CLIENT_SECRET`. Redeploy.

The **Continue with Google** button appears on sign-in and sign-up once both values are set.
If Google shows `redirect_uri_mismatch`, the redirect URI in step 4 doesn't exactly match `APP_URL` + `/api/auth/google/callback`.
Vercel *preview* deployments have different URLs, so Google sign-in only works there if you add those callback URLs too.

How accounts are matched: a Google account is linked to an existing Grove Ticket account with the same email. If that existing
account never confirmed its email, its password is removed and its sessions are signed out first, so someone who registered with
another person's email can't keep access. Google-only users can add a password later from **Account → Create a password**.

## 6. Email

Grove Ticket sends email through **Resend** (needs a domain you own) or, until you have one, through a **Gmail account**.
If both are set, Resend is used.

### Option A: Gmail (no domain needed)

1. Use a Gmail account made for the app (not your personal one). Turn on **2-Step Verification** at
   <https://myaccount.google.com/security>.
2. Open <https://myaccount.google.com/apppasswords>, name it `Grove Ticket`, and click **Create**. Copy the 16-character code.
3. In Vercel set `SMTP_USER` = the Gmail address and `SMTP_PASS` = the code (spaces are fine). Redeploy.

Emails come from `Grove Ticket <that-address@gmail.com>`. Gmail allows about 500 emails a day; switch to Resend once you
have a domain. If sending fails, the Vercel logs show `[email] SMTP send failed`; the usual cause is a wrong App Password,
or 2-Step Verification being turned off (which deletes App Passwords).

### Option B: Resend (your own domain)

1. Sign up at <https://resend.com> → **Domains → Add domain** (e.g. `mail.yourdomain.com`).
2. Add the DNS records Resend shows (SPF, DKIM) at your DNS provider and wait for **Verified**.
3. **API Keys → Create** (sending access) → `RESEND_API_KEY`.
4. `EMAIL_FROM` = `Grove Ticket <tickets@mail.yourdomain.com>` (must use the verified domain).

Either option enables email confirmation, password reset and ticket confirmation emails. Without one, the site says reset emails are
unavailable instead of pretending to send them.

## 7. Grove rooms (built-in video for online events)

Grove rooms run on **LiveKit Cloud**, which carries the video. Grove Ticket decides who gets in.

1. Sign up at <https://cloud.livekit.io> and create a project (e.g. `grove-ticket`).
2. **Settings → API keys → Create key**. Copy the three values it shows:
   - the project URL, starting with `wss://` → `LIVEKIT_URL`
   - the API key → `LIVEKIT_API_KEY`
   - the API secret → `LIVEKIT_API_SECRET` (shown once; keep it secret like a password)
3. Set all three in Vercel and redeploy.

Until all three are set, organizers only see the **External link** option, and existing room events can't be published.
LiveKit bills by usage (participant minutes) once you go past its free plan; check **Billing** in the LiveKit dashboard
and set a usage alert. Webinar-style rooms cost less than meeting-style rooms, because attendees only receive video.

---

## After deploying, check

- [ ] Home page shows events (or the "No events on sale yet" state), with no "temporarily unavailable" error
- [ ] Sign up, sign out, sign in with email; **Continue with Google** works
- [ ] Forgot password sends an email
- [ ] Organizer: payout account verifies with your bank name; publish a paid event
- [ ] Buy with the Paystack test card; ticket appears; the organizer dashboard shows payout and commission
- [ ] `/admin` shows the commission for an `ADMIN_EMAILS` user and a 404 for everyone else
- [ ] Scanner admits the ticket once, then says "Already used"
- [ ] Online event with a Grove room: **Open host room** shows your camera; from an hour before the start, a ticket holder's
      **Join event** opens the room on their device, and a second device signed in to the same account is refused
