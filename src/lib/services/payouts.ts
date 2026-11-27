import "server-only";
import { eq } from "drizzle-orm";
import type { DbOrTx } from "../db";
import { payoutAccounts } from "../db/schema";
import { paymentsEnabled, platformFeePercent } from "../config";
import { UserError } from "../errors";
import {
  createSubaccount,
  listBanks,
  PaymentProviderError,
  resolveAccount,
  updateSubaccount,
  type Bank,
} from "../paystack";

export type PayoutDeps = {
  listBanks?: typeof listBanks;
  resolveAccount?: typeof resolveAccount;
  createSubaccount?: typeof createSubaccount;
  updateSubaccount?: typeof updateSubaccount;
};

let bankCache: { at: number; banks: Bank[] } | null = null;

/** Paystack's bank list, cached in memory for 6 hours. */
export async function getBanks(deps: PayoutDeps = {}): Promise<Bank[]> {
  if (bankCache && Date.now() - bankCache.at < 6 * 3600_000) return bankCache.banks;
  const banks = await (deps.listBanks ?? listBanks)("NGN");
  bankCache = { at: Date.now(), banks };
  return banks;
}

function assertAccountNumber(n: string) {
  if (!/^\d{10}$/.test(n)) throw new UserError("Enter the 10-digit account number.", { accountNumber: "Use the 10-digit NUBAN" });
}

/** Looks up the account holder's name so the organizer can confirm it before saving. */
export async function previewAccountName(bankCode: string, accountNumber: string, deps: PayoutDeps = {}) {
  if (!paymentsEnabled()) throw new UserError("Payments aren't configured on this deployment yet.");
  assertAccountNumber(accountNumber);
  try {
    const res = await (deps.resolveAccount ?? resolveAccount)(accountNumber, bankCode);
    return res.account_name;
  } catch (err) {
    if (err instanceof PaymentProviderError) {
      throw new UserError("We couldn't find that account. Check the bank and account number.", { accountNumber: "Account not found" });
    }
    throw err;
  }
}

/**
 * Verifies the bank account with Paystack, then creates (or updates) the organizer's Paystack
 * subaccount. Every paid order for their events is split: Grove Ticket's commission stays in the
 * platform balance and the rest settles automatically to this account.
 */
export async function setupPayoutAccount(
  db: DbOrTx,
  user: { id: string; email: string; organizerName: string },
  input: { bankCode: string; accountNumber: string },
  deps: PayoutDeps = {},
) {
  if (!paymentsEnabled()) throw new UserError("Payments aren't configured on this deployment yet, so payouts can't be set up.");
  const accountNumber = input.accountNumber.replace(/\s/g, "");
  assertAccountNumber(accountNumber);
  const banks = await getBanks(deps);
  const bank = banks.find((b) => b.code === input.bankCode);
  if (!bank) throw new UserError("Choose your bank from the list.", { bankCode: "Choose your bank" });

  const accountName = await previewAccountName(bank.code, accountNumber, deps);
  const [existing] = await db.select().from(payoutAccounts).where(eq(payoutAccounts.userId, user.id)).limit(1);
  const payload = {
    businessName: user.organizerName,
    bankCode: bank.code,
    accountNumber,
    percentageCharge: platformFeePercent(),
    email: user.email,
  };
  let subaccountCode: string;
  try {
    subaccountCode = existing?.subaccountCode
      ? (await (deps.updateSubaccount ?? updateSubaccount)(existing.subaccountCode, payload)).subaccount_code
      : (await (deps.createSubaccount ?? createSubaccount)(payload)).subaccount_code;
  } catch (err) {
    if (err instanceof PaymentProviderError) {
      console.error("[payouts] subaccount setup failed", err.message);
      throw new UserError(`Paystack couldn't set up payouts for this account: ${err.message}`);
    }
    throw err;
  }

  const values = {
    userId: user.id,
    bankName: bank.name,
    bankCode: bank.code,
    accountNumber,
    accountName,
    subaccountCode,
    verifiedAt: new Date(),
    updatedAt: new Date(),
  };
  await db.insert(payoutAccounts).values(values).onConflictDoUpdate({ target: payoutAccounts.userId, set: values });
  return values;
}
