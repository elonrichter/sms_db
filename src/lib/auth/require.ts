import { admin } from "@/lib/supabase/admin";
import { readSessionCookie, verifySessionToken } from "@/lib/auth/session";
import type { AppRole } from "@/lib/types";

export interface AuthedUser {
  id: string;
  nickname: string;
  role: AppRole;
}

/** Thrown by the require* guards; mapped to a JSON error by errorResponse(). */
export class AuthError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Resolve the logged-in admin from the session cookie, re-checking the DB so a
 *  disabled account is rejected even with a still-valid cookie. */
export async function getCurrentUser(): Promise<AuthedUser | null> {
  const token = await readSessionCookie();
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const { data } = await admin()
    .from("app_users")
    .select("id, nickname, role, is_active")
    .eq("id", payload.sub)
    .maybeSingle();

  if (!data || !data.is_active) return null;
  return { id: data.id, nickname: data.nickname, role: data.role };
}

export async function requireUser(): Promise<AuthedUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError(401, "unauthorized", "Authentication required.");
  return user;
}

export async function requireSuperAdmin(): Promise<AuthedUser> {
  const user = await requireUser();
  if (user.role !== "super_admin") {
    throw new AuthError(403, "forbidden", "Super-admin role required.");
  }
  return user;
}
