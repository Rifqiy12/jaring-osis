import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { MAX_IMAGE_BYTES, processAndSanitizeImage } from "@/lib/image";
import { getPublicMediaUrl, putObject } from "@/lib/storage";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

export async function PATCH(req: NextRequest) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }
    const session = await getSessionFromCookies();
    if (!session) {
      return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    }

    // Member ID is strictly derived from session.userId (ignores any user_id/member_id in body)
    const memberRes = await dbQuery<{ id: string }>(
      `SELECT id FROM members WHERE user_id = $1 LIMIT 1`,
      [session.userId]
    );
    const member = memberRes.rows[0];
    if (!member) {
      return safeJsonError(404, "MEMBER_NOT_FOUND", "Profil anggota tidak ditemukan.");
    }

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return safeJsonError(400, "INVALID_FORM", "Format multipart form tidak valid.");
    }

    const pose1 = formData.get("pose1");
    const pose2 = formData.get("pose2");
    if (!(pose1 instanceof File) && !(pose2 instanceof File)) {
      return safeJsonError(400, "PHOTO_REQUIRED", "Minimal satu foto pose harus diunggah.");
    }

    let pose1Key: string | null = null;
    let pose2Key: string | null = null;

    if (pose1 instanceof File) {
      if (pose1.size > MAX_IMAGE_BYTES) {
        return safeJsonError(400, "FILE_TOO_LARGE", "Ukuran foto pose 1 maksimal 5 MB.");
      }
      const sanitized = await processAndSanitizeImage(
        Buffer.from(await pose1.arrayBuffer()),
        pose1.type
      );
      pose1Key = `members/${member.id}/${crypto.randomUUID()}.webp`;
      await putObject("PUBLIC", pose1Key, sanitized.buffer, sanitized.mimeType);
    }

    if (pose2 instanceof File) {
      if (pose2.size > MAX_IMAGE_BYTES) {
        return safeJsonError(400, "FILE_TOO_LARGE", "Ukuran foto pose 2 maksimal 5 MB.");
      }
      const sanitized = await processAndSanitizeImage(
        Buffer.from(await pose2.arrayBuffer()),
        pose2.type
      );
      pose2Key = `members/${member.id}/${crypto.randomUUID()}.webp`;
      await putObject("PUBLIC", pose2Key, sanitized.buffer, sanitized.mimeType);
    }

    await dbQuery(
      `UPDATE members
       SET photo_pose_1_key = COALESCE($1, photo_pose_1_key),
           photo_pose_2_key = COALESCE($2, photo_pose_2_key),
           updated_at = NOW()
       WHERE id = $3 AND user_id = $4`,
      [pose1Key, pose2Key, member.id, session.userId]
    );

    await writeAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "MEMBER_PHOTO_UPDATED",
      targetTable: "members",
      targetId: member.id,
      metadata: { updatedPose1: Boolean(pose1Key), updatedPose2: Boolean(pose2Key) },
      ip: getClientIp(req),
    });

    return NextResponse.json({
      ok: true,
      photoPose1Url: getPublicMediaUrl(pose1Key),
      photoPose2Url: getPublicMediaUrl(pose2Key),
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message === "UNSUPPORTED_MEDIA_TYPE" ||
        err.message === "INVALID_MAGIC_BYTES" ||
        err.message === "FILE_TOO_LARGE")
    ) {
      return safeJsonError(400, err.message, "File foto tidak valid (hanya JPEG/PNG/WebP maks 5 MB).");
    }
    return handleUnexpectedError(err);
  }
}
