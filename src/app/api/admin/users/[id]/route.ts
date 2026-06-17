import { admin } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/lib/auth/require";
import { updateUserSchema } from "@/lib/validation/admin";
import { hashPassword, generatePassword } from "@/lib/auth/password";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// SPEC 03 §4.1 — disable / re-enable a user, or reset (regenerate) their password.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireSuperAdmin();
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) return fail(422, "validation_error", "Invalid update.");
    const { is_active, reset_password } = parsed.data;

    const db = admin();
    const { data: target } = await db
      .from("app_users")
      .select("id, nickname, role, is_active")
      .eq("id", id)
      .maybeSingle();
    if (!target) return fail(404, "not_found", "User not found.");

    // Guard against locking yourself out / leaving zero active super-admins.
    if (is_active === false) {
      if (target.id === actor.id) return fail(400, "self_disable", "You cannot disable your own account.");
      if (target.role === "super_admin" && target.is_active) {
        const { count } = await db
          .from("app_users")
          .select("id", { count: "exact", head: true })
          .eq("role", "super_admin")
          .eq("is_active", true);
        if ((count ?? 0) <= 1) {
          return fail(400, "last_super_admin", "Cannot disable the last active super-admin.");
        }
      }
    }

    const patch: Record<string, unknown> = {};
    if (typeof is_active === "boolean") patch.is_active = is_active;

    let newPassword: string | null = null;
    if (reset_password) {
      newPassword = generatePassword();
      patch.password_hash = await hashPassword(newPassword);
    }

    if (Object.keys(patch).length === 0) return fail(422, "no_changes", "Nothing to update.");

    const { data: updated, error } = await db
      .from("app_users")
      .update(patch)
      .eq("id", id)
      .select("id, nickname, role, is_active, created_at, last_login_at")
      .single();
    if (error) throw error;

    await audit({
      actorId: actor.id,
      action: reset_password ? "user.reset_password" : "user.update",
      targetType: "app_user",
      targetId: id,
      details: { is_active: updated.is_active, reset: !!reset_password },
      ip: clientIp(req),
    });

    return ok({ success: true, user: updated, ...(newPassword ? { password: newPassword } : {}) });
  } catch (e) {
    return errorResponse(e);
  }
}
