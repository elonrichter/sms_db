import { admin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/require";
import { statusUpdateSchema } from "@/lib/validation/admin";
import { collectNumbers } from "@/lib/status-update";
import { ok, fail, errorResponse, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// SPEC 03 §7.2 / §7.3 — commit. UPDATE-ONLY: matched numbers flip to the target
// status with an immutable proof event; numbers not in the DB are reported excluded
// and never inserted. One status_update_batches audit row per commit.
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => null);
    const parsed = statusUpdateSchema.safeParse(body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return fail(422, "validation_error", first?.message ?? "Invalid request.");
    }

    const { accepted, invalid, totalSubmitted } = collectNumbers(parsed.data);
    if (accepted.length === 0 && invalid.length === 0) {
      return fail(422, "no_numbers", "No numbers were provided.");
    }

    const { data, error } = await admin().rpc("status_update_commit", {
      p_performed_by: user.id,
      p_target: parsed.data.target_status,
      p_source: parsed.data.source,
      p_brand_id: parsed.data.brand_id ?? null,
      p_phones: accepted,
      p_total_input: totalSubmitted,
    });
    if (error) throw error;

    const result = data as { matched: number; batch_id: string; matched_phones: string[] };
    const matchedSet = new Set(result.matched_phones ?? []);
    const notInDb = accepted.filter((p) => !matchedSet.has(p));
    const excludedNumbers = [...invalid, ...notInDb];

    await audit({
      actorId: user.id,
      action: "status_update.commit",
      targetType: "status_update_batch",
      targetId: result.batch_id,
      details: {
        target_status: parsed.data.target_status,
        source: parsed.data.source,
        brand_id: parsed.data.brand_id ?? null,
        total_input: totalSubmitted,
        matched: result.matched,
        excluded: excludedNumbers.length,
      },
      ip: clientIp(req),
    });

    return ok({
      success: true,
      batch_id: result.batch_id,
      total_input: totalSubmitted,
      matched: result.matched,
      invalid_count: invalid.length,
      not_in_db: notInDb.length,
      excluded: excludedNumbers.length,
      excluded_numbers: excludedNumbers.slice(0, 100_000),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
