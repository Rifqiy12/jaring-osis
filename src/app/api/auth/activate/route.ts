import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { hashPassword, hmacSha256Hex, validatePasswordStrength } from "@/lib/crypto";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

const activateSchema = z
  .object({
    token: z.string().min(32).max(256),
    password: z.string().min(12).max(256),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }

    const body = await req.json().catch(() => null);
    const parsed = activateSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Data aktivasi tidak valid.");
    }

    const strength = validatePasswordStrength(parsed.data.password);
    if (!strength.valid) {
      return safeJsonError(
        400,
        "WEAK_PASSWORD",
        "Kata sandi minimal 12 karakter dengan kombinasi huruf besar, kecil, dan angka."
      );
    }

    const tokenHash = hmacSha256Hex(parsed.data.token.trim());
    const ip = getClientIp(req);

    const result = await withTransaction(async (client) => {
      const tokenRes = await client.query<{
        id: string;
        user_id: string;
        expires_at: Date;
        used_at: Date | null;
        user_status: string;
      }>(
        `SELECT t.id, t.user_id, t.expires_at, t.used_at, u.status AS user_status
         FROM auth_tokens t
         JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = $1 AND t.purpose = 'INVITE_ACTIVATION'
         FOR UPDATE`,
        [tokenHash]
      );

      const tok = tokenRes.rows[0];
      if (
        !tok ||
        tok.used_at !== null ||
        new Date(tok.expires_at).getTime() <= Date.now() ||
        tok.user_status !== "INVITED"
      ) {
        return { ok: false as const };
      }

      const passwordHash = await hashPassword(parsed.data.password);

      await client.query(
        `UPDATE auth_tokens SET used_at = NOW() WHERE id = $1`,
        [tok.id]
      );
      await client.query(
        `UPDATE users
         SET password_hash = $1, status = 'ACTIVE', password_changed_at = NOW()
         WHERE id = $2`,
        [passwordHash, tok.user_id]
      );

      await writeAuditLog(
        {
          actorId: tok.user_id,
          actorRole: "MEMBER",
          action: "MEMBER_ACTIVATED",
          targetTable: "users",
          targetId: tok.user_id,
          ip,
        },
        client
      );

      return { ok: true as const };
    });

    if (!result.ok) {
      return safeJsonError(400, "INVALID_OR_EXPIRED_TOKEN", "Tautan aktivasi tidak valid atau sudah kedaluwarsa.");
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
