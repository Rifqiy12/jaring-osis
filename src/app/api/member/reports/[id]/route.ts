import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";

const updateReportSchema = z
  .object({
    sekbidId: z.string().uuid().optional(),
    titleId: z.string().trim().min(3).max(200).optional(),
    titleEn: z.string().trim().max(200).optional(),
    bodyId: z.string().trim().min(10).max(20000).optional(),
    bodyEn: z.string().trim().max(20000).optional(),
    eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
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
    if (session.role !== "MEMBER") {
      return safeJsonError(403, "FORBIDDEN", "Akses khusus anggota OSIS.");
    }

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return safeJsonError(400, "INVALID_ID", "ID laporan tidak valid.");
    }

    const body = await req.json().catch(() => null);
    const parsed = updateReportSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Data pembaruan laporan tidak valid.");
    }

    // Anti-IDOR + status lock: only author can edit, and only in DRAFT or REJECTED
    const existing = await dbQuery<{ author_id: string; approval_status: string }>(
      `SELECT author_id, approval_status FROM reports WHERE id = $1 LIMIT 1`,
      [id]
    );
    const row = existing.rows[0];
    if (!row || row.author_id !== session.userId) {
      return safeJsonError(403, "FORBIDDEN", "Anda tidak memiliki akses ke laporan ini.");
    }
    if (row.approval_status !== "DRAFT" && row.approval_status !== "REJECTED") {
      return safeJsonError(
        409,
        "REPORT_LOCKED",
        "Laporan yang sedang menunggu ACC atau sudah disetujui tidak dapat diubah."
      );
    }

    await dbQuery(
      `UPDATE reports
       SET sekbid_id = COALESCE($1, sekbid_id),
           title_id = COALESCE($2, title_id),
           title_en = COALESCE($3, title_en),
           body_id = COALESCE($4, body_id),
           body_en = COALESCE($5, body_en),
           event_date = COALESCE($6::date, event_date),
           updated_at = NOW()
       WHERE id = $7 AND author_id = $8`,
      [
        parsed.data.sekbidId ?? null,
        parsed.data.titleId ?? null,
        parsed.data.titleEn ?? null,
        parsed.data.bodyId ?? null,
        parsed.data.bodyEn ?? null,
        parsed.data.eventDate ?? null,
        id,
        session.userId,
      ]
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
