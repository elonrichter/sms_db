import { admin } from "@/lib/supabase/admin";

// Audit trail for admin actions (SPEC 03 §8): logins, token/user management,
// exports, status-update batches. Best-effort — never fail the request on a
// logging error.
export async function audit(entry: {
  actorId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details?: Record<string, unknown>;
  ip?: string | null;
}): Promise<void> {
  try {
    await admin().from("audit_log").insert({
      actor_id: entry.actorId ?? null,
      action: entry.action,
      target_type: entry.targetType ?? null,
      target_id: entry.targetId ?? null,
      details: entry.details ?? {},
      ip_address: entry.ip ?? null,
    });
  } catch (e) {
    console.error("[audit] failed to record:", entry.action, e);
  }
}
