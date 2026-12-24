import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies, issueAuthToken } from "@/lib/auth";
import { MEMBER_QUOTA_ADVISORY_LOCK_KEY, withTransaction } from "@/lib/db";
import { sendActivationEmail } from "@/lib/mailer";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

const inviteMemberSchema = z
  .object({
    email: z.string().email().max(254),
    fullName: z.string().trim().min(2).max(120),
    className: z.string().trim().max(40).optional().default(""),
    sekbidId: z.string().uuid().nullable().optional(),
    positionLevel: z.enum(["PEMBINA", "KETUA_SEKBID", "ANGGOTA"]),
    positionTitleId: z.string().trim().min(2).max(100),
    positionTitleEn: z.string().trim().max(100).optional().default(""),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }
    const session = await getSessionFromCookies();
    if (!session) {
      return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    }
    if (session.role !== "ADMIN_MAIN") {
      return safeJsonError(403, "FORBIDDEN", "Hanya Admin Utama yang dapat mengundang anggota.");
    }

    const body = await req.json().catch(() => null);
    const parsed = inviteMemberSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Data anggota tidak valid.");
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip = getClientIp(req);

    const outcome = await withTransaction(async (client) => {
      // Anti race-condition advisory lock before counting 100-member quota
      await client.query(`SELECT pg_advisory_xact_lock($1)`, [
        MEMBER_QUOTA_ADVISORY_LOCK_KEY,
      ]);

      const quotaRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt
         FROM users
         WHERE role = 'MEMBER' AND status IN ('ACTIVE', 'INVITED')`
      );
      const currentCount = Number(quotaRes.rows[0]?.cnt ?? "0");
      if (currentCount >= 100) {
        await writeAuditLog(
          {
            actorId: session.userId,
            actorRole: session.role,
            action: "MEMBER_QUOTA_REJECTED",
            targetTable: "users",
            metadata: { currentCount },
            ip,
          },
          client
        );
        return {
          error: safeJsonError(
            409,
            "MAX_MEMBER_LIMIT_REACHED",
            "Kuota maksimal 100 anggota aktif/terundang telah tercapai."
          ),
        };
      }

      const existing = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE email = $1 LIMIT 1`,
        [email]
      );
      if (existing.rows.length > 0) {
        return {
          error: safeJsonError(409, "EMAIL_EXISTS", "Email sudah terdaftar di sistem."),
        };
      }

      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, role, admin_slot, status, is_locked_term)
         VALUES ($1, NULL, 'MEMBER', NULL, 'INVITED', FALSE)
         RETURNING id`,
        [email]
      );
      const userId = userRes.rows[0].id;

      const memberRes = await client.query<{ id: string }>(
        `INSERT INTO members (
           user_id, sekbid_id, position_level, position_title_id, position_title_en, full_name, class_name, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
         RETURNING id`,
        [
          userId,
          parsed.data.sekbidId ?? null,
          parsed.data.positionLevel,
          parsed.data.positionTitleId,
          parsed.data.positionTitleEn,
          parsed.data.fullName,
          parsed.data.className || null,
        ]
      );

      const { rawToken } = await issueAuthToken(userId, "INVITE_ACTIVATION", client);

      await writeAuditLog(
        {
          actorId: session.userId,
          actorRole: session.role,
          action: "MEMBER_INVITED",
          targetTable: "users",
          targetId: userId,
          metadata: { memberId: memberRes.rows[0].id, quotaAfter: currentCount + 1 },
          ip,
        },
        client
      );

      return { userId, memberId: memberRes.rows[0].id, rawToken };
    });

    if ("error" in outcome) {
      return outcome.error;
    }

    await sendActivationEmail(email, parsed.data.fullName, outcome.rawToken).catch(
      () => undefined
    );

    return NextResponse.json(
      {
        ok: true,
        userId: outcome.userId,
        memberId: outcome.memberId,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
