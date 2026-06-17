import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, generatePassword } from "@/lib/auth/password";

describe("password hashing (argon2id)", () => {
  it("produces an argon2id PHC hash that verifies", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword("correct horse battery staple", hash)).toBe(true);
  });

  it("rejects the wrong password", async () => {
    const hash = await hashPassword("right");
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });

  it("returns false (never throws) on a malformed hash", async () => {
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
  });
});

describe("generatePassword", () => {
  it("honors the requested length and uses the unambiguous alphabet", () => {
    const pw = generatePassword(24);
    expect(pw.length).toBe(24);
    expect(/^[A-HJ-NP-Za-km-z2-9]+$/.test(pw)).toBe(true); // no 0/O/1/l/I
  });
});
