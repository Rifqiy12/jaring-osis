import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbQuery, withTransaction } from "./db";
import {
  dummyVerifyPassword,
  verifyPassword,
} from "./crypto";
import {
  createSession,
  setSessionCookie,
  UserRole,
  UserStatus,
  verifyTotpCode,
} from "./auth";
import { checkRateLimit, clearRateLimit } from "./rate-limit";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "./csrf";
import { writeAuditLog } from "./audit";

const loginSchema = z
  .object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(256),
    totpCode: z.string().regex(/^\d{6}$/).optional(),
  })
  .strict();

const GENERIC_AUTH_ERROR = "Email atau kata sandi salah.";

export async function handlePortalLogin(
  req: NextRequest,
  expectedRole: UserRole
): Promise<NextResponse> {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }

    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Format input tidak valid.");
    }

    const email = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;
    const ip = getClientIp(req);
    const ua = req.headers.get("user-agent") ?? "";

    // Global IP rate limit (20 attempts / 15 min) + IP+email rate limit (5 attempts / 15 min)
    const ipLimit = checkRateLimit(`login:ip:${ip}`, 20, 15 * 60 * 1000);
    const comboKey = `login:${expectedRole}:${ip}:${email}`;
    const comboLimit = checkRateLimit(comboKey, 5, 15 * 60 * 1000);
    if (!ipLimit.allowed || !comboLimit.allowed) {
      return safeJsonError(
        429,
        "RATE_LIMITED",
        "Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit."
      );
    }

    const res = await dbQuery<{
      id: string;
      email: string;
      password_hash: string | null;
      role: UserRole;
      status: UserStatus;
      failed_login_count: number;
      locked_until: Date | null;
      totp_enabled: boolean;
      totp_secret_enc: string | null;
    }>(
      `SELECT id, email, password_hash, role, status, failed_login_count, locked_until, totp_enabled, totp_secret_enc
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email]
    );

    const user = res.rows[0];

    // Constant-time anti-enumeration when user does not exist, wrong role, or non-ACTIVE status
    if (!user || user.role !== expectedRole || user.status !== "ACTIVE" || !user.password_hash) {
      await dummyVerifyPassword(password);
      await writeAuditLog({
        actorId: user?.id ?? null,
        actorRole: expectedRole,
        action: "LOGIN_FAILED",
        targetTable: "users",
        targetId: user?.id ?? null,
        metadata: { portal: expectedRole, reason: "INVALID_CREDENTIALS_OR_PORTAL" },
        ip,
      });
      return safeJsonError(401, "INVALID_CREDENTIALS", GENERIC_AUTH_ERROR);
    }

    // Check temporary account lockout
    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      await dummyVerifyPassword(password);
      await writeAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: "LOGIN_FAILED",
        targetTable: "users",
        targetId: user.id,
        metadata: { portal: expectedRole, reason: "ACCOUNT_LOCKED" },
        ip,
      });
      return safeJsonError(401, "INVALID_CREDENTIALS", GENERIC_AUTH_ERROR);
    }

    const passwordOk = await verifyPassword(user.password_hash, password);
    if (!passwordOk) {
      const nextCount = user.failed_login_count + 1;
      const shouldLock = nextCount >= 5;
      await dbQuery(
        `UPDATE users
         SET failed_login_count = $1,
             locked_until = CASE WHEN $2 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END
         WHERE id = $3`,
        [shouldLock ? 0 : nextCount, shouldLock, user.id]
      );

      await writeAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: shouldLock ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
        targetTable: "users",
        targetId: user.id,
        metadata: { portal: expectedRole, failedCount: nextCount },
        ip,
      });

      return safeJsonError(401, "INVALID_CREDENTIALS", GENERIC_AUTH_ERROR);
    }

    // Optional/recommended TOTP check for ADMIN_MAIN (only checked after valid password)
    if (user.totp_enabled && user.totp_secret_enc) {
      if (!parsed.data.totpCode) {
        return NextResponse.json(
          { requiresTotp: true },
          { status: 200 }
        );
      }
      if (!verifyTotpCode(user.totp_secret_enc, parsed.data.totpCode)) {
        await writeAuditLog({
          actorId: user.id,
          actorRole: user.role,
          action: "LOGIN_FAILED",
          targetTable: "users",
          targetId: user.id,
          metadata: { portal: expectedRole, reason: "INVALID_TOTP" },
          ip,
        });
        return safeJsonError(401, "INVALID_TOTP", "Kode autentikator 2FA tidak valid.");
      }
    }

    // Success: rotate session, reset failed_login_count, update last_login_at
    const session = await withTransaction(async (client) => {
      await client.query(
        `UPDATE users
         SET failed_login_count = 0, locked_until = NULL, last_login_at = NOW()
         WHERE id = $1`,
        [user.id]
      );
      const created = await createSession(
        { userId: user.id, role: user.role, ip, userAgent: ua },
        client
      );
      await writeAuditLog(
        {
          actorId: user.id,
          actorRole: user.role,
          action: "LOGIN_SUCCESS",
          targetTable: "users",
          targetId: user.id,
          metadata: { portal: expectedRole },
          ip,
        },
        client
      );
      return created;
    });

    clearRateLimit(comboKey);
    await setSessionCookie(session.rawToken, session.expiresAt);

    return NextResponse.json({
      ok: true,
      role: user.role,
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
