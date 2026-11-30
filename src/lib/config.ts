export const SITE_NAME = "Grove Ticket";
export const SITE_DESCRIPTION =
  "Find events worth showing up for, and sell tickets with verified payments and instant QR check-in.";

export const EVENT_CATEGORIES = [
  "Music",
  "Conference",
  "Workshop",
  "Arts & Culture",
  "Food & Drink",
  "Community",
  "Sports & Fitness",
  "Business",
  "Tech",
  "Nightlife",
] as const;

/** Pending orders hold inventory for this long while the buyer pays. */
export const ORDER_HOLD_MINUTES = 20;
export const MAX_TICKETS_PER_ORDER = 20;

/** Canonical public origin. Falls back to Vercel-provided URL, then localhost. */
export function appUrl(): string {
  const explicit = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function paymentsEnabled(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY);
}

/**
 * Grove rooms (built-in video for online events) run on LiveKit. All three are needed:
 * LIVEKIT_URL (wss://…), LIVEKIT_API_KEY and LIVEKIT_API_SECRET.
 */
export function roomsEnabled(): boolean {
  return Boolean(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);
}

/**
 * Which email provider is configured: Resend (RESEND_API_KEY + EMAIL_FROM) wins;
 * otherwise SMTP (SMTP_USER + SMTP_PASS, Gmail by default). Null when neither is set.
 */
export function emailProvider(): "resend" | "smtp" | null {
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) return "resend";
  if (process.env.SMTP_USER && process.env.SMTP_PASS) return "smtp";
  return null;
}

export function emailEnabled(): boolean {
  return emailProvider() !== null;
}

/** Grove Ticket's commission on paid orders, as a percentage of the order total (default 5%). */
export function platformFeePercent(): number {
  const raw = Number(process.env.PLATFORM_FEE_PERCENT ?? "5");
  return Number.isFinite(raw) && raw >= 0 && raw < 50 ? raw : 5;
}

/** Commission for an order total in minor units. */
export function platformFeeFor(total: number): number {
  return total > 0 ? Math.round((total * platformFeePercent()) / 100) : 0;
}

/** Who bears Paystack's processing fee on split payments. */
export function paystackFeeBearer(): "subaccount" | "account" {
  return process.env.PAYSTACK_FEE_BEARER === "account" ? "account" : "subaccount";
}

/**
 * Who may view platform-level reporting at /admin: an address listed in ADMIN_EMAILS (comma-separated)
 * that the account has confirmed. Without the confirmation, anyone could sign up with an admin's
 * address before that admin did and get in.
 */
export function isPlatformAdmin(user: { email: string; emailVerifiedAt: Date | null }): boolean {
  if (!user.emailVerifiedAt) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(user.email.toLowerCase());
}

/** Public contact address shown on the Privacy Policy and Terms (SUPPORT_EMAIL). Null until it is set. */
export function supportEmail(): string | null {
  const v = process.env.SUPPORT_EMAIL?.trim();
  return v ? v : null;
}

/** The legal operator named in the Privacy Policy and Terms. */
export const LEGAL_OPERATOR = "Grove Connect";
/** Bump when the Privacy Policy or Terms change materially. */
export const LEGAL_LAST_UPDATED = "29 November 2026";
