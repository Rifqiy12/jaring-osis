import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

const patchProkerSchema = z
  .object({
    titleId: z.string().trim().min(2).max(200).optional(),
    titleEn: z.string().trim().max(200).optional(),
    summaryId: z.string().trim().max(2000).optional(),
    summaryEn: z.string().trim().max(2000).optional(),
    status: z.enum(["PLANNED", "ONGOING", "COMPLETED"]).optional(),
    targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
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
    if (!session) return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    if (session.role !== "ADMIN_MAIN") return safeJsonError(403, "FORBIDDEN", "Akses khusus Admin Utama.");

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return safeJsonError(400, "INVALID_ID", "ID proker tidak valid.");

    const body = await req.json().catch(() => null);
    const parsed = patchProkerSchema.safeParse(body);
    if (!parsed.success) return safeJsonError(400, "VALIDATION_ERROR", "Data proker tidak valid.");

    await dbQuery(
      `UPDATE proker
       SET title_id = COALESCE($1, title_id),
           title_en = COALESCE($2, title_en),
           summary_id = COALESCE($3, summary_id),
           summary_en = COALESCE($4, summary_en),
           status = COALESCE($5, status),
           target_date = COALESCE($6::date, target_date),
           updated_at = NOW()
       WHERE id = $7`,
      [
        parsed.data.titleId ?? null,
        parsed.data.titleEn ?? null,
        parsed.data.summaryId ?? null,
        parsed.data.summaryEn ?? null,
        parsed.data.status ?? null,
        parsed.data.targetDate ?? null,
        id,
      ]
    );

    await writeAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "PROKER_UPDATED",
      targetTable: "proker",
      targetId: id,
      metadata: { op: "UPDATE" },
      ip: getClientIp(req),
    });

    return NextResponse.json({ ok: true });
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
    if (!session) return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    if (session.role !== "ADMIN_MAIN") return safeJsonError(403, "FORBIDDEN", "Akses khusus Admin Utama.");

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return safeJsonError(400, "INVALID_ID", "ID proker tidak valid.");

    await dbQuery(`DELETE FROM proker WHERE id = $1`, [id]);

    await writeAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "PROKER_UPDATED",
      targetTable: "proker",
      targetId: id,
      metadata: { op: "DELETE" },
      ip: getClientIp(req),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
