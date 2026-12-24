import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { MAX_IMAGE_BYTES, MAX_REPORT_PHOTOS, processAndSanitizeImage } from "@/lib/image";
import { putObject } from "@/lib/storage";
import { handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";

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

    const reportRes = await dbQuery<{ author_id: string; approval_status: string }>(
      `SELECT author_id, approval_status FROM reports WHERE id = $1 LIMIT 1`,
      [id]
    );
    const report = reportRes.rows[0];
    if (!report || report.author_id !== session.userId) {
      return safeJsonError(403, "FORBIDDEN", "Anda tidak memiliki akses ke laporan ini.");
    }
    if (report.approval_status !== "DRAFT" && report.approval_status !== "REJECTED") {
      return safeJsonError(409, "REPORT_LOCKED", "Laporan tidak dapat menerima unggahan baru.");
    }

    const countRes = await dbQuery<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM report_media WHERE report_id = $1`,
      [id]
    );
    if (Number(countRes.rows[0]?.cnt ?? "0") >= MAX_REPORT_PHOTOS) {
      return safeJsonError(400, "MAX_PHOTOS_REACHED", "Maksimal 10 foto per laporan.");
    }

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return safeJsonError(400, "INVALID_FORM", "Format multipart form tidak valid.");
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return safeJsonError(400, "FILE_REQUIRED", "File foto wajib dilampirkan.");
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return safeJsonError(400, "FILE_TOO_LARGE", "Ukuran file maksimal 5 MB.");
    }

    const rawBuf = Buffer.from(await file.arrayBuffer());
    let sanitized;
    try {
      sanitized = await processAndSanitizeImage(rawBuf, file.type);
    } catch (e) {
      const code = e instanceof Error ? e.message : "INVALID_IMAGE";
      return safeJsonError(
        400,
        code,
        "File ditolak. Hanya gambar JPEG, PNG, atau WebP valid (maks 5 MB) yang diperbolehkan."
      );
    }

    const objectKey = `reports/${id}/${crypto.randomUUID()}.webp`;
    await putObject("PRIVATE", objectKey, sanitized.buffer, sanitized.mimeType);

    const captionId = String(formData.get("captionId") ?? "").trim().slice(0, 200);
    const captionEn = String(formData.get("captionEn") ?? "").trim().slice(0, 200);

    const insertRes = await dbQuery<{ id: string }>(
      `INSERT INTO report_media (
         report_id, object_key, bucket_scope, mime_type, width, height, size_bytes, caption_id, caption_en
       )
       VALUES ($1, $2, 'PRIVATE', $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        id,
        objectKey,
        sanitized.mimeType,
        sanitized.width,
        sanitized.height,
        sanitized.sizeBytes,
        captionId,
        captionEn,
      ]
    );

    return NextResponse.json(
      {
        id: insertRes.rows[0].id,
        url: `/api/member/media/${insertRes.rows[0].id}`,
        width: sanitized.width,
        height: sanitized.height,
        sizeBytes: sanitized.sizeBytes,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
