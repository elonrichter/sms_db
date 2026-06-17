import { describe, it, expect } from "vitest";
import { sha256Hex, generateBrandToken, tokenPrefix } from "@/lib/tokens";

describe("sha256Hex", () => {
  it("matches the known SHA-256 vector for 'abc'", async () => {
    expect(await sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});

describe("generateBrandToken", () => {
  it("uses the tok_live_ prefix and is unique per call", () => {
    const a = generateBrandToken();
    const b = generateBrandToken();
    expect(a.startsWith("tok_live_")).toBe(true);
    expect(a.length).toBe("tok_live_".length + 40);
    expect(a).not.toBe(b);
  });
});

describe("tokenPrefix", () => {
  it("returns the first 16 characters", () => {
    const t = generateBrandToken();
    expect(tokenPrefix(t)).toBe(t.slice(0, 16));
    expect(tokenPrefix(t).length).toBe(16);
  });
});
