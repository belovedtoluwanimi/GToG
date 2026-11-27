import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Overridable so tests can point at a local Paystack-compatible mock. */
function base() {
  return (process.env.PAYSTACK_BASE_URL || "https://api.paystack.co").replace(/\/$/, "");
}

export class PaymentProviderError extends Error {}

function secret(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new PaymentProviderError("Paystack is not configured.");
  return key;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base()}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${secret()}`, "Content-Type": "application/json", ...init?.headers },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (err) {
    throw new PaymentProviderError(`Could not reach Paystack: ${(err as Error).message}`);
  }
  const json = (await res.json().catch(() => null)) as { status: boolean; message: string; data: T } | null;
  if (!res.ok || !json?.status) {
    throw new PaymentProviderError(json?.message || `Paystack request failed (${res.status})`);
  }
  return json.data;
}

export type InitializeInput = {
  email: string;
  amount: number; // minor units
  currency: string;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
  /** Split: organizer subaccount receives amount − transactionCharge. */
  subaccount?: string;
  /** Flat platform commission (minor units) kept in the main Grove Ticket balance. */
  transactionCharge?: number;
  /** Who bears Paystack's processing fee: the organizer ("subaccount") or the platform ("account"). */
  bearer?: "subaccount" | "account";
};

export async function initializeTransaction(input: InitializeInput): Promise<{ authorization_url: string; reference: string }> {
  return call("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amount,
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
      ...(input.subaccount
        ? { subaccount: input.subaccount, transaction_charge: input.transactionCharge ?? 0, bearer: input.bearer ?? "subaccount" }
        : {}),
    }),
  });
}

export type Bank = { name: string; code: string; currency: string; active: boolean };

export async function listBanks(currency = "NGN"): Promise<Bank[]> {
  const banks = await call<Bank[]>(`/bank?currency=${encodeURIComponent(currency)}&perPage=200`);
  return banks.filter((b) => b.active !== false).sort((a, b) => a.name.localeCompare(b.name));
}

export async function resolveAccount(accountNumber: string, bankCode: string): Promise<{ account_name: string; account_number: string }> {
  return call(`/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`);
}

type SubaccountInput = { businessName: string; bankCode: string; accountNumber: string; percentageCharge: number; email: string };

export async function createSubaccount(input: SubaccountInput): Promise<{ subaccount_code: string }> {
  return call("/subaccount", {
    method: "POST",
    body: JSON.stringify({
      business_name: input.businessName,
      settlement_bank: input.bankCode,
      account_number: input.accountNumber,
      percentage_charge: input.percentageCharge,
      primary_contact_email: input.email,
    }),
  });
}

export async function updateSubaccount(code: string, input: SubaccountInput): Promise<{ subaccount_code: string }> {
  return call(`/subaccount/${encodeURIComponent(code)}`, {
    method: "PUT",
    body: JSON.stringify({
      business_name: input.businessName,
      settlement_bank: input.bankCode,
      account_number: input.accountNumber,
      percentage_charge: input.percentageCharge,
      primary_contact_email: input.email,
    }),
  });
}

export type VerifiedTransaction = {
  status: "success" | "failed" | "abandoned" | "reversed" | "ongoing" | "pending" | "processing" | "queued";
  reference: string;
  amount: number;
  currency: string;
  gateway_response?: string;
};

export async function verifyTransaction(reference: string): Promise<VerifiedTransaction> {
  return call(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export async function refundTransaction(reference: string): Promise<void> {
  await call("/refund", { method: "POST", body: JSON.stringify({ transaction: reference }) });
}

/** Validates the x-paystack-signature header (HMAC-SHA512 of the raw body). */
export function isValidWebhookSignature(rawBody: string, signature: string | null): boolean {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !signature) return false;
  const expected = createHmac("sha512", key).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signature, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
