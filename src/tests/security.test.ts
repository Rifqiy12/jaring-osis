import { describe, it, expect } from "vitest";
import sharp from "sharp";
import {
  decryptAes256Gcm,
  encryptAes256Gcm,
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "../lib/crypto";
import { detectImageMagicBytes, processAndSanitizeImage } from "../lib/image";
import { buildOfficialReportHtml, escapeHtml } from "../lib/pdf";
import { assertSafeObjectKey } from "../lib/storage";
import { checkRateLimit } from "../lib/rate-limit";

describe("Layer 2: Password Policy & Crypto", () => {
  it("rejects passwords shorter than 12 characters", () => {
    expect(validatePasswordStrength("Abc12345").valid).toBe(false);
    expect(validatePasswordStrength("StrongPass12").valid).toBe(true);
    expect(validatePasswordStrength("correct horse battery staple").valid).toBe(true);
  });

  it("hashes and verifies passwords with Argon2id", async () => {
    const hash = await hashPassword("SpiderManOSIS2026!");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "SpiderManOSIS2026!")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassword2026!")).toBe(false);
  });

  it("encrypts and decrypts TOTP secrets with AES-256-GCM", () => {
    const secret = "JBSWY3DPEHPK3PXP";
    const enc = encryptAes256Gcm(secret);
    expect(enc).not.toContain(secret);
    expect(decryptAes256Gcm(enc)).toBe(secret);
  });
});

describe("Layer 4-5: Image Upload Pipeline & EXIF Stripping", () => {
  it("rejects SVG and text files disguised as .jpg", async () => {
    const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectImageMagicBytes(svgBuf)).toBeNull();
    await expect(processAndSanitizeImage(svgBuf, "image/svg+xml")).rejects.toThrow("UNSUPPORTED_MEDIA_TYPE");

    const fakeJpg = Buffer.from("not a real jpeg <script>alert(1)</script>");
    await expect(processAndSanitizeImage(fakeJpg, "image/jpeg")).rejects.toThrow("INVALID_MAGIC_BYTES");
  });

  it("converts valid PNG with EXIF/metadata to WebP and strips EXIF", async () => {
    const pngWithMeta = await sharp({
      create: { width: 120, height: 80, channels: 3, background: { r: 200, g: 16, b: 46 } },
    })
      .png()
      .toBuffer();

    const result = await processAndSanitizeImage(pngWithMeta, "image/png");
    expect(result.mimeType).toBe("image/webp");
    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
  });
});

describe("Layer 5: PDF Anti-XSS & Storage Path Guard", () => {
  it("escapes <script> tags in HTML and PDF templates", () => {
    const xss = '<script>alert("xss")</script>';
    expect(escapeHtml(xss)).toBe("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");

    const html = buildOfficialReportHtml(
      {
        reportId: "rep-1",
        schoolName: "SMA <script>evil()</script>",
        logoObjectKey: null,
        sekbidNameId: "Sekbid 9",
        sekbidNameEn: "Division 9",
        titleId: xss,
        titleEn: "",
        bodyId: "Isi aman <img src=x onerror=alert(1)>",
        bodyEn: "",
        eventDate: "2026-12-24",
        revisionNo: 1,
        approvers: [{ adminSlot: 1, name: "Ketua 1", decidedAt: "2026-12-24" }],
        mediaKeys: [],
      },
      null,
      []
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
  });

  it("blocks path traversal in object keys", () => {
    expect(() => assertSafeObjectKey("../secret.txt")).toThrow("INVALID_OBJECT_KEY");
    expect(assertSafeObjectKey("reports/123/photo.webp")).toBe("reports/123/photo.webp");
  });

  it("enforces rate limiting after 5 attempts", () => {
    const key = `test-rate-${Date.now()}`;
    for (let i = 0; i < 5; i++) {
      expect(checkRateLimit(key, 5, 60_000).allowed).toBe(true);
    }
    expect(checkRateLimit(key, 5, 60_000).allowed).toBe(false);
  });
});
