import { NextRequest, NextResponse } from "next/server";
import { assertSafeObjectKey, getObjectBuffer } from "@/lib/storage";
import { safeJsonError } from "@/lib/csrf";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key } = await context.params;
    const objectKey = assertSafeObjectKey(key.join("/"));
    const buf = await getObjectBuffer("PUBLIC", objectKey);
    if (!buf) {
      return safeJsonError(404, "NOT_FOUND", "Media tidak ditemukan.");
    }

    const ext = objectKey.split(".").pop()?.toLowerCase();
    const contentType =
      ext === "webp"
        ? "image/webp"
        : ext === "pdf"
        ? "application/pdf"
        : "application/octet-stream";

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return safeJsonError(400, "INVALID_KEY", "Key media tidak valid.");
  }
}
