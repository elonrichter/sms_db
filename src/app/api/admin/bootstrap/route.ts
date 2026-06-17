import { admin, supabaseEnvStatus } from "@/lib/supabase/admin";
import { hashPassword, generatePassword } from "@/lib/auth/password";
import { createUserSchema } from "@/lib/validation/admin";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// One-time bootstrap of the first super-admin. Works ONLY while zero users exist
// and only with the correct ADMIN_BOOTSTRAP_SECRET. Solves the chicken-and-egg of
// "super-admins create users" on a fresh deploy. Rotate/remove the secret after.
export async function POST(req: Request) {
  try {
    const secret = process.env.ADMIN_BOOTSTRAP_SECRET;
    if (!secret) return fail(500, "not_configured", "ADMIN_BOOTSTRAP_SECRET is not set.");

    const provided = req.headers.get("x-bootstrap-secret") || "";
    if (provided !== secret) return fail(401, "unauthorized", "Invalid bootstrap secret.");

    // Secret-guarded setup endpoint → surface the real cause to speed up first deploy.
    const env = supabaseEnvStatus();
    if (!env.ok) {
      return fail(
        500,
        "supabase_not_configured",
        `Missing Supabase env on the server: ${env.missing.join(", ")}. Set them in Vercel and redeploy.`
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = createUserSchema.safeParse({ nickname: body?.nickname, role: "super_admin" });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return fail(422, "validation_error", first?.message ?? "Invalid nickname.");
    }

    const db = admin();
    // Non-HEAD select so any PostgREST error carries a body — a HEAD request has no
    // body, which masks the real cause as {"message":""}.
    const { count, error: countErr } = await db
      .from("app_users")
      .select("id", { count: "exact" })
      .limit(1);
    if (countErr) {
      let host = "unknown-host";
      try {
        host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).host;
      } catch {
        // leave default
      }
      const detail = {
        code: countErr.code,
        message: countErr.message,
        details: (countErr as { details?: string }).details,
        hint: (countErr as { hint?: string }).hint,
      };
      return fail(
        500,
        "db_not_ready",
        `Cannot read app_users on ${host}: ${JSON.stringify(detail)}. ` +
          `The URL and SUPABASE_SERVICE_ROLE_KEY must both be from this same project, ` +
          `and migrations must have run on it.`
      );
    }
    if ((count ?? 0) > 0) {
      return fail(409, "already_bootstrapped", "Users already exist; bootstrap is disabled.");
    }

    const password = generatePassword();
    const password_hash = await hashPassword(password);
    const { data: user, error } = await db
      .from("app_users")
      .insert({ nickname: parsed.data.nickname, password_hash, role: "super_admin" })
      .select("id, nickname, role")
      .single();
    if (error) {
      if (error.code === "23505") return fail(409, "nickname_taken", "Nickname already exists.");
      return fail(500, "db_error", `Insert failed (${error.code}: ${error.message}).`);
    }

    await audit({ actorId: user.id, action: "admin.bootstrap", targetType: "app_user", targetId: user.id, ip: clientIp(req) });

    // Plaintext returned ONCE.
    return ok({ success: true, user, password });
  } catch (e) {
    return errorResponse(e);
  }
}
