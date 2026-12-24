import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";

const createReportSchema = z
  .object({
    sekbidId: z.string().uuid(),
    titleId: z.string().trim().min(3).max(200),
    titleEn: z.string().trim().max(200).optional().default(""),
    bodyId: z.string().trim().min(10).max(20000),
    bodyEn: z.string().trim().max(20000).optional().default(""),
    eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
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
    if (session.role !== "MEMBER") {
      return safeJsonError(403, "FORBIDDEN", "Akses khusus anggota OSIS.");
    }

    const body = await req.json().catch(() => null);
    const parsed = createReportSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Data laporan tidak valid.");
    }

    const res = await dbQuery<{ id: string }>(
      `INSERT INTO reports (author_id, sekbid_id, title_id, title_en, body_id, body_en, event_date, approval_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, 'DRAFT')
       RETURNING id`,
      [
        session.userId,
        parsed.data.sekbidId,
        parsed.data.titleId,
        parsed.data.titleEn,
        parsed.data.bodyId,
        parsed.data.bodyEn,
        parsed.data.eventDate,
      ]
    );

    return NextResponse.json({ id: res.rows[0].id }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
