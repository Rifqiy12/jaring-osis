import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies, revokeAllUserSessions } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

const updateMemberSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    className: z.string().trim().max(40).nullable().optional(),
    sekbidId: z.string().uuid().nullable().optional(),
    positionTitleId: z.string().trim().min(2).max(100).optional(),
    positionTitleEn: z.string().trim().max(100).optional(),
    status: z.enum(["ACTIVE", "DISABLED"]).optional(),
    role: z.enum(["ADMIN_MAIN", "MEMBER"]).optional(),
  })
  .strict();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }
    const session = await getSessionFromCookies();
    if (!session) {
      return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    }
    if (session.role !== "ADMIN_MAIN") {
      return safeJsonError(403, "FORBIDDEN", "Akses khusus Admin Utama.");
    }

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return safeJsonError(400, "INVALID_ID", "ID anggota tidak valid.");
    }

    const body = await req.json().catch(() => null);
    const parsed = updateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Data pembaruan anggota tidak valid.");
    }

    const ip = getClientIp(req);

    const outcome = await withTransaction(async (client) => {
      const mRes = await client.query<{
        id: string;
        user_id: string | null;
        role: string | null;
        term_locked_until: Date | null;
      }>(
        `SELECT m.id, m.user_id, u.role, u.term_locked_until
         FROM members m
         LEFT JOIN users u ON u.id = m.user_id
         WHERE m.id = $1 FOR UPDATE`,
        [id]
      );
      const target = mRes.rows[0];
      if (!target) {
        return { error: safeJsonError(404, "NOT_FOUND", "Anggota tidak ditemukan.") };
      }

      // Enforce 1-year ADMIN_MAIN lock & forbid promoting a 4th ADMIN_MAIN
      if (parsed.data.role === "ADMIN_MAIN" || target.role === "ADMIN_MAIN") {
        if (
          parsed.data.role &&
          parsed.data.role !== target.role
        ) {
          return {
            error: safeJsonError(
              403,
              "TERM_LOCKED",
              "Role ADMIN_MAIN dikunci selama 1 tahun dan tidak dapat ditambah atau diubah."
            ),
          };
        }
        if (
          target.role === "ADMIN_MAIN" &&
          parsed.data.status &&
          target.term_locked_until &&
          Date.now() < new Date(target.term_locked_until).getTime()
        ) {
          return {
            error: safeJsonError(
              403,
              "TERM_LOCKED",
              "Status akun ADMIN_MAIN tidak dapat dinonaktifkan selama masa kunci 1 tahun."
            ),
          };
        }
      }

      await client.query(
        `UPDATE members
         SET full_name = COALESCE($1, full_name),
             class_name = CASE WHEN $2::text IS NOT NULL THEN $2 ELSE class_name END,
             sekbid_id = CASE WHEN $3::uuid IS NOT NULL THEN $3 ELSE sekbid_id END,
             position_title_id = COALESCE($4, position_title_id),
             position_title_en = COALESCE($5, position_title_en),
             updated_at = NOW()
         WHERE id = $6`,
        [
          parsed.data.fullName ?? null,
          parsed.data.className ?? null,
          parsed.data.sekbidId ?? null,
          parsed.data.positionTitleId ?? null,
          parsed.data.positionTitleEn ?? null,
          id,
        ]
      );

      if (target.user_id && parsed.data.status && target.role === "MEMBER") {
        await client.query(`UPDATE users SET status = $1 WHERE id = $2`, [
          parsed.data.status,
          target.user_id,
        ]);
        if (parsed.data.status === "DISABLED") {
          await revokeAllUserSessions(target.user_id, client);
          await client.query(`UPDATE members SET is_active = FALSE WHERE id = $1`, [id]);
          await writeAuditLog(
            {
              actorId: session.userId,
              actorRole: session.role,
              action: "MEMBER_DISABLED",
              targetTable: "users",
              targetId: target.user_id,
              ip,
            },
            client
          );
        } else {
          await client.query(`UPDATE members SET is_active = TRUE WHERE id = $1`, [id]);
        }
      }

      await writeAuditLog(
        {
          actorId: session.userId,
          actorRole: session.role,
          action: "MEMBER_PROFILE_UPDATED",
          targetTable: "members",
          targetId: id,
          ip,
        },
        client
      );

      return { ok: true as const };
    });

    if ("error" in outcome) {
      return outcome.error;
    }
    return NextResponse.json(outcome);
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }
    const session = await getSessionFromCookies();
    if (!session) {
      return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    }
    if (session.role !== "ADMIN_MAIN") {
      return safeJsonError(403, "FORBIDDEN", "Akses khusus Admin Utama.");
    }

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return safeJsonError(400, "INVALID_ID", "ID anggota tidak valid.");
    }

    const ip = getClientIp(req);

    const outcome = await withTransaction(async (client) => {
      const mRes = await client.query<{
        id: string;
        user_id: string | null;
        role: string | null;
        term_locked_until: Date | null;
      }>(
        `SELECT m.id, m.user_id, u.role, u.term_locked_until
         FROM members m
         LEFT JOIN users u ON u.id = m.user_id
         WHERE m.id = $1 FOR UPDATE`,
        [id]
      );
      const target = mRes.rows[0];
      if (!target) {
        return { error: safeJsonError(404, "NOT_FOUND", "Anggota tidak ditemukan.") };
      }
      if (target.role === "ADMIN_MAIN") {
        return {
          error: safeJsonError(
            403,
            "TERM_LOCKED",
            "Akun ADMIN_MAIN tidak dapat dihapus selama masa kunci 1 tahun."
          ),
        };
      }

      await client.query(`UPDATE members SET is_active = FALSE, updated_at = NOW() WHERE id = $1`, [
        id,
      ]);

      if (target.user_id) {
        await client.query(`UPDATE users SET status = 'DELETED' WHERE id = $1`, [target.user_id]);
        await revokeAllUserSessions(target.user_id, client);
      }

      await writeAuditLog(
        {
          actorId: session.userId,
          actorRole: session.role,
          action: "MEMBER_DELETED",
          targetTable: "members",
          targetId: id,
          ip,
        },
        client
      );

      return { ok: true as const };
    });

    if ("error" in outcome) {
      return outcome.error;
    }
    return NextResponse.json(outcome);
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
