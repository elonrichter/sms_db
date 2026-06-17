import { admin } from "@/lib/supabase/admin";
import { requireUser, requireSuperAdmin } from "@/lib/auth/require";
import { createBrandSchema } from "@/lib/validation/admin";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// Brands power the subscribers filter, token creation, and export. Any authed user
// may list; only super-admins create.
export async function GET() {
  try {
    await requireUser();
    const { data, error } = await admin()
      .from("brands")
      .select("id, slug, name, is_active")
      .order("name", { ascending: true });
    if (error) throw error;
    return ok({ brands: data ?? [] });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireSuperAdmin();
    const body = await req.json().catch(() => null);
    const parsed = createBrandSchema.safeParse(body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return fail(422, "validation_error", first?.message ?? "Invalid brand.");
    }

    const { data: brand, error } = await admin()
      .from("brands")
      .insert({
        slug: parsed.data.slug,
        name: parsed.data.name,
        domain: parsed.data.domain ?? null,
        subdomain: parsed.data.subdomain ?? null,
        vertical: parsed.data.vertical ?? null,
        compliance_notes: parsed.data.compliance_notes ?? null,
      })
      .select("id, slug, name, is_active")
      .single();

    if (error) {
      if (error.code === "23505") return fail(409, "slug_taken", "A brand with that slug already exists.");
      throw error;
    }

    await audit({
      actorId: actor.id,
      action: "brand.create",
      targetType: "brand",
      targetId: brand.id,
      details: { slug: brand.slug },
      ip: clientIp(req),
    });

    return ok({ success: true, brand });
  } catch (e) {
    return errorResponse(e);
  }
}
