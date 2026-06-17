import { admin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/require";
import { statusUpdateSchema } from "@/lib/validation/admin";
import { collectNumbers } from "@/lib/status-update";
import { ok, fail, errorResponse } from "@/lib/http";

export const runtime = "nodejs";

// SPEC 03 §7.3 — dry run. Reports how many input numbers exist in the DB (will be
// updated) vs. how many are absent/invalid (skipped). Writes nothing.
export async function POST(req: Request) {
  try {
    await requireUser();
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

    const { data, error } = await admin().rpc("status_update_preview", {
      p_phones: accepted,
      p_brand_id: parsed.data.brand_id ?? null,
    });
    if (error) throw error;

    const result = data as { matched: number; matched_phones: string[] };
    const matchedSet = new Set(result.matched_phones ?? []);
    const notInDb = accepted.filter((p) => !matchedSet.has(p));
    const excludedAll = [...invalid, ...notInDb];

    return ok({
      total_input: totalSubmitted,
      unique_input: accepted.length,
      invalid_count: invalid.length,
      matched: result.matched,
      not_in_db: notInDb.length,
      excluded: excludedAll.length,
      sample_matched: (result.matched_phones ?? []).slice(0, 20),
      sample_excluded: excludedAll.slice(0, 20),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
