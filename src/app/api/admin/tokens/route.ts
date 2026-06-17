import { admin } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/lib/auth/require";
import { createTokenSchema } from "@/lib/validation/admin";
import { generateBrandToken, tokenPrefix, sha256Hex } from "@/lib/tokens";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// SPEC 03 §4.2 — per-brand API tokens. Plaintext shown ONCE on create; only
// hash + prefix stored.
export async function GET() {
  try {
    await requireSuperAdmin();
    const { data, error } = await admin()
      .from("api_tokens")
      .select("id, brand_id, label, token_prefix, is_active, created_at, last_used_at, brands(slug, name)")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return ok({ tokens: data ?? [] });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireSuperAdmin();
    const body = await req.json().catch(() => null);
    const parsed = createTokenSchema.safeParse(body);
    if (!parsed.success) return fail(422, "validation_error", "A valid brand_id is required.");

    const db = admin();
    const { data: brand } = await db.from("brands").select("id, slug").eq("id", parsed.data.brand_id).maybeSingle();
    if (!brand) return fail(404, "brand_not_found", "Brand not found.");

    const plaintext = generateBrandToken();
    const token_hash = await sha256Hex(plaintext);
    const token_prefix = tokenPrefix(plaintext);

    const { data: token, error } = await db
      .from("api_tokens")
      .insert({
        brand_id: brand.id,
        label: parsed.data.label ?? null,
        token_hash,
        token_prefix,
        created_by: actor.id,
      })
      .select("id, brand_id, label, token_prefix, is_active, created_at, last_used_at")
      .single();
    if (error) throw error;

    await audit({
      actorId: actor.id,
      action: "token.create",
      targetType: "api_token",
      targetId: token.id,
      details: { brand: brand.slug, label: parsed.data.label ?? null },
      ip: clientIp(req),
    });

    // Plaintext returned ONCE — goes into the brand form's AGGREGATOR_API_TOKEN env.
    return ok({ success: true, token, plaintext });
  } catch (e) {
    return errorResponse(e);
  }
}
