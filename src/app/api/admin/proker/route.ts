import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

const prokerSchema = z
  .object({
    sekbidId: z.string().uuid(),
    titleId: z.string().trim().min(2).max(200),
    titleEn: z.string().trim().max(200).optional().default(""),
    summaryId: z.string().trim().max(2000).optional().default(""),
    summaryEn: z.string().trim().max(2000).optional().default(""),
    status: z.enum(["PLANNED", "ONGOING", "COMPLETED"]).default("PLANNED"),
    targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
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
      return safeJsonError(403, "FORBIDDEN", "Akses khusus Admin Utama.");
    }

    const body = await req.json().catch(() => null);
    const parsed = prokerSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Data proker tidak valid.");
    }

    const res = await dbQuery<{ id: string }>(
      `INSERT INTO proker (sekbid_id, title_id, title_en, summary_id, summary_en, status, target_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date)
       RETURNING id`,
      [
        parsed.data.sekbidId,
        parsed.data.titleId,
        parsed.data.titleEn,
        parsed.data.summaryId,
        parsed.data.summaryEn,
        parsed.data.status,
        parsed.data.targetDate ?? null,
      ]
    );

    await writeAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "PROKER_UPDATED",
      targetTable: "proker",
      targetId: res.rows[0].id,
      metadata: { op: "CREATE" },
      ip: getClientIp(req),
    });

    return NextResponse.json({ id: res.rows[0].id }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
