import { admin, supabaseEnvStatus } from "@/lib/supabase/admin";
import { ok } from "@/lib/http";

export const runtime = "nodejs";

// Lightweight connectivity probe — open in a browser to see whether THIS deployment can
// actually reach its Supabase project. Reveals nothing sensitive (host is NEXT_PUBLIC; a
// user count, not data). Useful for diagnosing "login says invalid" = really a DB-read fail.
export async function GET() {
  const env = supabaseEnvStatus();
  if (!env.ok) {
    return ok({ db_ok: false, reason: "env_missing", missing: env.missing });
  }

  let host = "unknown-host";
  try {
    host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).host;
  } catch {
    // leave default
  }

  const { count, error } = await admin().from("app_users").select("id", { count: "exact" }).limit(1);
  if (error) {
    return ok({
      db_ok: false,
      host,
      error: { code: error.code, message: error.message },
      hint: "SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL must both be from this project; then Redeploy.",
    });
  }

  return ok({ db_ok: true, host, user_count: count ?? 0 });
}
