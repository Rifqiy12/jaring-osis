import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/db";
import { getObjectBuffer } from "@/lib/storage";
import { handleUnexpectedError, safeJsonError } from "@/lib/csrf";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return safeJsonError(400, "INVALID_ID", "ID laporan tidak valid.");
    }

    const res = await dbQuery<{
      title_id: string;
      pdf_object_key: string | null;
      approval_status: string;
    }>(
      `SELECT title_id, pdf_object_key, approval_status
       FROM reports WHERE id = $1 LIMIT 1`,
      [id]
    );

    const row = res.rows[0];
    if (!row || row.approval_status !== "APPROVED" || !row.pdf_object_key) {
      return safeJsonError(404, "PDF_NOT_FOUND", "PDF laporan resmi tidak ditemukan.");
    }

    const pdfBuf = await getObjectBuffer("PUBLIC", row.pdf_object_key);
    if (!pdfBuf) {
      return safeJsonError(404, "PDF_FILE_MISSING", "Berkas PDF tidak tersedia.");
    }

    const safeSlug = row.title_id
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "kegiatan";

    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="laporan-osis-${safeSlug}.pdf"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
