import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbQuery } from "@/lib/db";
import { issueAuthToken } from "@/lib/auth";
import { sendPasswordResetEmail } from "@/lib/mailer";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp, handleUnexpectedError, safeJsonError, verifyCsrfOrigin } from "@/lib/csrf";

const forgotSchema = z
  .object({
    email: z.string().email().max(254),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return safeJsonError(403, "CSRF_FORBIDDEN", "Permintaan lintas situs ditolak.");
    }

    const body = await req.json().catch(() => null);
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return safeJsonError(400, "VALIDATION_ERROR", "Format email tidak valid.");
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip = getClientIp(req);

    // Max 3 requests per hour per email & per IP
    const emailLimit = checkRateLimit(`reset:email:${email}`, 3, 60 * 60 * 1000);
    const ipLimit = checkRateLimit(`reset:ip:${ip}`, 10, 60 * 60 * 1000);
    if (!emailLimit.allowed || !ipLimit.allowed) {
      return safeJsonError(429, "RATE_LIMITED", "Terlalu banyak permintaan reset. Coba lagi nanti.");
    }

    const userRes = await dbQuery<{ id: string; status: string }>(
      `SELECT id, status FROM users WHERE email = $1 LIMIT 1`,
      [email]
    );
    const user = userRes.rows[0];
    if (user && user.status === "ACTIVE") {
      const { rawToken } = await issueAuthToken(user.id, "PASSWORD_RESET");
      await sendPasswordResetEmail(email, rawToken).catch(() => undefined);
    }

    // Anti-enumeration: always return identical 200 response
    return NextResponse.json({
      ok: true,
      message: "Jika email terdaftar dan aktif, tautan reset kata sandi telah dikirim.",
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}
