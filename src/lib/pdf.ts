import crypto from "node:crypto";
import { chromium } from "playwright-core";
import { getObjectBuffer, putObject } from "./storage";
import { sha256Hex } from "./crypto";

export function escapeHtml(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface OfficialReportPdfInput {
  reportId: string;
  schoolName: string;
  logoObjectKey: string | null;
  sekbidNameId: string;
  sekbidNameEn: string;
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
  eventDate: string;
  revisionNo: number;
  approvers: Array<{
    adminSlot: number;
    name: string;
    decidedAt: string;
  }>;
  mediaKeys: Array<{
    objectKey: string;
    captionId: string;
  }>;
}

export function buildOfficialReportHtml(
  data: OfficialReportPdfInput,
  logoDataUri: string | null,
  photoDataUris: Array<{ dataUri: string; caption: string }>
): string {
  const approverRows = data.approvers
    .sort((a, b) => a.adminSlot - b.adminSlot)
    .map(
      (a) => `
      <div class="approver-box">
        <div class="approver-slot">Admin Utama #${escapeHtml(String(a.adminSlot))}</div>
        <div class="approver-name">${escapeHtml(a.name)}</div>
        <div class="approver-status">APPROVED • ${escapeHtml(a.decidedAt)}</div>
      </div>`
    )
    .join("");

  const photosHtml = photoDataUris
    .map(
      (p) => `
      <div class="photo-item">
        <img src="${p.dataUri}" alt="Dokumentasi" />
        ${p.caption ? `<div class="caption">${escapeHtml(p.caption)}</div>` : ""}
      </div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    font-family: Arial, Helvetica, sans-serif;
    color: #0f172a;
    margin: 0;
    padding: 32px;
    font-size: 12px;
    line-height: 1.55;
  }
  .header {
    display: flex;
    align-items: center;
    gap: 16px;
    border-bottom: 3px solid #c8102e;
    padding-bottom: 14px;
    margin-bottom: 20px;
  }
  .logo { width: 56px; height: 56px; object-fit: contain; }
  .school { font-size: 18px; font-weight: 700; color: #0f2a5e; }
  .subtitle { font-size: 11px; color: #475569; text-transform: uppercase; letter-spacing: 0.06em; }
  .meta {
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-left: 4px solid #0f2a5e;
    padding: 12px 16px;
    margin-bottom: 18px;
  }
  .title { font-size: 16px; font-weight: 700; color: #0b0f1a; margin: 0 0 6px 0; }
  .title-en { font-size: 12px; color: #475569; font-style: italic; margin: 0 0 10px 0; }
  .section-label {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    color: #c8102e;
    margin: 16px 0 6px 0;
  }
  .body-text { white-space: pre-wrap; margin-bottom: 12px; }
  .photos {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
    margin-top: 12px;
  }
  .photo-item { border: 1px solid #e2e8f0; padding: 6px; border-radius: 6px; }
  .photo-item img { width: 100%; max-height: 220px; object-fit: cover; border-radius: 4px; }
  .caption { font-size: 10px; color: #475569; margin-top: 4px; }
  .approvals {
    margin-top: 24px;
    border-top: 2px solid #0f2a5e;
    padding-top: 14px;
  }
  .approver-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 8px; }
  .approver-box {
    border: 1px solid #cbd5e1;
    padding: 10px;
    border-radius: 6px;
    background: #f8fafc;
  }
  .approver-slot { font-size: 10px; color: #64748b; font-weight: 700; }
  .approver-name { font-size: 12px; font-weight: 700; margin: 4px 0; }
  .approver-status { font-size: 10px; color: #059669; font-weight: 700; }
</style>
</head>
<body>
  <div class="header">
    ${logoDataUri ? `<img class="logo" src="${logoDataUri}" alt="Logo Sekolah" />` : ""}
    <div>
      <div class="subtitle">LAPORAN KEGIATAN RESMI OSIS • JARING OSIS</div>
      <div class="school">${escapeHtml(data.schoolName)}</div>
    </div>
  </div>

  <div class="meta">
    <div><strong>Sekbid:</strong> ${escapeHtml(data.sekbidNameId)}${data.sekbidNameEn ? ` / ${escapeHtml(data.sekbidNameEn)}` : ""}</div>
    <div><strong>Tanggal Kegiatan:</strong> ${escapeHtml(data.eventDate)} &nbsp;|&nbsp; <strong>Revisi:</strong> #${escapeHtml(String(data.revisionNo))}</div>
  </div>

  <h1 class="title">${escapeHtml(data.titleId)}</h1>
  ${data.titleEn ? `<div class="title-en">${escapeHtml(data.titleEn)}</div>` : ""}

  <div class="section-label">Laporan (Bahasa Indonesia)</div>
  <div class="body-text">${escapeHtml(data.bodyId)}</div>

  ${
    data.bodyEn
      ? `<div class="section-label">Report (English)</div>
         <div class="body-text">${escapeHtml(data.bodyEn)}</div>`
      : ""
  }

  ${
    photoDataUris.length > 0
      ? `<div class="section-label">Dokumentasi Foto</div><div class="photos">${photosHtml}</div>`
      : ""
  }

  <div class="approvals">
    <div class="section-label">Pengesahan Kuorum 3/3 Pengurus Utama (ADMIN_MAIN)</div>
    <div class="approver-grid">${approverRows}</div>
  </div>
</body>
</html>`;
}

export async function generateAndStoreOfficialPdf(
  input: OfficialReportPdfInput
): Promise<{ pdfObjectKey: string; pdfSha256: string }> {
  let logoDataUri: string | null = null;
  if (input.logoObjectKey) {
    const logoBuf = await getObjectBuffer("PUBLIC", input.logoObjectKey);
    if (logoBuf) {
      logoDataUri = `data:image/webp;base64,${logoBuf.toString("base64")}`;
    }
  }

  const photoDataUris: Array<{ dataUri: string; caption: string }> = [];
  for (const m of input.mediaKeys.slice(0, 10)) {
    const buf = await getObjectBuffer("PUBLIC", m.objectKey);
    if (buf) {
      photoDataUris.push({
        dataUri: `data:image/webp;base64,${buf.toString("base64")}`,
        caption: m.captionId,
      });
    }
  }

  const html = buildOfficialReportHtml(input, logoDataUri, photoDataUris);

  const executablePath =
    process.env.CHROMIUM_PATH || "/usr/bin/google-chrome";

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  });

  let pdfBuffer: Buffer;
  try {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      offline: true,
    });
    const page = await context.newPage();

    // Anti-SSRF: block ALL external/localhost/private network requests; allow only data: URIs
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith("data:") || url === "about:blank") {
        return route.continue();
      }
      return route.abort("blockedbyclient");
    });

    page.setDefaultTimeout(20_000);
    await page.setContent(html, { waitUntil: "load", timeout: 15_000 });
    const rawPdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "16mm", right: "14mm", bottom: "16mm", left: "14mm" },
    });
    pdfBuffer = Buffer.from(rawPdf);
  } finally {
    await browser.close();
  }

  const pdfSha256 = sha256Hex(pdfBuffer);
  const pdfObjectKey = `pdf/${input.reportId}-${crypto.randomUUID()}.pdf`;
  await putObject("PUBLIC", pdfObjectKey, pdfBuffer, "application/pdf");

  return { pdfObjectKey, pdfSha256 };
}
