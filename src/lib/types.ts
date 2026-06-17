// Shared enums + display labels, mirroring the Postgres enums in 0001_init.sql.

export const SUBSCRIBER_STATUSES = ["opted_in", "opted_out", "pending", "cleaned"] as const;
export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];

export const CONSENT_SOURCES = ["web_form", "manual_update", "feedback_import", "double_opt_in"] as const;
export type ConsentSource = (typeof CONSENT_SOURCES)[number];

export const CONSENT_EVENT_TYPES = ["opt_in", "opt_out", "double_opt_in", "status_update"] as const;
export type ConsentEventType = (typeof CONSENT_EVENT_TYPES)[number];

export type AppRole = "super_admin" | "user";

export const STATUS_LABEL: Record<SubscriberStatus, string> = {
  opted_in: "Opted in",
  opted_out: "Opted out",
  pending: "Pending",
  cleaned: "Cleaned",
};

export const SOURCE_LABEL: Record<ConsentSource, string> = {
  web_form: "Web form",
  manual_update: "Manual update",
  feedback_import: "Feedback import",
  double_opt_in: "Double opt-in",
};

export interface BrandLite {
  id: string;
  slug: string;
  name: string;
}
