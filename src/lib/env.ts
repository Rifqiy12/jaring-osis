export type AppEnvironment = "development" | "staging" | "production" | "test";

function readEnv(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function getAppEnv(): AppEnvironment {
  const raw = readEnv("APP_ENV") || readEnv("NODE_ENV") || "development";
  if (raw === "production" || raw === "staging" || raw === "test") {
    return raw;
  }
  return "development";
}

export function isProduction(): boolean {
  return getAppEnv() === "production" || process.env.NODE_ENV === "production";
}

export function getDatabaseUrl(): string {
  const url = readEnv("DATABASE_URL");
  if (!url) {
    throw new Error("Missing required environment secret: DATABASE_URL");
  }
  return url;
}

export function getSessionSecret(): string {
  const secret = readEnv("SESSION_SECRET");
  if (!secret || secret.length < 64) {
    if (getAppEnv() === "development" || getAppEnv() === "test") {
      return "dev_fallback_session_secret_0123456789abcdef0123456789abcdef0123456789";
    }
    throw new Error("SESSION_SECRET must be at least 64 characters (256-bit hex)");
  }
  return secret;
}

export function getTokenPepper(): string {
  const pepper = readEnv("TOKEN_PEPPER");
  if (!pepper || Buffer.byteLength(pepper, "utf8") < 32) {
    if (getAppEnv() === "development" || getAppEnv() === "test") {
      return "dev_fallback_token_pepper_at_least_32_bytes_long";
    }
    throw new Error("TOKEN_PEPPER must be at least 32 bytes");
  }
  return pepper;
}

export function getAppBaseUrl(): string {
  const url = readEnv("APP_BASE_URL") || "http://localhost:3000";
  if (isProduction() && !url.startsWith("https://")) {
    throw new Error("APP_BASE_URL must use https:// in production");
  }
  return url.replace(/\/+$/, "");
}

export function getStorageConfig() {
  return {
    driver: (readEnv("STORAGE_DRIVER") || "local") as "local" | "s3",
    privateBucket: readEnv("STORAGE_PRIVATE_BUCKET") || "pending-uploads",
    publicBucket: readEnv("STORAGE_PUBLIC_BUCKET") || "public-media",
    endpoint: readEnv("STORAGE_S3_ENDPOINT"),
    region: readEnv("STORAGE_S3_REGION") || "ap-southeast-1",
    accessKey: readEnv("STORAGE_S3_ACCESS_KEY"),
    secretKey: readEnv("STORAGE_S3_SECRET_KEY"),
    publicBaseUrl: readEnv("STORAGE_PUBLIC_BASE_URL"),
  };
}

export function getSmtpConfig() {
  return {
    host: readEnv("SMTP_HOST"),
    port: Number(readEnv("SMTP_PORT") || "587"),
    user: readEnv("SMTP_USER"),
    pass: readEnv("SMTP_PASS"),
    from: readEnv("MAIL_FROM") || "no-reply@jaring-osis.sch.id",
  };
}
