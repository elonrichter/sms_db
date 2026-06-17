import { admin } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/lib/auth/require";
import { createUserSchema } from "@/lib/validation/admin";
import { hashPassword, generatePassword } from "@/lib/auth/password";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// SPEC 03 §4.1 — super-admin user management.
export async function GET() {
  try {
    await requireSuperAdmin();
    const { data, error } = await admin()
      .from("app_users")
      .select("id, nickname, role, is_active, created_at, last_login_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return ok({ users: data ?? [] });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireSuperAdmin();
    const body = await req.json().catch(() => null);
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return fail(422, "validation_error", first?.message ?? "Invalid user.");
    }

    // Server generates a strong password; only its hash is stored (§4.1).
    const password = generatePassword();
    const password_hash = await hashPassword(password);

    const { data: user, error } = await admin()
      .from("app_users")
      .insert({
        nickname: parsed.data.nickname,
        role: parsed.data.role,
        password_hash,
        created_by: actor.id,
      })
      .select("id, nickname, role, is_active, created_at, last_login_at")
      .single();

    if (error) {
      if (error.code === "23505") return fail(409, "nickname_taken", "Nickname already exists.");
      throw error;
    }

    await audit({
      actorId: actor.id,
      action: "user.create",
      targetType: "app_user",
      targetId: user.id,
      details: { nickname: user.nickname, role: user.role },
      ip: clientIp(req),
    });

    // Plaintext returned ONCE for the super-admin to copy/share.
    return ok({ success: true, user, password });
  } catch (e) {
    return errorResponse(e);
  }
}
