import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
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
    if (session.role !== "MEMBER") {
      return safeJsonError(403, "FORBIDDEN", "Akses khusus anggota OSIS.");
    }

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return safeJsonError(400, "INVALID_ID", "ID laporan tidak valid.");
    }

    const ip = getClientIp(req);

    const outcome = await withTransaction(async (client) => {
      const repRes = await client.query<{
        author_id: string;
        approval_status: string;
        revision_no: number;
        title_id: string;
        body_id: string;
      }>(
        `SELECT author_id, approval_status, revision_no, title_id, body_id
         FROM reports WHERE id = $1 FOR UPDATE`,
        [id]
      );

      const rep = repRes.rows[0];
      if (!rep || rep.author_id !== session.userId) {
        return { error: safeJsonError(403, "FORBIDDEN", "Anda tidak memiliki akses ke laporan ini.") };
      }
      if (rep.approval_status !== "DRAFT" && rep.approval_status !== "REJECTED") {
        return { error: safeJsonError(409, "INVALID_STATE", "Laporan sudah diajukan atau disetujui.") };
      }
      if (!rep.title_id.trim() || !rep.body_id.trim()) {
        return { error: safeJsonError(400, "INCOMPLETE_REPORT", "Judul dan isi laporan wajib diisi.") };
      }

      const mediaCountRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM report_media WHERE report_id = $1`,
        [id]
      );
      if (Number(mediaCountRes.rows[0]?.cnt ?? "0") < 1) {
        return { error: safeJsonError(400, "PHOTO_REQUIRED", "Minimal 1 foto dokumentasi wajib diunggah.") };
      }

      const nextRevision = rep.approval_status === "REJECTED" ? rep.revision_no + 1 : rep.revision_no;

      await client.query(
        `UPDATE reports
         SET approval_status = 'PENDING',
             revision_no = $1,
             submitted_at = NOW(),
             updated_at = NOW()
         WHERE id = $2`,
        [nextRevision, id]
      );

      await writeAuditLog(
        {
          actorId: session.userId,
          actorRole: session.role,
          action: "REPORT_SUBMITTED",
          targetTable: "reports",
          targetId: id,
          metadata: { revisionNo: nextRevision },
          ip,
        },
        client
      );

      return { ok: true as const, revisionNo: nextRevision };
    });

    if ("error" in outcome) {
      return outcome.error;
    }
    return NextResponse.json(outcome);
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
