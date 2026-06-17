import { getCurrentUser } from "@/lib/auth/require";
import { clearSessionCookie } from "@/lib/auth/session";
import { ok, errorResponse, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    await clearSessionCookie();
    if (user) await audit({ actorId: user.id, action: "admin.logout", ip: clientIp(req) });
    return ok({ success: true });
  } catch (e) {
    return errorResponse(e);
  }
}
