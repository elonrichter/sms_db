import { z } from "zod";

export const loginSchema = z.object({
  nickname: z.string().min(1).max(80),
  password: z.string().min(1).max(200),
});

export const createUserSchema = z.object({
  nickname: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[A-Za-z0-9_.-]+$/, "Nickname may contain letters, digits, dot, dash, underscore."),
  role: z.enum(["super_admin", "user"]).default("user"),
});

export const updateUserSchema = z.object({
  is_active: z.boolean().optional(),
  reset_password: z.boolean().optional(),
});

export const createBrandSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug may contain lowercase letters, digits, and dashes."),
  name: z.string().trim().min(1).max(120),
  domain: z.string().trim().max(200).optional().nullable(),
  subdomain: z.string().trim().max(200).optional().nullable(),
  vertical: z.string().trim().max(80).optional().nullable(),
  compliance_notes: z.string().trim().max(2000).optional().nullable(),
});

export const createTokenSchema = z.object({
  brand_id: z.string().uuid(),
  label: z.string().trim().max(80).optional().nullable(),
});

export const statusUpdateSchema = z.object({
  target_status: z.enum(["opted_out", "cleaned", "opted_in", "pending"]),
  source: z.enum(["manual_update", "feedback_import", "double_opt_in", "web_form"]),
  brand_id: z.string().uuid().optional().nullable(),
  numbers: z.string().max(5_000_000).optional().nullable(),
  numbers_list: z.array(z.string()).max(500_000).optional().nullable(),
});

export type StatusUpdateInput = z.infer<typeof statusUpdateSchema>;
