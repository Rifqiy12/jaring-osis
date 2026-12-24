import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/db";
import { getPublicMediaUrl } from "@/lib/storage";
import { handleUnexpectedError } from "@/lib/csrf";

export async function GET(req: NextRequest) {
  try {
    const sekbidSlug = req.nextUrl.searchParams.get("sekbid")?.trim() || null;

    const reportsRes = await dbQuery<{
      id: string;
      title_id: string;
      title_en: string;
      body_id: string;
      body_en: string;
      event_date: string;
      published_at: string;
      sekbid_slug: string;
      sekbid_name_id: string;
      sekbid_name_en: string;
      pdf_object_key: string | null;
      pdf_sha256: string | null;
    }>(
      `SELECT
         r.id, r.title_id, r.title_en, r.body_id, r.body_en,
         r.event_date::text, r.published_at::text,
         s.slug AS sekbid_slug, s.name_id AS sekbid_name_id, s.name_en AS sekbid_name_en,
         r.pdf_object_key, r.pdf_sha256
       FROM reports r
       JOIN sekbid s ON s.id = r.sekbid_id
       WHERE r.approval_status = 'APPROVED'
         AND ($1::text IS NULL OR s.slug = $1)
       ORDER BY r.published_at DESC NULLS LAST`,
      [sekbidSlug]
    );

    const mediaRes = await dbQuery<{
      id: string;
      report_id: string;
      object_key: string;
      caption_id: string;
      caption_en: string;
    }>(
      `SELECT rm.id, rm.report_id, rm.object_key, rm.caption_id, rm.caption_en
       FROM report_media rm
       JOIN reports r ON r.id = rm.report_id
       WHERE r.approval_status = 'APPROVED' AND rm.bucket_scope = 'PUBLIC'
       ORDER BY rm.sort_order ASC`
    );

    const mediaByReport = new Map<
      string,
      Array<{ id: string; url: string | null; captionId: string; captionEn: string }>
    >();
    for (const m of mediaRes.rows) {
      const list = mediaByReport.get(m.report_id) ?? [];
      list.push({
        id: m.id,
        url: getPublicMediaUrl(m.object_key),
        captionId: m.caption_id,
        captionEn: m.caption_en,
      });
      mediaByReport.set(m.report_id, list);
    }

    return NextResponse.json({
      reports: reportsRes.rows.map((r) => ({
        id: r.id,
        titleId: r.title_id,
        titleEn: r.title_en,
        bodyId: r.body_id,
        bodyEn: r.body_en,
        eventDate: r.event_date,
        publishedAt: r.published_at,
        sekbidSlug: r.sekbid_slug,
        sekbidNameId: r.sekbid_name_id,
        sekbidNameEn: r.sekbid_name_en,
        hasPdf: Boolean(r.pdf_object_key),
        pdfSha256: r.pdf_sha256,
        media: mediaByReport.get(r.id) ?? [],
      })),
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
