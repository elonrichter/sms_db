import { admin } from "@/lib/supabase/admin";
import { ingestSchema } from "@/lib/validation/ingest";
import { toE164 } from "@/lib/phone";
import { sha256Hex } from "@/lib/tokens";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// SPEC 03 §3 — token-authenticated opt-in ingest. Brand authority is derived from
// the token; IP + timestamp are captured server-side; one immutable consent_events
// row is written per opt-in; Idempotency-Key prevents duplicate events on retry.
export async function POST(req: Request) {
  try {
    // ── Auth: Bearer token → api_tokens by sha256(token) ──────────────────────
    const authHeader = req.headers.get("authorization") || "";
    const presented = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    if (!presented) return fail(401, "missing_token", "Authorization: Bearer <token> required.");

    const ip = clientIp(req);

    // Rate limit per IP early (per-token added once the token is known).
    if (ip && !checkRateLimit(`ingest:ip:${ip}`, 120, 60_000)) {
      return fail(429, "rate_limited", "Too many requests.");
    }

    const tokenHash = await sha256Hex(presented);
    const db = admin();
    const { data: token } = await db
      .from("api_tokens")
      .select("id, brand_id, is_active")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!token || !token.is_active) {
      return fail(401, "invalid_token", "Invalid or inactive token.");
    }

    if (!checkRateLimit(`ingest:token:${token.id}`, 300, 60_000)) {
      return fail(429, "rate_limited", "Too many requests for this token.");
    }

    // ── Validate body (Zod) ───────────────────────────────────────────────────
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail(422, "invalid_json", "Request body must be valid JSON.");
    }
    const parsed = ingestSchema.safeParse(body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return fail(422, "validation_error", first ? `${first.path.join(".")}: ${first.message}` : "Invalid request.");
    }
    const input = parsed.data;

    // No marketing consent → not a valid PEWC (SPEC 00 §1.1).
    if (input.consent_marketing !== true) {
      return fail(422, "missing_marketing_consent", "consent_marketing must be true.");
    }

    // Re-normalize phone server-side (never trust client format).
    const phone = toE164(input.phone_e164, "1");
    if (!phone) return fail(422, "invalid_phone", "phone_e164 is not a valid phone number.");

    // Brand authority comes from the token; warn (don't trust) on slug mismatch.
    const { data: brand } = await db
      .from("brands")
      .select("slug, is_active")
      .eq("id", token.brand_id)
      .maybeSingle();
    if (input.brand_slug && brand?.slug && input.brand_slug !== brand.slug) {
      console.warn(
        `[ingest] brand_slug mismatch: client="${input.brand_slug}" token-brand="${brand.slug}" (token wins)`
      );
    }

    const idempotencyKey = req.headers.get("idempotency-key")?.trim() || null;
    const userAgent = req.headers.get("user-agent");

    // ── Atomic write via RPC (subscriber upsert + immutable event + link) ─────
    const { data: result, error } = await db.rpc("ingest_subscription", {
      p_brand_id: token.brand_id,
      p_phone: phone,
      p_first_name: input.first_name ?? null,
      p_last_name: input.last_name ?? null,
      p_country: input.country ?? "US",
      p_consent_terms: input.consent_terms ?? null,
      p_consent_marketing: input.consent_marketing,
      p_consent_text_version: input.consent_text_version ?? null,
      p_consent_text_snapshot: input.consent_text_snapshot ?? null,
      p_ip: ip,
      p_user_agent: userAgent,
      p_form_url: input.form_url ?? null,
      p_idempotency_key: idempotencyKey,
    });

    if (error) {
      console.error("[ingest] rpc error:", error);
      return fail(500, "ingest_failed", "Could not record subscription.");
    }

    // Best-effort: mark token usage.
    db.from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", token.id).then(
      () => {},
      () => {}
    );

    const r = result as {
      subscriber_id: string;
      status: string;
      duplicate: boolean;
      re_optin: boolean;
    };
    return ok({
      success: true,
      subscriber_id: r.subscriber_id,
      status: r.status,
      duplicate: r.duplicate,
      re_optin: r.re_optin,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
