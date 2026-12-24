import crypto from "node:crypto";
import { getSessionSecret, getTokenPepper } from "./env";

type Argon2Module = typeof import("argon2");
let argon2Promise: Promise<Argon2Module | null> | null = null;

async function getArgon2(): Promise<Argon2Module | null> {
  if (!argon2Promise) {
    argon2Promise = import("argon2").catch(() => null);
  }
  return argon2Promise;
}

// Precomputed dummy Argon2id-format / bcrypt fallback hash for constant-time anti-enumeration
let cachedDummyHash: string | null = null;

export async function hashPassword(password: string): Promise<string> {
  const argon2 = await getArgon2();
  if (argon2) {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536, // 64 MiB
      timeCost: 3,
      parallelism: 1,
    });
  }
  const bcrypt = await import("bcryptjs");
  return bcrypt.default.hash(password, 12);
}

export async function verifyPassword(
  hash: string | null | undefined,
  password: string
): Promise<boolean> {
  if (!hash) return false;
  if (hash.startsWith("$argon2")) {
    const argon2 = await getArgon2();
    if (!argon2) return false;
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }
  if (hash.startsWith("$2a$") || hash.startsWith("$2b$") || hash.startsWith("$2y$")) {
    const bcrypt = await import("bcryptjs");
    try {
      return await bcrypt.default.compare(password, hash);
    } catch {
      return false;
    }
  }
  return false;
}

export async function dummyVerifyPassword(password: string): Promise<void> {
  if (!cachedDummyHash) {
    cachedDummyHash = await hashPassword("Dummy_Constant_Time_Verification_Key_2026!");
  }
  await verifyPassword(cachedDummyHash, password);
}

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== "string" || password.length < 12) {
    return { valid: false, reason: "PASSWORD_TOO_SHORT" };
  }
  if (password.length > 256) {
    return { valid: false, reason: "PASSWORD_TOO_LONG" };
  }
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const isLongPassphrase = password.length >= 16;
  if (!isLongPassphrase && !(hasLower && hasUpper && hasDigit)) {
    return { valid: false, reason: "PASSWORD_WEAK" };
  }
  return { valid: true };
}

export function randomTokenHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function hmacSha256Hex(rawToken: string): string {
  return crypto.createHmac("sha256", getTokenPepper()).update(rawToken).digest("hex");
}

export function hashIpAddress(ip: string): string {
  const normalized = ip.trim() || "unknown";
  return crypto
    .createHmac("sha256", getTokenPepper())
    .update(`ip:${normalized}`)
    .digest("hex");
}

function getAesKey(): Buffer {
  return crypto.createHash("sha256").update(getSessionSecret()).digest();
}

export function encryptAes256Gcm(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptAes256Gcm(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted payload");
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getAesKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
