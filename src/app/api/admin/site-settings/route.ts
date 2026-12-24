import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

const httpsUrlOrEmpty = z
  .string()
  .trim()
  .refine((v) => v === "" || /^https:\/\/[A-Za-z0-9.-]+/.test(v), {
    message: "URL harus menggunakan skema https://",
  });

const siteSettingsSchema = z
  .object({
    schoolName: z.string().trim().min(2).max(160),
    visionId: z.string().trim().max(4000),
    visionEn: z.string().trim().max(4000).optional().default(""),
    missionId: z.string().trim().max(8000),
    missionEn: z.string().trim().max(8000).optional().default(""),
    socialLinks: z.record(z.string().max(40), httpsUrlOrEmpty).optional().default({}),
  })
  .strict();

export async function PATCH(req: NextRequest) {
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
    const parsed = siteSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Pengaturan situs tidak valid (URL wajib https://).");
    }

    await dbQuery(
      `UPDATE site_settings
       SET school_name = $1,
           vision_id = $2,
           vision_en = $3,
           mission_id = $4,
           mission_en = $5,
           social_links_json = $6::jsonb,
           updated_by = $7,
           updated_at = NOW()
       WHERE id = 1`,
      [
        parsed.data.schoolName,
        parsed.data.visionId,
        parsed.data.visionEn,
        parsed.data.missionId,
        parsed.data.missionEn,
        JSON.stringify(parsed.data.socialLinks),
        session.userId,
      ]
    );

    await writeAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "SITE_SETTINGS_UPDATED",
      targetTable: "site_settings",
      targetId: "1",
      ip: getClientIp(req),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
