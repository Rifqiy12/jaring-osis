import { withTransaction } from "./db";
import { hashPassword, validatePasswordStrength } from "./crypto";
import { writeAuditLog } from "./audit";

interface AdminSeedInput {
  slot: 1 | 2 | 3;
  email: string;
  password: string;
  name: string;
}

function readAdminSecrets(): AdminSeedInput[] {
  const slots: Array<1 | 2 | 3> = [1, 2, 3];
  const result: AdminSeedInput[] = [];

  for (const slot of slots) {
    const email = (process.env[`ADMIN_MAIN_${slot}_EMAIL`] ?? "").trim().toLowerCase();
    const password = process.env[`ADMIN_MAIN_${slot}_PASSWORD`] ?? "";
    const name = (process.env[`ADMIN_MAIN_${slot}_NAME`] ?? "").trim();

    if (!email || !password || !name) {
      throw new Error(
        `BOOTSTRAP_FAILED: Missing ADMIN_MAIN_${slot}_EMAIL, PASSWORD, or NAME environment secret`
      );
    }

    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      throw new Error(
        `BOOTSTRAP_FAILED: ADMIN_MAIN_${slot}_PASSWORD does not meet minimum 12-char security policy (${strength.reason})`
      );
    }

    result.push({ slot, email, password, name });
  }

  const uniqueEmails = new Set(result.map((r) => r.email));
  if (uniqueEmails.size !== 3) {
    throw new Error("BOOTSTRAP_FAILED: All 3 ADMIN_MAIN emails must be distinct");
  }

  return result;
}

export async function bootstrapMainAdmins(): Promise<{
  seeded: boolean;
  message: string;
}> {
  return withTransaction(async (client) => {
    const existing = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM users WHERE role = 'ADMIN_MAIN'`
    );
    const count = Number(existing.rows[0]?.cnt ?? "0");
    if (count > 0) {
      return {
        seeded: false,
        message: `Skipped bootstrap: ${count} ADMIN_MAIN account(s) already exist.`,
      };
    }

    const admins = readAdminSecrets();

    for (const admin of admins) {
      const passwordHash = await hashPassword(admin.password);
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (
           email, password_hash, role, admin_slot, status, is_locked_term, term_locked_until, password_changed_at
         )
         VALUES ($1, $2, 'ADMIN_MAIN', $3, 'ACTIVE', TRUE, NOW() + INTERVAL '365 days', NOW())
         RETURNING id`,
        [admin.email, passwordHash, admin.slot]
      );
      const userId = userRes.rows[0].id;

      const titleId =
        admin.slot === 1 ? "Ketua OSIS 1" : admin.slot === 2 ? "Ketua OSIS 2" : "Wakil Ketua OSIS";
      const titleEn =
        admin.slot === 1 ? "President I" : admin.slot === 2 ? "President II" : "Vice President";

      await client.query(
        `INSERT INTO members (
           user_id, sekbid_id, position_level, position_title_id, position_title_en, full_name, sort_order, is_active
         )
         VALUES ($1, NULL, 'KETUA_WAKIL', $2, $3, $4, $5, TRUE)`,
        [userId, titleId, titleEn, admin.name, admin.slot]
      );

      await writeAuditLog(
        {
          actorId: userId,
          actorRole: "ADMIN_MAIN",
          action: "MEMBER_ACTIVATED",
          targetTable: "users",
          targetId: userId,
          metadata: { adminSlot: admin.slot, bootstrap: true },
        },
        client
      );
    }

    return {
      seeded: true,
      message: "Successfully bootstrapped 3 ADMIN_MAIN accounts with 1-year term lock.",
    };
  });
}
