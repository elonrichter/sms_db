import { SignJWT, jwtVerify } from "jose";
import type { AppRole } from "@/lib/types";

// Edge-safe JWT helpers (no next/headers import) so middleware can verify sessions.

export const SESSION_COOKIE = "sms_admin_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set.");
  return new TextEncoder().encode(s);
}

export interface SessionPayload {
  sub: string;
  nickname: string;
  role: AppRole;
}

export async function createSessionToken(p: SessionPayload): Promise<string> {
  return new SignJWT({ nickname: p.nickname, role: p.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      nickname: String(payload.nickname ?? ""),
      role: payload.role === "super_admin" ? "super_admin" : "user",
    };
  } catch {
    return null;
  }
}
