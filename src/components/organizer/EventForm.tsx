"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Link2, MapPin, MonitorPlay, Presentation, Users, Wifi } from "lucide-react";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { toast } from "@/components/ui/Toaster";
import { CoverUploader } from "./CoverUploader";
import { EVENT_CATEGORIES } from "@/lib/config";
import { CURRENCIES } from "@/lib/money";
import { TIMEZONES } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { FormState } from "@/lib/actions/state";

export type EventFormDefaults = {
  title: string;
  summary: string;
  description: string;
  category: string;
  format: "in_person" | "online";
  venueName: string;
  address: string;
  city: string;
  country: string;
  onlineVenue: "room" | "link";
  roomStyle: "webinar" | "meeting";
  onlineUrl: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  currency: string;
  coverImageId: string | null;
};

export function EventForm({
  action,
  defaults,
  submitLabel,
  currencyLocked,
  roomsAvailable = false,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  defaults: EventFormDefaults;
  submitLabel: string;
  currencyLocked?: boolean;
  /** Whether Grove rooms (built-in video) can be chosen on this deployment. */
  roomsAvailable?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const v = { ...defaults, ...(state.values ?? {}) } as EventFormDefaults;
  const [format, setFormat] = useState<EventFormDefaults["format"]>(defaults.format);
  const [venue, setVenue] = useState<EventFormDefaults["onlineVenue"]>(roomsAvailable ? defaults.onlineVenue : "link");
  const e = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.success) toast(state.success);
  }, [state]);

  return (
    <form action={formAction} className="space-y-10" noValidate>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}

      <Fieldset title="Basics" description="What people see first in listings and on your event page.">
        <Field label="Event title" error={e.title}>
          {(p) => <Input {...p} name="title" defaultValue={v.title} required maxLength={120} placeholder="e.g. Rooftop Sessions: Vol. 3" />}
        </Field>
        <Field label="Short summary" error={e.summary} hint="One or two sentences. Up to 200 characters." optional>
          {(p) => <Input {...p} name="summary" defaultValue={v.summary} maxLength={200} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Category" error={e.category}>
            {(p) => (
              <Select {...p} name="category" defaultValue={v.category || ""} required>
                <option value="" disabled>
                  Choose a category
                </option>
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-ink-800">Cover image</p>
          <CoverUploader name="coverImageId" defaultImageId={v.coverImageId} error={e.coverImageId} />
        </div>
        <Field label="Description" error={e.description} hint="Line-up, schedule, what's included, dress code, age limits…" optional>
          {(p) => <Textarea {...p} name="description" defaultValue={v.description} rows={8} maxLength={10000} />}
        </Field>
      </Fieldset>

      <Fieldset title="Date & time" description="Shown to guests in the event's time zone.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Starts" error={e.startsAt}>
            {(p) => <Input {...p} type="datetime-local" name="startsAt" defaultValue={v.startsAt} required />}
          </Field>
          <Field label="Ends" error={e.endsAt}>
            {(p) => <Input {...p} type="datetime-local" name="endsAt" defaultValue={v.endsAt} required />}
          </Field>
        </div>
        <Field label="Time zone" error={e.timezone}>
          {(p) => (
            <Select {...p} name="timezone" defaultValue={v.timezone}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz.replace("_", " ")}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </Fieldset>

      <Fieldset title="Location">
        <div role="radiogroup" aria-label="Event format" className="grid grid-cols-2 gap-2 sm:max-w-sm">
          {(
            [
              ["in_person", "In person", MapPin],
              ["online", "Online", Wifi],
            ] as const
          ).map(([value, label, Icon]) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-grove-500",
                format === value ? "border-grove-600 bg-grove-50 text-grove-800" : "border-ivory-400 bg-ivory-50 text-ink-600 hover:border-ink-300",
              )}
            >
              <input type="radio" name="format" value={value} checked={format === value} onChange={() => setFormat(value)} className="sr-only" />
              <Icon className="size-4" aria-hidden /> {label}
            </label>
          ))}
        </div>
        {format === "in_person" ? (
          <>
            <Field label="Venue name" error={e.venueName}>
              {(p) => <Input {...p} name="venueName" defaultValue={v.venueName} placeholder="e.g. Muri Okunola Park" />}
            </Field>
            <Field label="Street address" error={e.address} optional>
              {(p) => <Input {...p} name="address" defaultValue={v.address} autoComplete="street-address" />}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="City" error={e.city}>
                {(p) => <Input {...p} name="city" defaultValue={v.city} autoComplete="address-level2" />}
              </Field>
              <Field label="Country" error={e.country} optional>
                {(p) => <Input {...p} name="country" defaultValue={v.country} autoComplete="country-name" />}
              </Field>
            </div>
          </>
        ) : (
          <>
            <ChoiceGroup
              label="Where it happens"
              name="onlineVenue"
              value={venue}
              onChange={setVenue}
              error={e.onlineVenue}
              options={[
                {
                  value: "room",
                  label: "Grove room",
                  icon: MonitorPlay,
                  hint: roomsAvailable
                    ? "Video inside Grove Ticket. Only ticket holders get in, one device per ticket, and nothing to share or forward."
                    : "Not available on this deployment yet.",
                  disabled: !roomsAvailable,
                },
                { value: "link", label: "External link", icon: Link2, hint: "Zoom, Google Meet, YouTube Live… Once someone has the link, they can pass it on." },
              ]}
            />
            {venue === "room" ? (
              <ChoiceGroup
                label="Room style"
                name="roomStyle"
                value={v.roomStyle}
                error={e.roomStyle}
                options={[
                  { value: "webinar", label: "Webinar", icon: Presentation, hint: "You (and anyone you invite to speak) present. Attendees watch, chat and raise a hand." },
                  { value: "meeting", label: "Meeting", icon: Users, hint: "Everyone can turn on their camera and microphone. Best for small groups." },
                ]}
              />
            ) : (
              <Field
                label="Joining link"
                error={e.onlineUrl}
                hint="Needed before you publish. Ticket holders join through their ticket, which marks them as attended, and are emailed if you change it."
                optional
              >
                {(p) => <Input {...p} type="url" name="onlineUrl" defaultValue={v.onlineUrl} placeholder="https://" inputMode="url" />}
              </Field>
            )}
          </>
        )}
      </Fieldset>

      <Fieldset title="Currency" description="All ticket prices for this event use this currency.">
        <Field label="Currency" error={e.currency} hint={currencyLocked ? "Locked because orders have been placed." : undefined}>
          {(p) => (
            <>
              <Select {...p} name={currencyLocked ? undefined : "currency"} defaultValue={v.currency} disabled={currencyLocked} className="sm:max-w-48">
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
              {currencyLocked ? <input type="hidden" name="currency" value={v.currency} /> : null}
            </>
          )}
        </Field>
      </Fieldset>

      <div className="sticky bottom-0 -mx-5 flex justify-end gap-3 border-t border-ivory-300 bg-ivory-100/95 px-5 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <SubmitButton size="lg" pendingLabel="Saving…">
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}

