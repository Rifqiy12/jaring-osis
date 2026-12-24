import nodemailer from "nodemailer";
import { getAppBaseUrl, getSmtpConfig, isProduction } from "./env";

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ delivered: boolean }> {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    if (!isProduction()) {
      console.info(`[DEV_MAIL] To=${params.to} Subject="${params.subject}"`);
    }
    return { delivered: false };
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });

  await transporter.sendMail({
    from: cfg.from,
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  });

  return { delivered: true };
}

export async function sendActivationEmail(
  email: string,
  fullName: string,
  rawToken: string
): Promise<{ delivered: boolean }> {
  const link = `${getAppBaseUrl()}/activate?token=${encodeURIComponent(rawToken)}`;
  return sendTransactionalEmail({
    to: email,
    subject: "Aktivasi Akun Anggota Jaring OSIS",
    text: `Halo ${fullName},\n\nAktifkan akun Jaring OSIS Anda melalui tautan berikut (berlaku 24 jam):\n${link}\n`,
    html: `<p>Halo <strong>${fullName}</strong>,</p><p>Aktifkan akun Jaring OSIS Anda melalui tautan berikut (berlaku 24 jam):</p><p><a href="${link}">Aktifkan Akun</a></p>`,
  });
}

export async function sendPasswordResetEmail(
  email: string,
  rawToken: string
): Promise<{ delivered: boolean }> {
  const link = `${getAppBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
  return sendTransactionalEmail({
    to: email,
    subject: "Reset Kata Sandi Jaring OSIS",
    text: `Gunakan tautan berikut untuk mengatur ulang kata sandi Anda (berlaku 30 menit):\n${link}\n`,
    html: `<p>Gunakan tautan berikut untuk mengatur ulang kata sandi Anda (berlaku 30 menit):</p><p><a href="${link}">Reset Kata Sandi</a></p>`,
  });
}
