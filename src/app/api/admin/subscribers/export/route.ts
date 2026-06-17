import { admin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/require";
import { parseFilters, applyFilters, describeFilters } from "@/lib/subscriber-query";
import { csvRow } from "@/lib/csv";
import { errorResponse } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// SPEC 03 §6 — streamed CSV export. Iterates the DB in keyset batches over the
// chosen sort + id, writing rows as they're fetched (never the whole set in memory),
// applying the exact active filters.
const HEADER = [
  "phone_e164",
  "first_name",
  "last_name",
  "brand_slug",
  "country",
  "status",
  "source",
  "opted_in_at",
  "opted_out_at",
  "status_updated_at",
  "created_at",
];

const SELECT =
  "id, phone_e164, first_name, last_name, country, status, source, opted_in_at, opted_out_at, status_updated_at, created_at, brands(slug)";

const BATCH = 2000;

interface ExportRow {
  id: string;
  phone_e164: string;
  first_name: string | null;
  last_name: string | null;
  country: string | null;
  status: string;
  source: string;
  opted_in_at: string | null;
  opted_out_at: string | null;
  status_updated_at: string;
  created_at: string;
  brands: { slug: string } | { slug: string }[] | null;
}

function brandSlugOf(row: ExportRow): string {
  const b = row.brands;
  if (!b) return "";
  return Array.isArray(b) ? b[0]?.slug ?? "" : b.slug;
}

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const sp = new URL(req.url).searchParams;
    const f = parseFilters(sp);
    const db = admin();

    let brandSlug = "all";
    if (f.brandId) {
      const { data: b } = await db.from("brands").select("slug").eq("id", f.brandId).maybeSingle();
      if (b?.slug) brandSlug = b.slug;
    }

    const { count } = await applyFilters(
      db.from("subscribers").select("id", { count: "exact", head: true }),
      f
    );

    await audit({
      actorId: user.id,
      action: "subscribers.export",
      details: { filters: describeFilters(f, brandSlug), count: count ?? 0 },
    });

    const asc = f.dir === "asc";
    const cmp = asc ? "gt" : "lt";
    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          controller.enqueue(encoder.encode(csvRow(HEADER)));
          let cursor: { sort: string; id: string } | null = null;

          for (;;) {
            let q = applyFilters(db.from("subscribers").select(SELECT), f);
            if (cursor) {
              const v = JSON.stringify(cursor.sort); // quote timestamp for PostgREST
              q = q.or(`${f.sort}.${cmp}.${v},and(${f.sort}.eq.${v},id.gt.${cursor.id})`);
            }
            q = q
              .order(f.sort, { ascending: asc })
              .order("id", { ascending: true })
              .limit(BATCH);

            const { data, error } = await q;
            if (error) throw error;
            const rows = (data ?? []) as ExportRow[];
            if (rows.length === 0) break;

            for (const row of rows) {
              controller.enqueue(
                encoder.encode(
                  csvRow([
                    row.phone_e164,
                    row.first_name,
                    row.last_name,
                    brandSlugOf(row),
                    row.country,
                    row.status,
                    row.source,
                    row.opted_in_at,
                    row.opted_out_at,
                    row.status_updated_at,
                    row.created_at,
                  ])
                )
              );
            }

            const last = rows[rows.length - 1];
            cursor = { sort: String(last[f.sort]), id: last.id };
            if (rows.length < BATCH) break;
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    return new Response(stream, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="subscribers_${brandSlug}_${ts}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