function Fieldset({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-6 border-t border-ivory-300 pt-8 first-of-type:border-0 first-of-type:pt-0 lg:grid-cols-[14rem_1fr]">
      <div>
        <h2 id={id} className="font-display text-base font-semibold">{title}</h2>
        {description ? <p className="mt-1 text-sm text-ink-500">{description}</p> : null}
      </div>
      <div className="min-w-0 space-y-5">{children}</div>
    </section>
  );
}

type Choice<T extends string> = { value: T; label: string; icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>; hint: string; disabled?: boolean };

/** Card-style radio group. Controlled when `onChange` is given, otherwise keeps its own state. */
function ChoiceGroup<T extends string>({
  label,
  name,
  value,
  onChange,
  options,
  error,
}: {
  label: string;
  name: string;
  value: T;
  onChange?: (v: T) => void;
  options: Choice<T>[];
  error?: string;
}) {
  const [own, setOwn] = useState<T>(value);
  const current = onChange ? value : own;
  const labelId = useId();
  return (
    <div>
      <p id={labelId} className="text-sm font-medium text-ink-800">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={labelId} className="mt-2 grid gap-2 sm:grid-cols-2">
        {options.map(({ value: optionValue, label: optionLabel, icon: Icon, hint, disabled }) => (
          <label
            key={optionValue}
            className={cn(
              "flex gap-3 rounded-md border px-3.5 py-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-grove-500",
              disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
              current === optionValue ? "border-grove-600 bg-grove-50" : "border-ivory-400 bg-ivory-50 hover:border-ink-300",
            )}
          >
            <input
              type="radio"
              name={name}
              value={optionValue}
              checked={current === optionValue}
              disabled={disabled}
              onChange={() => (onChange ? onChange(optionValue) : setOwn(optionValue))}
              className="sr-only"
            />
            <Icon className={cn("mt-0.5 size-4 shrink-0", current === optionValue ? "text-grove-700" : "text-ink-500")} aria-hidden />
            <span>
              <span className={cn("block font-medium", current === optionValue ? "text-grove-800" : "text-ink-800")}>{optionLabel}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-ink-500">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p className="mt-1.5 text-[0.8125rem] text-danger-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
