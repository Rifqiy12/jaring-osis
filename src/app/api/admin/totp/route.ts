import { NextRequest, NextResponse } from "next/server";
import * as OTPAuth from "otpauth";
import { z } from "zod";
import { getSessionFromCookies, verifyTotpCode } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { encryptAes256Gcm } from "@/lib/crypto";
import { handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";

// POST: Generate new TOTP secret (encrypted at rest) for ADMIN_MAIN
export async function POST(req: NextRequest) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }
    const session = await getSessionFromCookies();
    if (!session) return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    if (session.role !== "ADMIN_MAIN") return safeJsonError(403, "FORBIDDEN", "Akses khusus Admin Utama.");

    const secret = new OTPAuth.Secret({ size: 20 });
    const totp = new OTPAuth.TOTP({
      issuer: "Jaring OSIS",
      label: session.email,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret,
    });

    const encrypted = encryptAes256Gcm(secret.base32);
    await dbQuery(
      `UPDATE users SET totp_secret_enc = $1, totp_enabled = FALSE WHERE id = $2`,
      [encrypted, session.userId]
    );

    return NextResponse.json({
      otpauthUri: totp.toString(),
      manualSecret: secret.base32,
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

const enableSchema = z.object({ code: z.string().regex(/^\d{6}$/) }).strict();

// PUT: Verify 6-digit code and activate TOTP 2FA
export async function PUT(req: NextRequest) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }
    const session = await getSessionFromCookies();
    if (!session) return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    if (session.role !== "ADMIN_MAIN") return safeJsonError(403, "FORBIDDEN", "Akses khusus Admin Utama.");

    const body = await req.json().catch(() => null);
    const parsed = enableSchema.safeParse(body);
    if (!parsed.success) return safeJsonError(400, "VALIDATION_ERROR", "Kode 6 digit wajib diisi.");

    const res = await dbQuery<{ totp_secret_enc: string | null }>(
      `SELECT totp_secret_enc FROM users WHERE id = $1 LIMIT 1`,
      [session.userId]
    );
    const enc = res.rows[0]?.totp_secret_enc;
    if (!enc || !verifyTotpCode(enc, parsed.data.code)) {
      return safeJsonError(400, "INVALID_TOTP", "Kode autentikator tidak valid.");
    }

    await dbQuery(`UPDATE users SET totp_enabled = TRUE WHERE id = $1`, [session.userId]);
    return NextResponse.json({ ok: true, totpEnabled: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
