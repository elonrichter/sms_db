import { describe, it, expect, afterEach } from "vitest";
import { supabaseEnvStatus } from "@/lib/supabase/admin";

const original = { ...process.env };
afterEach(() => {
  process.env = { ...original };
});

describe("supabaseEnvStatus", () => {
  it("flags both missing vars", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const s = supabaseEnvStatus();
    expect(s.ok).toBe(false);
    expect(s.missing).toEqual(
      expect.arrayContaining(["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"])
    );
  });

  it("is ok when both are present", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    expect(supabaseEnvStatus()).toEqual({ ok: true, missing: [] });
  });
});
