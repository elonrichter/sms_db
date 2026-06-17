import { describe, it, expect } from "vitest";
import { parseFilters, applyFilters, describeFilters } from "@/lib/subscriber-query";

function mockBuilder() {
  const calls: unknown[][] = [];
  const b = {
    calls,
    in(...a: unknown[]) {
      calls.push(["in", ...a]);
      return b;
    },
    eq(...a: unknown[]) {
      calls.push(["eq", ...a]);
      return b;
    },
    ilike(...a: unknown[]) {
      calls.push(["ilike", ...a]);
      return b;
    },
  };
  return b;
}

describe("parseFilters", () => {
  it("defaults to created_at desc, limit 100, offset 0", () => {
    const f = parseFilters(new URLSearchParams());
    expect(f).toMatchObject({ sort: "created_at", dir: "desc", limit: 100, offset: 0, statuses: [] });
  });

  it("parses statuses (repeated + comma), brand, phone, sort, dir, paging", () => {
    const sp = new URLSearchParams(
      "status=opted_in&status=opted_out,cleaned&brand_id=B1&phone=555&sort=status_updated_at&dir=asc&limit=50&cursor=200"
    );
    const f = parseFilters(sp);
    expect(f.statuses).toEqual(["opted_in", "opted_out", "cleaned"]);
    expect(f.brandId).toBe("B1");
    expect(f.phone).toBe("555");
    expect(f.sort).toBe("status_updated_at");
    expect(f.dir).toBe("asc");
    expect(f.limit).toBe(50);
    expect(f.offset).toBe(200);
  });

  it("ignores unknown statuses and clamps the limit", () => {
    expect(parseFilters(new URLSearchParams("status=bogus")).statuses).toEqual([]);
    expect(parseFilters(new URLSearchParams("limit=99999")).limit).toBe(1000);
  });
});

describe("applyFilters", () => {
  it("applies status IN and brand EQ", () => {
    const b = mockBuilder();
    applyFilters(b, parseFilters(new URLSearchParams("status=opted_in&brand_id=B1")));
    expect(b.calls).toContainEqual(["in", "status", ["opted_in"]]);
    expect(b.calls).toContainEqual(["eq", "brand_id", "B1"]);
  });

  it("uses EQ for a valid phone and suffix ILIKE for a partial", () => {
    const exact = mockBuilder();
    applyFilters(exact, parseFilters(new URLSearchParams("phone=" + encodeURIComponent("+15551234567"))));
    expect(exact.calls).toContainEqual(["eq", "phone_e164", "+15551234567"]);

    const partial = mockBuilder();
    applyFilters(partial, parseFilters(new URLSearchParams("phone=234")));
    expect(partial.calls).toContainEqual(["ilike", "phone_e164", "%234"]);
  });
});

describe("describeFilters", () => {
  it("produces a readable summary", () => {
    const f = parseFilters(new URLSearchParams("status=opted_in&dir=asc"));
    expect(describeFilters(f, "Acme")).toContain("status=opted_in");
    expect(describeFilters(f, "Acme")).toContain("sort=created_at asc");
  });
});
