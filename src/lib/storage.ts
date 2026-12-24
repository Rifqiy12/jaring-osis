import fs from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CopyObjectCommand,
} from "@aws-sdk/client-s3";
import { getStorageConfig } from "./env";

const LOCAL_STORAGE_ROOT = path.resolve(process.cwd(), ".storage");

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3Client) {
    const cfg = getStorageConfig();
    s3Client = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint || undefined,
      forcePathStyle: Boolean(cfg.endpoint),
      credentials:
        cfg.accessKey && cfg.secretKey
          ? { accessKeyId: cfg.accessKey, secretAccessKey: cfg.secretKey }
          : undefined,
    });
  }
  return s3Client;
}

export function assertSafeObjectKey(objectKey: string): string {
  const clean = objectKey.replace(/^\/+/, "");
  if (
    !clean ||
    clean.includes("..") ||
    clean.includes("\\") ||
    !/^[a-zA-Z0-9/_\-.]+$/.test(clean)
  ) {
    throw new Error("INVALID_OBJECT_KEY");
  }
  return clean;
}

function localFilePath(bucket: string, key: string): string {
  const safeKey = assertSafeObjectKey(key);
  const target = path.resolve(LOCAL_STORAGE_ROOT, bucket, safeKey);
  if (!target.startsWith(path.resolve(LOCAL_STORAGE_ROOT, bucket))) {
    throw new Error("PATH_TRAVERSAL_BLOCKED");
  }
  return target;
}

export async function putObject(
  scope: "PRIVATE" | "PUBLIC",
  objectKey: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  const cfg = getStorageConfig();
  const bucket = scope === "PRIVATE" ? cfg.privateBucket : cfg.publicBucket;
  const safeKey = assertSafeObjectKey(objectKey);

  if (cfg.driver === "s3") {
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: safeKey,
        Body: body,
        ContentType: contentType,
        CacheControl:
          scope === "PUBLIC" ? "public, max-age=31536000, immutable" : "private, no-store",
      })
    );
    return;
  }

  const dest = localFilePath(bucket, safeKey);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, body);
}

export async function getObjectBuffer(
  scope: "PRIVATE" | "PUBLIC",
  objectKey: string
): Promise<Buffer | null> {
  const cfg = getStorageConfig();
  const bucket = scope === "PRIVATE" ? cfg.privateBucket : cfg.publicBucket;
  const safeKey = assertSafeObjectKey(objectKey);

  if (cfg.driver === "s3") {
    try {
      const res = await getS3Client().send(
        new GetObjectCommand({ Bucket: bucket, Key: safeKey })
      );
      if (!res.Body) return null;
      const chunks: Uint8Array[] = [];
      for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    } catch {
      return null;
    }
  }

  try {
    return await fs.readFile(localFilePath(bucket, safeKey));
  } catch {
    return null;
  }
}

export async function movePrivateToPublic(objectKey: string): Promise<void> {
  const cfg = getStorageConfig();
  const safeKey = assertSafeObjectKey(objectKey);

  if (cfg.driver === "s3") {
    const client = getS3Client();
    await client.send(
      new CopyObjectCommand({
        Bucket: cfg.publicBucket,
        CopySource: `${cfg.privateBucket}/${safeKey}`,
        Key: safeKey,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    await client.send(
      new DeleteObjectCommand({
        Bucket: cfg.privateBucket,
        Key: safeKey,
      })
    );
    return;
  }

  const src = localFilePath(cfg.privateBucket, safeKey);
  const dst = localFilePath(cfg.publicBucket, safeKey);
  await fs.mkdir(path.dirname(dst), { recursive: true });
  await fs.copyFile(src, dst);
  await fs.unlink(src).catch(() => undefined);
}

export async function deleteObject(
  scope: "PRIVATE" | "PUBLIC",
  objectKey: string
): Promise<void> {
  const cfg = getStorageConfig();
  const bucket = scope === "PRIVATE" ? cfg.privateBucket : cfg.publicBucket;
  const safeKey = assertSafeObjectKey(objectKey);

  if (cfg.driver === "s3") {
    await getS3Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: safeKey }));
    return;
  }
  await fs.unlink(localFilePath(bucket, safeKey)).catch(() => undefined);
}

export function getPublicMediaUrl(objectKey: string | null | undefined): string | null {
  if (!objectKey) return null;
  const safeKey = assertSafeObjectKey(objectKey);
  const cfg = getStorageConfig();
  if (cfg.driver === "s3" && cfg.publicBaseUrl) {
    return `${cfg.publicBaseUrl.replace(/\/+$/, "")}/${safeKey}`;
  }
  return `/api/public/media/${safeKey}`;
}
