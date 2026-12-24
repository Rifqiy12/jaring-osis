import { NextResponse } from "next/server";
import { dbQuery } from "@/lib/db";
import { handleUnexpectedError } from "@/lib/csrf";

export async function GET() {
  try {
    const res = await dbQuery<{
      order_no: number;
      slug: string;
      name_id: string;
      name_en: string;
      desc_id: string;
      desc_en: string;
      proker_count: string;
      approved_report_count: string;
    }>(
      `SELECT
         s.order_no, s.slug, s.name_id, s.name_en, s.desc_id, s.desc_en,
         (SELECT COUNT(*)::text FROM proker p WHERE p.sekbid_id = s.id) AS proker_count,
         (SELECT COUNT(*)::text FROM reports r WHERE r.sekbid_id = s.id AND r.approval_status = 'APPROVED') AS approved_report_count
       FROM sekbid s
       ORDER BY s.order_no ASC`
    );

    return NextResponse.json({
      sekbid: res.rows.map((s) => ({
        orderNo: s.order_no,
        slug: s.slug,
        nameId: s.name_id,
        nameEn: s.name_en,
        descId: s.desc_id,
        descEn: s.desc_en,
        prokerCount: Number(s.proker_count),
        approvedReportCount: Number(s.approved_report_count),
      })),
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
