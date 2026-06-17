import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth/require";

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, init);
}

export function fail(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ success: false, error: { code, message } }, { status });
}

/** Map thrown errors to the SPEC error envelope. */
export function errorResponse(e: unknown): NextResponse {
  if (e instanceof AuthError) return fail(e.status, e.code, e.message);
  if (e instanceof ZodError) {
    const first = e.issues[0];
    return fail(422, "validation_error", first ? `${first.path.join(".")}: ${first.message}` : "Invalid request.");
  }
  console.error("[api] unhandled error:", e);
  return fail(500, "internal_error", "Something went wrong.");
}

/** First hop of x-forwarded-for, captured server-side (never trust client body). */
export function clientIp(req: Request): string | null {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || null;
  return req.headers.get("x-real-ip");
}
