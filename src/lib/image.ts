import sharp from "sharp";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_REPORT_PHOTOS = 10;
export const MAX_IMAGE_DIMENSION = 1920;

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export type DetectedImageFormat = "jpeg" | "png" | "webp";

export function detectImageMagicBytes(buf: Buffer): DetectedImageFormat | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

export async function processAndSanitizeImage(
  inputBuffer: Buffer,
  declaredMimeType: string
): Promise<{
  buffer: Buffer;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: "image/webp";
}> {
  if (!ALLOWED_MIME_TYPES.has(declaredMimeType.toLowerCase())) {
    throw new Error("UNSUPPORTED_MEDIA_TYPE");
  }

  if (inputBuffer.length === 0 || inputBuffer.length > MAX_IMAGE_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }

  const magic = detectImageMagicBytes(inputBuffer);
  if (!magic) {
    throw new Error("INVALID_MAGIC_BYTES");
  }

  // Sharp strips EXIF, IPTC, XMP, and GPS metadata by default when withMetadata() is NOT called.
  const pipeline = sharp(inputBuffer, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({
      width: MAX_IMAGE_DIMENSION,
      height: MAX_IMAGE_DIMENSION,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 82 });

  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });

  return {
    buffer: data,
    width: info.width,
    height: info.height,
    sizeBytes: data.length,
    mimeType: "image/webp",
  };
}
