import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

const sekbidSchema = z
  .object({
    nameId: z.string().trim().min(2).max(160),
    nameEn: z.string().trim().max(160).optional().default(""),
    descId: z.string().trim().max(2000),
    descEn: z.string().trim().max(2000).optional().default(""),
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
      return safeJsonError(400, "INVALID_ID", "ID sekbid tidak valid.");
    }

    const body = await req.json().catch(() => null);
    const parsed = sekbidSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Data sekbid tidak valid.");
    }

    const res = await dbQuery(
      `UPDATE sekbid
       SET name_id = $1, name_en = $2, desc_id = $3, desc_en = $4, updated_at = NOW()
       WHERE id = $5`,
      [parsed.data.nameId, parsed.data.nameEn, parsed.data.descId, parsed.data.descEn, id]
    );

    if (res.rowCount === 0) {
      return safeJsonError(404, "NOT_FOUND", "Sekbid tidak ditemukan.");
    }

    await writeAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "SEKBID_UPDATED",
      targetTable: "sekbid",
      targetId: id,
      ip: getClientIp(req),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
