import { admin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/require";
import { parseFilters, applyFilters } from "@/lib/subscriber-query";
import { ok, errorResponse } from "@/lib/http";

export const runtime = "nodejs";

const ROW_COLUMNS =
  "id, phone_e164, first_name, last_name, country, status, source, opted_in_at, opted_out_at, status_updated_at, created_at, brands(slug, name)";

// SPEC 03 §5 — paginated subscriber list. `total` uses the SAME filter predicate
// as the rows so the headline count and the export modal agree.
export async function GET(req: Request) {
  try {
    await requireUser();
    const sp = new URL(req.url).searchParams;
    const f = parseFilters(sp);
    const db = admin();

    const { count, error: countErr } = await applyFilters(
      db.from("subscribers").select("id", { count: "exact", head: true }),
      f
    );
    if (countErr) throw countErr;

    const { data: rows, error: rowsErr } = await applyFilters(
      db.from("subscribers").select(ROW_COLUMNS),
      f
    )
      .order(f.sort, { ascending: f.dir === "asc" })
      .order("id", { ascending: true })
      .range(f.offset, f.offset + f.limit - 1);
    if (rowsErr) throw rowsErr;

    const total = count ?? 0;
    const nextOffset = f.offset + f.limit;
    const next_cursor = nextOffset < total ? String(nextOffset) : null;

    return ok({ total, rows: rows ?? [], next_cursor, limit: f.limit, offset: f.offset });
  } catch (e) {
    return errorResponse(e);
  }
}
