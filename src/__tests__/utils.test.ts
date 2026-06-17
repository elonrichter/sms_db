import { describe, it, expect } from "vitest";
import { formatNumber, formatTimestamp, cn } from "@/lib/utils";

describe("formatNumber", () => {
  it("formats with en-US grouping and is null-safe", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(null)).toBe("0");
    expect(formatNumber(undefined)).toBe("0");
  });
});

describe("formatTimestamp", () => {
  it("renders compact UTC and handles empty/invalid input", () => {
    expect(formatTimestamp("2026-06-17T05:00:00.000Z")).toBe("2026-06-17 05:00:00Z");
    expect(formatTimestamp(null)).toBe("—");
    expect(formatTimestamp("not-a-date")).toBe("—");
  });
});

describe("cn", () => {
  it("merges and de-duplicates tailwind classes", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
    expect(cn("text-sm", false && "hidden", "font-medium")).toBe("text-sm font-medium");
  });
});
