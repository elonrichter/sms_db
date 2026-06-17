import { getCurrentUser } from "@/lib/auth/require";
import { ok, fail, errorResponse } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return fail(401, "unauthorized", "Not authenticated.");
    return ok({ user });
  } catch (e) {
    return errorResponse(e);
  }
}
