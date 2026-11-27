import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { db, makeOrganizer, makePublishedEvent, makeUser, setupCleanDatabase } from "./helpers";
import { createOrder, startPaystackCheckout, confirmPaystackPayment } from "@/lib/services/orders";
import { setupPayoutAccount } from "@/lib/services/payouts";
import { getEventReport } from "@/lib/services/events";
import { activateOrganizer } from "@/lib/services/users";
import { orders, payoutAccounts } from "@/lib/db/schema";
import type { InitializeInput } from "@/lib/paystack";

setupCleanDatabase();
beforeAll(() => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_dummy";
  process.env.PLATFORM_FEE_PERCENT = "5";
});
afterAll(() => {
  delete process.env.PAYSTACK_SECRET_KEY;
  delete process.env.PLATFORM_FEE_PERCENT;
});

describe("commission split", () => {
  it("records the platform commission and routes the remainder to the organizer's subaccount", async () => {
    const org = await makeOrganizer();
    const [payout] = await db.select().from(payoutAccounts).where(eq(payoutAccounts.userId, org.id));
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 15_000, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 2 }]);
    expect(order.total).toBe(3_000_000); // ₦30,000 in kobo
    expect(order.platformFee).toBe(150_000); // 5% = ₦1,500
    expect(order.subaccountCode).toBe(payout.subaccountCode);

    let sent: InitializeInput | null = null;
    const url = await startPaystackCheckout(db, order, async (input) => {
      sent = input;
      return { authorization_url: "https://checkout.paystack.com/abc", reference: input.reference };
    });
    expect(url).toBe("https://checkout.paystack.com/abc");
    expect(sent).toMatchObject({
      amount: 3_000_000,
      currency: "NGN",
      subaccount: payout.subaccountCode,
      transactionCharge: 150_000,
      bearer: "subaccount",
      reference: order.reference,
    });

    await confirmPaystackPayment(db, order.reference, {
      verify: async (reference) => ({ status: "success", reference, amount: 3_000_000, currency: "NGN" }),
    });
    const report = await getEventReport(db, org.id, event.id);
    expect(report.gross).toBe(3_000_000);
    expect(report.fees).toBe(150_000);
    expect(report.net).toBe(2_850_000);
    // Correlated per-type and per-order aggregates must bind to the outer row.
    expect(report.types[0]).toMatchObject({ sold: 2, allocated: 2, checkedIn: 0 });
    expect(report.sold).toBe(2);
    expect(report.recentOrders[0].quantity).toBe(2);
  });

  it("charges no commission on free orders", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "RSVP", price: 0, quantity: 10 }]);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    expect(order.platformFee).toBe(0);
    expect(order.subaccountCode).toBeNull();
  });

  it("refuses paid orders when the organizer's payout subaccount is missing", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "Regular", price: 1000, quantity: 10 }]);
    await db.update(payoutAccounts).set({ subaccountCode: null }).where(eq(payoutAccounts.userId, org.id));
    const buyer = await makeUser();
    await expect(createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }])).rejects.toThrow(/setting up payouts/);
    const pending = await db.select().from(orders).where(eq(orders.eventId, event.id));
    expect(pending).toHaveLength(0);
  });
});

describe("payout account setup", () => {
  const banks = async () => [{ name: "Guaranty Trust Bank", code: "058", currency: "NGN", active: true }];

  it("verifies the account name with Paystack and creates, then updates, a subaccount", async () => {
    const u = await makeUser("Ada Org");
    await activateOrganizer(db, u.id, "Ada Events");
    const calls: string[] = [];
    const deps = {
      listBanks: banks,
      resolveAccount: async (n: string) => ({ account_name: "ADA OBI", account_number: n }),
      createSubaccount: async (i: { percentageCharge: number; businessName: string }) => {
        calls.push(`create:${i.businessName}:${i.percentageCharge}`);
        return { subaccount_code: "ACCT_new" };
      },
      updateSubaccount: async (code: string) => {
        calls.push(`update:${code}`);
        return { subaccount_code: code };
      },
    };
    const saved = await setupPayoutAccount(db, { id: u.id, email: u.email, organizerName: "Ada Events" }, { bankCode: "058", accountNumber: "0123456789" }, deps);
    expect(saved).toMatchObject({ accountName: "ADA OBI", bankName: "Guaranty Trust Bank", subaccountCode: "ACCT_new" });
    await setupPayoutAccount(db, { id: u.id, email: u.email, organizerName: "Ada Events" }, { bankCode: "058", accountNumber: "0123456780" }, deps);
    expect(calls).toEqual(["create:Ada Events:5", "update:ACCT_new"]);
  });

  it("rejects unknown banks, malformed numbers and unresolvable accounts", async () => {
    const u = await makeUser("Bad Org");
    const user = { id: u.id, email: u.email, organizerName: "Bad" };
    const { PaymentProviderError } = await import("@/lib/paystack");
    const deps = {
      listBanks: banks,
      resolveAccount: async () => {
        throw new PaymentProviderError("Could not resolve account name");
      },
    };
    await expect(setupPayoutAccount(db, user, { bankCode: "999", accountNumber: "0123456789" }, deps)).rejects.toThrow(/Choose your bank/);
    await expect(setupPayoutAccount(db, user, { bankCode: "058", accountNumber: "123" }, deps)).rejects.toThrow(/10-digit/);
    await expect(setupPayoutAccount(db, user, { bankCode: "058", accountNumber: "0123456789" }, deps)).rejects.toThrow(/couldn't find that account/);
    const rows = await db.select().from(payoutAccounts).where(eq(payoutAccounts.userId, u.id));
    expect(rows).toHaveLength(0);
  });
});
