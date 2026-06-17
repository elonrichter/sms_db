import { describe, it, expect } from "vitest";
import { ingestSchema } from "@/lib/validation/ingest";
import {
  loginSchema,
  createUserSchema,
  createBrandSchema,
  createTokenSchema,
  statusUpdateSchema,
} from "@/lib/validation/admin";

describe("ingestSchema", () => {
  const valid = {
    phone_e164: "+15551234567",
    consent_marketing: true,
    consent_terms: true,
    consent_text_version: "v1",
    form_url: "https://brand.example/optin",
  };

  it("accepts a well-formed opt-in", () => {
    expect(ingestSchema.safeParse(valid).success).toBe(true);
  });

  it("requires consent_marketing to be a boolean", () => {
    const { consent_marketing, ...rest } = valid;
    void consent_marketing;
    expect(ingestSchema.safeParse(rest).success).toBe(false);
  });

  it("rejects a non-URL form_url", () => {
    expect(ingestSchema.safeParse({ ...valid, form_url: "not a url" }).success).toBe(false);
  });
});

describe("admin schemas", () => {
  it("loginSchema requires nickname + password", () => {
    expect(loginSchema.safeParse({ nickname: "a", password: "b" }).success).toBe(true);
    expect(loginSchema.safeParse({ nickname: "a" }).success).toBe(false);
  });

  it("createUserSchema enforces nickname charset and defaults role", () => {
    const ok = createUserSchema.safeParse({ nickname: "owner_1" });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.role).toBe("user");
    expect(createUserSchema.safeParse({ nickname: "bad nick!" }).success).toBe(false);
  });

  it("createBrandSchema enforces a lowercase slug", () => {
    expect(createBrandSchema.safeParse({ slug: "acme", name: "Acme" }).success).toBe(true);
    expect(createBrandSchema.safeParse({ slug: "Acme!", name: "Acme" }).success).toBe(false);
  });

  it("createTokenSchema requires a uuid brand_id", () => {
    expect(
      createTokenSchema.safeParse({ brand_id: "123e4567-e89b-12d3-a456-426614174000" }).success
    ).toBe(true);
    expect(createTokenSchema.safeParse({ brand_id: "nope" }).success).toBe(false);
  });

  it("statusUpdateSchema constrains target_status and source", () => {
    expect(
      statusUpdateSchema.safeParse({ target_status: "opted_out", source: "feedback_import" }).success
    ).toBe(true);
    expect(
      statusUpdateSchema.safeParse({ target_status: "deleted", source: "feedback_import" }).success
    ).toBe(false);
  });
});
