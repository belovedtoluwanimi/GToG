"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { Field, FormMessage, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/Toaster";
import { addTicketTypeAction, deleteTicketTypeAction, updateTicketTypeAction } from "@/lib/actions/organizer";
import { formatMoney } from "@/lib/money";
import type { FormState } from "@/lib/actions/state";

export type EditorTicketType = {
  id: string;
  name: string;
  description: string;
  price: number;
  quantity: number;
  allocated: number;
  sold: number;
  maxPerOrder: number;
  salesEndLocal: string;
  hidden: boolean;
};

export function TicketTypesEditor({ eventId, currency, types }: { eventId: string; currency: string; types: EditorTicketType[] }) {
  const [editing, setEditing] = useState<string | null>(types.length === 0 ? "new" : null);
  return (
    <div className="space-y-3">
      {types.length === 0 && editing !== "new" ? (
        <p className="rounded-md bg-ivory-200 p-4 text-sm text-ink-600">No tickets yet. Add at least one to publish.</p>
      ) : null}
      <ul className="space-y-3">
        {types.map((t) =>
          editing === t.id ? (
            <li key={t.id} className="rounded-lg border border-grove-500 bg-ivory-50 p-5 shadow-raised">
              <TicketTypeForm
                action={updateTicketTypeAction.bind(null, eventId, t.id)}
                currency={currency}
                defaults={t}
                submitLabel="Save ticket"
                onDone={() => setEditing(null)}
                onCancel={() => setEditing(null)}
                minQuantity={t.allocated}
              />
            </li>
          ) : (
            <li key={t.id} className="flex flex-wrap items-center gap-4 rounded-lg border border-ivory-300 bg-ivory-50 p-4 sm:p-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{t.name}</p>
                  {t.hidden ? (
                    <Badge>
                      <EyeOff className="size-3" aria-hidden /> Hidden
                    </Badge>
                  ) : null}
                  {t.allocated >= t.quantity ? <Badge tone="dark">Sold out</Badge> : null}
                </div>
                <p className="mt-0.5 text-sm text-ink-500">
                  <span className="font-medium text-ink-800">{formatMoney(t.price, currency)}</span> · {t.sold} sold of {t.quantity}
                  {t.allocated > t.sold ? ` · ${t.allocated - t.sold} held in checkout` : ""} · max {t.maxPerOrder} per person
                </p>
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => setEditing(t.id)} icon={<Pencil className="size-3.5" />}>
                  Edit
                </Button>
                {t.allocated === 0 && t.sold === 0 ? (
                  <ConfirmDialog
                    title={`Delete “${t.name}”?`}
                    description="This ticket type has no sales, so it can be removed."
                    confirmLabel="Delete"
                    action={deleteTicketTypeAction}
                    hiddenFields={{ eventId, ticketTypeId: t.id }}
                    trigger={{ label: "Delete", variant: "ghost", className: "h-9 px-3 text-sm", icon: <Trash2 className="size-3.5" />, ariaLabel: `Delete ${t.name}` }}
                  />
                ) : null}
              </div>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <div className="rounded-lg border border-grove-500 bg-ivory-50 p-5 shadow-raised">
          <TicketTypeForm
            action={addTicketTypeAction.bind(null, eventId)}
            currency={currency}
            submitLabel="Add ticket"
            onDone={() => setEditing(null)}
            onCancel={types.length ? () => setEditing(null) : undefined}
          />
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setEditing("new")} icon={<Plus className="size-4" />}>
          Add ticket type
        </Button>
      )}
    </div>
  );
}

function TicketTypeForm({
  action,
  currency,
  defaults,
  submitLabel,
  onDone,
  onCancel,
  minQuantity = 1,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  currency: string;
  defaults?: EditorTicketType;
  submitLabel: string;
  onDone: () => void;
  onCancel?: () => void;
  minQuantity?: number;
}) {
  const [state, formAction] = useActionState(action, {});
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (state.success) {
      toast(state.success);
      done.current();
    }
  }, [state]);
  const e = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Ticket name" error={e.name}>
          {(p) => <Input {...p} name="name" defaultValue={defaults?.name} placeholder="General admission" required maxLength={60} autoFocus />}
        </Field>
        <Field label={`Price (${currency})`} error={e.price} hint="Use 0 for a free ticket.">
          {(p) => <Input {...p} name="price" inputMode="decimal" defaultValue={defaults ? String(defaults.price / 100) : "0"} required />}
        </Field>
        <Field label="Quantity available" error={e.quantity} hint={defaults && defaults.allocated > 0 ? `At least ${defaults.allocated} (already sold or held)` : undefined}>
          {(p) => <Input {...p} name="quantity" type="number" min={minQuantity} defaultValue={defaults?.quantity ?? 100} required />}
        </Field>
        <Field label="Limit per person" error={e.maxPerOrder}>
          {(p) => <Input {...p} name="maxPerOrder" type="number" min={1} max={20} defaultValue={defaults?.maxPerOrder ?? 10} required />}
        </Field>
        <Field label="Sales end" error={e.salesEndAt} hint="Leave empty to sell until the event ends." optional>
          {(p) => <Input {...p} name="salesEndAt" type="datetime-local" defaultValue={defaults?.salesEndLocal ?? ""} />}
        </Field>
        <Field label="Description" error={e.description} optional>
          {(p) => <Input {...p} name="description" defaultValue={defaults?.description} placeholder="What's included" maxLength={240} />}
        </Field>
      </div>
      {defaults && defaults.sold > 0 ? (
        <p className="text-xs text-ink-500">Price changes apply to new orders only. Tickets already sold keep their original price.</p>
      ) : null}
      <label className="flex items-center gap-2.5 text-sm text-ink-700">
        <input type="checkbox" name="hidden" defaultChecked={defaults?.hidden} className="size-4 accent-grove-600" />
        Hide from the event page (stops new sales of this type)
      </label>
      <div className="flex gap-2">
        <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
