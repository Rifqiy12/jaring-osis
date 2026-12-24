import { cookies } from "next/headers";
import type { PoolClient } from "pg";
import * as OTPAuth from "otpauth";
import { dbQuery } from "./db";
import {
  decryptAes256Gcm,
  hmacSha256Hex,
  hashIpAddress,
  randomTokenHex,
  sha256Hex,
} from "./crypto";
import { isProduction } from "./env";

export const SESSION_COOKIE_NAME = "jaring_osis_sid";

export type UserRole = "ADMIN_MAIN" | "MEMBER";
export type UserStatus = "INVITED" | "ACTIVE" | "DISABLED" | "DELETED";

export interface AuthSession {
  sessionIdHash: string;
  userId: string;
  email: string;
  role: UserRole;
  adminSlot: number | null;
  status: UserStatus;
  totpEnabled: boolean;
  fullName: string | null;
}

const ADMIN_IDLE_MS = 30 * 60 * 1000; // 30 minutes
const ADMIN_ABS_MS = 8 * 60 * 60 * 1000; // 8 hours
const MEMBER_IDLE_MS = 2 * 60 * 60 * 1000; // 2 hours
const MEMBER_ABS_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// In-memory last-activity tracker for idle timeout enforcement without DB write on every GET
declare global {
  // eslint-disable-next-line no-var
  var __jaringOsisSessionActivity: Map<string, number> | undefined;
}
function getActivityMap(): Map<string, number> {
  if (!global.__jaringOsisSessionActivity) {
    global.__jaringOsisSessionActivity = new Map();
  }
  return global.__jaringOsisSessionActivity;
}

export async function createSession(
  params: {
    userId: string;
    role: UserRole;
    ip: string;
    userAgent: string;
  },
  client?: PoolClient
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = randomTokenHex(32); // 256-bit
  const sessionIdHash = sha256Hex(rawToken);
  const absMs = params.role === "ADMIN_MAIN" ? ADMIN_ABS_MS : MEMBER_ABS_MS;
  const expiresAt = new Date(Date.now() + absMs);
  const ua = (params.userAgent || "").slice(0, 256);
  const ipHash = hashIpAddress(params.ip);

  const sql = `
    INSERT INTO sessions (id, user_id, role_snapshot, ip_hash, user_agent, expires_at)
    VALUES ($1, $2, $3, $4, $5, $6)
  `;
  const values = [sessionIdHash, params.userId, params.role, ipHash, ua, expiresAt];
  if (client) {
    await client.query(sql, values);
  } else {
    await dbQuery(sql, values);
  }

  getActivityMap().set(sessionIdHash, Date.now());
  return { rawToken, expiresAt };
}

export async function setSessionCookie(rawToken: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function revokeSessionByRawToken(rawToken: string): Promise<void> {
  const sessionIdHash = sha256Hex(rawToken);
  getActivityMap().delete(sessionIdHash);
  await dbQuery(`UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL`, [
    sessionIdHash,
  ]);
}

export async function revokeAllUserSessions(
  userId: string,
  client?: PoolClient
): Promise<void> {
  const sql = `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`;
  if (client) {
    await client.query(sql, [userId]);
  } else {
    await dbQuery(sql, [userId]);
  }
}

export async function getSessionFromCookies(): Promise<AuthSession | null> {
  const store = await cookies();
  const rawToken = store.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken || rawToken.length < 32) return null;

  const sessionIdHash = sha256Hex(rawToken);
  const res = await dbQuery<{
    session_id: string;
    user_id: string;
    email: string;
    role: UserRole;
    admin_slot: number | null;
    status: UserStatus;
    totp_enabled: boolean;
    expires_at: Date;
    revoked_at: Date | null;
    created_at: Date;
    full_name: string | null;
  }>(
    `SELECT
       s.id AS session_id,
       u.id AS user_id,
       u.email,
       u.role,
       u.admin_slot,
       u.status,
       u.totp_enabled,
       s.expires_at,
       s.revoked_at,
       s.created_at,
       m.full_name
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN members m ON m.user_id = u.id
     WHERE s.id = $1
     LIMIT 1`,
    [sessionIdHash]
  );

  const row = res.rows[0];
  if (!row) return null;
  if (row.revoked_at !== null) return null;
  if (row.status !== "ACTIVE") return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;

  const idleLimit = row.role === "ADMIN_MAIN" ? ADMIN_IDLE_MS : MEMBER_IDLE_MS;
  const actMap = getActivityMap();
  const lastActive = actMap.get(sessionIdHash) ?? new Date(row.created_at).getTime();
  if (Date.now() - lastActive > idleLimit) {
    await dbQuery(`UPDATE sessions SET revoked_at = NOW() WHERE id = $1`, [sessionIdHash]);
    actMap.delete(sessionIdHash);
    return null;
  }
  actMap.set(sessionIdHash, Date.now());

  return {
    sessionIdHash,
    userId: row.user_id,
    email: row.email,
    role: row.role,
    adminSlot: row.admin_slot,
    status: row.status,
    totpEnabled: row.totp_enabled,
    fullName: row.full_name,
  };
}

export async function issueAuthToken(
  userId: string,
  purpose: "INVITE_ACTIVATION" | "PASSWORD_RESET",
  client?: PoolClient
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = randomTokenHex(32);
  const tokenHash = hmacSha256Hex(rawToken);
  const ttlMs =
    purpose === "INVITE_ACTIVATION" ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  const invalidateSql = `
    UPDATE auth_tokens
    SET used_at = NOW()
    WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL
  `;
  const insertSql = `
    INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at)
    VALUES ($1, $2, $3, $4)
  `;
  if (client) {
    await client.query(invalidateSql, [userId, purpose]);
    await client.query(insertSql, [userId, purpose, tokenHash, expiresAt]);
  } else {
    await dbQuery(invalidateSql, [userId, purpose]);
    await dbQuery(insertSql, [userId, purpose, tokenHash, expiresAt]);
  }

  return { rawToken, expiresAt };
}

export function verifyTotpCode(encryptedSecret: string, code: string): boolean {
  try {
    const secretBase32 = decryptAes256Gcm(encryptedSecret);
    const totp = new OTPAuth.TOTP({
      issuer: "Jaring OSIS",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secretBase32),
    });
    const delta = totp.validate({ token: code.trim(), window: 1 });
    return delta !== null;
  } catch {
    return false;
  }
}
