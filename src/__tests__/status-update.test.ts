import { describe, it, expect } from "vitest";
import { collectNumbers } from "@/lib/status-update";

describe("collectNumbers", () => {
  it("normalizes, de-duplicates, and separates invalid input", () => {
    const r = collectNumbers({ numbers: "5551234567\n(555) 123-4567\n5552345678\ngarbage" });
    // first two collapse to the same canonical number
    expect(r.accepted.sort()).toEqual(["+15551234567", "+15552345678"]);
    expect(r.invalid).toEqual(["garbage"]);
    expect(r.totalSubmitted).toBe(4);
  });

  it("merges the paste box and an uploaded list", () => {
    const r = collectNumbers({
      numbers: "5551234567",
      numbers_list: ["5552345678", "+15551234567"],
    });
    expect(r.accepted.sort()).toEqual(["+15551234567", "+15552345678"]);
  });

  it("reports nothing when input is empty", () => {
    const r = collectNumbers({ numbers: "", numbers_list: [] });
    expect(r.accepted).toEqual([]);
    expect(r.invalid).toEqual([]);
    expect(r.totalSubmitted).toBe(0);
  });
});
