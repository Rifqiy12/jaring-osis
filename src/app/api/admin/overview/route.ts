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
    if (session.role !== "ADMIN_MAIN") {
      return safeJsonError(403, "FORBIDDEN", "Akses khusus 3 Admin Utama.");
    }

    const [
      quotaRes,
      pendingRes,
      approvalsRes,
      pendingMediaRes,
      membersRes,
      settingsRes,
      sekbidRes,
      prokerRes,
      auditRes,
    ] = await Promise.all([
      dbQuery<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM users WHERE role = 'MEMBER' AND status IN ('ACTIVE', 'INVITED')`
      ),
      dbQuery<{
        id: string;
        title_id: string;
        title_en: string;
        body_id: string;
        body_en: string;
        event_date: string;
        revision_no: number;
        submitted_at: string | null;
        sekbid_name_id: string;
        author_name: string | null;
      }>(
        `SELECT r.id, r.title_id, r.title_en, r.body_id, r.body_en, r.event_date::text,
                r.revision_no, r.submitted_at::text, s.name_id AS sekbid_name_id,
                m.full_name AS author_name
         FROM reports r
         JOIN sekbid s ON s.id = r.sekbid_id
         LEFT JOIN members m ON m.user_id = r.author_id
         WHERE r.approval_status = 'PENDING'
         ORDER BY r.submitted_at ASC NULLS LAST`
      ),
      dbQuery<{
        report_id: string;
        revision_no: number;
        admin_user_id: string;
        admin_slot: number;
        decision: string;
        note: string | null;
        decided_at: string;
      }>(
        `SELECT ra.report_id, ra.revision_no, ra.admin_user_id, u.admin_slot, ra.decision, ra.note, ra.decided_at::text
         FROM report_approvals ra
         JOIN reports r ON r.id = ra.report_id
         JOIN users u ON u.id = ra.admin_user_id
         WHERE r.approval_status = 'PENDING' AND ra.revision_no = r.revision_no`
      ),
      dbQuery<{
        id: string;
        report_id: string;
        caption_id: string;
      }>(
        `SELECT rm.id, rm.report_id, rm.caption_id
         FROM report_media rm
         JOIN reports r ON r.id = rm.report_id
         WHERE r.approval_status = 'PENDING'
         ORDER BY rm.sort_order ASC`
      ),
      dbQuery<{
        id: string;
        user_id: string | null;
        email: string | null;
        user_role: string | null;
        user_status: string | null;
        admin_slot: number | null;
        term_locked_until: string | null;
        full_name: string;
        class_name: string | null;
        position_level: string;
        position_title_id: string;
        position_title_en: string;
        sekbid_id: string | null;
        is_active: boolean;
      }>(
        `SELECT m.id, m.user_id, u.email, u.role AS user_role, u.status AS user_status,
                u.admin_slot, u.term_locked_until::text,
                m.full_name, m.class_name, m.position_level, m.position_title_id, m.position_title_en,
                m.sekbid_id, m.is_active
         FROM members m
         LEFT JOIN users u ON u.id = m.user_id
         ORDER BY m.position_level ASC, m.sort_order ASC, m.full_name ASC`
      ),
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
        id: string;
        order_no: number;
        slug: string;
        name_id: string;
        name_en: string;
        desc_id: string;
        desc_en: string;
      }>(`SELECT id, order_no, slug, name_id, name_en, desc_id, desc_en FROM sekbid ORDER BY order_no ASC`),
      dbQuery<{
        id: string;
        sekbid_id: string;
        title_id: string;
        title_en: string;
        summary_id: string;
        summary_en: string;
        status: string;
        target_date: string | null;
      }>(`SELECT id, sekbid_id, title_id, title_en, summary_id, summary_en, status, target_date::text FROM proker ORDER BY created_at DESC`),
      dbQuery<{
        id: string;
        actor_role: string | null;
        action: string;
        target_table: string | null;
        target_id: string | null;
        metadata_json: Record<string, unknown>;
        created_at: string;
      }>(`SELECT id::text, actor_role, action, target_table, target_id, metadata_json, created_at::text FROM audit_logs ORDER BY id DESC LIMIT 100`),
    ]);

    const settings = settingsRes.rows[0];
    return NextResponse.json({
      adminSlot: session.adminSlot,
      memberQuota: {
        activeOrInvited: Number(quotaRes.rows[0]?.cnt ?? "0"),
        max: 100,
      },
      pendingReports: pendingRes.rows.map((r) => ({
        id: r.id,
        titleId: r.title_id,
        titleEn: r.title_en,
        bodyId: r.body_id,
        bodyEn: r.body_en,
        eventDate: r.event_date,
        revisionNo: r.revision_no,
        submittedAt: r.submitted_at,
        sekbidNameId: r.sekbid_name_id,
        authorName: r.author_name,
        media: pendingMediaRes.rows
          .filter((m) => m.report_id === r.id)
          .map((m) => ({
            id: m.id,
            url: `/api/member/media/${m.id}`,
            captionId: m.caption_id,
          })),
        approvals: approvalsRes.rows
          .filter((a) => a.report_id === r.id)
          .map((a) => ({
            adminUserId: a.admin_user_id,
            adminSlot: a.admin_slot,
            decision: a.decision,
            note: a.note,
            decidedAt: a.decided_at,
          })),
      })),
      members: membersRes.rows,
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
      sekbid: sekbidRes.rows,
      proker: prokerRes.rows,
      auditLogs: auditRes.rows,
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
