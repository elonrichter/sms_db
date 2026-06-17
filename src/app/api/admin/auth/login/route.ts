import { admin } from "@/lib/supabase/admin";
import { loginSchema } from "@/lib/validation/admin";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken, setSessionCookie } from "@/lib/auth/session";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// SPEC 03 §4 — nickname + password (argon2id). Generic failure (no enumeration),
// httpOnly session cookie on success, rate-limited per IP.
export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    if (ip && !checkRateLimit(`login:ip:${ip}`, 20, 60_000)) {
      return fail(429, "rate_limited", "Too many attempts. Try again shortly.");
    }

    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return fail(422, "validation_error", "Nickname and password are required.");
    const { nickname, password } = parsed.data;

    const invalid = () => fail(401, "invalid_credentials", "Invalid nickname or password.");

    const db = admin();
    const { data: user } = await db
      .from("app_users")
      .select("id, nickname, role, is_active, password_hash")
      .eq("nickname", nickname)
      .maybeSingle();

    if (!user || !user.is_active) return invalid();
    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) return invalid();

    const token = await createSessionToken({ sub: user.id, nickname: user.nickname, role: user.role });
    await setSessionCookie(token);
    await db.from("app_users").update({ last_login_at: new Date().toISOString() }).eq("id", user.id);
    await audit({ actorId: user.id, action: "admin.login", ip });

    return ok({ success: true, user: { id: user.id, nickname: user.nickname, role: user.role } });
  } catch (e) {
    return errorResponse(e);
  }
}
