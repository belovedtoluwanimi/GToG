import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  type AnyPgColumn,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const eventStatus = pgEnum("event_status", ["draft", "published"]);
export const eventFormat = pgEnum("event_format", ["in_person", "online"]);
/** Where an online event happens: Grove Ticket's own video room, or an organizer-supplied external link. */
export const onlineVenue = pgEnum("online_venue", ["room", "link"]);
/** Grove room: hosts present and attendees watch (webinar), or everyone can talk (meeting). */
export const roomStyle = pgEnum("room_style", ["webinar", "meeting"]);
export const orderStatus = pgEnum("order_status", [
  "pending", // inventory reserved, awaiting payment
  "paid", // payment verified (or free), tickets issued
  "failed", // payment failed / abandoned
  "expired", // reservation lapsed before payment
  "refund_required", // paid but could not be fulfilled (e.g. sold out after expiry)
  "refunded",
]);
export const ticketStatus = pgEnum("ticket_status", ["valid", "void"]);
export const tokenPurpose = pgEnum("token_purpose", ["verify_email", "reset_password"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    /** Null for accounts that only sign in with Google. */
    passwordHash: text("password_hash"),
    emailVerifiedAt: ts("email_verified_at"),
    /** Set when the user activates organizer tools. Shown publicly on their events. */
    organizerName: text("organizer_name"),
    /** Profile picture (a square image in the images table). */
    avatarImageId: uuid("avatar_image_id").references((): AnyPgColumn => images.id, { onDelete: "set null" }),
    /** Base32 secret for the authenticator app. Set only once two-step sign-in is switched on. */
    totpSecret: text("totp_secret"),
    /** Secret shown during setup, before the user has proved their app works. */
    totpPendingSecret: text("totp_pending_secret"),
    totpEnabledAt: ts("totp_enabled_at"),
    /** Last 30-second step accepted, so a code can't be replayed. */
    totpLastStep: integer("totp_last_step"),
    /** Sign out after this many minutes without using the app. Null means the 30-day default. */
    idleTimeoutMinutes: integer("idle_timeout_minutes"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_key").on(sql`lower(${t.email})`)],
);

/** External identities (currently Google) linked to a user. */
export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    provider: text("provider").notNull(),
    /** Stable subject identifier from the provider (Google "sub"). */
    providerAccountId: text("provider_account_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] }), index("oauth_accounts_user_idx").on(t.userId)],
);

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the session token. The raw token only ever lives in the cookie. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    /** When this device last used the app (updated at most once a minute), for automatic sign-out. */
    lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    /** SHA-256 of the emailed token. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: tokenPurpose("purpose").notNull(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("auth_tokens_user_idx").on(t.userId)],
);

/** One-time backup codes for two-step sign-in (SHA-256 hashes). */
export const recoveryCodes = pgTable(
  "recovery_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: ts("used_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("recovery_codes_user_idx").on(t.userId)],
);

/** A sign-in that passed its first step (password, Google or reset link) and now needs the app code. */
export const loginChallenges = pgTable(
  "login_challenges",
  {
    /** SHA-256 of the token in the grove_2fa cookie. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("login_challenges_user_idx").on(t.userId)],
);

export const rateLimitHits = pgTable(
  "rate_limit_hits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("rate_limit_key_idx").on(t.key, t.createdAt)],
);

export const images = pgTable("images", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  width: integer("width"),
  height: integer("height"),
  data: bytea("data").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    description: text("description").notNull().default(""),
    category: text("category").notNull(),
    status: eventStatus("status").notNull().default("draft"),
    format: eventFormat("format").notNull().default("in_person"),
    venueName: text("venue_name"),
    address: text("address"),
    city: text("city"),
    country: text("country"),
    /** Online events only. Existing events keep "link"; new ones default to "room" when rooms are configured. */
    onlineVenue: onlineVenue("online_venue").notNull().default("link"),
    roomStyle: roomStyle("room_style").notNull().default("webinar"),
    /** Set when the organizer ends the Grove room for everyone; attendees can't re-enter until it's reopened. */
    roomClosedAt: ts("room_closed_at"),
    /** External venue only. Only revealed to ticket holders and the organizer. */
    onlineUrl: text("online_url"),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    timezone: text("timezone").notNull().default("Africa/Lagos"),
    currency: text("currency").notNull().default("NGN"),
    coverImageId: uuid("cover_image_id").references(() => images.id, { onDelete: "set null" }),
    publishedAt: ts("published_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("events_slug_key").on(t.slug),
    index("events_organizer_idx").on(t.organizerId),
    index("events_public_idx").on(t.status, t.startsAt),
    check("events_time_order", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const ticketTypes = pgTable(
  "ticket_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    /** Minor units (kobo, cents). 0 = free. */
    price: integer("price").notNull(),
    quantity: integer("quantity").notNull(),
    /** Reserved by pending orders + sold by paid orders. Never exceeds quantity. */
    allocated: integer("allocated").notNull().default(0),
    maxPerOrder: integer("max_per_order").notNull().default(10),
    salesEndAt: ts("sales_end_at"),
    hidden: boolean("hidden").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("ticket_types_event_idx").on(t.eventId),
    check("ticket_types_price_nonneg", sql`${t.price} >= 0`),
    check("ticket_types_quantity_nonneg", sql`${t.quantity} >= 0`),
    check("ticket_types_allocation", sql`${t.allocated} >= 0 AND ${t.allocated} <= ${t.quantity}`),
    check("ticket_types_max_per_order", sql`${t.maxPerOrder} >= 1`),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "restrict" }),
    status: orderStatus("status").notNull().default("pending"),
    total: integer("total").notNull(),
    /** Grove Ticket commission on this order (minor units), routed to the platform's Paystack balance. */
    platformFee: integer("platform_fee").notNull().default(0),
    /** Organizer's Paystack subaccount that received the remainder of the split. */
    subaccountCode: text("subaccount_code"),
    currency: text("currency").notNull(),
    /** Unique payment reference sent to the provider. */
    reference: text("reference").notNull(),
    provider: text("provider").notNull(), // "free" | "paystack"
    /** Hosted checkout page for a pending paid order, so the buyer can resume payment. */
    checkoutUrl: text("checkout_url"),
    buyerName: text("buyer_name").notNull(),
    buyerEmail: text("buyer_email").notNull(),
    /** Whether inventory is currently held by this order. */
    holdsInventory: boolean("holds_inventory").notNull().default(true),
    expiresAt: ts("expires_at").notNull(),
    paidAt: ts("paid_at"),
    failureReason: text("failure_reason"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_reference_key").on(t.reference),
    index("orders_user_idx").on(t.userId),
    index("orders_event_idx").on(t.eventId, t.status),
    index("orders_pending_expiry_idx").on(t.expiresAt).where(sql`${t.status} = 'pending'`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    ticketTypeId: uuid("ticket_type_id")
      .notNull()
      .references(() => ticketTypes.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    unitPrice: integer("unit_price").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), check("order_items_qty", sql`${t.quantity} > 0`)],
);

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "restrict" }),
    ticketTypeId: uuid("ticket_type_id")
      .notNull()
      .references(() => ticketTypes.id, { onDelete: "restrict" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** Unguessable code encoded in the QR. */
    code: text("code").notNull(),
    holderName: text("holder_name").notNull(),
    status: ticketStatus("status").notNull().default("valid"),
    checkedInAt: ts("checked_in_at"),
    checkedInBy: uuid("checked_in_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tickets_code_key").on(t.code),
    index("tickets_owner_idx").on(t.ownerId),
    index("tickets_event_idx").on(t.eventId),
    index("tickets_order_idx").on(t.orderId),
  ],
);

/**
 * A ticket holder's live access to an online event, bound to one sign-in session (one device/browser).
 * At most one open session per ticket; see lib/services/access.ts for the policy.
 */
export const eventAccessSessions = pgTable(
  "event_access_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The sign-in session (its SHA-256 id) holding this access. Nulled when that session signs out or expires. */
    authSessionId: text("auth_session_id").references(() => sessions.id, { onDelete: "set null" }),
    /** SHA-256 of the device cookie (lib/auth/device.ts): the one device this ticket is locked to. Null on sessions from before device locking. */
    deviceKey: text("device_key"),
    /** Coarse label such as "Chrome on macOS" so holders and organizers can tell devices apart. Never the raw user agent or IP. */
    device: text("device"),
    createdAt: ts("created_at").notNull().defaultNow(),
    lastActivityAt: ts("last_activity_at").notNull().defaultNow(),
    /** The event's end: access never outlives the event. */
    expiresAt: ts("expires_at").notNull(),
    endedAt: ts("ended_at"),
    /** revoked | ticket_void | expired (older rows: replaced | signed_out) */
    endReason: text("end_reason"),
  },
  (t) => [
    uniqueIndex("event_access_sessions_open_key").on(t.ticketId).where(sql`${t.endedAt} is null`),
    index("event_access_sessions_event_idx").on(t.eventId, t.createdAt),
    index("event_access_sessions_auth_idx").on(t.authSessionId),
  ],
);

export const accessLogType = pgEnum("access_log_type", [
  "access_granted",
  "access_denied",
  "session_created",
  "session_revoked",
  "session_expired",
  "multiple_session_detected",
  "access_revoked",
  "access_restored",
]);

/** Lightweight security log for online-event access. Holds no tokens, links, IPs or raw user agents. */
export const accessLogs = pgTable(
  "access_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    ticketId: uuid("ticket_id").references(() => tickets.id, { onDelete: "cascade" }),
    /** Who acted: the attendee, or the organizer for revocations. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    type: accessLogType("type").notNull(),
    /** Short machine-readable reason, e.g. "not_owner", "replaced", "by_organizer". */
    detail: text("detail"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("access_logs_event_idx").on(t.eventId, t.createdAt), index("access_logs_ticket_idx").on(t.ticketId)],
);

export const payoutAccounts = pgTable("payout_accounts", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  bankName: text("bank_name").notNull(),
  /** Paystack bank code (from GET /bank). */
  bankCode: text("bank_code"),
  accountNumber: text("account_number").notNull(),
  /** Account holder name as returned by Paystack's account resolution. */
  accountName: text("account_name").notNull(),
  /** Paystack subaccount that receives the organizer's share of each sale automatically. */
  subaccountCode: text("subaccount_code"),
  verifiedAt: ts("verified_at"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Event = typeof events.$inferSelect;
export type TicketType = typeof ticketTypes.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Ticket = typeof tickets.$inferSelect;
