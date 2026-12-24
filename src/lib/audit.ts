import type { PoolClient } from "pg";
import { dbQuery } from "./db";
import { hashIpAddress } from "./crypto";

export type AuditAction =
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "ACCOUNT_LOCKED"
  | "LOGOUT"
  | "PASSWORD_CHANGED"
  | "MEMBER_INVITED"
  | "MEMBER_ACTIVATED"
  | "MEMBER_DISABLED"
  | "MEMBER_DELETED"
  | "MEMBER_QUOTA_REJECTED"
  | "REPORT_SUBMITTED"
  | "REPORT_APPROVED_STEP"
  | "REPORT_REJECTED"
  | "REPORT_PUBLISHED"
  | "PDF_GENERATED"
  | "SITE_SETTINGS_UPDATED"
  | "SEKBID_UPDATED"
  | "PROKER_UPDATED"
  | "MEMBER_PROFILE_UPDATED"
  | "MEMBER_PHOTO_UPDATED";

const FORBIDDEN_METADATA_KEYS = new Set([
  "password",
  "password_hash",
  "token",
  "raw_token",
  "secret",
  "totp_secret",
  "email",
]);

function sanitizeMetadata(meta: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (FORBIDDEN_METADATA_KEYS.has(k.toLowerCase())) continue;
    clean[k] = v;
  }
  return clean;
}

export async function writeAuditLog(
  params: {
    actorId?: string | null;
    actorRole?: string | null;
    action: AuditAction;
    targetTable?: string | null;
    targetId?: string | null;
    metadata?: Record<string, unknown>;
    ip?: string | null;
  },
  client?: PoolClient
): Promise<void> {
  const safeMeta = sanitizeMetadata(params.metadata ?? {});
  const ipHash = params.ip ? hashIpAddress(params.ip) : null;
  const sql = `
    INSERT INTO audit_logs (actor_id, actor_role, action, target_table, target_id, metadata_json, ip_hash)
    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
  `;
  const values = [
    params.actorId ?? null,
    params.actorRole ?? null,
    params.action,
    params.targetTable ?? null,
    params.targetId ?? null,
    JSON.stringify(safeMeta),
    ipHash,
  ];
  if (client) {
    await client.query(sql, values);
  } else {
    await dbQuery(sql, values);
  }
}
