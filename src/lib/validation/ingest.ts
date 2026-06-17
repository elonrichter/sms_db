import { z } from "zod";

// SPEC 03 §3 — ingest body validation. brand authority comes from the token, so
// brand_slug here is advisory only (a mismatch is logged, never trusted).
export const ingestSchema = z.object({
  brand_slug: z.string().trim().max(80).optional().nullable(),
  phone_e164: z.string().trim().min(3).max(32),
  first_name: z.string().trim().max(120).optional().nullable(),
  last_name: z.string().trim().max(120).optional().nullable(),
  country: z.string().trim().max(4).optional().nullable(),
  consent_terms: z.boolean().optional().nullable(),
  consent_marketing: z.boolean({ message: "consent_marketing is required and must be a boolean." }),
  consent_text_version: z.string().trim().max(64).optional().nullable(),
  consent_text_snapshot: z.string().max(20000).optional().nullable(),
  form_url: z.string().trim().url().max(2000).optional().nullable(),
});

export type IngestInput = z.infer<typeof ingestSchema>;
