import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { getObjectBuffer } from "@/lib/storage";
import { handleUnexpectedError, safeJsonError } from "@/lib/csrf";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    }

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return safeJsonError(400, "INVALID_ID", "ID media tidak valid.");
    }

    const res = await dbQuery<{
      object_key: string;
      bucket_scope: "PRIVATE" | "PUBLIC";
      mime_type: string;
      author_id: string;
    }>(
      `SELECT rm.object_key, rm.bucket_scope, rm.mime_type, r.author_id
       FROM report_media rm
       JOIN reports r ON r.id = rm.report_id
       WHERE rm.id = $1 LIMIT 1`,
      [id]
    );

    const row = res.rows[0];
    if (!row) {
      return safeJsonError(404, "NOT_FOUND", "Media tidak ditemukan.");
    }

    // Only report owner or ADMIN_MAIN can access PRIVATE media
    if (session.role !== "ADMIN_MAIN" && row.author_id !== session.userId) {
      return safeJsonError(403, "FORBIDDEN", "Akses media ditolak.");
    }

    const buf = await getObjectBuffer(row.bucket_scope, row.object_key);
    if (!buf) {
      return safeJsonError(404, "FILE_MISSING", "Berkas media tidak ditemukan.");
    }

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": row.mime_type,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
