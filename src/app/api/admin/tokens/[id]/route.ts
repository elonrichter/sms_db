import { admin } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/lib/auth/require";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// Revoke (default) or re-activate a brand token. Body: { is_active?: boolean }.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireSuperAdmin();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const isActive = typeof body?.is_active === "boolean" ? body.is_active : false;

    const { data: token, error } = await admin()
      .from("api_tokens")
      .update({ is_active: isActive })
      .eq("id", id)
      .select("id, brand_id, label, token_prefix, is_active, created_at, last_used_at")
      .single();
    if (error) {
      if (error.code === "PGRST116") return fail(404, "not_found", "Token not found.");
      throw error;
    }

    await audit({
      actorId: actor.id,
      action: isActive ? "token.reactivate" : "token.revoke",
      targetType: "api_token",
      targetId: id,
      ip: clientIp(req),
    });

    return ok({ success: true, token });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireSuperAdmin();
    const { id } = await params;
    const { error } = await admin().from("api_tokens").update({ is_active: false }).eq("id", id);
    if (error) throw error;
    await audit({ actorId: actor.id, action: "token.revoke", targetType: "api_token", targetId: id, ip: clientIp(req) });
    return ok({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
