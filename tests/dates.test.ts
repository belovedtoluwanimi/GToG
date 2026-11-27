import { describe, expect, it } from "vitest";
import { utcToZonedLocal, zonedLocalToUtc } from "@/lib/dates";
import { formatTicketCode, generateTicketCode, normalizeTicketCode } from "@/lib/auth/tokens";
import { formatMoney } from "@/lib/money";

describe("time zones", () => {
  it("round-trips wall-clock times", () => {
    expect(zonedLocalToUtc("2026-12-05T18:00", "Africa/Lagos")?.toISOString()).toBe("2026-12-05T17:00:00.000Z");
    expect(zonedLocalToUtc("2026-07-01T09:30", "America/New_York")?.toISOString()).toBe("2026-07-01T13:30:00.000Z");
    expect(zonedLocalToUtc("2026-01-01T09:30", "America/New_York")?.toISOString()).toBe("2026-01-01T14:30:00.000Z");
    expect(utcToZonedLocal(new Date("2026-12-05T17:00:00Z"), "Africa/Lagos")).toBe("2026-12-05T18:00");
    expect(zonedLocalToUtc("garbage", "UTC")).toBeNull();
  });
});

describe("ticket codes", () => {
  it("generates readable codes and normalises human input", () => {
    const code = generateTicketCode();
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
    expect(normalizeTicketCode(formatTicketCode(code).toLowerCase())).toBe(code);
    expect(normalizeTicketCode(" grove:abcd-efgh-ijkl ")).toBe("ABCDEFGH1JK1");
  });
});

describe("money", () => {
  it("formats minor units", () => {
    expect(formatMoney(0, "NGN")).toBe("Free");
    expect(formatMoney(250000, "NGN")).toBe("₦2,500");
    expect(formatMoney(1050, "USD")).toBe("$10.50");
  });
});
