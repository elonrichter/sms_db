import { SUBSCRIBER_STATUSES, type SubscriberStatus } from "@/lib/types";
import { toE164 } from "@/lib/phone";

// One filter parser + applier shared by the list, the count, and the streaming
// export so the three can never drift (SPEC 03 §5, §6).

export interface SubscriberFilters {
  statuses: SubscriberStatus[];
  brandId: string | null;
  phone: string | null;
  sort: "created_at" | "status_updated_at";
  dir: "asc" | "desc";
  limit: number;
  offset: number;
}

export function parseFilters(sp: URLSearchParams): SubscriberFilters {
  const statusRaw = sp
    .getAll("status")
    .flatMap((s) => s.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
  const statuses = statusRaw.filter((s): s is SubscriberStatus =>
    (SUBSCRIBER_STATUSES as readonly string[]).includes(s)
  );

  const sort = sp.get("sort") === "status_updated_at" ? "status_updated_at" : "created_at";
  const dir = sp.get("dir") === "asc" ? "asc" : "desc";
  const limit = Math.min(Math.max(parseInt(sp.get("limit") || "100", 10) || 100, 1), 1000);
  const offset = Math.max(parseInt(sp.get("cursor") || sp.get("offset") || "0", 10) || 0, 0);

  return {
    statuses,
    brandId: sp.get("brand_id") || null,
    phone: sp.get("phone") || null,
    sort,
    dir,
    limit,
    offset,
  };
}

/** Apply the active filters to a Supabase query builder. */
export function applyFilters(query: any, f: SubscriberFilters): any {
  let q = query;
  if (f.statuses.length > 0) q = q.in("status", f.statuses);
  if (f.brandId) q = q.eq("brand_id", f.brandId);
  if (f.phone) {
    const e164 = toE164(f.phone);
    if (e164) {
      q = q.eq("phone_e164", e164);
    } else {
      const digits = f.phone.replace(/[^\d]/g, ""); // strip wildcards too
      if (digits) q = q.ilike("phone_e164", `%${digits}`); // suffix search
    }
  }
  return q;
}

export function describeFilters(f: SubscriberFilters, brandName?: string | null): string {
  const parts: string[] = [];
  parts.push(`status=${f.statuses.length ? f.statuses.join("|") : "any"}`);
  parts.push(`brand=${f.brandId ? brandName || f.brandId : "all"}`);
  if (f.phone) parts.push(`phone~${f.phone}`);
  parts.push(`sort=${f.sort} ${f.dir}`);
  return parts.join(", ");
}
