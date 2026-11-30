import { z } from "zod";
import { CURRENCIES } from "./money";
import { EVENT_CATEGORIES, MAX_TICKETS_PER_ORDER } from "./config";
import { TIMEZONES } from "./dates";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email is too long")
  .email("Enter a valid email address");

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export const nameSchema = z.string().trim().min(2, "Enter your name").max(80, "Name is too long");

export const signupSchema = z.object({ name: nameSchema, email: emailSchema, password: passwordSchema });
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password").max(128) });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time");

export const eventInputSchema = z
  .object({
    title: z.string().trim().min(3, "Give your event a title").max(120, "Keep the title under 120 characters"),
    summary: z.string().trim().max(200, "Keep the summary under 200 characters").default(""),
    description: z.string().trim().max(10_000, "Description is too long").default(""),
    category: z.enum(EVENT_CATEGORIES, { message: "Choose a category" }),
    format: z.enum(["in_person", "online"]),
    venueName: optionalText(120),
    address: optionalText(200),
    city: optionalText(80),
    country: optionalText(80),
    onlineVenue: z.enum(["room", "link"]).default("link"),
    roomStyle: z.enum(["webinar", "meeting"]).default("webinar"),
    onlineUrl: z
      .string()
      .trim()
      .max(500)
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .optional()
      .refine((v) => !v || /^https:\/\/\S+$/i.test(v), "Use a full https:// link"),
    startsAt: localDateTime,
    endsAt: localDateTime,
    timezone: z.enum(TIMEZONES),
    currency: z.enum(CURRENCIES),
    coverImageId: z.string().uuid().nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.format === "in_person" && !v.venueName) {
      ctx.addIssue({ code: "custom", path: ["venueName"], message: "Add the venue name" });
    }
    if (v.format === "in_person" && !v.city) {
      ctx.addIssue({ code: "custom", path: ["city"], message: "Add the city" });
    }
  });
export type EventInput = z.infer<typeof eventInputSchema>;

export const ticketTypeInputSchema = z.object({
  name: z.string().trim().min(1, "Name the ticket").max(60, "Keep it under 60 characters"),
  description: z.string().trim().max(240, "Keep it under 240 characters").default(""),
  price: z.coerce
    .number({ message: "Enter a price" })
    .min(0, "Price can't be negative")
    .max(100_000_000, "Price is too high")
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Use at most 2 decimals"),
  quantity: z.coerce.number({ message: "Enter a quantity" }).int("Use a whole number").min(1, "At least 1").max(1_000_000),
  maxPerOrder: z.coerce.number().int().min(1, "At least 1").max(MAX_TICKETS_PER_ORDER, `At most ${MAX_TICKETS_PER_ORDER}`),
  salesEndAt: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v), "Choose a date and time"),
  hidden: z.coerce.boolean().default(false),
});
export type TicketTypeInput = z.infer<typeof ticketTypeInputSchema>;

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}
