import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getPlatformReport } from "@/lib/services/admin";
import { isPlatformAdmin, platformFeePercent } from "@/lib/config";
import { formatMoney } from "@/lib/money";
import { Stat } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export const metadata: Metadata = { title: "Platform", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireUser();
  if (!isPlatformAdmin(user.email)) notFound(); // indistinguishable from a missing page
  const r = await getPlatformReport(getDb());
  const fmt = (k: "gross" | "commission") =>
    r.totals.length ? r.totals.map((t) => formatMoney(t[k], t.currency, { free: false })).join(" · ") : formatMoney(0, "NGN", { free: false });
  const orderCount = r.totals.reduce((a, t) => a + t.orders, 0);

  return (
    <div className="container-page py-10 md:py-12">
      <p className="eyebrow text-grove-700">Grove Ticket platform</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Commission & revenue</h1>
      <p className="mt-2 text-ink-500">Current commission rate: {platformFeePercent()}% of paid orders, collected automatically through Paystack split payments.</p>

      <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Commission earned" value={<span className="text-2xl">{fmt("commission")}</span>} />
        <Stat label="Gross ticket sales" value={<span className="text-2xl">{fmt("gross")}</span>} hint={`${orderCount} paid orders`} />
        <Stat label="Organizers" value={r.counts.organizers} hint={`${r.counts.users} accounts`} />
        <Stat label="Published events" value={r.counts.published} />
      </dl>

      <section className="mt-10" aria-labelledby="org-heading">
        <h2 id="org-heading" className="text-lg font-semibold">
          By organizer
        </h2>
        {r.byOrganizer.length === 0 ? (
          <EmptyState className="mt-4" title="No paid orders yet" description="Commission appears here as soon as the first paid ticket sells." />
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-ivory-300 bg-ivory-50">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="border-b border-ivory-300 text-left text-xs text-ink-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Organizer</th>
                  <th scope="col" className="px-4 py-3 font-medium">Orders</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Gross</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Commission</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Organizer share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-300">
                {r.byOrganizer.map((o) => (
                  <tr key={`${o.email}-${o.currency}`}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{o.organizer}</p>
                      <p className="text-xs text-ink-500">{o.email}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{o.orders}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatMoney(o.gross, o.currency, { free: false })}</td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-grove-700">{formatMoney(o.commission, o.currency, { free: false })}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatMoney(o.gross - o.commission, o.currency, { free: false })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {r.attention.length ? (
        <section className="mt-10" aria-labelledby="att-heading">
          <h2 id="att-heading" className="text-lg font-semibold text-warn-600">
            Payments needing a manual refund
          </h2>
          <ul className="mt-4 divide-y divide-ivory-300 rounded-lg border border-warn-600/20 bg-warn-50 text-sm">
            {r.attention.map((a) => (
              <li key={a.reference} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                <span className="font-mono text-xs">{a.reference}</span>
                <span>{formatMoney(a.total, a.currency)}</span>
                <span className="w-full text-xs text-ink-600">{a.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
