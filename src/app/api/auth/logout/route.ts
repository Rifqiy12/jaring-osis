import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionFromCookies,
  revokeSessionByRawToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }

    const session = await getSessionFromCookies();
    const store = await cookies();
    const rawToken = store.get(SESSION_COOKIE_NAME)?.value;

    if (rawToken) {
      await revokeSessionByRawToken(rawToken);
    }
    await clearSessionCookie();

    if (session) {
      await writeAuditLog({
        actorId: session.userId,
        actorRole: session.role,
        action: "LOGOUT",
        targetTable: "sessions",
        targetId: session.sessionIdHash,
        ip: getClientIp(req),
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
