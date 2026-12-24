import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/db";
import { getPublicMediaUrl } from "@/lib/storage";
import { handleUnexpectedError, safeJsonError } from "@/lib/csrf";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const sekbidRes = await dbQuery<{
      id: string;
      order_no: number;
      slug: string;
      name_id: string;
      name_en: string;
      desc_id: string;
      desc_en: string;
    }>(
      `SELECT id, order_no, slug, name_id, name_en, desc_id, desc_en
       FROM sekbid WHERE slug = $1 LIMIT 1`,
      [slug]
    );

    const sekbid = sekbidRes.rows[0];
    if (!sekbid) {
      return safeJsonError(404, "NOT_FOUND", "Sekbid tidak ditemukan.");
    }

    const [membersRes, prokerRes, reportsRes] = await Promise.all([
      dbQuery<{
        id: string;
        position_level: string;
        position_title_id: string;
        position_title_en: string;
        full_name: string;
        class_name: string | null;
        photo_pose_1_key: string | null;
        photo_pose_2_key: string | null;
      }>(
        `SELECT m.id, m.position_level, m.position_title_id, m.position_title_en,
                m.full_name, m.class_name, m.photo_pose_1_key, m.photo_pose_2_key
         FROM members m
         LEFT JOIN users u ON u.id = m.user_id
         WHERE m.sekbid_id = $1 AND m.is_active = TRUE
           AND (m.user_id IS NULL OR u.status = 'ACTIVE')
         ORDER BY CASE m.position_level WHEN 'KETUA_SEKBID' THEN 1 ELSE 2 END, m.sort_order ASC`,
        [sekbid.id]
      ),
      dbQuery<{
        id: string;
        title_id: string;
        title_en: string;
        summary_id: string;
        summary_en: string;
        status: string;
        target_date: string | null;
      }>(
        `SELECT id, title_id, title_en, summary_id, summary_en, status, target_date::text
         FROM proker WHERE sekbid_id = $1 ORDER BY target_date ASC NULLS LAST, created_at DESC`,
        [sekbid.id]
      ),
      dbQuery<{
        id: string;
        title_id: string;
        title_en: string;
        event_date: string;
        published_at: string;
        pdf_object_key: string | null;
      }>(
        `SELECT id, title_id, title_en, event_date::text, published_at::text, pdf_object_key
         FROM reports
         WHERE sekbid_id = $1 AND approval_status = 'APPROVED'
         ORDER BY published_at DESC NULLS LAST`,
        [sekbid.id]
      ),
    ]);

    return NextResponse.json({
      sekbid: {
        orderNo: sekbid.order_no,
        slug: sekbid.slug,
        nameId: sekbid.name_id,
        nameEn: sekbid.name_en,
        descId: sekbid.desc_id,
        descEn: sekbid.desc_en,
      },
      members: membersRes.rows.map((m) => ({
        id: m.id,
        positionLevel: m.position_level,
        positionTitleId: m.position_title_id,
        positionTitleEn: m.position_title_en,
        fullName: m.full_name,
        className: m.class_name,
        photoPose1Url: getPublicMediaUrl(m.photo_pose_1_key),
        photoPose2Url: getPublicMediaUrl(m.photo_pose_2_key),
      })),
      proker: prokerRes.rows.map((p) => ({
        id: p.id,
        titleId: p.title_id,
        titleEn: p.title_en,
        summaryId: p.summary_id,
        summaryEn: p.summary_en,
        status: p.status,
        targetDate: p.target_date,
      })),
      reports: reportsRes.rows.map((r) => ({
        id: r.id,
        titleId: r.title_id,
        titleEn: r.title_en,
        eventDate: r.event_date,
        publishedAt: r.published_at,
        hasPdf: Boolean(r.pdf_object_key),
      })),
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
