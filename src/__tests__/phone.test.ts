import { describe, it, expect } from "vitest";
import { toE164, isE164, parseNumberLines, normalizePhoneList } from "@/lib/phone";

describe("toE164", () => {
  it("normalizes bare US 10-digit numbers", () => {
    expect(toE164("5551234567")).toBe("+15551234567");
    expect(toE164("(555) 123-4567")).toBe("+15551234567");
    expect(toE164("555.123.4567")).toBe("+15551234567");
  });

  it("normalizes 11-digit US numbers with leading 1", () => {
    expect(toE164("15551234567")).toBe("+15551234567");
    expect(toE164("1 (555) 123-4567")).toBe("+15551234567");
  });

  it("keeps already-formatted E.164 numbers", () => {
    expect(toE164("+15551234567")).toBe("+15551234567");
    expect(toE164("+447911123456")).toBe("+447911123456");
  });

  it("treats a 00 trunk prefix as +", () => {
    expect(toE164("00447911123456")).toBe("+447911123456");
  });

  it("rejects empty, junk, and out-of-range values", () => {
    expect(toE164("")).toBeNull();
    expect(toE164("   ")).toBeNull();
    expect(toE164("abc")).toBeNull();
    expect(toE164("+0123456789")).toBeNull(); // leading 0 after + is invalid
    expect(toE164("+1")).toBeNull(); // too short
  });
});

describe("isE164", () => {
  it("matches the canonical regex", () => {
    expect(isE164("+15551234567")).toBe(true);
    expect(isE164("15551234567")).toBe(false); // missing +
    expect(isE164("+0123")).toBe(false);
  });
});

describe("parseNumberLines", () => {
  it("splits on newlines, commas, and semicolons and trims", () => {
    expect(parseNumberLines("a\nb, c; d\n\n e ")).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("normalizePhoneList", () => {
  it("separates accepted (canonical) from rejected (raw)", () => {
    const { accepted, rejected } = normalizePhoneList(["5551234567", "+15552345678", "nope"]);
    expect(accepted).toEqual(["+15551234567", "+15552345678"]);
    expect(rejected).toEqual(["nope"]);
  });
});
