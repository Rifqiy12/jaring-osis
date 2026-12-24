import { NextResponse } from "next/server";
import { dbQuery } from "@/lib/db";
import { getPublicMediaUrl } from "@/lib/storage";
import { handleUnexpectedError } from "@/lib/csrf";

export async function GET() {
  try {
    const [settingsRes, sekbidRes, reportsRes, galleryRes] = await Promise.all([
      dbQuery<{
        school_name: string;
        logo_object_key: string | null;
        vision_id: string;
        vision_en: string;
        mission_id: string;
        mission_en: string;
        social_links_json: Record<string, string>;
      }>(
        `SELECT school_name, logo_object_key, vision_id, vision_en, mission_id, mission_en, social_links_json
         FROM site_settings WHERE id = 1`
      ),
      dbQuery<{
        order_no: number;
        slug: string;
        name_id: string;
        name_en: string;
        desc_id: string;
        desc_en: string;
      }>(
        `SELECT order_no, slug, name_id, name_en, desc_id, desc_en
         FROM sekbid ORDER BY order_no ASC`
      ),
      dbQuery<{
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
      }>(
        `SELECT
           r.id, r.title_id, r.title_en, r.body_id, r.body_en,
           r.event_date::text, r.published_at::text,
           s.slug AS sekbid_slug, s.name_id AS sekbid_name_id, s.name_en AS sekbid_name_en,
           r.pdf_object_key
         FROM reports r
         JOIN sekbid s ON s.id = r.sekbid_id
         WHERE r.approval_status = 'APPROVED'
         ORDER BY r.published_at DESC NULLS LAST
         LIMIT 6`
      ),
      dbQuery<{
        id: string;
        object_key: string;
        caption_id: string;
        caption_en: string;
        sekbid_slug: string;
        sekbid_name_id: string;
        sekbid_name_en: string;
      }>(
        `SELECT
           rm.id, rm.object_key, rm.caption_id, rm.caption_en,
           s.slug AS sekbid_slug, s.name_id AS sekbid_name_id, s.name_en AS sekbid_name_en
         FROM report_media rm
         JOIN reports r ON r.id = rm.report_id
         JOIN sekbid s ON s.id = r.sekbid_id
         WHERE r.approval_status = 'APPROVED' AND rm.bucket_scope = 'PUBLIC'
         ORDER BY r.published_at DESC NULLS LAST, rm.sort_order ASC
         LIMIT 8`
      ),
    ]);

    const settings = settingsRes.rows[0];
    return NextResponse.json({
      siteSettings: settings
        ? {
            schoolName: settings.school_name,
            logoUrl: getPublicMediaUrl(settings.logo_object_key),
            visionId: settings.vision_id,
            visionEn: settings.vision_en,
            missionId: settings.mission_id,
            missionEn: settings.mission_en,
            socialLinks: settings.social_links_json,
          }
        : null,
      sekbid: sekbidRes.rows.map((s) => ({
        orderNo: s.order_no,
        slug: s.slug,
        nameId: s.name_id,
        nameEn: s.name_en,
        descId: s.desc_id,
        descEn: s.desc_en,
      })),
      latestReports: reportsRes.rows.map((r) => ({
        id: r.id,
        titleId: r.title_id,
        titleEn: r.title_en,
        summaryId: r.body_id.slice(0, 180),
        summaryEn: r.body_en ? r.body_en.slice(0, 180) : "",
        eventDate: r.event_date,
        publishedAt: r.published_at,
        sekbidSlug: r.sekbid_slug,
        sekbidNameId: r.sekbid_name_id,
        sekbidNameEn: r.sekbid_name_en,
        hasPdf: Boolean(r.pdf_object_key),
      })),
      gallery: galleryRes.rows.map((g) => ({
        id: g.id,
        url: getPublicMediaUrl(g.object_key),
        captionId: g.caption_id,
        captionEn: g.caption_en,
        sekbidSlug: g.sekbid_slug,
        sekbidNameId: g.sekbid_name_id,
        sekbidNameEn: g.sekbid_name_en,
      })),
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
