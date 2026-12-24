import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { getPublicMediaUrl } from "@/lib/storage";
import { handleUnexpectedError, safeJsonError } from "@/lib/csrf";

export async function GET() {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return safeJsonError(401, "UNAUTHORIZED", "Autentikasi diperlukan.");
    }
    if (session.role !== "MEMBER") {
      return safeJsonError(403, "FORBIDDEN", "Akses khusus anggota OSIS.");
    }

    const [memberRes, sekbidRes, reportsRes, mediaRes, approvalsRes] =
      await Promise.all([
        dbQuery<{
          id: string;
          full_name: string;
          class_name: string | null;
          position_level: string;
          position_title_id: string;
          position_title_en: string;
          photo_pose_1_key: string | null;
          photo_pose_2_key: string | null;
          sekbid_id: string | null;
        }>(
          `SELECT id, full_name, class_name, position_level, position_title_id, position_title_en,
                  photo_pose_1_key, photo_pose_2_key, sekbid_id
           FROM members WHERE user_id = $1 LIMIT 1`,
          [session.userId]
        ),
        dbQuery<{ id: string; order_no: number; slug: string; name_id: string; name_en: string }>(
          `SELECT id, order_no, slug, name_id, name_en FROM sekbid ORDER BY order_no ASC`
        ),
        dbQuery<{
          id: string;
          sekbid_id: string;
          title_id: string;
          title_en: string;
          body_id: string;
          body_en: string;
          event_date: string;
          approval_status: string;
          revision_no: number;
          submitted_at: string | null;
          published_at: string | null;
          updated_at: string;
        }>(
          `SELECT id, sekbid_id, title_id, title_en, body_id, body_en, event_date::text,
                  approval_status, revision_no, submitted_at::text, published_at::text, updated_at::text
           FROM reports
           WHERE author_id = $1
           ORDER BY updated_at DESC`,
          [session.userId]
        ),
        dbQuery<{
          id: string;
          report_id: string;
          bucket_scope: "PRIVATE" | "PUBLIC";
          object_key: string;
          caption_id: string;
          caption_en: string;
        }>(
          `SELECT rm.id, rm.report_id, rm.bucket_scope, rm.object_key, rm.caption_id, rm.caption_en
           FROM report_media rm
           JOIN reports r ON r.id = rm.report_id
           WHERE r.author_id = $1
           ORDER BY rm.sort_order ASC`,
          [session.userId]
        ),
        dbQuery<{
          report_id: string;
          revision_no: number;
          decision: string;
          note: string | null;
          decided_at: string;
        }>(
          `SELECT ra.report_id, ra.revision_no, ra.decision, ra.note, ra.decided_at::text
           FROM report_approvals ra
           JOIN reports r ON r.id = ra.report_id
           WHERE r.author_id = $1 AND ra.revision_no = r.revision_no`,
          [session.userId]
        ),
      ]);

    const member = memberRes.rows[0];
    return NextResponse.json({
      profile: member
        ? {
            id: member.id,
            fullName: member.full_name,
            className: member.class_name,
            positionLevel: member.position_level,
            positionTitleId: member.position_title_id,
            positionTitleEn: member.position_title_en,
            sekbidId: member.sekbid_id,
            photoPose1Url: getPublicMediaUrl(member.photo_pose_1_key),
            photoPose2Url: getPublicMediaUrl(member.photo_pose_2_key),
          }
        : null,
      sekbidList: sekbidRes.rows.map((s) => ({
        id: s.id,
        orderNo: s.order_no,
        slug: s.slug,
        nameId: s.name_id,
        nameEn: s.name_en,
      })),
      reports: reportsRes.rows.map((r) => ({
        id: r.id,
        sekbidId: r.sekbid_id,
        titleId: r.title_id,
        titleEn: r.title_en,
        bodyId: r.body_id,
        bodyEn: r.body_en,
        eventDate: r.event_date,
        approvalStatus: r.approval_status,
        revisionNo: r.revision_no,
        submittedAt: r.submitted_at,
        publishedAt: r.published_at,
        media: mediaRes.rows
          .filter((m) => m.report_id === r.id)
          .map((m) => ({
            id: m.id,
            url:
              m.bucket_scope === "PUBLIC"
                ? getPublicMediaUrl(m.object_key)
                : `/api/member/media/${m.id}`,
            captionId: m.caption_id,
            captionEn: m.caption_en,
          })),
        approvals: approvalsRes.rows
          .filter((a) => a.report_id === r.id)
          .map((a) => ({
            decision: a.decision,
            note: a.note,
            decidedAt: a.decided_at,
          })),
      })),
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
