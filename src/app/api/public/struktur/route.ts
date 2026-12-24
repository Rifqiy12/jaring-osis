import { NextResponse } from "next/server";
import { dbQuery } from "@/lib/db";
import { getPublicMediaUrl } from "@/lib/storage";
import { handleUnexpectedError } from "@/lib/csrf";

export async function GET() {
  try {
    const res = await dbQuery<{
      id: string;
      position_level: "PEMBINA" | "KETUA_WAKIL" | "KETUA_SEKBID" | "ANGGOTA";
      position_title_id: string;
      position_title_en: string;
      full_name: string;
      class_name: string | null;
      photo_pose_1_key: string | null;
      photo_pose_2_key: string | null;
      sort_order: number;
      sekbid_slug: string | null;
      sekbid_name_id: string | null;
      sekbid_name_en: string | null;
      sekbid_order_no: number | null;
    }>(
      `SELECT
         m.id,
         m.position_level,
         m.position_title_id,
         m.position_title_en,
         m.full_name,
         m.class_name,
         m.photo_pose_1_key,
         m.photo_pose_2_key,
         m.sort_order,
         s.slug AS sekbid_slug,
         s.name_id AS sekbid_name_id,
         s.name_en AS sekbid_name_en,
         s.order_no AS sekbid_order_no
       FROM members m
       LEFT JOIN users u ON u.id = m.user_id
       LEFT JOIN sekbid s ON s.id = m.sekbid_id
       WHERE m.is_active = TRUE
         AND (m.user_id IS NULL OR u.status = 'ACTIVE')
       ORDER BY
         CASE m.position_level
           WHEN 'PEMBINA' THEN 1
           WHEN 'KETUA_WAKIL' THEN 2
           WHEN 'KETUA_SEKBID' THEN 3
           ELSE 4
         END ASC,
         COALESCE(s.order_no, 0) ASC,
         m.sort_order ASC,
         m.full_name ASC`
    );

    return NextResponse.json({
      members: res.rows.map((m) => ({
        id: m.id,
        positionLevel: m.position_level,
        positionTitleId: m.position_title_id,
        positionTitleEn: m.position_title_en,
        fullName: m.full_name,
        className: m.class_name,
        photoPose1Url: getPublicMediaUrl(m.photo_pose_1_key),
        photoPose2Url: getPublicMediaUrl(m.photo_pose_2_key),
        sekbidSlug: m.sekbid_slug,
        sekbidNameId: m.sekbid_name_id,
        sekbidNameEn: m.sekbid_name_en,
      })),
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
