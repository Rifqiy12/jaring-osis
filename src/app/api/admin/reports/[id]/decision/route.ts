import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromCookies } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { movePrivateToPublic } from "@/lib/storage";
import { generateAndStoreOfficialPdf } from "@/lib/pdf";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";
import { writeAuditLog } from "@/lib/audit";

const decisionSchema = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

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
    if (session.role !== "ADMIN_MAIN") {
      return safeJsonError(403, "FORBIDDEN", "Hanya 3 Admin Utama yang dapat memberi ACC.");
    }

    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return safeJsonError(400, "INVALID_ID", "ID laporan tidak valid.");
    }

    const body = await req.json().catch(() => null);
    const parsed = decisionSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Format keputusan tidak valid.");
    }
    if (parsed.data.decision === "REJECTED" && !parsed.data.note?.trim()) {
      return safeJsonError(400, "NOTE_REQUIRED", "Catatan alasan revisi wajib diisi saat menolak.");
    }

    const ip = getClientIp(req);

    const outcome = await withTransaction(async (client) => {
      const repRes = await client.query<{
        id: string;
        sekbid_id: string;
        title_id: string;
        title_en: string;
        body_id: string;
        body_en: string;
        event_date: string;
        approval_status: string;
        revision_no: number;
      }>(
        `SELECT id, sekbid_id, title_id, title_en, body_id, body_en, event_date::text, approval_status, revision_no
         FROM reports WHERE id = $1 FOR UPDATE`,
        [id]
      );
      const rep = repRes.rows[0];
      if (!rep) {
        return { error: safeJsonError(404, "NOT_FOUND", "Laporan tidak ditemukan.") };
      }
      if (rep.approval_status !== "PENDING") {
        return { error: safeJsonError(409, "NOT_PENDING", "Laporan tidak berstatus PENDING.") };
      }

      await client.query(
        `INSERT INTO report_approvals (report_id, revision_no, admin_user_id, decision, note)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (report_id, revision_no, admin_user_id)
         DO UPDATE SET decision = EXCLUDED.decision, note = EXCLUDED.note, decided_at = NOW()`,
        [id, rep.revision_no, session.userId, parsed.data.decision, parsed.data.note ?? null]
      );

      if (parsed.data.decision === "REJECTED") {
        await client.query(
          `UPDATE reports SET approval_status = 'REJECTED', updated_at = NOW() WHERE id = $1`,
          [id]
        );
        await writeAuditLog(
          {
            actorId: session.userId,
            actorRole: session.role,
            action: "REPORT_REJECTED",
            targetTable: "reports",
            targetId: id,
            metadata: { revisionNo: rep.revision_no, adminSlot: session.adminSlot },
            ip,
          },
          client
        );
        return { status: "REJECTED" as const, approvedCount: 0 };
      }

      await writeAuditLog(
        {
          actorId: session.userId,
          actorRole: session.role,
          action: "REPORT_APPROVED_STEP",
          targetTable: "reports",
          targetId: id,
          metadata: { revisionNo: rep.revision_no, adminSlot: session.adminSlot },
          ip,
        },
        client
      );

      // Check 3/3 unique ADMIN_MAIN approvals for (report_id, revision_no)
      const countRes = await client.query<{
        admin_user_id: string;
        admin_slot: number;
        full_name: string | null;
        decided_at: string;
      }>(
        `SELECT ra.admin_user_id, u.admin_slot, m.full_name, ra.decided_at::text
         FROM report_approvals ra
         JOIN users u ON u.id = ra.admin_user_id
         LEFT JOIN members m ON m.user_id = u.id
         WHERE ra.report_id = $1 AND ra.revision_no = $2 AND ra.decision = 'APPROVED'
           AND u.role = 'ADMIN_MAIN'`,
        [id, rep.revision_no]
      );

      if (countRes.rows.length < 3) {
        return { status: "PENDING" as const, approvedCount: countRes.rows.length };
      }

      // Quorum 3/3 reached!
      // 1) Move private media to public bucket & mark PUBLIC
      const mediaRes = await client.query<{
        id: string;
        object_key: string;
        bucket_scope: string;
        caption_id: string;
      }>(
        `SELECT id, object_key, bucket_scope, caption_id
         FROM report_media WHERE report_id = $1 ORDER BY sort_order ASC`,
        [id]
      );

      for (const m of mediaRes.rows) {
        if (m.bucket_scope === "PRIVATE") {
          await movePrivateToPublic(m.object_key);
        }
      }
      await client.query(
        `UPDATE report_media SET bucket_scope = 'PUBLIC' WHERE report_id = $1`,
        [id]
      );

      // 2) Fetch site_settings & sekbid for isolated PDF generation
      const [settingsRes, sekbidRes] = await Promise.all([
        client.query<{ school_name: string; logo_object_key: string | null }>(
          `SELECT school_name, logo_object_key FROM site_settings WHERE id = 1`
        ),
        client.query<{ name_id: string; name_en: string }>(
          `SELECT name_id, name_en FROM sekbid WHERE id = $1`,
          [rep.sekbid_id]
        ),
      ]);

      const settings = settingsRes.rows[0];
      const sekbid = sekbidRes.rows[0];

      const { pdfObjectKey, pdfSha256 } = await generateAndStoreOfficialPdf({
        reportId: rep.id,
        schoolName: settings?.school_name ?? "OSIS",
        logoObjectKey: settings?.logo_object_key ?? null,
        sekbidNameId: sekbid?.name_id ?? "",
        sekbidNameEn: sekbid?.name_en ?? "",
        titleId: rep.title_id,
        titleEn: rep.title_en,
        bodyId: rep.body_id,
        bodyEn: rep.body_en,
        eventDate: rep.event_date,
        revisionNo: rep.revision_no,
        approvers: countRes.rows.map((a) => ({
          adminSlot: a.admin_slot,
          name: a.full_name ?? `Admin #${a.admin_slot}`,
          decidedAt: a.decided_at,
        })),
        mediaKeys: mediaRes.rows.map((m) => ({
          objectKey: m.object_key,
          captionId: m.caption_id,
        })),
      });

      // 3) Mark report APPROVED and published
      await client.query(
        `UPDATE reports
         SET approval_status = 'APPROVED',
             pdf_object_key = $1,
             pdf_sha256 = $2,
             published_at = NOW(),
             updated_at = NOW()
         WHERE id = $3`,
        [pdfObjectKey, pdfSha256, id]
      );

      // 4) Audit logs
      await writeAuditLog(
        {
          actorId: session.userId,
          actorRole: session.role,
          action: "PDF_GENERATED",
          targetTable: "reports",
          targetId: id,
          metadata: { pdfSha256 },
          ip,
        },
        client
      );
      await writeAuditLog(
        {
          actorId: session.userId,
          actorRole: session.role,
          action: "REPORT_PUBLISHED",
          targetTable: "reports",
          targetId: id,
          metadata: { revisionNo: rep.revision_no },
          ip,
        },
        client
      );

      return { status: "APPROVED" as const, approvedCount: 3, pdfSha256 };
    });

    if ("error" in outcome) {
      return outcome.error;
    }
    return NextResponse.json(outcome);
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
